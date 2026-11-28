import { NextResponse } from "next/server";

export function proxy() {
  // Entry selection is now a modal over the real page. API authorization is unchanged.
  return NextResponse.next();
}
export const config = { matcher: ["/", "/learning-path/:path*", "/experiments/:path*"] };
