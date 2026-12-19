import dotenv from "dotenv";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  deleteMediaObject,
  mediaStorageBackend,
  moveMediaToQuarantine,
  moveMediaVisibility,
  readMediaFile,
  restoreMediaFromQuarantine,
  saveMediaFile,
} from "../src/modules/media/infrastructure/storage";

dotenv.config({ path: process.env.FPCT_ENV_FILE ?? ".env.local", override: true });

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADUlEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC",
  "base64",
);

async function main() {
  assert.ok(process.env.SUPABASE_URL, "SUPABASE_URL must be set");
  assert.ok(
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY,
    "Set SUPABASE_SECRET_KEY in the selected environment file (server-side only)",
  );
  assert.equal(mediaStorageBackend(), "supabase", "The integration test must use Supabase, not local fallback");

  const publicFile = `${randomUUID()}.png`;
  const privateFile = `${randomUUID()}.png`;
  const quarantineFile = `${publicFile}.${randomUUID()}.pending`;

  try {
    await saveMediaFile(publicFile, png, "image/png", true);
    assert.deepEqual(await readMediaFile(publicFile, true), png);
    console.log("PASS: uploaded and downloaded object from fpct-public-media");

    assert.equal(await moveMediaToQuarantine(publicFile, quarantineFile, true), true);
    await assert.rejects(() => readMediaFile(publicFile, true));
    await restoreMediaFromQuarantine(publicFile, quarantineFile, true);
    assert.deepEqual(await readMediaFile(publicFile, true), png);
    console.log("PASS: quarantine and restore lifecycle");

    await moveMediaVisibility(publicFile, true, false);
    assert.deepEqual(await readMediaFile(publicFile, false), png);
    await assert.rejects(() => readMediaFile(publicFile, true));
    await moveMediaVisibility(publicFile, false, true);
    assert.deepEqual(await readMediaFile(publicFile, true), png);
    console.log("PASS: public/private bucket migration");

    await saveMediaFile(privateFile, png, "image/png", false);
    assert.deepEqual(await readMediaFile(privateFile, false), png);
    console.log("PASS: uploaded and downloaded object from fpct-private-documents");

    await deleteMediaObject(privateFile, false);
    await assert.rejects(() => readMediaFile(privateFile, false));
    await deleteMediaObject(publicFile, true);
    await assert.rejects(() => readMediaFile(publicFile, true));
    console.log("PASS: permanent deletion confirmed by subsequent 404 reads");
  } finally {
    await deleteMediaObject(publicFile, true).catch(() => undefined);
    await deleteMediaObject(publicFile, false).catch(() => undefined);
    await deleteMediaObject(privateFile, false).catch(() => undefined);
    await deleteMediaObject(privateFile, true).catch(() => undefined);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
