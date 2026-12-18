import type { NextRequest } from "next/server";
import { handleMcpJsonRpc, mcpTools } from "@/lib/server/mcpServer";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

export async function GET() {
  return Response.json(
    {
      name: "algoverse-mcp-hub",
      version: "1.0.0",
      protocol: "MCP JSON-RPC 2.0 (Streamable HTTP)",
      tools: mcpTools.map(({ name, description }) => ({ name, description })),
    },
    { headers },
  );
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } },
      { status: 400, headers },
    );
  }
  const response = await handleMcpJsonRpc(body);
  return Response.json(response, { headers });
}
