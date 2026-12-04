import { registerHooks } from "node:module";
import { randomBytes } from "node:crypto";

// Use the real room handler in browser tests with a local session fixture.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") return { shortCircuit: true, url: "data:text/javascript,export {}" };
    if (specifier === "next/headers") return { shortCircuit: true,
      url: "data:text/javascript,export const cookies=()=>new Map([['refreshToken',{value:'live-room-browser-test'}]]); export const headers=()=>new Headers()" };
    if (specifier.startsWith("@/")) return next(new URL("../src/" + specifier.slice(2) + ".ts", import.meta.url).href, context);
    if (specifier.startsWith(".") && !/\.\w+$/.test(specifier) && context.parentURL?.includes("/src/")) {
      return next(new URL(specifier + ".ts", context.parentURL).href, context);
    }
    return next(specifier, context);
  },
});
process.env.ALGOVERSE_UNIFIED_LOCAL = "true";
process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN = randomBytes(32).toString("hex");
process.env.NODE_ENV = "development";
export const { POST } = await import("../src/app/api/experiments/assistant/route.ts");
