"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { MoneyField, Segmented, SelectField, TextField, controlClass } from "@/components/ui/fields";
import { EVENT_STATUSES, FORMAT_SUGGESTIONS, KIND_SUGGESTIONS, OFFICIAL_EVENTS_URL, STATUS_LABEL, type EventStatus } from "@/lib/events/events";
import { cn } from "@/lib/ui";
import { deleteEvent, saveEvent } from "./actions";

export interface EventFormValues {
  id?: string;
  title: string;
  kind: string;
  gameFormat: string;
  day: string;
  time: string;
  endTime: string;
  venueId: string; // "" = none
  entryFee: string;
  url: string;
  status: EventStatus;
  deckId: string;
  placing: string;
  players: string;
  wins: string;
  losses: string;
  draws: string;
  notes: string;
}

export function EventForm({
  initial,
  venues,
  decks,
  kinds,
  formats,
  today,
}: {
  initial: EventFormValues;
  venues: { id: string; name: string; area: string | null; city: string }[];
  decks: { id: string; name: string }[];
  kinds: string[];
  formats: string[];
  today: string;
}) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [venueMode, setVenueMode] = useState<"pick" | "new">(venues.length ? "pick" : "new");
  const [newVenue, setNewVenue] = useState({ name: "", area: "", mapUrl: "", city: "Bangkok" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, start] = useTransition();
  const kindList = useId();
  const formatList = useId();
  const set = <K extends keyof EventFormValues>(k: K, val: EventFormValues[K]) => setV((x) => ({ ...x, [k]: val }));
  const showResults = v.status === "ATTENDED" || (v.day && v.day < today);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    start(async () => {
      const venue =
        venueMode === "new" && newVenue.name.trim()
          ? { new: { name: newVenue.name, area: newVenue.area, mapUrl: newVenue.mapUrl, city: newVenue.city } }
          : venueMode === "pick" && v.venueId
            ? { id: v.venueId }
            : { none: true as const };
      const r = await saveEvent({
        id: v.id,
        title: v.title,
        kind: v.kind,
        gameFormat: v.gameFormat,
        day: v.day,
        time: v.time,
        endTime: v.endTime,
        venue,
        entryFee: v.entryFee,
        url: v.url,
        status: v.status,
        deckId: v.deckId,
        placing: v.placing,
        players: v.players,
        wins: v.wins,
        losses: v.losses,
        draws: v.draws,
        notes: v.notes,
      });
      if (r.ok) {
        router.push(`/events?saved=${r.data.id}`);
        router.refresh();
      } else {
        setErrors(r.fieldErrors ?? {});
        setMsg(r.message);
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-6" data-testid="event-form" noValidate>
      <section className="space-y-4 rounded-[var(--radius-panel)] border border-rule bg-sheet p-4 sm:p-5">
        <TextField label="Event name" value={v.title} onChange={(e) => set("title", e.target.value)} error={errors.title} placeholder="e.g. Nexus Night" maxLength={120} required />
        <TextField
          label="Official link"
          optional
          type="url"
          inputMode="url"
          value={v.url}
          onChange={(e) => set("url", e.target.value)}
          error={errors.url}
          placeholder="https://playriftbound.com/…"
          hint="Paste the event's page from the official event finder or the store's sign-up page — the app links to it, it doesn't read it."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <TextField label="Kind of event" optional list={kindList} value={v.kind} onChange={(e) => set("kind", e.target.value)} placeholder="Nexus Night" maxLength={60} />
            <datalist id={kindList}>
              {[...new Set([...kinds, ...KIND_SUGGESTIONS])].map((k) => (
                <option key={k} value={k} />
              ))}
            </datalist>
          </div>
          <div>
            <TextField label="Format" optional list={formatList} value={v.gameFormat} onChange={(e) => set("gameFormat", e.target.value)} placeholder="Constructed" maxLength={60} />
            <datalist id={formatList}>
              {[...new Set([...formats, ...FORMAT_SUGGESTIONS])].map((k) => (
                <option key={k} value={k} />
              ))}
            </datalist>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <TextField label="Date" type="date" value={v.day} onChange={(e) => set("day", e.target.value)} error={errors.day} className="col-span-2 sm:col-span-1" required />
          <TextField label="Starts" type="time" value={v.time} onChange={(e) => set("time", e.target.value)} error={errors.time} required />
          <TextField label="Ends" optional type="time" value={v.endTime} onChange={(e) => set("endTime", e.target.value)} error={errors.endTime} />
        </div>
        <p className="-mt-2 text-xs text-ink-3">Bangkok time.</p>
      </section>

      <section className="space-y-4 rounded-[var(--radius-panel)] border border-rule bg-sheet p-4 sm:p-5" aria-label="Where">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Where</h2>
          {venues.length > 0 && (
            <button type="button" className="text-sm text-quill hover:underline" onClick={() => setVenueMode(venueMode === "pick" ? "new" : "pick")} data-testid="venue-toggle">
              {venueMode === "pick" ? "+ New venue" : "Pick a saved venue"}
            </button>
          )}
        </div>
        {venueMode === "pick" ? (
          <SelectField
            label="Venue"
            value={v.venueId}
            onChange={(e) => set("venueId", e.target.value)}
            options={[{ value: "", label: "No venue" }, ...venues.map((x) => ({ value: x.id, label: [x.name, x.area, x.city !== "Bangkok" ? x.city : null].filter(Boolean).join(" · ") }))]}
            data-testid="venue-select"
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Venue name" value={newVenue.name} onChange={(e) => setNewVenue({ ...newVenue, name: e.target.value })} error={errors["venue.new.name"]} placeholder="The store's name" maxLength={80} data-testid="venue-new-name" />
            <TextField label="Area" optional value={newVenue.area} onChange={(e) => setNewVenue({ ...newVenue, area: e.target.value })} placeholder="e.g. Siam, Ladprao" maxLength={60} />
            <TextField label="Map link" optional type="url" value={newVenue.mapUrl} onChange={(e) => setNewVenue({ ...newVenue, mapUrl: e.target.value })} error={errors["venue.new.mapUrl"]} placeholder="Google Maps link" />
            <TextField label="City" value={newVenue.city} onChange={(e) => setNewVenue({ ...newVenue, city: e.target.value })} maxLength={60} />
          </div>
        )}
        <MoneyField label="Entry fee" optional currency="THB" value={v.entryFee} onChange={(x) => set("entryFee", x)} error={errors.entryFee} className="max-w-48" />
      </section>

      <section className="space-y-4 rounded-[var(--radius-panel)] border border-rule bg-sheet p-4 sm:p-5" aria-label="You">
        <Segmented label="Going?" name="event-status" value={v.status} onChange={(s) => set("status", s)} options={EVENT_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))} />
        {showResults && (
          <div className="space-y-4 border-t border-rule pt-4" data-testid="event-results">
            <h2 className="text-sm font-semibold">How it went</h2>
            <SelectField label="Deck" optional value={v.deckId} onChange={(e) => set("deckId", e.target.value)} options={[{ value: "", label: "—" }, ...decks.map((d) => ({ value: d.id, label: d.name }))]} />
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
              <TextField label="Place" optional inputMode="numeric" value={v.placing} onChange={(e) => set("placing", e.target.value.replace(/\D/g, ""))} error={errors.placing} />
              <TextField label="Players" optional inputMode="numeric" value={v.players} onChange={(e) => set("players", e.target.value.replace(/\D/g, ""))} error={errors.players} />
              <TextField label="Wins" inputMode="numeric" value={v.wins} onChange={(e) => set("wins", e.target.value.replace(/\D/g, ""))} />
              <TextField label="Losses" inputMode="numeric" value={v.losses} onChange={(e) => set("losses", e.target.value.replace(/\D/g, ""))} />
              <TextField label="Draws" inputMode="numeric" value={v.draws} onChange={(e) => set("draws", e.target.value.replace(/\D/g, ""))} />
            </div>
          </div>
        )}
        <div>
          <label htmlFor="event-notes" className="mb-1.5 block text-sm font-medium">
            Notes <span className="font-normal text-ink-3">(optional)</span>
          </label>
          <textarea id="event-notes" rows={3} value={v.notes} onChange={(e) => set("notes", e.target.value)} maxLength={2000} className={cn(controlClass, "h-auto border-rule py-2")} placeholder="Prizes, what to bring, who's going…" />
        </div>
      </section>

      {msg && (
        <p role="alert" className="text-sm text-loss">
          {msg}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending} data-testid="event-save">
          {pending ? "Saving…" : v.id ? "Save event" : "Add event"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.back()}>
          Cancel
        </Button>
        {!v.id && (
          <a href={OFFICIAL_EVENTS_URL} target="_blank" rel="noreferrer" className="text-sm text-ink-3 hover:text-quill hover:underline sm:ml-2">
            Find events on playriftbound.com ↗
          </a>
        )}
        {v.id &&
          (confirmDelete ? (
            <span className="ml-auto flex items-center gap-2 text-sm">
              <span className="text-ink-2">Delete this event?</span>
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await deleteEvent(v.id!);
                    if (r.ok) {
                      router.push("/events");
                      router.refresh();
                    } else setMsg(r.message);
                  })
                }
              >
                Delete
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                Keep
              </Button>
            </span>
          ) : (
            <Button type="button" variant="ghost" className="ml-auto" onClick={() => setConfirmDelete(true)}>
              <Trash2 size={14} aria-hidden /> Delete
            </Button>
          ))}
      </div>
    </form>
  );
}
