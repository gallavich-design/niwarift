import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/currentUser";
import { safeNext } from "@/lib/auth/session";
import { AuthCard } from "./AuthCard";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Log in", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect(safeNext(next));
  return (
    <AuthCard title="Log in" description="Log in to save decks, keep trade lists and set your currency.">
      <LoginForm next={next ?? ""} />
    </AuthCard>
  );
}
