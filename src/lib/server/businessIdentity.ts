import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { identityEnabled } from "@/lib/auth/config";
import { currentIdentity } from "@/lib/auth/server";
import { businessDatabase } from "./businessDatabase";
import { getMcpTrustedUserId } from "./mcpContext";

export const businessGuestCookie = () => process.env.NODE_ENV === "production" ? "__Host-algoverse_business_visitor" : "algoverse_business_visitor";
export async function businessUser() {
  if (!identityEnabled()) return null;
  const identity = await currentIdentity();
  return identity ? { userId: identity.user.id, ...identity.principal } : null;
}
export async function businessOwner(create = false): Promise<string | null> {
  const trustedMcpUserId = getMcpTrustedUserId();
  if (trustedMcpUserId && /^[a-zA-Z0-9._-]{4,128}$/.test(trustedMcpUserId)) {
    return (await businessDatabase()).user({
      userId: trustedMcpUserId,
      issuer: "librechat-bridge",
      subject: trustedMcpUserId,
    });
  }
  const actor = await businessUser();
  if (actor) return (await businessDatabase()).user(actor);
  const jar = await cookies();
  const secret = jar.get(businessGuestCookie())?.value;
  if (secret) {
    const existing = await (await businessDatabase()).guest(secret);
    if (existing) return existing;
  }
  if (!create) return null;
  const fresh = randomBytes(32).toString("hex");
  const owner = await (await businessDatabase()).guest(fresh, true);
  if (!owner) throw new Error("Cannot create business guest");
  jar.set(businessGuestCookie(), fresh, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 30 * 86400 });
  return owner;
}
