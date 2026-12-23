function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host === "::1" || host === "0.0.0.0") return true;
  if (host === "vercel.app" || host.endsWith(".vercel.app") || host.endsWith(".local") || host.endsWith(".internal")) return true;
  const octets = host.split(".");
  if (octets.length !== 4 || octets.some(part => !/^\d{1,3}$/.test(part) || Number(part) > 255)) return false;
  const [first, second] = octets.map(Number);
  return first === 0 || first === 10 || first === 127
    || (first === 169 && second === 254)
    || (first === 172 && second >= 16 && second <= 31)
    || (first === 192 && second === 168);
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
      if (isLocalHostname(url.hostname)) continue;
      return url.origin;
    } catch {
      // Ignore malformed candidates and continue to the next configured origin.
    }
  }

  throw new Error("Set FPCT_PUBLIC_APP_URL to a publicly reachable HTTPS custom domain. Localhost, private-network, and protected Vercel preview URLs are not valid in outbound email links.");
}

export function toPublicAppUrl(value: string, env: Record<string, string | undefined> = process.env): string {
  const publicOrigin = resolvePublicAppUrl(env);
  const url = new URL(value, publicOrigin);
  if (url.protocol !== "https:" || isLocalHostname(url.hostname)) {
    return new URL(url.pathname + url.search + url.hash, publicOrigin).toString();
  }
  return url.toString();
}
