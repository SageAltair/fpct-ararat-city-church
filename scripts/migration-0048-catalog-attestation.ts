import { createHash } from "node:crypto";
import type { PoolClient } from "pg";

export const SERMON_0048_MANIFEST_HASH =
  "59034a84389fdb83230aed32676daa34152c58e5110052779083a7ce217db2ad";

const expected = {
  version: 1,
  migration: "0048_sermon_featured_image.sql",
  ledgerChecksum: "0aa76c5b3c84dc7d8fff292479f3b78f1faf605603e7f989d18eb69463f2dbe8",
  canonicalChecksum: "589f4fd0f144b81f7a348933081eccf379a96a0407840618b62c16a91cb4731c",
  catalogSha256: "48eb0ebf7139ab54829bfa1992b8683d642963baa73da84df6a1f2b59bc655e7",
} as const;

export function isSermon0048ApprovalValid(value: string | undefined): boolean {
  const calculatedManifestHash = createHash("sha256").update(JSON.stringify(expected)).digest("hex");
  return calculatedManifestHash === SERMON_0048_MANIFEST_HASH &&
    value?.trim() === SERMON_0048_MANIFEST_HASH;
}

/**
 * Read-only attestation of the featured-image schema effect. This does not
 * claim to recover or prove the historical SQL source.
 */
export async function verifySermon0048CatalogAttestation(
  client: PoolClient,
  currentCanonicalChecksum: string,
  recordedChecksum: string,
): Promise<void> {
  if (currentCanonicalChecksum !== expected.canonicalChecksum) {
    throw new Error("0048 catalog attestation refused: checked-in migration SQL changed.");
  }
  if (recordedChecksum !== expected.ledgerChecksum) {
    throw new Error("0048 catalog attestation refused: recorded ledger checksum changed.");
  }

  const column = await client.query<{
    data_type: string;
    is_nullable: string;
    column_default: string | null;
  }>(`
    SELECT data_type, is_nullable, column_default
    FROM information_schema.columns
    WHERE table_schema='app'
      AND table_name='sermons'
      AND column_name='featured_image_url'
  `);

  const constraint = await client.query<{
    conname: string;
    definition: string;
    convalidated: boolean;
  }>(`
    SELECT conname, pg_get_constraintdef(oid) AS definition, convalidated
    FROM pg_constraint
    WHERE conrelid='app.sermons'::regclass
      AND conname='sermons_featured_image_url_https_or_local_check'
  `);

  if (column.rowCount !== 1 || constraint.rowCount !== 1) {
    throw new Error("0048 catalog attestation refused: required column or constraint is missing.");
  }

  const evidence = {
    column: column.rows[0],
    constraint: constraint.rows[0],
  };
  const actualHash = createHash("sha256").update(JSON.stringify(evidence)).digest("hex");
  if (actualHash !== expected.catalogSha256) {
    throw new Error(
      "0048 catalog attestation refused: schema fingerprint differs. " +
      "Expected " + expected.catalogSha256 + ", received " + actualHash + "."
    );
  }
}
