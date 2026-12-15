# Niwarift

_Formerly Rift Ledger. Technical names (the `rift-ledger.db` database file, the `RIFT_LEDGER_OPEN` setting, the package and Fly app names) keep the old name so existing installs keep working._

A Riftbound card price checker, deck builder and trade helper. Light mode only.

What it does: see the market's top 10 gainers and losers, look up any card (rules text, errata, every printing and its price history), build and
save decks (legality, value, text and image export, share links), and price trades.
Built in phases — see `CHANGELOG.md` for what exists today and `NEXT.md` for what's queued.

## Setup

Requires Node 22+.

```bash
npm install                 # also runs `prisma generate`
cp .env.example .env        # DATABASE_URL="file:./dev.db" is enough for local dev
npx prisma migrate deploy   # creates prisma/dev.db (use `npm run db:migrate` while developing the schema)
npm run sync:cards          # downloads every released set from Riftcodex (~1 minute)
npm run sync:prices         # TCGplayer prices + FX rates for today (~10 seconds)
npm run dev                 # http://localhost:3000
```

The app runs with **zero API keys**: card data comes from Riftcodex, TCGplayer prices from
tcgcsv.com and exchange rates from Frankfurter (ECB) — all free. Local (Thailand) prices and manual
overrides are entered by you.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run sync:cards` | Refresh the local card catalogue. Idempotent — safe to run daily. |
| `npm run sync:prices` | Daily price job (FX + TCGplayer). One snapshot per printing per source per day. |
| `npm test` | Vitest unit tests (includes every worked example from the spec) |
| `npm run e2e` | Playwright tests. Needs `npm run build`, synced cards and prices. Runs on a copy (`prisma/e2e.db`), never your data. |
| `npm run typecheck` / `lint` | TypeScript / ESLint |
| `npm run sync:cards && npm run sync:prices` | Fill a new database (the Docker image does this on first boot) |
| `npx tsx scripts/make-icons.ts` | Re-render the logo, favicon and app icons from `assets/brand/niwarift-logo.webp` |

## Keeping card data fresh

The catalogue is stored locally and never fetched per page view. Refresh it once a day, either:

- **cron on your machine:** `15 4 * * * cd /path/to/rift-ledger && npm run sync:cards`
- **hosted:** call `GET /api/cron/sync-cards` with `Authorization: Bearer $CRON_SECRET`
  (e.g. a Vercel Cron entry). Without `CRON_SECRET` the endpoint only answers on localhost.
- or press **Sync now** in Settings.

## The daily price job

`npm run sync:prices` (or `GET /api/cron/sync-prices`, same auth as above, or Settings → Update prices now):

1. **FX** — USD→THB and USD→EUR from Frankfurter (ECB reference rates). A failure here doesn't stop
   card prices; the last stored rate is used. Rates can be overridden in Settings.
2. **TCGplayer** — catalogue + prices for category 89 from tcgcsv.com, which refreshes once a day
   around 20:00 UTC (03:00 Bangkok). Schedule the job after that, e.g. `30 4 * * *` in Bangkok time.
3. **Finishes** — TCGplayer prices Normal and Foil separately. Printings TCGplayer sells only as
   foil become FOIL variants; printings sold both ways get both.
4. **Snapshots** — upserted on (printing, source, day), so re-running a day overwrites, never duplicates.
   "Day" is the calendar day in Asia/Bangkok (`src/config/app.ts`).

Prices that match no Riftcodex printing (sealed products, sets Riftcodex hasn't added yet) are
counted as "unmatched" and skipped.

## Money rules

- Every amount is integer minor units + currency. Prices keep their source currency. Conversion
  happens only for display.
- **Valuation** = a manual override if you set one, else the chosen source (TCGplayer market, falling
  back to mid then low; or your latest local report). The trade calculator also applies the condition
  multiplier from Settings.

## How card data is modelled

Riftcodex returns **one record per printing**. Sync groups printings into game cards:

- **Card** = one rules object, keyed by normalised name + type (`Card.key`). Comma/dash spellings
  that upstream uses inconsistently ("Sett, Brawler" / "Sett - Brawler") collapse into one card.
- **CardVariant** = a printing (standard, alternate art, overnumbered, signature, metal, promo), with
  its own set, collector number, image and `tcgplayerId`. **Prices attach to variants.**
- Rules text is taken from the standard printing — alt arts upstream often drop the reminder text.
- Riftcodex's `riftbound_id` is **not unique** (e.g. a Metal promo shares it with the normal promo),
  so variants are keyed by Riftcodex's own `id` (`CardVariant.sourceId`).

Foil/normal finishes aren't in Riftcodex; they'll come from the TCGplayer price feed in Phase 2.

## Adding a data provider

Interfaces live in `src/lib/providers/types.ts`:

- `CardDataProvider` — sets and printings (implemented: `riftcodex.ts`; `tcgplayerCards.ts` wraps it
  so any full set TCGplayer lists but Riftcodex doesn't yet — e.g. Radiance — is still in the
  catalogue, built from TCGplayer's own card fields. Those printings are `tcg:<productId>`; when
  Riftcodex adds the set, the sync adopts them by TCGplayer product id, so nothing you own moves.)
- `PriceProvider` — prices per variant (Phase 2: TCGplayer via tcgcsv.com, manual, local)
- `DecklistProvider` — tournament decklists (Phase 4)

To add one: create `src/lib/providers/<name>.ts`, validate every response with Zod (fail loudly
with a clear message when the shape changes), use `fetchJson` from `http.ts` for timeouts and
backoff on 429/5xx, and export an object implementing the interface. Keep keys in `.env` and
document them in `.env.example`.

## Decks

- Paste a list on **Decks → New deck**. Accepted: section headers (`Legend:`, `Champion:`, `Main Deck:`,
  `Runes:`, `Battlefields:`, `Sideboard:`) and lines like `3 Name`, `3x Name`, `Name x3`, `Name (3)`.
  Legends, runes and battlefields are sorted by card type even without headers; if no Chosen Champion
  is given, one copy of the first champion matching the Legend is promoted. Unmatched lines are kept
  on the deck to fix.
- Legality comes only from `src/config/gameRules.ts` (sources cited there). Banned cards: add names to
  `bannedCardNames`, or enter a ban in **Errata & bans**.
- Deck value prices every copy (proxies included) at the chosen printing; the budget build uses the
  cheapest priced printing of each card and lists the swaps.

## Market

- **Market** (`/dashboard`, the home screen) compares each printing's TCGplayer market price on the
  latest price day with the latest price day at least 1, 7 or 30 days earlier, and ranks the top 10
  risers and fallers by value changed in the display currency (`src/lib/prices/movers.ts`). Printings
  without a price on both days are left out.
- A **market value** panel at the top sums every printing's current market price (one copy each),
  with its change over the period, a chart of the total over time, the up/down split and the single
  biggest gain and loss (`loadMarketIndex` in `src/lib/prices/market.ts`).
- **Filters** (type, domain, printing such as Overnumbered, finish, rarity, set) apply to the value
  panel and both lists; they live in the URL.
- **View all** opens `/dashboard/movers`: the full ranked table of gainers or losers, sortable by
  value or %, with the same filters plus a name search, 50 rows per page.

## Errata, bans and rotation

**Errata & bans** (`/rulings`) updates itself; nothing is entered by hand.

- **Bans** come from Riot's official Standard ban list in `src/config/banList.ts` (cards and
  battlefields, each from its effective day), grouped by ban date. They make decks illegal on the
  Decks list, deck page, share page and deck image. Card names match loosely (case, apostrophes,
  "," vs "-"). When Riot announces a new ban wave, add it to that file.
- **Errata** come from Riot's errata posts (`src/lib/rulings/riotErrata.ts`): after the daily card
  sync (and Settings → Sync now), the app reads the playriftbound.com news index, opens every post
  whose address mentions "errata", and saves each card's old and new text dated when Riot published
  it, with a link to the post. Entries already saved are skipped, and an entry whose card wasn't in
  the catalogue yet is linked once it arrives. If Riot's site can't be reached, the card sync still
  succeeds.
- As a backstop, the card sync also spots rules-text changes in the card database
  (`src/lib/rulings/autoErrata.ts`) and records them as errata unless Riot's post already covers
  that card. Spacing-only changes are ignored, and a sync where more than 40 cards change at once is
  treated as a reformat.
- Rotation dates come from `config/rotation.ts`. Rulings entered earlier (bans, unbans, rotations)
  are kept and still apply.

## Trade

- **Trade calculator** (`/trade`) prices both sides with the same price book as card pages
  (default valuation source, manual override wins), in your display currency, with your
  condition multipliers. **Haves & wants** can be shared as a read-only link (`/share/trade/<token>`).
- **PWA**: manifest + PNG/maskable icons + a service worker that caches only the static shell and shows
  an offline page; prices are never served from cache. Install from the browser menu on a phone.

## Where things live

- `src/config/gameRules.ts` — every deck-construction rule (values marked `TODO verify`)
- `src/config/rotation.ts` — Standard rotation dates per set (`TODO verify`)
- `src/config/domains.ts` — domain accent colours (one tokens file)
- `.interface-design/system.md` — design system decisions
- `prisma/schema.prisma` — domain model; money is always integer minor units + currency code.

## Deploy (get your own link)

Niwarift is one Node server plus a SQLite file, so it needs a host that keeps a disk between
restarts: **Fly.io** (config included), **Railway**, or any small VPS with Docker. (Vercel and other
serverless hosts have no persistent disk — they'd need the Postgres route below.)

**Required environment**

| Variable | What |
| --- | --- |
| `AUTH_SECRET` | Long random string that signs log-in sessions (`openssl rand -base64 32`). The server won't start without it (or `APP_PASSWORD`). |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Optional. Email for **Forgot password** links, e.g. `smtp.gmail.com`, `465`, a Gmail address and a Google *app password*. Without them, the admin makes reset links on the Users page. |
| `APP_URL` | Optional. The site's public address for links in emails; defaults to `https://<fly app>.fly.dev`. |
| `APP_PASSWORD` | Optional. Only used to claim the data from before accounts existed (Settings → Existing data). |
| `CRON_SECRET` | Long random string the daily sync must send as `Authorization: Bearer …`. |
| `DATABASE_URL` | Set by the Docker image to `file:/data/rift-ledger.db` — keep `/data` on a volume. |

