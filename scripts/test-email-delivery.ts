import { config } from "dotenv";
config({ path: ".env.local" });

import { sendChurchEmail } from "../src/lib/email/resend";

async function main() {
  const to = process.env.EMAIL_TEST_TO ?? process.env.CONTACT_EMAIL;
  if (!to) throw new Error("Set EMAIL_TEST_TO or CONTACT_EMAIL to a mailbox you control.");
  const result = await sendChurchEmail({
    to,
    subject: "FPCT Ararat City Church email delivery test",
    html: "<p>This is a test message from the FPCT Ararat City Church portal.</p><p>If you received it, outbound email delivery is working.</p>",
    text: "This is a test message from the FPCT Ararat City Church portal. If you received it, outbound email delivery is working.",
  });
  console.log("EMAIL_SEND=PASS");
  console.log("PROVIDER_MESSAGE_ID=" + result.id);
  console.log("RECIPIENT=" + to);
}
main().catch((error: unknown) => {
  console.error("EMAIL_SEND=FAIL");
  console.error(error instanceof Error ? error.message : "Unknown email delivery error.");
  process.exitCode = 1;
});
