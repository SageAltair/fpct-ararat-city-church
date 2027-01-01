const signatures: Record<string, (bytes: Uint8Array) => boolean> = {
  "image/jpeg": (bytes) =>
    bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  "image/png": (bytes) =>
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a,
  "image/webp": (bytes) =>
    bytes.length >= 12 &&
    ascii(bytes, 0, 4) === "RIFF" &&
    ascii(bytes, 8, 4) === "WEBP",
  "image/gif": (bytes) => {
    const header = ascii(bytes, 0, 6);
    return header === "GIF87a" || header === "GIF89a";
  },
  "audio/mpeg": (bytes) =>
    bytes.length >= 3 &&
    (ascii(bytes, 0, 3) === "ID3" ||
      (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)),
  "audio/wav": (bytes) =>
    bytes.length >= 12 &&
    ascii(bytes, 0, 4) === "RIFF" &&
    ascii(bytes, 8, 4) === "WAVE",
  "audio/ogg": (bytes) => bytes.length >= 4 && ascii(bytes, 0, 4) === "OggS",
  "video/mp4": (bytes) => bytes.length >= 8 && ascii(bytes, 4, 4) === "ftyp",
  "video/webm": (bytes) =>
    bytes.length >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3,
  "application/pdf": (bytes) =>
    bytes.length >= 5 && ascii(bytes, 0, 5) === "%PDF-",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": (bytes) =>
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04,
  "text/plain": (bytes) => {
    if (!bytes.length || bytes.includes(0)) return false;
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      return true;
    } catch {
      return false;
    }
  },
};

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.slice(start, start + length));
}

export function matchesFileSignature(mimeType: string, bytes: Uint8Array): boolean {
  return signatures[mimeType]?.(bytes) ?? false;
}
