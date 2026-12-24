import type { NextConfig } from "next";

export function securityHeadersForEnvironment(vercelEnv = process.env.VERCEL_ENV) {
  const headers = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  ];

  // Only emit HSTS on the Vercel production deployment. Preview and local HTTP
  // environments must not teach browsers to force HTTPS for a test hostname.
  if (vercelEnv === "production") {
    headers.push({ key: "Strict-Transport-Security", value: "max-age=31536000" });
  }

  return headers;
}

const nextConfig: NextConfig = {
  // The church system requires a Node.js server for authentication and private data.
  // Static export is intentionally disabled for local full-system development.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "",
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeadersForEnvironment(),
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
