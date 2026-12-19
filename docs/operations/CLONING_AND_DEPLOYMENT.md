# FPCT Cloning and Deployment Model

## Principle

One codebase can support multiple churches through independent installations. Each church receives its own application deployment, PostgreSQL database, object storage, authentication configuration, domain, backups and monitoring. The FPCT Ararat City Church installation itself remains single-church.

## Current implementation status

- Application: Next.js 16 with Node.js server requirements.
- Authentication: Better Auth.
- Database: PostgreSQL.
- Email: Nodemailer with the existing SMTP configuration.
- Media storage: the adapter uses local `storage/media` for development and Cloudflare R2 when the R2 environment is fully configured. Production fails closed if R2 configuration is absent or incomplete.
- Production application host: Vercel selected as the target, but the project is not yet linked or deployed.
- Media storage adapter: Cloudflare R2 (S3-compatible API) is implemented, with local filesystem fallback for development. R2 account, bucket and credentials are not yet provisioned; production uploads fail closed until configured.
- Scheduled monthly reports: a Vercel cron declaration exists for `/api/cron/monthly-reports`; production secret configuration and execution verification remain outstanding.
- Production database: a managed PostgreSQL instance must be provisioned separately from the local development database.

## Production architecture

- Vercel: Next.js application and server-side APIs.
- Managed PostgreSQL: authoritative church records and Better Auth data.
- Cloudflare R2: durable object storage for public and private media, with private access mediated by the application.
- Existing SMTP provider: email delivery, subject to a real recipient-approved delivery test.
- Vercel Cron: scheduled monthly report trigger, protected by a strong production `CRON_SECRET`.
- Monitoring and backups: provider health checks, scheduled database backups and tested restoration.

## Bootstrap sequence

1. Authenticate the Vercel CLI and link the project to the approved Git repository and branch.
2. Provision a separate managed PostgreSQL database for staging.
3. Create a dedicated Cloudflare R2 staging bucket and least-privilege access key.
4. Configure staging environment variables and test upload, private retrieval, public retrieval and quarantine-based deletion before moving any existing media records.
5. Configure all required environment variables in the appropriate Vercel environments. Never copy local secrets into source control.
6. Apply versioned migrations using a dedicated migration credential, not the runtime database credential.
7. Create the production super administrator through the approved bootstrap process.
8. Configure Better Auth canonical URL and trusted origins, HTTPS and domain routing.
9. Verify SMTP delivery to an explicitly approved recipient.
10. Configure and verify scheduled jobs without triggering unintended bulk email.
11. Configure automated database backups and demonstrate restoration into an isolated database.
12. Complete security, accessibility, workflow and production smoke tests.
13. Obtain church leadership approval of public content before launch.

## Required environment configuration

Names below describe configuration categories; values must be provisioned per environment.

- Database: `DATABASE_URL`, `DATABASE_MIGRATION_URL`, and `DATABASE_SSL` as appropriate.
- Authentication: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, and `BETTER_AUTH_TRUSTED_ORIGINS`.
- Application: `NEXT_PUBLIC_APP_URL`.
- Cron: `CRON_SECRET` (at least 32 random characters).
- SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`.
- R2: `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`; optional `R2_ENDPOINT` for a custom S3-compatible endpoint.

Do not place secret values in documentation, Git, browser bundles or build logs.

## Never copy between installations

Production database records, authentication users, password hashes, database credentials, service keys, API secrets, signing keys, webhook secrets, private prayer requests, visitor details, member information, private media or backups.

## Environments

Use separate local, staging and production environments. Each has its own database, storage bucket, credentials and test data. Production secrets must never be committed to Git.

## Release safety

- Do not deploy directly from an unreviewed working tree.
- Run migration checks and backups before production schema changes.
- Do not run destructive tests against real church data.
- Verify health checks, authentication, permissions, uploads, private media, email and scheduled jobs after deployment.
- Keep a documented rollback procedure and a known-good release revision.
- Production release requires all Release 1.0 acceptance gates and church leadership content approval.