**Fly.io** (Singapore region, closest to Bangkok — needs a Fly account with billing; check their pricing):

```sh
fly launch --no-deploy --copy-config        # pick an app name; edit `app` in fly.toml if asked
fly volumes create rift_data --region sin --size 1
fly secrets set APP_PASSWORD='…' AUTH_SECRET="$(openssl rand -base64 32)" CRON_SECRET="$(openssl rand -base64 32)"
fly deploy
```

Your link is `https://<app-name>.fly.dev`. On first boot the server syncs the card catalogue and
today's prices in the background (about a minute). Create an account meanwhile.

**Fly.io from GitHub (no command line)**: `.github/workflows/deploy-fly.yml` deploys on every push to
`main`. In the repo's Settings → Secrets and variables → Actions add secrets `FLY_API_TOKEN` (from
fly.io → Tokens), `APP_PASSWORD`, `AUTH_SECRET`, `CRON_SECRET`, and a variable `FLY_APP` (a unique
name). Then run the workflow (Actions → Deploy to Fly.io → Run workflow). The first run creates the
app and volume; the summary shows the link. Until the token is added, the job is skipped.

**Any Docker host**

```sh
docker build -t rift-ledger .
docker run -d --name rift-ledger -p 3000:3000 -v rift-data:/data \
  -e APP_PASSWORD='…' -e AUTH_SECRET='…' -e CRON_SECRET='…' rift-ledger
```

