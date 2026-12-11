# Project structure

- src/app: Next.js routing and HTTP boundary only
- src/composition: dependency wiring / composition root
- src/modules: business capabilities with clean internal boundaries
- src/shared/domain: shared domain errors and primitives
- src/shared/application: shared application contracts
- src/shared/infrastructure: shared technical adapters
- src/shared/presentation: shared UI primitives
- docs: architecture, product and operations decisions
- supabase: versioned migrations and local database config (next stage)
- tests: unit, integration and end-to-end suites (next stage)

## Module internals

Each module may use these folders as needed:

- domain/entities: identity-bearing business objects
- domain/value-objects: validated concepts
- domain/services: domain logic not owned by one entity
- application/ports: repository and service interfaces
- application/use-cases: application workflows
- application/dto: input and output contracts
- infrastructure/repositories: persistence implementations
- infrastructure/services: external service implementations
- presentation: module-specific view models and UI components

Do not create empty abstractions just to fill folders. Add files when a real feature needs them.
