import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const nextConfig = (phase: string): NextConfig => ({
  distDir: phase === PHASE_DEVELOPMENT_SERVER && process.env.ALGOVERSE_NEXT_DIST_DIR === "business"
    ? ".algoverse-dev/next-business" : ".next",
  devIndicators: false,
  async headers() {
    return [{ source: "/navigation/account", headers: [{ key: "Content-Security-Policy",
      value: "frame-ancestors 'self' http://localhost:3088" }] }];
  },
  async redirects() {
    return [{ source: "/learning-path", destination: "/knowledge/study", permanent: false }];
  },
  // Keep the 127.0.0.1 → localhost redirect absolute for the local sign-in origin.
  skipProxyUrlNormalize: process.env.ALGOVERSE_UNIFIED_LOCAL === "true",
  agentRules: false,
  serverExternalPackages: ["digitaljs", "3vl", "isomorphic-git", "memfs"],
  outputFileTracingExcludes: {
    "/**": ["./.algoverse-data/**/*", "./.algoverse-study/**/*", "./.env*", "./integration/business/.private/**/*"],
  },
  outputFileTracingIncludes: {
    "/lab-assets/postgres/**": ["./node_modules/@electric-sql/pglite/dist/*.{js,wasm,data}"],
    "/api/resources/pdf-assets": ["./node_modules/pdfjs-dist/build/pdf.min.mjs", "./node_modules/pdfjs-dist/build/pdf.worker.min.mjs"],
    "/cinema-assets/**": [
      "./src/app/cinema-assets/palette.css",
      "./prototype-v2/dist/assets/{icons.svg,LICENSE-Lucide.txt}", "./prototype-v2/dist/scene-navigation.css", "./prototype-v2/dist/cinema/*.{css,js}",
      "./prototype-v2/dist/cinema/media/{frontier,developer,processor,collaboration}.webp",
      "./prototype-v2/dist/cinema/vendor/*", "./prototype-v2/dist/visual-assets/{cs-study.webp,merge-runs.svg,robotics.webp}",
      "./prototype-v2/dist/vendor/motion-gallery/{motion.js,LICENSE.md}",
    ],
  },
});

export default nextConfig;
