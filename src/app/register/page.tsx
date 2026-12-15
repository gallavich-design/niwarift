import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/currentUser";
import { safeNext } from "@/lib/auth/session";
import { AuthCard } from "@/app/login/AuthCard";
import { RegisterForm } from "@/app/login/LoginForm";

export const metadata = { title: "Create an account", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getCurrentUser()) redirect(safeNext(next));
  return (
    <AuthCard title="Create an account" description="Free. Your decks, trade lists and settings are saved to your account.">
      <RegisterForm next={next ?? ""} />
    </AuthCard>
  );
}
