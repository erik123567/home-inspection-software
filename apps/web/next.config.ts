import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Shared workspace packages ship TypeScript source.
  transpilePackages: ["@his/shared", "@his/db"],
  // Logo uploads go through a server action (logos are capped at 2 MB).
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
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
