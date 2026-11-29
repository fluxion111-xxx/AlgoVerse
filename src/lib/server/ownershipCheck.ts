import "server-only";
import { createHash } from "node:crypto";
import { lstat, readFile, realpath } from "node:fs/promises";
import { resolve } from "node:path";

export const ownershipBatch = "rehearsal-20261129T051446Z-77fe2907";
export const ownershipManifestSha = "d5c2efe05f0dcc1ddbf62857b1910413b8fcaf31676538fc8190bd1c20dc5e03";
export type ApprovedGroup = { directory: string; id: string; files: number };
export type ReadOnlyPrincipal = { issuer: string; subject: string };
export type AccountProof = { status: "disabled" | "missing" | "invalid" } | { status: "valid"; principal: ReadOnlyPrincipal };
type CredentialResult = { status: "disabled" | "missing" | "invalid" | "unmatched" | "matched"; group?: { id: string; files: number } };
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + canonical((value as Record<string, unknown>)[key])).join(",") + "}";
  return JSON.stringify(value);
}
export class InvalidOwnershipCookie extends Error {}
export function existingCookie(headers: Headers, name: string): string | undefined {
  const values = (headers.get("cookie") ?? "").split(";").map(item => item.trim()).filter(item => item.slice(0, item.indexOf("=")) === name);
  if (values.length > 1) throw new InvalidOwnershipCookie("Ambiguous credential");
  if (!values.length) return undefined;
  const raw = values[0].slice(values[0].indexOf("=") + 1);
  if (raw.length > 1024) throw new InvalidOwnershipCookie("Oversized credential");
  try { return decodeURIComponent(raw); } catch { throw new InvalidOwnershipCookie("Malformed credential"); }
}
export function ownershipRequestOrigin(request: Request) {
  try {
    const url = new URL(request.url), host = request.headers.get("host") ?? url.host;
    const origin = new URL(`${url.protocol}//${host}`);
    // This tool belongs only to the original loopback 3000 site. Ignore forwarded headers.
    if (!["http:", "https:"].includes(origin.protocol) || !["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname) ||
      origin.port !== "3000" || origin.username || origin.password || host !== origin.host ||
      !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || url.port !== "3000") return null;
    return origin.origin;
  } catch { return null; }
}
export const ownershipHeaders = {
  "Cache-Control": "private, no-store, max-age=0", Pragma: "no-cache", Vary: "Cookie, Origin, Sec-Fetch-Site",
  "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY",
  "Cross-Origin-Resource-Policy": "same-origin",
};
export function ownershipGate(request: Request, api = true) {
  const origin = ownershipRequestOrigin(request);
  if (!origin || (request.headers.get("origin") && request.headers.get("origin") !== origin) ||
    (api && request.headers.get("sec-fetch-site") && request.headers.get("sec-fetch-site") !== "same-origin") ||
    (api && request.headers.get("x-algoverse-ownership-check") !== "read-only-v1")) return 403;
  if (new URL(request.url).search) return 400;
  if ((process.env.ALGOVERSE_BUSINESS_STORAGE ?? "file") !== "file") return 409;
  const source = resolve(process.env.ALGOVERSE_DATA_DIR ?? resolve(process.cwd(), ".algoverse-data"));
  if (source !== resolve(process.cwd(), ".algoverse-data")) return 409;
  return null;
}
export function groupsFromManifest(manifest: { files: { sourceOwner: string }[]; manifestSha256: string; backupVerified: boolean }): ApprovedGroup[] {
  if (!manifest.backupVerified || manifest.manifestSha256 !== ownershipManifestSha || !Array.isArray(manifest.files) ||
    manifest.files.length !== 835 || digest(canonical(manifest.files)) !== ownershipManifestSha) throw new Error("Unsealed ownership scope");
  const counts = new Map<string, number>();
  for (const file of manifest.files) {
    if (!/^[a-f0-9]{64}$/.test(file.sourceOwner)) throw new Error("Invalid ownership scope");
    counts.set(file.sourceOwner, (counts.get(file.sourceOwner) ?? 0) + 1);
  }
  if (counts.size !== 11) throw new Error("Invalid group count");
  return [...counts.keys()].sort().map((directory, i) => ({ directory, id: "G" + String(i + 1).padStart(2, "0"), files: counts.get(directory)! }));
}
export async function approvedOwnershipGroups() {
  // Read only the sealed metadata, never raw business files or excluded file contents.
  // No directory scanning, data export, subprocess, or database access here.
  const path = resolve(process.cwd(), "integration/business/.private/legacy-rehearsal", ownershipBatch, "manifest.json");
  const info = await lstat(path);
  if (!info.isFile() || info.isSymbolicLink() || info.size > 1_000_000 || await realpath(path) !== path) throw new Error("Ownership metadata unavailable");
  return groupsFromManifest(JSON.parse(await readFile(path, "utf8")));
}
export function checkExistingOwnership(headers: Headers, groups: ApprovedGroup[], account: AccountProof, production: boolean) {
  const secure = production ? existingCookie(headers, "__Host-algoverse_visitor") : undefined;
  // Match the original site's secure-cookie precedence, including an invalid secure value.
  const value = secure ?? existingCookie(headers, "algoverse_visitor");
  const pattern = secure === undefined ? /^[a-f0-9]{64}$/ : /^(?:v1\.)?[a-f0-9]{64}$/;
  function match(directory: string): CredentialResult {
    const group = groups.find(item => item.directory === directory);
    return group ? { status: "matched", group: { id: group.id, files: group.files } } : { status: "unmatched" };
  }
  const guest: CredentialResult = value === undefined ? { status: "missing" } : !pattern.test(value) ? { status: "invalid" } : match(digest(value));
  const accountResult: CredentialResult = account.status === "valid"
    ? match(digest("oidc.v1." + digest(JSON.stringify([account.principal.issuer, account.principal.subject]))))
    : { status: account.status };
  return {
    checkedAt: new Date().toISOString(), scope: { groups: 11, files: 835, batch: ownershipBatch }, guest, account: accountResult,
    activeIdentity: account.status === "valid" ? "account" : "guest", realPersonVerified: false, ownershipState: "unresolved",
    accountBinding: false, migrated: false, cookieChanges: false,
  };
}
