import { existsSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";

const tokenFromEnv = process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN?.trim();
const tokenFile = "/run/bridge/token";
if (tokenFromEnv) {
  if (!/^[a-f0-9]{64}$/.test(tokenFromEnv)) throw new Error("LibreChat bridge token is invalid");
  process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN = tokenFromEnv;
} else if (existsSync(tokenFile)) {
  const bridgeToken = readFileSync(tokenFile, "utf8").trim();
  if (!/^[a-f0-9]{64}$/.test(bridgeToken)) throw new Error("LibreChat bridge token is invalid");
  process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN = bridgeToken;
} else if (process.env.ALGOVERSE_UNIFIED_LOCAL === "true") {
  // Standalone cloud container (e.g. Railway) without mounted local Docker Compose bridge secret.
  process.env.ALGOVERSE_UNIFIED_LOCAL = "false";
}

// Next sees Docker's bridge gateway as the peer for loopback-published host ports.
try {
  const route = readFileSync("/proc/net/route", "utf8").split("\n").map(row => row.trim().split(/\s+/)).find(parts => parts[1] === "00000000");
  if (route && /^[0-9a-f]{8}$/i.test(route[2])) process.env.ALGOVERSE_DOCKER_GATEWAY = [...Buffer.from(route[2], "hex")].reverse().join(".");
} catch {
  // Optional in restricted container runtimes.
}

const readerPasswordFile = "/run/reader/password";
if (!process.env.ALGOVERSE_RESOURCE_READ_URL && existsSync(readerPasswordFile)) {
  const password = readFileSync(readerPasswordFile, "utf8").trim();
  process.env.ALGOVERSE_RESOURCE_READ_URL = "postgresql://algoverse_resources_reader:" + encodeURIComponent(password) + "@resources:5432/algoverse_resources";
}

const port = process.env.PORT && /^[1-9]\d{0,4}$/.test(process.env.PORT) ? process.env.PORT : "3000";
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", port], { stdio: "inherit" });
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => child.kill(sig));
child.on("exit", code => process.exit(code ?? 0));
