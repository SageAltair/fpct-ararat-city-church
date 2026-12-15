import { config } from "dotenv";
config({ path: ".env.local" });

async function main() {
  const { sendMonthlyChurchReports } = await import("../src/modules/reports/application/monthly-delivery");
  const dryRun = process.argv.includes("--dry-run");
  const result = await sendMonthlyChurchReports(undefined, { dryRun });
  console.log("Monthly report run:", JSON.stringify(result, null, 2));
  process.exitCode = result.leadership.failed + result.ministries.failed > 0 ? 1 : 0;
}
void main().catch((error) => {
  console.error("Monthly report run failed:", error);
  process.exitCode = 1;
});
