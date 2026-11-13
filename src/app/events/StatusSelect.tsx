"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EVENT_STATUSES, STATUS_LABEL, type EventStatus } from "@/lib/events/events";
import { cn } from "@/lib/ui";
import { setEventStatus } from "./actions";

const TONE: Record<EventStatus, string> = {
  INTERESTED: "border-rule bg-inset text-ink-2",
  REGISTERED: "border-quill/30 bg-quill-tint text-quill",
  ATTENDED: "border-gain/30 bg-gain-tint text-gain",
  SKIPPED: "border-rule bg-sheet text-ink-3",
};

/** Status pill you can change in place: Interested → Registered → Went (or Skipped). */
export function StatusSelect({ id, status, title }: { id: string; status: EventStatus; title: string }) {
  const router = useRouter();
  const [value, setValue] = useState<EventStatus>(status);
  const [pending, start] = useTransition();
  return (
    <select
      aria-label={`Going to ${title}?`}
      value={value}
      disabled={pending}
      onChange={(e) => {
        const s = e.target.value as EventStatus;
        setValue(s);
        start(async () => {
          const r = await setEventStatus(id, s);
          if (!r.ok) setValue(status);
          router.refresh();
        });
      }}
      className={cn("h-7 cursor-pointer rounded-full border px-2.5 text-xs font-medium focus:outline-2 focus:outline-quill", TONE[value], pending && "opacity-60")}
      data-testid="event-status"
    >
      {EVENT_STATUSES.map((s) => (
        <option key={s} value={s}>
          {STATUS_LABEL[s]}
        </option>
      ))}
    </select>
  );
}
