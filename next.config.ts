import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The church system requires a Node.js server for authentication and private data.
  // Static export is intentionally disabled for local full-system development.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "",
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  images: {
    unoptimized: true,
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
