import { db } from "@/lib/db";
import { getCurrentUserId, isDemoMode } from "@/lib/currentUser";
import { availableSources, getFx, getSettings } from "@/lib/prices/data";
import { MoneyForm } from "./MoneyForm";
import { ActionButton } from "./ActionButton";
import { runPriceSync } from "./actions";
import { PageHeader } from "@/components/ui/PageHeader";
import { SyncButton } from "./SyncButton";
import { authConfig } from "@/lib/auth/session";
import { signOut } from "@/app/login/actions";
import { Button } from "@/components/ui/Button";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

function fmt(d: Date) {
  return d.toLocaleString("en-GB", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" }) + " ICT";
}

export default async function SettingsPage() {
  const userId = await getCurrentUserId();
  const demo = await isDemoMode();
  const settings = await getSettings(db, userId);
  const [lastSync, counts, sets, fx, sources, lastPrices] = await Promise.all([
    db.syncRun.findFirst({ where: { kind: "CARDS", ok: true }, orderBy: { startedAt: "desc" } }),
    Promise.all([db.card.count(), db.cardVariant.count()]),
    db.set.findMany({ orderBy: [{ releaseDate: "asc" }] }),
    getFx(db, {}),
    availableSources(db, userId, demo),
    db.syncRun.findFirst({ where: { kind: "PRICES", ok: true }, orderBy: { startedAt: "desc" } }),
  ]);
  const priceDetail = lastPrices?.detail ? (JSON.parse(lastPrices.detail) as { day: string; snapshots: number; unmatchedPrices: number }) : null;
  const valuationSources = [...new Set([...sources, "LOCAL"])].filter((s) => s !== "CARDMARKET" || sources.includes(s));
  const [cardCount, variantCount] = counts;

  return (
    <div className="mx-auto max-w-[880px] px-4 py-6 md:px-8 md:py-8">
      <PageHeader title="Settings" />

      <Section id="money" title="Money" description="How values are shown. Prices and purchases are always stored in the currency they happened in; conversion is for display only.">
        <MoneyForm initial={settings} sources={valuationSources} dailyRates={fx.rates} />
      </Section>

      <Section
        id="prices"
        title="Price data"
        description="TCGplayer prices come from tcgcsv.com's daily dump (refreshed around 03:00 Bangkok time). Run the job once a day via cron (see README), or update now."
      >
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-panel)] border border-rule bg-sheet p-4">
          <p className="text-sm text-ink-2">
            {lastPrices ? (
              <>
                Last updated <span className="num">{fmt(lastPrices.finishedAt ?? lastPrices.startedAt)}</span>
                {priceDetail && (
                  <span className="text-ink-3">
                    {" "}
                    · <span className="num">{priceDetail.snapshots.toLocaleString("en-US")}</span> printings priced for <span className="num">{priceDetail.day}</span>
                  </span>
                )}
              </>
            ) : (
              "Prices haven't been fetched yet."
            )}
          </p>
          <ActionButton action={runPriceSync} label="Update prices now" pendingLabel="Updating…" pendingHint="Fetching TCGplayer prices and exchange rates…" icon="refresh" />
        </div>
      </Section>

      <Section
        id="catalog"
        title="Card catalogue"
        description="Card data comes from Riftcodex and is stored locally, so browsing never waits on the network. Run daily via cron (see README)."
      >
        <div className="rounded-[var(--radius-panel)] border border-rule bg-sheet">
          <dl className="grid grid-cols-3 divide-x divide-rule border-b border-rule">
            <Stat label="Sets" value={sets.length} />
            <Stat label="Cards" value={cardCount} />
            <Stat label="Printings" value={variantCount} />
          </dl>
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm text-ink-2">
              {lastSync ? (
                <>
                  Last synced <span className="num">{fmt(lastSync.finishedAt ?? lastSync.startedAt)}</span>
                </>
              ) : (
                "Never synced."
              )}
            </p>
            <SyncButton />
          </div>
        </div>
        {sets.length > 0 && (
          <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {sets.map((s) => (
              <li key={s.id} className="flex min-w-0 items-baseline gap-2 border-b border-rule-soft py-1.5">
                <span className="num w-10 shrink-0 text-xs font-medium text-ink-2">{s.code}</span>
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                <span className="num shrink-0 text-xs text-ink-3">{s.releaseDate?.toISOString().slice(0, 10) ?? "—"}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {authConfig().password && (
        <Section id="account" title="Sign-in" description="This install is protected by the app password (APP_PASSWORD). Sessions last 30 days; changing the password signs every device out.">
          <form action={signOut} className="rounded-[var(--radius-panel)] border border-rule bg-sheet p-4">
            <Button type="submit" variant="secondary">
              Sign out on this device
            </Button>
          </form>
        </Section>
      )}

    </div>
  );
}

function Section({ id, title, description, children }: { id: string; title: string; description: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="mb-10 scroll-mt-16">
      <h2 id={`${id}-h`} className="text-lg font-semibold">
        {title}
      </h2>
      <p className="mt-1 mb-4 max-w-prose text-sm text-ink-3">{description}</p>
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="px-4 py-3">
      <dt className="eyebrow">{label}</dt>
      <dd className="num mt-1 text-xl font-medium">{value.toLocaleString("en-US")}</dd>
    </div>
  );
}
