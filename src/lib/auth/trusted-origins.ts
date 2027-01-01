export function resolveTrustedAuthOrigins(env: Record<string, string | undefined> = process.env): string[] {
  const origins = new Set([
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    ...(env.BETTER_AUTH_TRUSTED_ORIGINS?.split(",").map((origin) => origin.trim()).filter(Boolean) ?? []),
  ]);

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
