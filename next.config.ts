import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Versioned prompt files and scenario definitions are read from disk at runtime.
  outputFileTracingIncludes: {
    "/**/*": ["./lib/ai/prompts/**/*", "./scenarios/**/*"],
  },
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
  typedRoutes: false,
};

export default nextConfig;
