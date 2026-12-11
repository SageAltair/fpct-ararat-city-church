# Cloning and deployment model

## Principle

One codebase can power multiple churches, but every church receives an independent installation.

## What a new church installation receives

- A fresh deployment and domain.
- A fresh PostgreSQL database and migration history.
- Fresh storage buckets and access policies.
- New authentication configuration and administrator account.
- Church-specific branding and configuration.
- Its own content, media, users, backups and monitoring project.

## Bootstrap sequence

1. Create the new deployment from the approved source revision.
2. Provision a new database and storage project.
3. Apply versioned database migrations.
4. Set environment variables and secrets in the hosting provider.
5. Run the church setup process to create the initial profile and first administrator.
6. Configure domain, email sender and storage.
7. Complete security, backup, accessibility and smoke-test checks.
8. Publish only after church leadership approves content.

## Never copy

Production database records, authentication users, password hashes, service-role keys, API secrets, signing keys, webhook secrets, private prayer requests, visitor details, member information, private media or backups.

## Configuration boundary

Church name, motto, logo, brand tokens, contact details, locale defaults and social links belong in explicit church configuration and editable profile records, not scattered through UI components.

## Environments

Use separate local, staging and production environments. Each has its own credentials and data. Production secrets must never be committed to Git.
