"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { importTournamentDeck } from "@/app/decks/actions";

export function ImportButton({ eventId, playerId }: { eventId: string; playerId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        disabled={pending}
        data-testid="import-tournament-deck"
        onClick={() =>
          start(async () => {
            setMsg(null);
            const r = await importTournamentDeck({ eventId, playerId });
            if (r.ok) router.push(`/decks/${r.data.deckId}`);
            else setMsg(r.message);
          })
        }
      >
        <Download size={15} aria-hidden />
        {pending ? "Importing…" : "Import to my decks"}
      </Button>
      {msg && (
        <p role="alert" className="text-xs text-loss">
          {msg}
        </p>
      )}
    </div>
  );
}
