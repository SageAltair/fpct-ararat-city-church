function isLoopback(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1" || host === "::1";
}

function isPrivateNetwork(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "0.0.0.0" || host.endsWith(".local") || host.endsWith(".internal")) return true;
  const octets = host.split(".");
  if (octets.length !== 4 || octets.some((part) => !/^\d{1,3}$/.test(part) || Number(part) > 255)) return false;
  const [first, second] = octets.map(Number);
  return first === 0 || first === 10 || first === 127
    || (first === 169 && second === 254)
    || (first === 172 && second >= 16 && second <= 31)
    || (first === 192 && second === 168);
}

function addConfiguredOrigin(origins: Set<string>, candidate: string | undefined): void {
  const value = candidate?.trim();
  if (!value) return;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : "https://" + value);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return;
    if (url.protocol === "https:" && !isPrivateNetwork(url.hostname) && !isLoopback(url.hostname)) {
      origins.add(url.origin);
      return;
    }
    if (url.protocol === "http:" && isLoopback(url.hostname)) origins.add(url.origin);
  } catch {
    // Ignore malformed configured origins.
  }
}

export function resolveTrustedAuthOrigins(env: Record<string, string | undefined> = process.env): string[] {
  const origins = new Set<string>([
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ]);

  // Explicit app URLs are authoritative and must remain trusted even when a
  // stable staging alias differs from the deployment's generated branch URL.
  for (const candidate of [
    env.BETTER_AUTH_URL,
    env.FPCT_PUBLIC_APP_URL,
    env.NEXT_PUBLIC_SITE_URL,
    env.NEXT_PUBLIC_APP_URL,
    ...(env.BETTER_AUTH_TRUSTED_ORIGINS?.split(",") ?? []),
  ]) {
    addConfiguredOrigin(origins, candidate);
  }

  // Vercel assigns a unique hostname to each deployment as well as a stable
  // branch hostname. Both must be trusted for preview sign-in and reset POSTs.
  // Never widen production's trusted-origin list using deployment metadata.
  if (env.VERCEL_ENV === "preview") {
    for (const candidate of [env.VERCEL_URL, env.VERCEL_BRANCH_URL]) {
      const value = candidate?.trim();
      if (!value) continue;
      try {
        const url = new URL(/^https?:\/\//i.test(value) ? value : "https://" + value);
        if (
          url.protocol === "https:"
          && (url.hostname === "vercel.app" || url.hostname.endsWith(".vercel.app"))
          && !url.username
          && !url.password
          && url.pathname === "/"
          && !url.search
          && !url.hash
        ) {
          origins.add(url.origin);
        }
      } catch {
        // Ignore malformed deployment metadata.
      }
    }
  }

  return [...origins];
}
