import { redirect } from "next/navigation";
import { safeReturnPath } from "@/lib/auth/return-path";
export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  redirect(`/?auth=register&returnTo=${encodeURIComponent(safeReturnPath((await searchParams).returnTo))}`);
}
