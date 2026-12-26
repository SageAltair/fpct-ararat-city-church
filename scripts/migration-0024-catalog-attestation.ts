import { createHash } from "node:crypto";
import type { PoolClient } from "pg";

export const FINANCE_0024_MANIFEST_HASH =
  "3c3f46210f3778454d573eee17e64fdfca54d54f1af379e93c7eb336b2f79f50";

const expected = {
  version: 1,
  migration: "0024_financial_period_controls.sql",
  ledgerChecksum: "b150078e2789e620e8699fb78c596fefee41493877fd7ee4abf7eb98f576d1cd",
  canonicalChecksum: "d5f877cac8f1dcb548c794601b48f075f60dd8dd733fa818dd50e5b853e9fd46",
  catalogSha256: "9486fcb6960b078035b7504b47e988cbff80edfff0ae81c3bcb700a184cd89e9",
} as const;

export function isFinance0024ApprovalValid(value: string | undefined): boolean {
  const calculatedManifestHash = createHash("sha256").update(JSON.stringify(expected)).digest("hex");
  return calculatedManifestHash === FINANCE_0024_MANIFEST_HASH &&
    value?.trim() === FINANCE_0024_MANIFEST_HASH;
}

/**
 * Read-only attestation of the current finance-period schema. This deliberately
 * does not claim to recover or prove the historical SQL source.
 */
export async function verifyFinance0024CatalogAttestation(
  client: PoolClient,
  currentCanonicalChecksum: string,
  recordedChecksum: string,
): Promise<void> {
  if (currentCanonicalChecksum !== expected.canonicalChecksum) {
    throw new Error("0024 catalog attestation refused: checked-in migration SQL changed.");
  }
  if (recordedChecksum !== expected.ledgerChecksum) {
    throw new Error("0024 catalog attestation refused: recorded ledger checksum changed.");
  }

  const result = await client.query<{ evidence: unknown }>(`
    SELECT jsonb_build_object(
      'columns', (
        SELECT jsonb_agg(jsonb_build_object(
          'name', column_name, 'type', data_type, 'udt', udt_name,
          'nullable', is_nullable, 'default', column_default
        ) ORDER BY ordinal_position)
        FROM information_schema.columns
        WHERE table_schema='app' AND table_name='finance_period_closings'
      ),
      'constraints', (
        SELECT jsonb_agg(jsonb_build_object(
          'name', conname, 'type', contype, 'definition', pg_get_constraintdef(oid,true)
        ) ORDER BY conname)
        FROM pg_constraint WHERE conrelid='app.finance_period_closings'::regclass
      ),
      'indexes', (
        SELECT jsonb_agg(jsonb_build_object('name', indexname, 'definition', indexdef) ORDER BY indexname)
        FROM pg_indexes WHERE schemaname='app' AND tablename='finance_period_closings'
      ),
      'functions', (
        SELECT jsonb_agg(jsonb_build_object('name', p.proname, 'definition', pg_get_functiondef(p.oid)) ORDER BY p.proname)
        FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
        WHERE n.nspname='app' AND p.proname IN ('guard_closed_finance_period','guard_finance_period_closing')
      ),
      'triggers', (
        SELECT jsonb_agg(jsonb_build_object(
          'name', t.tgname, 'definition', pg_get_triggerdef(t.oid,true), 'enabled', t.tgenabled
        ) ORDER BY t.tgname)
        FROM pg_trigger t
        WHERE NOT t.tgisinternal
          AND t.tgname IN ('giving_closed_period_guard','expenses_closed_period_guard','finance_period_closing_guard')
      ),
      'rls', (
        SELECT jsonb_build_object('enabled', c.relrowsecurity, 'forced', c.relforcerowsecurity)
        FROM pg_class c WHERE c.oid='app.finance_period_closings'::regclass
      ),
      'policies', (
        SELECT jsonb_agg(jsonb_build_object(
          'name', polname, 'cmd', polcmd,
          'roles', (SELECT jsonb_agg(r.rolname ORDER BY r.rolname)
                    FROM unnest(polroles) x(oid) JOIN pg_roles r ON r.oid=x.oid),
          'using', pg_get_expr(polqual,polrelid),
          'check', pg_get_expr(polwithcheck,polrelid)
        ) ORDER BY polname)
        FROM pg_policy WHERE polrelid='app.finance_period_closings'::regclass
      ),
      'grants', (
        SELECT jsonb_agg(jsonb_build_object(
          'grantee', grantee, 'privilege', privilege_type, 'grantable', is_grantable
        ) ORDER BY grantee,privilege_type)
        FROM information_schema.role_table_grants
        WHERE table_schema='app' AND table_name='finance_period_closings'
      )
    ) AS evidence
  `);

  const evidence = result.rows[0]?.evidence;
  if (!evidence) {
    throw new Error("0024 catalog attestation refused: catalog evidence is incomplete.");
  }
  const actualHash = createHash("sha256").update(JSON.stringify(evidence)).digest("hex");
  if (actualHash !== expected.catalogSha256) {
    throw new Error(
      "0024 catalog attestation refused: schema/security fingerprint differs. " +
      "Expected " + expected.catalogSha256 + ", received " + actualHash + "."
    );
  }
}
