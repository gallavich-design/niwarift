"use client";

import { useState, useTransition } from "react";
import { Copy, KeyRound, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/ui";
import { createResetLinkFor, deleteUser, type AdminResult } from "./actions";

export function UserActions({ id, email, decks, canDelete }: { id: string; email: string; decks: number; canDelete: boolean }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<AdminResult | null>(null);
  const [copied, setCopied] = useState(false);

  const onDelete = () => {
    const what = decks ? ` and their ${decks} deck${decks === 1 ? "" : "s"}` : "";
    if (!window.confirm(`Delete ${email}${what}? This can't be undone.`)) return;
    start(async () => setResult(await deleteUser(id)));
  };
  const onReset = () => start(async () => (setCopied(false), setResult(await createResetLinkFor(id))));

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex gap-1">
        <Button size="sm" variant="ghost" onClick={onReset} disabled={pending} title="Make a password reset link" aria-label={`Reset link for ${email}`}>
          <KeyRound className="size-4" />
          <span className="hidden lg:inline">Reset link</span>
        </Button>
        {canDelete && (
          <Button size="sm" variant="ghost" onClick={onDelete} disabled={pending} className="text-loss hover:text-loss" aria-label={`Delete ${email}`} data-testid="delete-user">
            <Trash2 className="size-4" />
            <span className="hidden lg:inline">Delete</span>
          </Button>
        )}
      </div>
      {result && (
        <div className={cn("max-w-[320px] text-right text-xs", result.ok ? "text-ink-2" : "text-loss")} role="status">
          {result.message}
          {result.link && (
            <div className="mt-1 flex items-center gap-1">
              <input readOnly value={result.link} className="min-w-0 flex-1 rounded border border-rule bg-inset px-1.5 py-1 font-mono text-[11px]" onFocus={(e) => e.currentTarget.select()} />
              <Button size="sm" variant="secondary" onClick={() => navigator.clipboard.writeText(result.link!).then(() => setCopied(true))}>
                <Copy className="size-3.5" />
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
