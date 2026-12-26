# Recovered applied migration sources

These files preserve historical SQL recovered from verified local preservation artifacts. They are evidence, not separate active migrations.

## 0037_engagement_analytics.applied.sql

- Recovered from the local release-safety snapshot `fpct-ararat-city-church-release-safety-20261223-230039/untracked/database/migrations/0037_engagement_analytics.sql`.
- Original applied-source SHA-256: `d7add3c03c3ba13bcc7e7eb44ee9ad5b801914de82fb209cf9dd475249282a47`.
- Independently matches the local `app.schema_migrations` checksum and applied timestamp `2026-12-23T11:48:49.548Z`.
- The active migration `database/migrations/0037_engagement_analytics.sql` has been restored from this exact source. Its canonical SQL checksum is `6605916936824d99936268d5986d26a2161d8cf97ffe3fae9f17010368acc1c7`.
- `scripts/migration-checksum.ts` contains a narrow historical compatibility entry requiring BOTH the exact recorded legacy checksum and the verified canonical SQL checksum. Any SQL edit or different ledger checksum is rejected. New migrations continue to use canonical checksums.

Migration `0024_financial_period_controls.sql` has not yet been recovered byte-for-byte. Its ledger checksum is corroborated by eight independent database backups. The migration runner remains blocked at 0024; preserve its checksum guard and do not apply pending migrations until an approved reconciliation is complete.
