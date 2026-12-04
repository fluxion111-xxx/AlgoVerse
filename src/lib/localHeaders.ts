export function localHeaders(sitePort = "3000", chatPort = "3088") {
    const isolated =
      `sandbox allow-scripts; default-src 'none'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data:; worker-src blob:; connect-src http://localhost:${sitePort}/professional/ http://127.0.0.1:${sitePort}/professional/ blob: data:; frame-ancestors 'self'; form-action 'none'; object-src 'none'; base-uri 'none'`;
    const notebookAssets = `http://localhost:${sitePort}/professional/notebook-lab/ http://127.0.0.1:${sitePort}/professional/notebook-lab/`;
    const notebookBridge = `http://localhost:${sitePort}/professional/bridge.js http://127.0.0.1:${sitePort}/professional/bridge.js`;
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
      value: `frame-ancestors 'self' http://localhost:${chatPort}` }] }];
  }
