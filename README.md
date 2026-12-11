# FPCT Ararat City Church

The official digital platform for FPCT Ararat City Church (ACC).

**Ministry motto:** REACH. TRANSFORM. EMPOWER.  
**Kauli mbiu:** WAFIKIE. WABADILISHE. WAWEZESHE.

## Product direction

A premium, bilingual (English and Kiswahili), mobile-first church website with a maintainable content-management foundation. The first release focuses on the public website and its content workflows. Member and deeper church-management capabilities will be introduced as separate modules when needed.

This is a **single-church application**. It has no tenant switching, church workspaces, or tenant IDs. The codebase is structured so another church can receive an independent copy through configuration, migrations, and a documented setup process.

## Technology

- Next.js App Router and React
- TypeScript
- Tailwind CSS
- PostgreSQL (planned)
- Supabase Auth and Storage (planned adapters)
- Vitest and Playwright (planned test layers)

## Local development

Requirements: Node.js 20.9+ and pnpm.

1. Copy .env.example to .env.local.
2. Install dependencies with pnpm install.
3. Start the development server with pnpm dev.
4. Open http://localhost:3000.

## Architecture documents

- docs/architecture/ARCHITECTURE.md
- docs/architecture/PROJECT_STRUCTURE.md
- docs/architecture/decisions/0001-single-church-clean-modular-monolith.md
- docs/product/CHURCH_IDENTITY.md
- docs/operations/CLONING_AND_DEPLOYMENT.md

## Engineering rules

1. Domain and application code must not import Next.js, React, Supabase, or database packages.
2. Dependencies point inward: presentation and infrastructure depend on application/domain contracts, never the reverse.
3. Business rules belong in domain or application layers, not route handlers or UI components.
4. All persistence goes through repository ports and infrastructure adapters.
5. Do not add multi-tenancy abstractions or church IDs.
6. Never invent church facts, service times, contact details, leadership names, or ministry programmes.
7. Keep English and Kiswahili content independently editable.
8. Add tests and acceptance criteria for each implemented feature.
9. Do not expose service-role credentials to browser code.
10. Prefer the simplest solution that preserves clear boundaries and future changeability.
