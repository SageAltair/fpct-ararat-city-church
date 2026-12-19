async function main() {
  process.env.FPCT_ENV_FILE = ".env.staging.local";
  await import("./test-supabase-storage");
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
