import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

function developmentDirectory() {
  const instance = process.env.ALGOVERSE_NEXT_DIST_DIR;
  if (instance === "business") return ".algoverse-dev/next-business";
  if (instance && /^host-[1-9]\d{0,4}$/.test(instance)) return ".algoverse-dev/next-" + instance;
  return ".next";
}

const nextConfig = (phase: string): NextConfig => ({
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? developmentDirectory() : ".next-release",
  poweredByHeader: false,
  devIndicators: false,
  experimental: { cpus: 4, agentUpgrade: false },
  async headers() {
    const mediaCache = [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" }];
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      { source: "/explore-v41/:path*", headers: mediaCache },
      { source: "/knowledge/orbit-photography/:path*", headers: mediaCache },
      { source: "/phase-one/:path*", headers: mediaCache },
      { source: "/phase-two/:path*", headers: mediaCache },
      { source: "/lab/:path*", headers: mediaCache },
      { source: "/cinema-assets/:path*", headers: mediaCache },
    ];
  },
  async redirects() {
    return [
      { source: "/learning-path", destination: "/knowledge/study", permanent: false },
      { source: "/professional/programming/:path*", destination: "/experiments/room/programming", permanent: false },
      { source: "/professional/learning/:path*", destination: "/experiments/room/learning", permanent: false },
      { source: "/professional/compiler/:path*", destination: "/experiments/room/compiler", permanent: false },
      { source: "/professional/graphics/:path*", destination: "/experiments/room/graphics", permanent: false },
    ];
  },
  // Keep the 127.0.0.1 → localhost redirect absolute for the local sign-in origin.
  skipProxyUrlNormalize: true,
  outputFileTracingRoot: process.cwd(),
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
