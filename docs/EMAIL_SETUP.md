# FPCT email delivery setup

The church application supports Gmail/SMTP for local testing and Resend for production transactional email and opted-in campaigns.

## 1. Local Gmail SMTP

1. Use a Google App Password for the church-controlled Gmail account. Do not use the normal Google account password.
2. Store the App Password only in \`.env.local\`. Never commit it or paste it into chat.
3. Configure:

\`\`\`env
CONTACT_EMAIL=your-controlled-mailbox@gmail.com
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your-controlled-mailbox@gmail.com
SMTP_PASS=your_google_app_password
EMAIL_FROM=FPCT Ararat City Church <your-controlled-mailbox@gmail.com>
\`\`\`

4. Restart the Next.js development server after changing environment variables.
5. Run \`pnpm email:test\`. The test is sent only to \`EMAIL_TEST_TO\` if set, otherwise \`CONTACT_EMAIL\`.

Gmail SMTP is suitable for controlled development/testing, not bulk church campaigns. Gmail sending limits and anti-abuse controls apply.

## 2. Production Resend setup

1. Add a domain owned by FPCT Ararat City Church to Resend.
2. Publish the DNS records Resend supplies (SPF, DKIM and any return-path record).
3. Wait until Resend reports the domain as verified.
4. Create an API key with permission to send email.
5. Configure \`RESEND_API_KEY\` and an \`EMAIL_FROM\` address on that verified domain in the production secret manager.

Set `EMAIL_PROVIDER=resend` when Resend webhooks and idempotent campaign delivery are required, especially if SMTP credentials are also present. Set `EMAIL_PROVIDER=smtp` to force SMTP. If unset, the application preserves the local SMTP-first fallback and otherwise selects Resend. Invalid provider values fail closed.

## 3. Invite a member

1. Ensure the member record has the correct email address.
2. Sign in as the super administrator.
3. Open Admin → Members → the member profile.
4. Select **Invite member to portal**.
5. The member receives password setup and email verification messages.
6. The member sets a password, verifies the email, and can then sign in.
7. If the account exists already, use **Link verified account** instead.

Invitations create member-role accounts only. The invitation endpoint is restricted to the super administrator.

## 4. Email campaign safeguards

- Campaign recipients must be active members with a linked, verified portal account.
- Members must explicitly opt in through their own member profile. The default is opted out.
- Members can withdraw consent from the same profile screen.
- The sender attempts at most 100 recipients per send.
- Each recipient outcome is stored for audit and failed deliveries can be retried without resending successful recipients.
- Never send a campaign until the recipient preview/count and content have been reviewed by an authorized church administrator.

## 5. Production checklist

- Configure production \`RESEND_API_KEY\` and \`EMAIL_FROM\` in the hosting provider's secret manager.
- Set production app URLs and trusted origins to the HTTPS domain.
- Verify the sender domain and send a test invitation to a church-controlled mailbox.
- Complete member password setup, email verification, login, account-linking and consent-withdrawal tests.
- Start with a small, explicitly opted-in test audience before any larger campaign.


## 6. Resend campaign event tracking (staging/production preparation)

- Create a Resend webhook pointing to `https://<approved-church-domain>/api/webhooks/resend`.
- Subscribe only to the supported email events: sent, delivered, delivery delayed, bounced, complained, opened, clicked, failed and suppressed.
- Copy the webhook signing secret (`whsec_...`) into `RESEND_WEBHOOK_SECRET` in the hosting secret manager. Never expose it to the browser or commit it.
- Keep `EMAIL_CAMPAIGNS_ENABLED=false`. Campaign sending must remain disabled until one-click unsubscribe, suppression handling, migration reconciliation and staging verification are complete.
- The webhook stores provider event IDs and message IDs, deduplicates repeated event deliveries, and stores only the clicked link's hostname, not its full URL or query string. Complaint events revoke the matched member's email consent and create an audit entry.
- Migration `0045_email_campaign_tracking.sql` is pending. Do not apply it while the local migration checksum gate is blocked by historical migrations 0024 and 0037.
- The endpoint has not been registered or tested against a live Resend account. Do not enable campaigns based only on the local signature tests.
