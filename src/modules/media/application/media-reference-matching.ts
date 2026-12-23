type StorageBucket = "public" | "private" | "local";

type MediaReference = { file_url: string; is_public: boolean };

type StorageObjectIdentity = {
  bucket: StorageBucket;
  objectPath: string;
};

function decodePathSegment(segment: string): string | null {
  try {
    const decoded = decodeURIComponent(segment);
    if (!decoded || decoded === "." || decoded === ".." || decoded.includes("/") || decoded.includes("\\") || decoded.includes("\0")) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function referenceStorageIdentity(
  reference: MediaReference,
  backend: "supabase" | "local",
): StorageObjectIdentity | null {
  let pathname: string;
  try {
    pathname = new URL(reference.file_url, "http://fpct.local").pathname;
  } catch {
    return null;
  }

  const segments = pathname.split("/").filter(Boolean);
  let routeBucket: "public" | "private";
  let filename: string;

  if (segments.length === 4 && segments[0] === "api" && segments[1] === "media" && segments[2] === "files") {
    routeBucket = "private";
    filename = segments[3];
  } else if (segments.length === 5 && segments[0] === "api" && segments[1] === "public" && segments[2] === "media" && segments[3] === "files") {
    routeBucket = "public";
    filename = segments[4];
  } else {
    return null;
  }

  const decodedFilename = decodePathSegment(filename);
  if (!decodedFilename || !/^[a-zA-Z0-9._-]{1,180}$/.test(decodedFilename)) return null;
  if (backend === "supabase" && reference.is_public !== (routeBucket === "public")) return null;

  return {
    bucket: backend === "local" ? "local" : routeBucket,
    objectPath: `media/${decodedFilename}`,
  };
}

export function findQuarantinedMediaReference(
  references: MediaReference[],
  filename: string,
  isPublic: boolean,
  backend: "supabase" | "local",
): MediaReference | null {
  if (!/^[a-zA-Z0-9._-]{1,180}$/.test(filename)) return null;

  const target: StorageObjectIdentity = {
    bucket: backend === "local" ? "local" : isPublic ? "public" : "private",
    objectPath: `media/${filename}`,
  };

  return references.find((reference) => {
    const identity = referenceStorageIdentity(reference, backend);
    return identity?.bucket === target.bucket && identity.objectPath === target.objectPath;
  }) ?? null;
}
