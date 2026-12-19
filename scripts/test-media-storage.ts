import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  deleteMediaObject,
  deleteQuarantinedMedia,
  mediaStorageBackend,
  listQuarantinedMedia,
  moveMediaToQuarantine,
  readMediaFile,
  restoreMediaFromQuarantine,
  saveMediaFile,
} from "../src/modules/media/infrastructure/storage";

async function main() {
  const supabaseKeys = [
    "SUPABASE_URL",
    "SUPABASE_SECRET_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_PUBLIC_MEDIA_BUCKET",
    "SUPABASE_PRIVATE_MEDIA_BUCKET",
  ];
  const saved = new Map(supabaseKeys.map((key) => [key, process.env[key]]));
  for (const key of supabaseKeys) delete process.env[key];

  const filename = "expense-" + randomUUID() + ".jpg";
  const quarantineFilename = `${filename}.${randomUUID()}.pending`;
  const payload = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x01, 0x02]);

  try {
    assert.equal(mediaStorageBackend(), "local");
    await saveMediaFile(filename, payload, "image/jpeg");
    assert.deepEqual(await readMediaFile(filename), payload);

    assert.equal(await moveMediaToQuarantine(filename, quarantineFilename), true);
    const quarantined = await listQuarantinedMedia();
    const quarantinedItem = quarantined.find((item) => item.name === quarantineFilename);
    assert.ok(quarantinedItem && Number.isFinite(Date.parse(quarantinedItem.createdAt)));
    assert.ok(Date.now() - Date.parse(quarantinedItem!.createdAt) < 60_000, "quarantine age must start when the file is moved");
    await assert.rejects(() => readMediaFile(filename));
    await restoreMediaFromQuarantine(filename, quarantineFilename);
    assert.deepEqual(await readMediaFile(filename), payload);

    assert.equal(await moveMediaToQuarantine(filename, quarantineFilename), true);
    await deleteQuarantinedMedia(quarantineFilename);
    await assert.rejects(() => readMediaFile(filename));

    console.log("PASS: local media storage write/read/quarantine/restore/delete lifecycle");
  } finally {
    await deleteMediaObject(filename).catch(() => undefined);
    await deleteQuarantinedMedia(quarantineFilename).catch(() => undefined);
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
