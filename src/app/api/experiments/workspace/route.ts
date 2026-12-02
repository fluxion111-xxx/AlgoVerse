import { NextResponse } from "next/server";
import { getRoomWorkspace } from "@/app/experiments/room/[space]/workspace";

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const href = new URL(request.url).searchParams.get("href");
  if (!href || !href.startsWith("/experiments/room/") || href.length > 900) return new Response(null, { status: 400 });
  const target = new URL(href, origin);
  const match = /^\/experiments\/room\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?\/?$/.exec(target.pathname);
  if (target.origin !== origin || !match) return new Response(null, { status: 404 });
  const search = Object.fromEntries(target.searchParams);
  const workspace = await getRoomWorkspace({ space: match[1], task: match[2], query: search });
  if (!workspace) return new Response(null, { status: 404 });
  return NextResponse.json(workspace.descriptor, { headers: { "Cache-Control": "private, no-store" } });
}
