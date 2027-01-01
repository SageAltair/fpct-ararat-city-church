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
  ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", sample([0x50, 0x4b, 0x03, 0x04])],
];

for (const [mime, bytes] of cases) {
  assert.equal(matchesFileSignature(mime, bytes), true, `expected valid signature for ${mime}`);
  assert.equal(matchesFileSignature(mime, sample([...Buffer.from("NOT A FILE")], 16)), false, `expected invalid signature for ${mime}`);
}

assert.equal(matchesFileSignature("text/plain", Buffer.from("Uongozi wa kanisa\nMisingi ya huduma.", "utf8")), true);
assert.equal(matchesFileSignature("text/plain", new Uint8Array([0xff, 0xfe, 0x61])), false, "text must be valid UTF-8");
assert.equal(matchesFileSignature("text/plain", new Uint8Array([0x61, 0x00, 0x62])), false, "text must not contain NUL bytes");
assert.equal(matchesFileSignature("application/x-executable", sample([0x7f, 0x45, 0x4c, 0x46])), false);
assert.equal(matchesFileSignature("image/png", new Uint8Array([0x89, 0x50])), false);

console.log(`PASS: ${cases.length} binary signatures plus UTF-8 text, mismatches and truncated files`);
