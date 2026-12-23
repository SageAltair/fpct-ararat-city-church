import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import { Pool } from "pg";

dotenv.config({ path: ".env.local", quiet: true });
const baseUrl = "http://localhost:3000";

async function main() {
  const raw = process.env.DATABASE_URL;
  assert.ok(raw, "DATABASE_URL is required");
  const local = new URL(raw);
  assert.ok(["127.0.0.1", "localhost", "::1"].includes(local.hostname), "Refusing non-local DB");
  assert.match(local.pathname, /local/i, "Refusing DB not marked local");

  const { auth, databasePool } = await import("../src/lib/auth/index");
  const tag = randomUUID();
  const email = "fpct-finance-import-" + tag + "@example.invalid";
  const password = "LocalQA!" + randomUUID() + "Aa9";
  const givingRef = "QA-GIVING-" + tag;
  const expenseRef = "QA-EXPENSE-" + tag;
  let userId = "";
  let givingId = "";
  let expenseId = "";

  try {
    const fund = await databasePool.query<{ fund_code: string }>(
      "SELECT fund_code FROM app.giving_funds WHERE is_active=true ORDER BY fund_code LIMIT 1",
    );
    const category = await databasePool.query<{ category_code: string }>(
      "SELECT category_code FROM app.expense_categories WHERE is_active=true ORDER BY category_code LIMIT 1",
    );
    assert.equal(fund.rowCount, 1, "An active giving fund is required");
    assert.equal(category.rowCount, 1, "An active expense category is required");

    const created = await auth.api.createUser({
      body: { name: "FPCT Finance CSV QA", email, password, role: "super_admin" },
    });
    userId = created.user.id;
    await databasePool.query('UPDATE public."user" SET "emailVerified"=true WHERE id=$1', [userId]);

    const signIn = await fetch(baseUrl + "/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: baseUrl },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(signIn.status, 200, "Local QA super-admin sign-in must succeed");
    const cookies = signIn.headers.getSetCookie?.() ?? [signIn.headers.get("set-cookie") ?? ""];
    const cookie = cookies.map(x => x.split(";")[0]).filter(Boolean).join("; ");
    assert.match(cookie, /better-auth\.session_token=/);
    const session = await fetch(baseUrl + "/api/auth/get-session", { headers: { cookie } });
    assert.equal(session.status, 200);
    const sessionBody = await session.json() as { user?: { id?: string; role?: string } };
    assert.equal(sessionBody.user?.id, userId);
    assert.equal(sessionBody.user?.role, "super_admin");

    const givingPage = await fetch(baseUrl + "/admin/finance/import-giving", { headers: { cookie } });
    const expensePage = await fetch(baseUrl + "/admin/finance/import-expenses", { headers: { cookie } });
    const givingTemplate = await fetch(baseUrl + "/templates/giving-import-template.csv");
    const expenseTemplate = await fetch(baseUrl + "/templates/expenses-import-template.csv");
    assert.equal(givingPage.status, 200, "Giving import page must render for super-admin");
    assert.equal(expensePage.status, 200, "Expense import page must render for super-admin");
    assert.equal(givingTemplate.status, 200);
    assert.equal(expenseTemplate.status, 200);

    async function post(path: string, rows: Record<string, string>[], commit: boolean) {
      const response = await fetch(baseUrl + path, {
        method: "POST",
        headers: { cookie, "content-type": "application/json", origin: baseUrl },
        body: JSON.stringify({ rows, commit }),
      });
      return { status: response.status, body: await response.json() as {
        validRows?: number; invalidRows?: number; committed?: boolean;
        errors?: Array<{ row: number; message: string }>; error?: string;
      } };
    }

    const givingRows = [{
      fundCode: fund.rows[0].fund_code, donorName: "Synthetic CSV QA",
      amount: "125.50", paymentMethod: "bank_transfer", receivedOn: "2026-12-23",
      reference: givingRef, notes: "Temporary automated test",
    }];
    const givingPreview = await post("/api/finance/import/giving", givingRows, false);
    assert.equal(givingPreview.status, 200, JSON.stringify(givingPreview.body));
    assert.equal(givingPreview.body.validRows, 1);
    assert.equal(givingPreview.body.invalidRows, 0);
    assert.equal(givingPreview.body.committed, false);
    const givingBefore = await databasePool.query(
      "SELECT count(*)::int AS count FROM app.giving_records WHERE payment_reference=$1", [givingRef],
    );
    assert.equal(givingBefore.rows[0].count, 0, "Giving preview must not write");

    const givingCommit = await post("/api/finance/import/giving", givingRows, true);
    assert.equal(givingCommit.status, 200, JSON.stringify(givingCommit.body));
    assert.equal(givingCommit.body.committed, true);
    const givingDb = await databasePool.query<{ id: string; payment_status: string; amount: string }>(
      "SELECT id,payment_status,amount::text FROM app.giving_records WHERE payment_reference=$1", [givingRef],
    );
    assert.equal(givingDb.rowCount, 1);
    givingId = givingDb.rows[0].id;
    assert.equal(givingDb.rows[0].payment_status, "recorded", "Imported giving must be recorded immediately");
    assert.equal(givingDb.rows[0].amount, "125.50");
    const givingAudit = await databasePool.query(
      "SELECT count(*)::int AS count FROM app.audit_log WHERE actor_user_id=$1 AND resource_id=$2 AND action='giving.imported'",
      [userId, givingId],
    );
    assert.equal(givingAudit.rows[0].count, 1);
    const givingDuplicate = await post("/api/finance/import/giving", givingRows, false);
    assert.equal(givingDuplicate.status, 422, "Duplicate giving reference must be rejected");

    const expenseRows = [{
      categoryCode: category.rows[0].category_code, title: "Synthetic CSV QA expense",
      vendorName: "Test vendor", amount: "75.25", incurredOn: "2026-12-23",
      paymentMethod: "bank_transfer", reference: expenseRef,
      description: "Temporary automated test",
    }];
    const expensePreview = await post("/api/finance/import/expenses", expenseRows, false);
    assert.equal(expensePreview.status, 200, JSON.stringify(expensePreview.body));
    assert.equal(expensePreview.body.validRows, 1);
    assert.equal(expensePreview.body.invalidRows, 0);
    assert.equal(expensePreview.body.committed, false);
    const expenseBefore = await databasePool.query(
      "SELECT count(*)::int AS count FROM app.expenses WHERE receipt_reference=$1", [expenseRef],
    );
    assert.equal(expenseBefore.rows[0].count, 0, "Expense preview must not write");

    const expenseCommit = await post("/api/finance/import/expenses", expenseRows, true);
    assert.equal(expenseCommit.status, 200, JSON.stringify(expenseCommit.body));
    assert.equal(expenseCommit.body.committed, true);
    const expenseDb = await databasePool.query<{ id: string; status: string; amount: string; approved_by: string | null; paid_by: string | null }>(
      "SELECT id,status,amount::text,approved_by,paid_by FROM app.expenses WHERE receipt_reference=$1", [expenseRef],
    );
    assert.equal(expenseDb.rowCount, 1);
    expenseId = expenseDb.rows[0].id;
    assert.equal(expenseDb.rows[0].status, "submitted", "Imported expenses must await normal approval");
    assert.equal(expenseDb.rows[0].amount, "75.25");
    assert.equal(expenseDb.rows[0].approved_by, null);
    assert.equal(expenseDb.rows[0].paid_by, null);
    const expenseAudit = await databasePool.query(
      "SELECT count(*)::int AS count FROM app.audit_log WHERE actor_user_id=$1 AND resource_id=$2 AND action='expense.imported_submitted'",
      [userId, expenseId],
    );
    assert.equal(expenseAudit.rows[0].count, 1);
    const expenseDuplicate = await post("/api/finance/import/expenses", expenseRows, false);
    assert.equal(expenseDuplicate.status, 422, "Duplicate expense reference must be rejected");

    console.log("PASS: authenticated giving/expense CSV pages, templates, preview without writes, transactional commit, recorded giving, submitted expenses, per-record audit and duplicate rejection.");
    console.log("VERIFIED_FINANCE_IMPORTS", JSON.stringify({ giving: { status: givingDb.rows[0].payment_status, amount: givingDb.rows[0].amount }, expense: { status: expenseDb.rows[0].status, amount: expenseDb.rows[0].amount } }));
  } finally {
    if (userId) {
      const migrationRaw = process.env.DATABASE_MIGRATION_URL;
      assert.ok(migrationRaw, "DATABASE_MIGRATION_URL required for local test cleanup");
      const migrationUrl = new URL(migrationRaw);
      assert.ok(["127.0.0.1", "localhost", "::1"].includes(migrationUrl.hostname), "Refusing non-local cleanup");
      assert.match(migrationUrl.pathname, /local/i, "Refusing non-local migration DB");
      const migrationPool = new Pool({ connectionString: migrationRaw, ssl: false, max: 1 });
      try {
        await migrationPool.query("BEGIN");
        await migrationPool.query("DELETE FROM app.audit_log WHERE actor_user_id=$1 OR resource_id=ANY($2::text[])", [userId, [givingId, expenseId].filter(Boolean)]);
        await migrationPool.query("DELETE FROM app.giving_records WHERE payment_reference=$1", [givingRef]);
        await migrationPool.query("DELETE FROM app.expenses WHERE receipt_reference=$1", [expenseRef]);
        await migrationPool.query("COMMIT");
      } catch (error) {
        await migrationPool.query("ROLLBACK").catch(() => undefined);
        throw error;
      }
      await databasePool.query('DELETE FROM public."session" WHERE "userId"=$1', [userId]);
      await databasePool.query('DELETE FROM public."account" WHERE "userId"=$1', [userId]);
      await databasePool.query('DELETE FROM public."user" WHERE id=$1', [userId]);
      const remaining = await migrationPool.query(
        "SELECT (SELECT count(*) FROM public.\"user\" WHERE id=$1)::int AS users,(SELECT count(*) FROM app.giving_records WHERE payment_reference=$2)::int AS giving,(SELECT count(*) FROM app.expenses WHERE receipt_reference=$3)::int AS expenses,(SELECT count(*) FROM app.audit_log WHERE actor_user_id=$1)::int AS audit",
        [userId, givingRef, expenseRef],
      );
      assert.deepEqual(remaining.rows[0], { users: 0, giving: 0, expenses: 0, audit: 0 });
      console.log("CLEANUP_PASS", JSON.stringify(remaining.rows[0]));
      await migrationPool.end();
    }
    await databasePool.end();
  }
}
main().catch(error => { console.error("AUTHENTICATED_FINANCE_IMPORT_TEST_FAILED", error); process.exitCode = 1; });
