import Link from "next/link";
import { AuthCard } from "@/app/login/AuthCard";
import { ResetForm } from "@/app/forgot-password/ResetForms";
import { findReset } from "@/lib/auth/reset";

export const metadata = { title: "Choose a new password", robots: { index: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const reset = await findReset(token);
  if (!reset || !token)
    return (
      <AuthCard title="This link doesn't work" description="Reset links work once, for a limited time. This one has expired or was already used.">
        <Link href="/forgot-password" className="text-sm text-quill hover:underline">
          Ask for a new link
        </Link>
      </AuthCard>
    );
  return (
    <AuthCard title="Choose a new password" description={`For ${reset.user.email}. You'll be logged out on your other devices.`}>
      <ResetForm token={token} email={reset.user.email} />
    </AuthCard>
  );
}
