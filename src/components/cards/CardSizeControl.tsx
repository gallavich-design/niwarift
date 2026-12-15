"use client";

import { Image as ImageIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/ui";
import { CARD_SIZE_COOKIE, CARD_SIZES } from "@/lib/cardSize";

/** Small ↔ big card picker. The grid's columns follow data-size (globals.css); the choice is kept in a cookie. */
export function CardSizeControl({ initial, gridId }: { initial: number; gridId: string }) {
  const [size, setSize] = useState(initial);
  const router = useRouter();
  const pick = (n: number) => {
    const next = Math.min(5, Math.max(1, n));
    if (next === size) return;
    setSize(next);
    document.getElementById(gridId)?.setAttribute("data-size", String(next));
    document.cookie = `${CARD_SIZE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    router.refresh(); // sharper pictures when the cards get bigger
  };
  return (
    <div role="radiogroup" aria-label="Card size" className="inline-flex h-9 items-center gap-0.5 rounded-[var(--radius-control)] border border-rule bg-sheet px-1" data-testid="card-size">
      <button type="button" onClick={() => pick(size - 1)} disabled={size === 1} aria-label="Smaller cards" className="grid size-7 place-items-center rounded-[4px] text-ink-3 hover:bg-hover hover:text-ink disabled:opacity-40">
        <ImageIcon size={13} aria-hidden />
      </button>
      {CARD_SIZES.map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={n === size}
          aria-label={`Card size ${n} of 5`}
          onClick={() => pick(n)}
          className="grid h-7 w-5 place-items-center rounded-[4px] hover:bg-hover"
        >
          <span className={cn("rounded-full transition-all", n === size ? "h-2 w-4 bg-quill" : "size-1.5 bg-ink-4")} />
        </button>
      ))}
      <button type="button" onClick={() => pick(size + 1)} disabled={size === 5} aria-label="Bigger cards" className="grid size-7 place-items-center rounded-[4px] text-ink-3 hover:bg-hover hover:text-ink disabled:opacity-40">
        <ImageIcon size={18} aria-hidden />
      </button>
    </div>
  );
}
