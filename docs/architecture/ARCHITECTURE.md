# Architecture

## Decision summary

FPCT Ararat City Church is implemented as a single-deployment modular monolith using Clean Architecture. Microservices are not justified for the initial product. A modular monolith reduces operational complexity while preserving boundaries that allow modules to evolve independently.

## Dependency direction

Presentation -> Application -> Domain  
Infrastructure -> Application ports and Domain

The Domain layer has no framework or infrastructure dependencies. Application use cases coordinate domain rules through interfaces (ports). Infrastructure implements those interfaces. Presentation translates HTTP/UI input into application commands and renders results.

## Layers

### Domain
Entities, value objects, business invariants and domain errors. No database, framework, network, or UI dependencies.

### Application
Use cases, input/output DTOs, repository/service ports, authorization and workflow orchestration. No Next.js or Supabase imports.

### Infrastructure
PostgreSQL repositories, Supabase Auth and Storage adapters (if selected), email and external integrations, configuration and observability adapters.

### Presentation
Next.js App Router, Server Components, route handlers, forms and view models. No business rules or direct database access.

## Modules

- church-profile: canonical church identity and public profile
- website: navigation, page composition, publishing and rendering
- content: articles and announcements
- media: image, video and document metadata/storage
- sermons: sermon catalogue and media references
- ministries: ministry information and ministry pages
- events: church events and registrations
- contact: visitor enquiries and prayer requests

Modules are introduced incrementally. Empty module folders are architectural boundaries, not claims that those features are implemented.

## Single-church model

There is one church profile and one installation. Do not add tenant IDs, tenant middleware, tenant-scoped repository methods, or tenant switching.

Cloning for another church means creating a separate deployment with its own database, storage, domain, environment variables, branding and content. Production data and credentials are never copied.

## Content and language

- Supported locales: en and sw.
- Each translatable content item has independently editable locale content.
- The locale switcher should preserve the current page where a translation exists.
- Missing translations use an explicit fallback and must not be silently machine-published.
- Search, metadata, slugs and sitemap entries are locale-aware.

## Security boundaries

- Authentication is not authorization.
- Enforce permissions in application use cases and database policies where applicable.
- Keep privileged database credentials server-only.
- Validate uploaded file type, size and actual content.
- Protect private media and visitor submissions.
- Record security-sensitive administrative actions in an audit trail.

## Rendering and performance

- Prefer Server Components for public content.
- Cache only published public content.
- Never cache drafts or private member data as public responses.
- Optimize images and fonts.
- Keep client-side JavaScript limited to interactions that need it.

## Testing strategy

- Unit: domain rules and application use cases.
- Integration: repository adapters and database policies.
- End-to-end: public navigation, language switching, content publishing and forms.
- Accessibility: keyboard use, semantic structure, labels, contrast and focus states.
