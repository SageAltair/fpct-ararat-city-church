# ADR 0001: Single-church Clean Architecture modular monolith

- Status: Accepted
- Date: 2026-12-10

## Context

The initial product is the digital platform for FPCT Ararat City Church. Multi-tenancy adds complexity that is not required for this deployment. The code should remain reusable so another church can receive an independent installation.

## Decision

1. Build one single-church application and database.
2. Use a modular monolith with Clean Architecture boundaries.
3. Do not implement tenant IDs, tenant middleware, workspace switching, or multi-tenant database policies.
4. Keep church identity, branding and operational settings in configuration and the church-profile module.
5. Make cloning a deployment/bootstrap process, not a runtime multi-tenant feature.
6. Build the public website and content workflows before deeper church-management features.

## Consequences

Benefits: smaller domain model, simpler authorization, lower operational overhead, testable modules and independent church installations.

Trade-offs: each church requires its own deployment and database; shared updates are deployed to each installation; cross-installation analytics and shared administration are out of scope.

## Rejected alternatives

- Multi-tenant SaaS: unnecessary complexity for the current requirement.
- Microservices: operational overhead without a demonstrated scaling need.
- Unstructured Next.js application: fast initially but difficult to maintain as features grow.
