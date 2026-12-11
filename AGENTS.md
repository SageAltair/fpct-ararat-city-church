# Engineering instructions

## Product constraints
- This application is for FPCT Ararat City Church only.
- Do not implement multi-tenancy, tenant resolution, workspace switching, or church_id columns.
- The application should be easy to clone into a separate, independent installation for another church.
- Initial scope is a premium public website and maintainable content workflows, not a full church ERP.
- Support English (en) and Kiswahili (sw) from the beginning.

## Architecture
- Use Clean Architecture within a modular monolith.
- Domain: pure business concepts and invariants.
- Application: use cases and ports.
- Infrastructure: database, storage, email, and external-service adapters.
- Presentation: Next.js routes, server components, forms, and UI.
- Next.js route handlers must remain thin.
- Keep dependency wiring in src/composition.
- Domain and application modules must not import framework or infrastructure packages.

## Quality
- TypeScript strict mode.
- Validate external input at boundaries.
- Never trust client-supplied authorization or ownership.
- No fake production data or invented church information.
- Add automated tests for business rules and critical workflows.
- Follow accessible semantic HTML and WCAG 2.2 AA practices.
- Keep secrets server-side and out of source control.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
