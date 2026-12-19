# Monthly report delivery

## What is sent

- A church leadership summary to the approved addresses managed in **Admin → Reports & analytics → Leadership email recipients**. The summary includes aggregate membership, attendance, visitor follow-up, ministry activity and financial stewardship totals.
- A separate ministry-only summary to active ministry leaders and assistant leaders who have an active member record, verified portal email, and explicit email communications consent. Ministry emails do not include church-wide financial information or member-level data.

## Configure recipients in the admin interface

A super administrator or church administrator can add an email address, optionally label it with a name, pause delivery to an address, or reactivate it. The recipient list is stored in the church database, not in environment variables. Changes apply to the next scheduled report run. Paused addresses remain in the database for audit history.

The admin page and API require the dedicated `reports.manage_recipients` permission. Finance officers, pastors, ministry leaders and ordinary members cannot manage the leadership distribution list.

## Required environment

- `CRON_SECRET`: a random secret of at least 32 characters.
- Existing `EMAIL_FROM` and SMTP or Resend settings must be valid.

Never commit real credentials to source control.

## Hosted scheduling

The repository includes `vercel.json` with a monthly Vercel Cron schedule at 05:00 UTC on the first day of each month (08:00 in Singida). Add `CRON_SECRET` and the existing email/database environment variables to the hosting project. Vercel Cron sends a GET request; the route validates the Bearer secret before running.

## Self-hosted / Windows scheduling

Run `pnpm reports:monthly` from the project root on the first day of each month. To register a Windows Task Scheduler job for 08:00 on day 1, run PowerShell as the same Windows user that has access to the project and execute:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/install-monthly-report-task.ps1
```

The PC and PostgreSQL service must be running at the scheduled time. This local task is for a self-hosted installation; use the hosted cron when the church site is deployed.

## Preview without sending

Run `pnpm reports:monthly -- --dry-run` to calculate the report period and count configured leadership recipients and eligible ministry leaders without sending email or writing delivery-log records. Apply the database migrations first.

## Safe retries and audit

Every email delivery is recorded in `app.report_delivery_log`. Successful deliveries are never sent again for the same period, report type, recipient and ministry. Failed deliveries can be retried on a later run. Stale pending attempts older than 30 minutes can also be reclaimed. The job only sends aggregate reports.

## Local first-run

Apply the monthly report migrations:

```powershell
pnpm db:migrate:monthly-reports
```

Then sign in as a super administrator or church administrator, open **Admin → Reports & analytics**, and add the approved leadership email addresses. Do not run a live test until the recipient list has been reviewed and approved.

## Migration execution safety

The monthly-report migration command is a compatibility entry point to the main church migration runner. It does not run a separate subset of SQL. All pending church migrations are applied through one advisory lock, SHA-256 checksum verification, migration-history continuity checks and one transaction per migration.

The selected environment file is controlled by FPCT_ENV_FILE. The default is .env.local. In a staging shell, explicitly set FPCT_ENV_FILE=.env.staging.local. Never run production migrations without a separately approved production change.

For a read-only migration status, run pnpm db:migrate:church:status. This reports applied and pending migrations without applying SQL.
