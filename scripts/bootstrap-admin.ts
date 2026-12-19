import { config } from "dotenv";
config({ path: process.env.FPCT_ENV_FILE ?? ".env.local", override: true });

const administrators = [
  { email: "mwaigos123@gmail.com", name: process.env.FPCT_ADMIN_1_NAME?.trim(), password: process.env.FPCT_ADMIN_1_PASSWORD },
  { email: "altairsage@gmail.com", name: process.env.FPCT_ADMIN_2_NAME?.trim(), password: process.env.FPCT_ADMIN_2_PASSWORD },
] as const;

async function main() {
  for (const admin of administrators) {
    if (!admin.name || !admin.password || admin.password.length < 12) {
      throw new Error(`Name and a password of at least 12 characters are required for ${admin.email}.`);
    }
  }

  process.env.ALLOW_INITIAL_SIGNUP = "true";
  const { auth, databasePool } = await import("../src/lib/auth/index");
  try {
    const allowedEmails = administrators.map((admin) => admin.email);
    const allUsers = await databasePool.query<{ email: string }>('SELECT lower(email) AS email FROM public."user"');
    const unexpected = allUsers.rows.filter((row) => !allowedEmails.includes(row.email as (typeof allowedEmails)[number]));
    if (unexpected.length) throw new Error(`Bootstrap stopped: ${unexpected.length} unexpected account(s) exist. Review staging users first.`);

    for (const administrator of administrators) {
      const existing = await databasePool.query<{id:string; role:string|null; email_verified:boolean}>(
        'SELECT id, role, "emailVerified" AS email_verified FROM public."user" WHERE lower(email)=lower($1)',
        [administrator.email],
      );
      if (existing.rows[0]) {
        if (existing.rows[0].role !== "super_admin" || !existing.rows[0].email_verified) {
          throw new Error(`Account ${administrator.email} exists but is not a verified super administrator. Manual review required.`);
        }
        console.log(`PASS: ${administrator.email} already verified as super_admin; skipped.`);
        continue;
      }

      const name = administrator.name;
      const password = administrator.password;
      if (!name || !password) throw new Error(`Missing credentials for ${administrator.email}.`);
      const result = await auth.api.signUpEmail({
        body: { name, email: administrator.email, password },
      });
      if (!result.user?.id) throw new Error(`Better Auth did not return a user for ${administrator.email}.`);

      await databasePool.query(
        'UPDATE public."user" SET role=$1, "emailVerified"=true WHERE id=$2',
        ["super_admin", result.user.id],
      );
      console.log(`PASS: ${administrator.email} created and promoted.`);
    }

    const verified = await databasePool.query<{email:string; role:string; email_verified:boolean}>(
      'SELECT lower(email) AS email, role, "emailVerified" AS email_verified FROM public."user" WHERE lower(email)=ANY($1::text[])',
      [allowedEmails],
    );
    if (verified.rows.length !== 2 || verified.rows.some((row) => row.role !== "super_admin" || !row.email_verified)) {
      throw new Error("Final verification failed: both accounts are not verified super administrators.");
    }
    console.log("PASS: both staging super administrator accounts verified.");
  } finally {
    await databasePool.end();
  }
}
void main().catch((error) => { console.error("Super administrator bootstrap failed:", error); process.exitCode = 1; });
