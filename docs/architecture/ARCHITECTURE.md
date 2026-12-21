# FPCT Ararat City Church Architecture

## Current architecture

FPCT is a single-church Next.js 16 application implemented as a modular monolith. It uses the Next.js App Router, React, Better Auth, PostgreSQL and server-side route handlers. It is not a multi-tenant SaaS product.

The application has module boundaries for church profile, members, visitors, ministries, attendance, pastoral care, finance, content, media, events, communications and reports. Boundary maturity varies: some workflows have application services and repositories, while some route handlers still coordinate validation, authorization and persistence directly. Do not describe the entire codebase as fully layered until those remaining boundaries have been audited and consolidated.

## Actual technology choices

- Web application and server runtime: Next.js 16 / Node.js.
- UI: React 19.
- Authentication and sessions: Better Auth.
- Primary database: PostgreSQL using the `pg` driver.
- Email: Nodemailer with the configured SMTP transport.
- Database migrations: versioned SQL migrations managed by project scripts.
- Media storage: Supabase Storage through a server-only adapter, with separate public-media and private-document buckets. Private documents are delivered through authenticated, permission-checked routes.
- Cloudflare R2 is not the selected storage provider. Supabase Storage is the selected implementation.
- Hosting target: Vercel. The project is linked locally; deployment integration permissions and environment configuration still require verification.

Better Auth is used for authentication. Supabase Storage is used for media storage; Supabase Auth is not used.

## Dependency direction and target boundaries

The intended dependency direction is:

- Presentation -> Application -> Domain
- Infrastructure -> Application ports and Domain

### Domain
Entities, value objects, business invariants and domain errors. No database, framework, network or UI dependencies.

### Application
Use cases, input/output DTOs, repository and service ports, authorization and workflow orchestration. Application rules should not depend on Next.js request or response objects.

### Infrastructure
PostgreSQL repositories, Better Auth integration, media storage adapters, SMTP delivery, configuration and observability adapters.

### Presentation
Next.js App Router pages, Server Components, route handlers, forms and view models. Presentation validates transport-level input and delegates business workflows to application services.

These are target boundaries, not a claim that every existing module has already reached them. New work should strengthen the boundaries without broad rewrites that risk working church operations.

## Single-church model

There is one church profile and one installation. Do not add tenant IDs, tenant middleware, tenant-scoped repository methods or tenant switching.

Cloning for another church means a separate deployment with its own database, storage bucket, domain, environment variables, branding and content. Production data and credentials are never copied.

## Content and language

- Supported locales: English (`en`) and Swahili (`sw`).
- Translatable content must retain independently editable locale values.
- Locale switching should preserve the current page where a translation exists.
- Missing translations must use an explicit fallback and must not be silently machine-published.
- Public metadata, slugs and sitemap entries should be locale-aware.

## Security boundaries

- Authentication is not authorization. Enforce authorization server-side for every protected operation.
- Keep database credentials, Better Auth secrets and provider credentials server-only.
- Validate uploaded file size, declared type and file signature/content.
- Keep private media behind authenticated, permission-checked delivery.
- Never cache drafts, private member data, pastoral records or finance records as public responses.
- Record sensitive administrative operations in an audit trail.
- Use separate local, staging and production credentials and data.

## Rendering and performance

- Prefer Server Components for public content.
- Cache only published public content.
- Keep client-side JavaScript limited to interactions that need it.
- Production media must use durable object storage rather than an ephemeral application filesystem.

## Testing strategy

- Unit tests: domain rules and application use cases.
- Integration tests: PostgreSQL repositories, migrations and authorization.
- End-to-end tests: public navigation, language switching, publishing and complete operational workflows.
- Security tests: role boundaries, private media, uploads, session lifecycle and public data exposure.
- Accessibility tests: keyboard use, semantic structure, labels, contrast and focus states.
