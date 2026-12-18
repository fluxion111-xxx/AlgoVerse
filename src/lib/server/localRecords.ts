import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { currentLocalUser, localArloRequest, localGuestCookie } from "@/lib/auth/local";
import { getMcpTrustedUserId } from "./mcpContext";

export async function localRecordOwner(create = false) {
  const trustedMcpUserId = getMcpTrustedUserId();
  if (trustedMcpUserId && /^[a-f0-9]{24}$/.test(trustedMcpUserId)) {
    return "user." + trustedMcpUserId;
  }
  const user = await currentLocalUser();
  if (user) return "user." + user.id;
  const jar = await cookies();
  let secret = jar.get(localGuestCookie)?.value;
  if (!secret || !/^[a-f0-9]{64}$/.test(secret)) {
    if (!create) return null;
    secret = randomBytes(32).toString("hex");
    jar.set(localGuestCookie, secret, { httpOnly: true, sameSite: "strict", path: "/", maxAge: 30 * 86400 });
  }
  return "guest." + createHash("sha256").update(secret).digest("hex");
}

export const localRecordPath = (owner: string, namespace: string, key: string) => `mongo:${owner}:${namespace}:${key}`;

export function localRecordAddress(path: string) {
  const [mode, owner, namespace, key, extra] = path.split(":");
  if (mode !== "mongo" || !owner || !namespace || !key || extra !== undefined) throw new Error("Invalid MongoDB record reference");
  return { owner, namespace, key };
}

async function call(action: string, owner: string, namespace: string, key?: string, value?: object) {
  const response = await localArloRequest({ action, owner, namespace, key, payload: value && JSON.stringify(value) });
  if (response.status === 404 && action === "mtime") throw Object.assign(new Error("Missing record"), { code: "ENOENT" });
  if (!response.ok) throw new Error("MongoDB records unavailable");
  return response.status === 204 ? null : await response.json();
}

export const localRecords = {
  async read<T>(owner: string, namespace: string, key: string): Promise<T | null> {
    const raw = await call("read", owner, namespace, key);
    return raw === null ? null : JSON.parse(raw) as T;
  },
  async once<T>(owner: string, namespace: string, key: string, value: T) {
    return { value: JSON.parse(await call("once", owner, namespace, key, value as object)) as T };
  },
  async mtime(owner: string, namespace: string, key: string) {
    return new Date(await call("mtime", owner, namespace, key));
  },
  list: (owner: string, namespace: string): Promise<string[]> => call("list", owner, namespace),
  remove: (owner: string, namespace: string, key: string) => call("remove", owner, namespace, key),
  replace: (owner: string, namespace: string, key: string, value: object) => call("replace", owner, namespace, key, value),
};
