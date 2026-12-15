import { AuthCard } from "@/app/login/AuthCard";
import { ForgotForm } from "./ResetForms";

export const metadata = { title: "Forgot password", robots: { index: false } };
export const dynamic = "force-dynamic";

export default function ForgotPasswordPage() {
  return (
    <AuthCard title="Forgot your password?" description="Enter your account's email and we'll send you a link to choose a new password.">
      <ForgotForm />
    </AuthCard>
  );
}
