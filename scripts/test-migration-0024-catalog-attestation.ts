import assert from "node:assert/strict";
import type { PoolClient } from "pg";
import {
  FINANCE_0024_MANIFEST_HASH,
  isFinance0024ApprovalValid,
  verifyFinance0024CatalogAttestation,
} from "./migration-0024-catalog-attestation";

async function main() {
  assert.equal(isFinance0024ApprovalValid(undefined), false);
  assert.equal(isFinance0024ApprovalValid(""), false);
  assert.equal(isFinance0024ApprovalValid("wrong"), false);
  assert.equal(isFinance0024ApprovalValid(" " + FINANCE_0024_MANIFEST_HASH + " "), true);

  let queryCalls = 0;
  const changedCatalogClient = {
    query: async () => {
      queryCalls += 1;
      return { rows: [{ evidence: { altered: true } }] };
    },
  } as unknown as PoolClient;

  await assert.rejects(
    verifyFinance0024CatalogAttestation(
      changedCatalogClient,
      "changed-sql-checksum",
      "b150078e2789e620e8699fb78c596fefee41493877fd7ee4abf7eb98f576d1cd",
    ),
    /checked-in migration SQL changed/,
  );
  assert.equal(queryCalls, 0, "SQL mismatch must fail before catalog access");

  await assert.rejects(
    verifyFinance0024CatalogAttestation(
      changedCatalogClient,
      "d5f877cac8f1dcb548c794601b48f075f60dd8dd733fa818dd50e5b853e9fd46",
      "wrong-ledger-checksum",
    ),
    /recorded ledger checksum changed/,
  );
  assert.equal(queryCalls, 0, "ledger mismatch must fail before catalog access");

  await assert.rejects(
    verifyFinance0024CatalogAttestation(
      changedCatalogClient,
      "d5f877cac8f1dcb548c794601b48f075f60dd8dd733fa818dd50e5b853e9fd46",
      "b150078e2789e620e8699fb78c596fefee41493877fd7ee4abf7eb98f576d1cd",
    ),
    /schema\/security fingerprint differs/,
  );
  assert.equal(queryCalls, 1, "catalog drift must be detected by the fingerprint");

  console.log("Migration 0024 catalog attestation tests: PASS (approval pin, SQL/ledger pinning, and catalog drift rejection)");
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
