import { redirect } from "next/navigation";
import { safeReturnPath } from "@/lib/auth/return-path";

// Retain the existing OIDC logout callback and old bookmarks without an entry page.
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  const target = safeReturnPath((await searchParams).returnTo);
  redirect(target === "/" ? "/" : `/?auth=login&returnTo=${encodeURIComponent(target)}`);
}
