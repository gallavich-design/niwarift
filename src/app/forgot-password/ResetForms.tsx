"use client";

import Link from "next/link";
import { useActionState } from "react";
import { TextField } from "@/components/ui/fields";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/ui";
import { requestPasswordReset, resetPassword } from "./actions";

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, { ok: false, message: null });
  if (state.ok)
    return (
      <div className="space-y-4">
        <p role="status" className="text-sm text-ink-2" data-testid="forgot-sent">
          {state.message}
        </p>
        <Link href="/login" className="block text-center text-sm text-quill hover:underline">
          Back to log in
        </Link>
      </div>
    );
  return (
    <form action={action} className="space-y-4" data-testid="forgot-form">
      <TextField label="Email" name="email" type="email" autoComplete="email" autoFocus required defaultValue={state.email} error={state.message ?? undefined} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
      <p className="text-center text-sm text-ink-3">
        Remembered it?{" "}
        <Link href="/login" className="text-quill hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}

export function ResetForm({ token, email }: { token: string; email: string | null }) {
  const [state, action, pending] = useActionState(resetPassword, { ok: false, message: null });
  return (
    <form action={action} className="space-y-4" data-testid="reset-form">
      <input type="hidden" name="token" value={token} />
      {email && <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />}
      <TextField label="New password" name="password" type="password" autoComplete="new-password" autoFocus required minLength={8} hint="At least 8 characters." />
      <TextField label="Confirm new password" name="confirm" type="password" autoComplete="new-password" required />
      {state.message && <p className={cn("text-sm", state.ok ? "text-gain" : "text-loss")}>{state.message}</p>}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Saving…" : "Save new password and log in"}
      </Button>
    </form>
  );
}
