import { config } from "dotenv";

config({ path: ".env.local" });

async function main() {
  const name = process.env.FPCT_INITIAL_ADMIN_NAME?.trim();
  const email = process.env.FPCT_INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.FPCT_INITIAL_ADMIN_PASSWORD;

  if (!name || !email || !password) {
    throw new Error("Run scripts/bootstrap-admin.ps1 to securely provide the first administrator details.");
  }
  if (password.length < 12) {
    throw new Error("The initial administrator password must be at least 12 characters.");
  }

  process.env.ALLOW_INITIAL_SIGNUP = "true";
  const { auth, databasePool } = await import("../src/lib/auth/index");

  try {
    const existing = await databasePool.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM public."user"',
    );

    if (Number(existing.rows[0]?.count ?? "0") > 0) {
      throw new Error("Bootstrap stopped: users already exist. Do not use this script to create additional accounts.");
    }

    const result = await auth.api.signUpEmail({
      body: { name, email, password },
    });

    if (!result.user?.id) {
      throw new Error("Better Auth did not return a newly created user.");
    }

    await databasePool.query(
      'UPDATE public."user" SET role = $1, "emailVerified" = true WHERE id = $2',
      ["super_admin", result.user.id],
    );

    console.log("Initial FPCT super administrator created.");
    console.log("Sign in at http://localhost:3000/login");
  } finally {
    await databasePool.end();
  }
}

void main().catch((error) => {
  console.error("Super administrator bootstrap failed:", error);
  process.exitCode = 1;
});