Put it behind HTTPS (Caddy, Cloudflare Tunnel, or the host's proxy) — the session cookie is marked
Secure when the proxy sends `X-Forwarded-Proto: https`.

**Daily refresh**: `.github/workflows/daily-sync.yml` calls the two cron endpoints at 04:15 Bangkok.
Push the repo to GitHub and add repository secrets `APP_URL` and `CRON_SECRET`. Any other scheduler
that can send the Bearer header works too.

**Accounts**: anyone can create an account with an email and password. Without one, Market, Cards,
Errata & bans, Tournaments and the trade calculator are open; decks, trade lists and settings need an
account. Sessions last 30 days; "Log out on every device" or a password change signs other devices out,
and changing `AUTH_SECRET` signs everyone out. Share links (`/share/…`) stay public.

The **admin** is the account that claimed the pre-accounts data (Settings → Existing data, using the
old `APP_PASSWORD`). Only the admin sees Sync now and exchange-rate overrides, and can delete errata.

## Deploying on Postgres

The checked-in migrations are SQLite SQL. For Postgres, change `provider` in `prisma/schema.prisma`,
create a fresh baseline (`prisma migrate diff --from-empty --to-schema-datamodel … --script`) into a
new migrations folder, and `prisma migrate deploy`. Then copy the data across (e.g. with a small Prisma script).
