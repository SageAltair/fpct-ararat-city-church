import assert from "node:assert/strict";
import { matchesFileSignature } from "../src/lib/security/file-signature";

const sample = (header: number[], length = Math.max(header.length, 16)) => {
  const bytes = new Uint8Array(length);
  bytes.set(header);
  return bytes;
};

const cases: Array<[string, Uint8Array]> = [
  ["image/jpeg", sample([0xff, 0xd8, 0xff])],
  ["image/png", sample([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
  ["image/webp", sample([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBP")])],
  ["image/gif", sample([...Buffer.from("GIF89a")])],
  ["audio/mpeg", sample([...Buffer.from("ID3")])],
  ["audio/wav", sample([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WAVE")])],
  ["audio/ogg", sample([...Buffer.from("OggS")])],
  ["video/mp4", sample([0, 0, 0, 0, ...Buffer.from("ftyp")])],
  ["video/webm", sample([0x1a, 0x45, 0xdf, 0xa3])],
  ["application/pdf", sample([...Buffer.from("%PDF-")])],
];

for (const [mime, bytes] of cases) {
  assert.equal(matchesFileSignature(mime, bytes), true, `expected valid signature for ${mime}`);
  assert.equal(matchesFileSignature(mime, sample([...Buffer.from("NOT A FILE")], 16)), false, `expected invalid signature for ${mime}`);
}

assert.equal(matchesFileSignature("application/x-executable", sample([0x7f, 0x45, 0x4c, 0x46])), false);
assert.equal(matchesFileSignature("image/png", new Uint8Array([0x89, 0x50])), false);

console.log(`PASS: ${cases.length} accepted file signatures, mismatches and truncated files`);
