import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.ALGOVERSE_NEXT_DIST_DIR === "business" ? ".algoverse-dev/next-business" : ".next",
  devIndicators: false,
  agentRules: false,
  outputFileTracingExcludes: {
    "/**": ["./.algoverse-data/**/*", "./.algoverse-study/**/*", "./.env*", "./integration/business/.private/**/*"],
  },
};

export default nextConfig;
