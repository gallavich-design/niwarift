"use client";

import { useActionState } from "react";
import { TextField } from "@/components/ui/fields";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/ui";
import { changePassword, claimExistingData } from "./account";

export function ClaimForm() {
  const [state, action, pending] = useActionState(claimExistingData, { ok: false, message: null });
  return (
    <form action={action} className="space-y-3" data-testid="claim-form">
      <TextField label="Old site password" name="password" type="password" autoComplete="off" required error={state.message ?? undefined} />
      <Button type="submit" disabled={pending}>
        {pending ? "Moving your data…" : "Move the existing data to my account"}
      </Button>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, { ok: false, message: null });
  return (
    <form action={action} className="grid gap-3 sm:max-w-sm">
      <TextField label="Current password" name="current" type="password" autoComplete="current-password" required />
      <TextField label="New password" name="next" type="password" autoComplete="new-password" required minLength={8} hint="At least 8 characters." />
      <TextField label="Confirm new password" name="confirm" type="password" autoComplete="new-password" required />
      {state.message && (
        <p role="status" className={cn("text-sm", state.ok ? "text-gain" : "text-loss")}>
          {state.message}
        </p>
      )}
      <div>
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Saving…" : "Change password"}
        </Button>
      </div>
    </form>
  );
}
