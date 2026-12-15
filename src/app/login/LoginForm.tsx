"use client";

import Link from "next/link";
import { useActionState } from "react";
import { TextField } from "@/components/ui/fields";
import { Button } from "@/components/ui/Button";
import { register, signIn } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signIn, { error: null });
  return (
    <form action={action} className="space-y-4" data-testid="login-form">
      <input type="hidden" name="next" value={next} />
      <TextField label="Email" name="email" type="email" autoComplete="email" autoFocus required defaultValue={state.values?.email} />
      <TextField label="Password" name="password" type="password" autoComplete="current-password" required error={state.error ?? undefined} />
      <div className="-mt-2 text-right">
        <Link href="/forgot-password" className="text-[13px] text-quill hover:underline">
          Forgot password?
        </Link>
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Logging in…" : "Log in"}
      </Button>
      <p className="text-center text-sm text-ink-3">
        New here?{" "}
        <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="text-quill hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}

export function RegisterForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(register, { error: null });
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-4" data-testid="register-form">
      <input type="hidden" name="next" value={next} />
      <TextField label="Name" name="name" autoComplete="nickname" optional maxLength={60} error={fe.name} defaultValue={state.values?.name} />
      <TextField label="Email" name="email" type="email" autoComplete="email" required error={fe.email} defaultValue={state.values?.email} />
      <TextField label="Password" name="password" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters." error={fe.password} />
      <TextField label="Confirm password" name="confirm" type="password" autoComplete="new-password" required error={fe.confirm} />
      {state.error && <p className="text-sm text-loss">{state.error}</p>}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
      <p className="text-center text-sm text-ink-3">
        Already have an account?{" "}
        <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="text-quill hover:underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
