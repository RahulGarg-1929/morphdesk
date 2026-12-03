import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next's dev server otherwise writes its own AGENTS.md, clobbering our handoff file.
  agentRules: false,
  experimental: { agentUpgrade: false },
  cacheComponents: true,
  partialPrefetching: true,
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
