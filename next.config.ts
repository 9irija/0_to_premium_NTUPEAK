import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A separate build folder lets a test server run next to your own `npm run dev` without corrupting it.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Versioned prompt files and scenario definitions are read from disk at runtime.
  outputFileTracingIncludes: {
    "/**/*": ["./lib/ai/prompts/**/*", "./scenarios/**/*"],
  },
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
  typedRoutes: false,
};

export default nextConfig;
