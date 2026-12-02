import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const nextConfig = (phase: string): NextConfig => ({
  distDir: phase === PHASE_DEVELOPMENT_SERVER && process.env.ALGOVERSE_NEXT_DIST_DIR === "business"
    ? ".algoverse-dev/next-business" : ".next",
  devIndicators: false,
  async headers() {
    const isolated =
      "sandbox allow-scripts; default-src 'none'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data:; worker-src blob:; connect-src http://localhost:3000/professional/ http://127.0.0.1:3000/professional/ blob: data:; frame-ancestors 'self'; form-action 'none'; object-src 'none'; base-uri 'none'";
    const notebookAssets = "http://localhost:3000/professional/notebook-lab/ http://127.0.0.1:3000/professional/notebook-lab/";
    const notebookBridge = "http://localhost:3000/professional/bridge.js http://127.0.0.1:3000/professional/bridge.js";
    // JupyterLab compiles schema validators inside a frame with an opaque origin.
    const notebookPolicy = isolated
      .replace("sandbox allow-scripts;", "sandbox allow-scripts allow-downloads;")
      .replace(/\b(style|img|font|media)-src 'self'/g, `$1-src ${notebookAssets}`)
      .replace(/connect-src[^;]+/, `connect-src ${notebookAssets} blob: data:`)
      .replace("script-src 'self' 'unsafe-inline' blob:", `script-src ${notebookAssets} ${notebookBridge} 'unsafe-inline' 'unsafe-eval' blob:`);
    const headersFor = (policy: string) => [
      { key: "Content-Security-Policy", value: policy },
      { key: "Access-Control-Allow-Origin", value: "*" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "no-referrer" },
    ];
    return [
      { source: "/professional/:path*", headers: headersFor(isolated) },
      {
        source: "/professional/execution-lab/:path*",
        headers: headersFor(isolated.replace("'unsafe-inline' blob:", "'unsafe-inline' 'unsafe-eval' blob:")),
      },
      {
        source: "/professional/parser-lab/:path*",
        headers: headersFor(isolated.replace("'unsafe-inline' blob:", "'unsafe-inline' 'unsafe-eval' blob:")),
      },
      {
        source: "/professional/notebook-lab/:path*",
        headers: headersFor(notebookPolicy),
      },
      {
        source: "/professional/networks/:path*",
        headers: headersFor(isolated.replace("sandbox allow-scripts;", "sandbox allow-scripts allow-downloads;")),
      },
      // Learn Git Branching compiles UI templates inside an opaque frame.
      {
        source: "/professional/git/:path*",
        headers: headersFor(
          isolated.replace(
            "'unsafe-inline' blob:",
            "'unsafe-inline' 'unsafe-eval' blob:",
          ),
        ),
      },
      {
        source: "/professional/circuits/:path*",
        headers: headersFor(
          isolated.replace("sandbox allow-scripts;", "sandbox allow-scripts allow-downloads;")
            .replace(
              "'unsafe-inline' blob:",
              "'unsafe-inline' 'unsafe-eval' blob:",
            )
            .replace("worker-src blob:", "worker-src 'none'"),
        ),
      },
      { source: "/navigation/account", headers: [{ key: "Content-Security-Policy",
      value: "frame-ancestors 'self' http://localhost:3088" }] }];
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
