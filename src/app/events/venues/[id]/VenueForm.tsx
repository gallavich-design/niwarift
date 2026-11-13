"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { TextField, controlClass } from "@/components/ui/fields";
import { cn } from "@/lib/ui";
import { deleteVenue, saveVenue } from "../../actions";

export function VenueForm({ initial, events }: { initial: { id: string; name: string; city: string; area: string; address: string; mapUrl: string; website: string; notes: string }; events: number }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof v, x: string) => setV((o) => ({ ...o, [k]: x }));
  return (
    <form
      noValidate
      className="space-y-4 rounded-[var(--radius-panel)] border border-rule bg-sheet p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveVenue(v);
          if (r.ok) {
            router.push("/events");
            router.refresh();
          } else {
            setErrors(r.fieldErrors ?? {});
            setMsg(r.message);
          }
        });
      }}
      data-testid="venue-form"
    >
      <TextField label="Name" value={v.name} onChange={(e) => set("name", e.target.value)} error={errors.name} maxLength={80} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Area" optional value={v.area} onChange={(e) => set("area", e.target.value)} placeholder="e.g. Siam, Ladprao" maxLength={60} />
        <TextField label="City" value={v.city} onChange={(e) => set("city", e.target.value)} maxLength={60} />
      </div>
      <TextField label="Address" optional value={v.address} onChange={(e) => set("address", e.target.value)} maxLength={200} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Map link" optional type="url" value={v.mapUrl} onChange={(e) => set("mapUrl", e.target.value)} error={errors.mapUrl} placeholder="Google Maps link" />
        <TextField label="Website or page" optional type="url" value={v.website} onChange={(e) => set("website", e.target.value)} error={errors.website} placeholder="Facebook page, shop site…" />
      </div>
      <div>
        <label htmlFor="venue-notes" className="mb-1.5 block text-sm font-medium">
          Notes <span className="font-normal text-ink-3">(optional)</span>
        </label>
        <textarea id="venue-notes" rows={3} value={v.notes} onChange={(e) => set("notes", e.target.value)} maxLength={500} className={cn(controlClass, "h-auto border-rule py-2")} placeholder="Opening hours, parking, nearest BTS/MRT…" />
      </div>
      {msg && (
        <p role="alert" className="text-sm text-loss">
          {msg}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save venue"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.back()}>
          Cancel
        </Button>
        {confirm ? (
          <span className="ml-auto flex items-center gap-2 text-sm">
            <span className="text-ink-2">{events ? `Delete? Its ${events} ${events === 1 ? "event stays" : "events stay"}, without a venue.` : "Delete this venue?"}</span>
            <Button
              type="button"
              size="sm"
              variant="danger"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await deleteVenue(v.id);
                  if (r.ok) {
                    router.push("/events");
                    router.refresh();
                  } else setMsg(r.message);
                })
              }
            >
              Delete
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setConfirm(false)}>
              Keep
            </Button>
          </span>
        ) : (
          <Button type="button" variant="ghost" className="ml-auto" onClick={() => setConfirm(true)}>
            Delete venue
          </Button>
        )}
      </div>
    </form>
  );
}
