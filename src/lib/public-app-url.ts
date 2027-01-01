function isLoopbackHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host === "::1") return true;
  const octets = host.split(".");
  return octets.length === 4
    && octets.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255)
    && Number(octets[0]) === 127;
}

function isPrivateNetworkHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost"
    || host.endsWith(".localhost")
    || host === "::1"
    || host === "0.0.0.0"
    || host.endsWith(".local")
    || host.endsWith(".internal")
  ) return true;
  const octets = host.split(".");
  if (octets.length !== 4 || octets.some(part => !/^\d{1,3}$/.test(part) || Number(part) > 255)) return false;
  const [first, second] = octets.map(Number);
  return first === 0 || first === 10 || first === 127
    || (first === 169 && second === 254)
    || (first === 172 && second >= 16 && second <= 31)
    || (first === 192 && second === 168);
}

function isVercelPreviewHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === "vercel.app" || host.endsWith(".vercel.app");
}

function previewEmailLinksEnabled(env: Record<string, string | undefined>): boolean {
  return (
    env.FPCT_ALLOW_VERCEL_PREVIEW_EMAIL_LINKS === "true"
    && Boolean(env.FPCT_VERCEL_PROTECTION_BYPASS?.trim())
  );
}

export function resolvePublicAppUrl(env: Record<string, string | undefined> = process.env): string {
  const candidates = [
    env.FPCT_PUBLIC_APP_URL,
    env.NEXT_PUBLIC_SITE_URL,
    env.NEXT_PUBLIC_APP_URL,
    env.BETTER_AUTH_URL,
  ];

  for (const candidate of candidates) {
    const value = candidate?.trim();
    if (!value) continue;
    try {
      const url = new URL(/^https?:\/\//i.test(value) ? value : "https://" + value);
      if (url.protocol !== "https:" || !url.hostname || url.username || url.password) continue;
      if (isPrivateNetworkHostname(url.hostname)) continue;
      if (isVercelPreviewHostname(url.hostname) && !previewEmailLinksEnabled(env)) continue;
      return url.origin;
    } catch {
      // Ignore malformed candidates and continue to the next configured origin.
    }
  }

  // Local password-reset and verification emails are useful during development,
  // but their links must never escape into production or point at a LAN host.
  // The loopback-only restriction also prevents a reset email from targeting
  // another machine on the local network.
  if (env.NODE_ENV === "development") {
    const localCandidate = env.BETTER_AUTH_URL?.trim();
    if (localCandidate) {
      try {
        const url = new URL(localCandidate);
        if (url.protocol === "http:" && isLoopbackHostname(url.hostname) && !url.username && !url.password) {
          return url.origin;
        }
      } catch {
        // Keep the fail-closed behavior when the local auth URL is malformed.
      }
    }
  }

  throw new Error("Set FPCT_PUBLIC_APP_URL to a publicly reachable HTTPS custom domain. Protected Vercel preview URLs require FPCT_ALLOW_VERCEL_PREVIEW_EMAIL_LINKS=true and FPCT_VERCEL_PROTECTION_BYPASS.");
}

export function toPublicAppUrl(value: string, env: Record<string, string | undefined> = process.env): string {
  const publicOrigin = resolvePublicAppUrl(env);
  const url = new URL(value, publicOrigin);
  if (url.protocol !== "https:" || isPrivateNetworkHostname(url.hostname)) {
    return new URL(url.pathname + url.search + url.hash, publicOrigin).toString();
  }
  if (isVercelPreviewHostname(url.hostname) && url.origin === publicOrigin) {
    const bypass = env.FPCT_VERCEL_PROTECTION_BYPASS?.trim();
    if (!previewEmailLinksEnabled(env) || !bypass) {
      throw new Error("Protected Vercel preview email links require an explicit deployment bypass.");
    }
    url.searchParams.set("x-vercel-protection-bypass", bypass);
    url.searchParams.set("x-vercel-set-bypass-cookie", "true");
  }
  return url.toString();
}
