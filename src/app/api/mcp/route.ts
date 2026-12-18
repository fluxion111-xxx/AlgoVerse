import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { hasWorkbenchVisitor } from "@/lib/server/experimentRecords";
import { runWithMcpContext } from "@/lib/server/mcpContext";
import { handleMcpJsonRpc, mcpTools } from "@/lib/server/mcpServer";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

const BRIDGE_TOKEN_RE = /^[a-f0-9]{64}$/;
const SAFE_USER_ID_RE = /^[a-zA-Z0-9._-]{4,128}$/;

function verifyBridgeToken(presented: string | null): boolean {
  const configured = process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN?.trim() ?? "";
  if (!presented || !configured) return false;
  if (!BRIDGE_TOKEN_RE.test(presented) || !BRIDGE_TOKEN_RE.test(configured)) return false;
  try {
    return timingSafeEqual(Buffer.from(configured, "utf8"), Buffer.from(presented, "utf8"));
  } catch {
    return false;
  }
}

function parseTrustedUserId(raw: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes("{{") || trimmed.includes("}}")) return undefined;
  return SAFE_USER_ID_RE.test(trimmed) ? trimmed : undefined;
}

function isSameOriginBrowserRequest(request: NextRequest): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite === "same-origin") return true;
  const origin = request.headers.get("origin");
  if (origin && origin === request.nextUrl.origin) return true;
  return false;
}

async function authorizeMcpRequest(request: NextRequest): Promise<
  | { ok: true; isBridgeCaller: boolean; trustedUserId?: string }
  | { ok: false }
> {
  const configuredToken = process.env.ALGOVERSE_ARLO_BRIDGE_TOKEN?.trim() ?? "";
  if (process.env.NODE_ENV === "production" && !BRIDGE_TOKEN_RE.test(configuredToken)) {
    return { ok: false };
  }
  if (verifyBridgeToken(request.headers.get("x-algoverse-bridge-token"))) {
    return {
      ok: true,
      isBridgeCaller: true,
      trustedUserId: parseTrustedUserId(request.headers.get("x-algoverse-user-id")),
    };
  }
  if (isSameOriginBrowserRequest(request) && (await hasWorkbenchVisitor())) {
    // Same-origin browser sessions are strictly scoped to their own cookie identity.
    return { ok: true, isBridgeCaller: false, trustedUserId: undefined };
  }
  return { ok: false };
}

export async function GET(request: NextRequest) {
  const auth = await authorizeMcpRequest(request);
  if (!auth.ok) {
    return Response.json(
      { error: "Unauthorized MCP request" },
      { status: 401, headers },
    );
  }
  const accept = request.headers.get("accept") ?? "";
  if (accept.includes("text/event-stream")) {
    return new Response(null, { status: 405, headers: { ...headers, Allow: "POST, DELETE" } });
  }
  return Response.json(
    {
      name: "algoverse-mcp-hub",
      version: "1.1.0",
      protocol: "MCP JSON-RPC 2.0 (Streamable HTTP)",
      tools: mcpTools.map(({ name, description }) => ({ name, description })),
    },
    { headers },
  );
}

export async function POST(request: NextRequest) {
  const auth = await authorizeMcpRequest(request);
  if (!auth.ok) {
    return Response.json(
      { jsonrpc: "2.0", id: null, error: { code: -32001, message: "Unauthorized MCP request" } },
      { status: 401, headers },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } },
      { status: 400, headers },
    );
  }

  const isNotification =
    body &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    typeof (body as { method?: unknown }).method === "string" &&
    ((body as { method: string }).method.startsWith("notifications/") || !("id" in body));

  if (isNotification) {
    return new Response(null, { status: 202, headers });
  }

  const response = await runWithMcpContext(
    { isBridgeCaller: auth.isBridgeCaller, trustedUserId: auth.trustedUserId },
    () => handleMcpJsonRpc(body),
  );
  return Response.json(response, { headers });
}

export async function DELETE(request: NextRequest) {
  const auth = await authorizeMcpRequest(request);
  if (!auth.ok) {
    return new Response(null, { status: 401, headers });
  }
  return new Response(null, { status: 204, headers });
}
