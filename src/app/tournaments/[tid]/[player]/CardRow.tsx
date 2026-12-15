"use client";

import { useState } from "react";
import { CardArt } from "@/components/cards/bits";
import { CardDialog } from "@/components/decks/DeckGallery";
import type { EditorCard } from "@/lib/decks/data";
import type { CardPricing } from "@/lib/decks/cost";
import type { DeckLine } from "@/lib/decks/types";
import { cn } from "@/lib/ui";

/** One card in a tournament list: tapping it opens the same card preview as the deck builder. */
export function TournamentCardRow({ line, card, printing, image, price }: { line: DeckLine; card?: EditorCard; printing?: CardPricing; image: string | null; price: string | null }) {
  const [open, setOpen] = useState(false);
  const landscape = card?.orientation === "landscape";
  return (
    <li className="border-b border-rule-soft last:border-b-0">
      <button
        type="button"
        onClick={() => card && setOpen(true)}
        disabled={!card}
        className="flex w-full items-center gap-3 py-1.5 text-left enabled:hover:text-quill"
        data-testid="tournament-card"
        aria-haspopup="dialog"
      >
        <span className="num w-5 shrink-0 text-right text-ink-2">{line.quantity}</span>
        <span className={cn("w-7 shrink-0", landscape && "w-9")}>
          <CardArt src={image} alt="" landscape={landscape} className="rounded-[2px]" />
        </span>
        <span className="min-w-0 flex-1 truncate">{card?.name ?? "Unknown card"}</span>
        {price != null ? <span className="num shrink-0 text-xs text-ink-3">{price}</span> : null}
      </button>
      {open && card && (
        <CardDialog
          line={line}
          card={card}
          cardLinks
          printings={printing ? new Map([[card.cardId, printing]]) : undefined}
          onClose={() => setOpen(false)}
        />
      )}
    </li>
  );
}
