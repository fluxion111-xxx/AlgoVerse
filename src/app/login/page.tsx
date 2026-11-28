import { redirect } from "next/navigation";
import { safeReturnPath } from "@/lib/auth/return-path";
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ returnTo?: string; error?: string }> }) {
  const params = await searchParams;
  redirect(`/?auth=login&returnTo=${encodeURIComponent(safeReturnPath(params.returnTo))}${params.error ? "&authError=1" : ""}`);
}
