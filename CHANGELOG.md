# Changelog

## 2026-12-15 — Users page and Forgot password

- Admin-only **Users** page (`/admin/users`): name, email, deck count, joined, last login, last active; make a one-time password reset link (24 h) or delete an account and everything it saved.
- **Forgot password?** on the log-in page emails a one-time link (60 min) when SMTP is set up (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, optional `MAIL_FROM`); otherwise it asks people to contact the admin. Resetting logs the account out on other devices.
- New `User.lastLoginAt` / `lastSeenAt` columns and a `PasswordReset` table (only token hashes are stored).

## 2026-12-15 — Dark mode

- Light / Dark / Match device switch at the bottom of the side menu (phones: More → Theme). Light stays the default; the choice is kept per device in the `nw_theme` cookie and applied before the page paints.
- Charts, domain colours and badges follow the theme.

## 2026-12-15 — Domain and rarity icons

- The Cards filters use the domain icons (Fury, Calm, Mind, Body, Chaos, Order; Colorless uses the Rune icon in grey) and rarity icons (Common, Uncommon, Rare, Epic, Showcase), stored as small WebP files in `public/icons`.

## 2026-12-15 — Cards: size, prices, order

- Card-size picker (5 steps, small to big) above the grid; the choice is remembered in a cookie and bigger sizes load sharper pictures.
- Each card shows its price on the picture (the printing on the tile, normal finish else foil, in your currency and price source).
- Default order is by set (oldest first) and collector number: OGN-001, OGN-002, … Searches still show best matches first.

## 2026-12-15 — New card filters

- Cards page: a **Filters** button opens a panel (full-screen on phones) with Domain, Type, Set, Rarity, Keyword (searchable), Energy/Power/Might ranges and Legality. Several choices can be picked in each group; every choice shows how many cards it would give, and the button shows the live total ("Show 48 cards").
- Under the search box: quick domain toggles, one removable chip per active filter, and Clear all. Old single-value links (?type=Unit) still work.
- Filtering runs on an in-memory index of the catalogue, refreshed after each card sync.

## 2026-12-15 — No zoom when tapping a field on phones

- On screens under 768px, text fields, search boxes and dropdowns use 16px text, so iPhone Safari no longer zooms in when one is tapped. Pinch-zoom still works.

## 2026-12-15 — Accounts

- Anyone can sign up with an email and password; the site-wide password gate (`src/middleware.ts`) is gone. Visitors can browse Market, Cards, Errata & bans, Tournaments and the trade calculator; decks, trade lists, settings and tournament import need an account.
- Each account has its own decks, trade lists, settings, local price reports and manual prices. Manual-price history is now stored per user (`PriceSnapshot.source = "MANUAL:<userId>"`).
- Settings → Existing data: enter the old `APP_PASSWORD` to move the pre-accounts data into your account; that account becomes the admin. Only the admin can Sync now, set exchange-rate overrides and delete errata.
- Settings → Account: change password, log out, log out on every device. Failed log-ins are slowed down per address and email.
- Migration `20261215090000_user_accounts` adds `User.passwordHash`, `isAdmin`, `sessionVersion`.

## 2026-12-15 — Old tables removed from the database

- Migration `20261215080000_drop_removed_features` drops the tables of the features removed earlier (StorageLocation, Order, Lot, Sale, SaleAllocation, SealedProduct, SealedPriceSnapshot, PackOpening, MetaDeck, MetaDeckCard, Alert, WatchItem, Venue, Event), deletes the leftover demo account and drops `User.isDemo`. The data in them is deleted permanently, as asked. Decks, trade lists, settings, prices and the card catalogue are untouched.
- The nightly card sync now also keeps printings used in a trade list (it used to check the removed collection and watchlist tables instead).

## 2026-12-15 — Code clean-up

- Removed demo mode, left over from the removed demo data: the cookie check on every page, the demo banner, the "Demo prices" source and the `demo` flag passed through prices and trade lists.
- Removed the `/api/cards/[id]/text` route (it only filled the old manual errata form) and unused helpers: `createRuling`, `pct`, `isCurrency`, `isCurrencyCode`, `MINOR_UNITS`, `GRADING_COMPANIES`, `COST_COLOR`, `BAR_COLOR`.
- Removed the unused `@ibm/plex-mono` package.
- NEXT.md rewritten for the current site; README no longer describes the removed data export/import.

## 2026-12-15 — Faster Market page and wake-up

- Market and its full list remember their numbers between visits; they recompute only after a price or card sync (or after 30 minutes). Repeat visits went from about 0.5 s to about 0.02 s on a test copy with the full catalogue and 120 days of prices.
- Listing the price days no longer reads every saved price (was about 0.25 s, now under 0.01 s).
- Fly.io now suspends the idle server instead of stopping it, so the first visit after a quiet spell resumes almost instantly instead of booting the server again.

## 2026-12-15 — Tournament decks: card preview popup

- Tapping a card in a tournament decklist now opens the same card preview popup as the deck builder (picture, stats, text, set and number, copies), instead of leaving for the card page. The popup still has a "Card page" link.

## 2026-12-15 — Tournament decks: one Chosen Champion

- Some tournament lists put every copy of the champion in the Chosen Champion zone, so the deck showed "Only 1 Chosen Champion — you have 2". The site now keeps one there and moves the other copies into the main deck, both on the tournament deck page and when importing.

## 2026-12-15 — Card pictures served by the site

- Card pictures now come through the site's own `/img` address instead of straight from Riot's and TCGplayer's servers. Riot's originals are full-size PNGs (~750 KB each) on a domain (rgpub.io) that some content blockers and DNS filters block, which showed as "No image" on phones. `/img` fetches them from Riot's CDN already resized as WebP: about 7 KB for list thumbnails and 23 KB for grid pictures, instead of 750 KB. Browsers keep them for a year; the server keeps recent ones in memory.
- Only Riot's and TCGplayer's picture hosts are fetched (not an open proxy). `/img` works without signing in, so share links keep their pictures.

No schema changes.

## 2026-12-15 — Tournament card pictures

- Tournament deck pages, standings and Top decks showed "No image" for cards whose picture is stored on their printing rather than on the card. They now use the base printing's picture, the same way the deck editor does.

No schema changes.

## 2026-12-15 — Tournaments now come from BoundRift

- The **Tournaments** screen reads BoundRift's public API instead of TopDeck.gg. BoundRift gathers events from Riot's PlayRiftbound platform, UVS Games, TopDeck.gg and China's official events, so the list is current (TopDeck.gg only held the few events organisers ran there). No API key is needed; the `TOPDECK_API_KEY` secret is no longer used and can be deleted.
- **Events:** the last 60 days of featured events (BoundRift's picks plus every 100+ player event), with type (Regional, Showdown, Skirmish …), platform and a live marker. Search finds any event by name or city; filter by type and size.
- **Top decks:** top-8 finishes with a published list, filterable by Legend and event size.
- **Event page:** standings with Legend and record, links to BoundRift and the organiser's page. PlayRiftbound events publish no decklists, so they show standings only, and the page says so.
- **Deck page and Import to my decks** work as before. Imported decks link back to the event on BoundRift.

## 2026-12-15 — Tournament decks from TopDeck.gg

- First version of the Tournaments screen, reading TopDeck.gg's API (replaced the same day, above).

No schema changes.

## 2026-12-15 — Official errata from Riot, deck page side panels stacked

- **Errata & bans → Errata** now lists Riot's official errata: the daily card sync (and Settings → Sync now) reads every errata post on playriftbound.com (Origins, Spiritforged, Unleashed, Vendetta, Radiance — 67 cards today) and saves each card's before/after text, dated when Riot published it. Grouped by post, with a link to Riot's article. New posts are picked up automatically.
- Ban list re-checked against Riot's ban posts; "The Dreaming Tree" is listed as Riot names it ("Dreaming Tree"), and name matching ignores a leading "The".

- On the deck page, **Versions** and **Export & share** now sit directly under Cost in the right-hand column instead of in a separate row below the cards, which left a large empty gap. The value chart and match log use the full width underneath.

## 2026-12-15 — Renamed to Niwarift

No schema changes.

- The site is now called **Niwarift**: browser tab titles, sidebar and phone header, login page, installed-app name (home screen), offline page and the "Made with Niwarift" line on exported deck images.
- New **logo** (gold emblem: a blade in a ring on a stepped base): in the sidebar and phone header, on the login and offline pages, as the browser-tab icon (`favicon.ico`), as the home-screen app icons, and next to "Made with Niwarift" on exported deck images. The original is `assets/brand/niwarift-logo.webp`; `npx tsx scripts/make-icons.ts` regenerates every size from it.
- Technical names stay as they were so an existing install keeps working: the database file (`rift-ledger.db`), the `RIFT_LEDGER_OPEN` setting, the package name and the Fly.io app name.

## 2026-12-15 — Errata & bans updates itself

No schema changes.

- **Errata & bans** is now a read-only feed with All / Bans / Errata tabs. The manual "Add ruling" form is gone.
- **Bans:** every card on Riot's official Standard ban list, grouped by the date its ban started, with card art; tap one to open the card.
- **Errata:** the daily card sync now compares every card's rules text with the previous day's. A change is saved automatically as an erratum with a before/after word diff. Spacing-only changes are ignored; a sync where more than 40 cards change at once is treated as the card database reformatting and not recorded.
- The card-sync result now reports `errata` (how many were recorded).

## 2026-12-14 — Official ban list built in

No schema changes.

- Decks with cards on Riot's official Standard ban list now show as illegal (Decks list, deck page, shared deck, deck image), with "<card> is banned." for each. Previously only bans entered by hand under Errata & bans counted, so these decks showed "Legal".
- The list (`src/config/banList.ts`) has the waves of 31 Mar, 24 Jul, 18 Sep and 23 Nov 2026, cards and battlefields, each from its effective day.
- Bans and unbans entered under Errata & bans still work and are merged with the official list by date.
- Card names match loosely (case, apostrophes, "," vs "-"), so a small spelling difference in the card data doesn't hide a ban.
- The card page's "Banned" label uses the same list.

## 2026-12-14 — Market: value panel, filters and full movers table

No schema changes.

- **Market value panel** (bento layout) at the top of Market: the total value of every printing (one copy each, TCGplayer market), its change over the selected period, a chart of the total over time like the card page, the up/down split, and the biggest gain and biggest loss.
- **Filters** on Market: type, domain, printing (e.g. Overnumbered), finish, rarity and set. They apply to the value panel and both top-10 lists.
- **View all** under each list opens a full table of gainers or losers (`/dashboard/movers`) with the same filters, a name search, sort by value or %, and 50 rows per page.

## 2026-12-14 — Market dashboard: top 10 gainers and losers

Schema: one new index on PriceSnapshot (source, day) — migration `price_snapshot_source_day_index`. Additive only.

- New **Market** screen (`/dashboard`, first in the sidebar and the bottom bar; the app now opens here). It compares every printing's TCGplayer market price today with 1 day, 7 days (default) or 30 days ago and lists the **top 10 gainers** and **top 10 losers** ranked by value changed in your display currency, with the % change and old → new price. Each row opens the card page on that printing.
- Shows how many printings went up, down or stayed the same. If there isn't enough price history yet for a period, it says so; the daily price job adds a day each run.

## 2026-12-14 — Slimmed down: prices, decks, trade and errata only

No schema changes. Existing data is left in the database; the screens that used it are gone.

- **Removed screens:** Dashboard, Collection (orders, sales, set binder, bulk import), Meta, Events, Watchlist, News & Alerts, Sealed and Reports. The home page now opens **Cards**.
- **Card page:** no more Add to collection / Add purchase / Record sale, Your copies, Watch, "Import or buy local" or meta-deck chip. Prices, price history, local and manual prices, rules text, errata, rulings and printings stay.
- **Errata & bans** (`/rulings`, in the sidebar) replaces the rulings tab of News & Alerts: add and read errata, bans, unbans and rotations. Rulings no longer send alerts.
- **Decks:** ownership is gone ("You own", "Cost to complete", "Still to buy", "I own all of these"). The cost panel shows deck value and the budget build with its swaps. Legality, stats, versions, match log, share link, text export and image export are unchanged.
- **Trade:** haves no longer show "you own N".
- **Settings:** storage locations, data export/import and demo data are gone.
- The daily price job no longer records sealed-product prices or checks watch alerts. Every page no longer counts unread alerts, which saves a database query per page.
- Dependencies removed: `pdfkit`, `recharts`.

## 2026-11-13 — Events (Bangkok first)

Schema: new tables **Venue** and **Event** (migration `events_venues`). Additive only — no existing table changes, no data moves. Included in data export/import.

- New **Events** screen (sidebar, and More on phones): the Riftbound events you're keeping an eye on, split into **This week**, **Later** and **Past**, with Bangkok events shown first (a city switch appears once you add a venue outside Bangkok).
- **Add event**: name, official link, kind (suggests Nexus Night, Pre-Rift, Learn to Play, Open Play — free text), format, date and Bangkok start/end time, venue (pick a saved one or add a new one with area and map link), entry fee in THB, and whether you're going (Interested / Registered / Went / Skipped).
- Each event shows when it is ("Today", "In 2 days"), where, the fee, its **Event page** link, an **Add to calendar** file (.ics), and a status you can change in place.
- After an event: record your place, field size, wins–losses–draws and the deck you played (linked to the deck). The side panel sums up the year: events you went to, entry fees, best finish.
- Venues have their own page (area, address, map link, website, notes); deleting a venue keeps its events.
- Why events are entered by hand: Riot's terms forbid apps from reading the official event listings automatically (bots/scraping) and there's no public event API, so each event keeps its official link instead and **Find events** opens playriftbound.com.

## 2026-10-28 — Record the cards you already own (not purchases)

No schema changes.

- **Edit what I own** in the Set binder (also **Add cards I own** at the top of Collection): pick the binder new copies go in, then tap each card you have (+1 per tap, or − / +), find cards by name or number, filter All / Missing / Owned, and save once. Lowering a count removes copies — from that binder first, newest first.
- **Add to collection** (card page) and **Complete the set** now record cards you already own — pulled, traded or from before — with no order or seller, like pack pulls. The confirmation has an **Undo** that takes back exactly what was just added. "Add purchase" is still there for real purchases.
- **Track value from**: "Today's price" (default) starts gain/loss at zero today so you see how value moves from here; "No cost" counts the full value as gain.
- Card page → Your copies says "Already owned · since …" for these, and "Pulled" for pack pulls.

## 2026-10-28 — Take cards out of a binder, or remove them

- Card page → Your copies: each row now has a labelled **Binder** picker — choose **No binder** to take the copies out of their binder (they stay in your collection) — and a **Remove** button that takes unsold copies out of your collection (pick how many; asks first). Removed copies take their share of the cost with them; recorded sales are untouched; an order left empty is deleted.
- "Unassigned" is now called "No binder" everywhere.

## 2026-10-28 — Fix: "Application error" after Complete the set

No schema changes.

- Fixed: "Complete the set" on a big set could make the next page fail with "Application error" (database timeout, P1008). It saved cards one by one inside a transaction, which held SQLite's write lock while every page load also wrote to the database (making sure the owner and settings rows exist) — those writes timed out.
- Page loads no longer write: the owner and settings are read first and only created if missing.
- "Complete the set" and "I own all of these" save their cards in one bulk insert, so the lock lasts milliseconds.
- The server turns on SQLite WAL mode at start, so pages keep reading while something is being saved.
- Fixed: "Also move the cards I already own" skipped cards that weren't in any binder yet.

## 2026-10-28 — Add to collection, Complete the set

No schema changes (binders are your storage locations).

- **Add to collection** on every card page: adds the printing you're viewing — copies, condition, binder (or a new one), date, and cost at market price or not recorded — without the purchase form. It's saved as a one-line order ("Added: …"), so "View or undo" deletes it. "Add purchase" is still there for recording what you paid, the seller and shipping.
- **Complete the set** in the set binder: asks which binder (suggests a new one named after the set, e.g. "OGN", or the one you already have with that name) and adds one copy of every card from the checklist you're viewing (Base set or Every printing) that you don't have — normal finish where there is one, NM — as one order you can undo. Optionally moves the copies you already own from that set into the same binder.
- The binder checklist is now built in one shared place, so "Complete the set" fills exactly the slots the binder shows as missing.

## 2026-10-28 — Deck image: Chosen Champion beside the Legend

- The exported deck image now starts Legend → Chosen Champion → runes → battlefields, so the Champion sits right next to the Legend (in both "Deck order" and "By card type").

## 2026-10-28 — Every rune printing, from every set

No schema changes. Press **Sync now** in Settings (then **Update prices**) to pull them in.

- Riftcodex lists 30 rune printings (Origins, Vendetta, OP promos); TCGplayer lists 90. The catalogue sync now adds the runes Riftcodex is missing from TCGplayer — Spiritforged and Unleashed runes, Vendetta's alternate-art runes, and the OP promo runes (R0xc and the "Vendetta" ones) — matched by TCGplayer product id, so nothing is doubled and they're adopted automatically if Riftcodex adds them later.
- TCGplayer's rune suffixes are understood: "(R01a)" is alternate art; "(R01b)", "(R01c)" and "(Vendetta)" are promo printings of the same rune. Runes get their number from "R04" (as 4), so Radiance runes no longer show without a number.
- The printing picker lists printings oldest set first and names look-alikes apart ("Promo (R02c)" vs "Promo (Vendetta)").
- A few TCGplayer products have no picture: the picker shows them as a labelled tile, and the deck falls back to the card's normal art.
- Safety: if TCGplayer can't be reached during a sync, printings that came from it are kept instead of being removed as "gone upstream".

## 2026-10-28 — Battlefield pictures face the right way

- Fixed: Radiance battlefields (e.g. Hunters' Circle RAD-163) showed sideways and cropped. Their pictures come from TCGplayer, which stores battlefields upright, while Riftcodex stores them landscape. Card pictures now check which way each image faces and turn it to fit the frame — on the deck view and pop-up, card browser, card page, collection, binder, watchlist and dashboard.
- The deck image export now turns battlefields the same way as TCGplayer's upright form, so cards from both sources face the same way in the exported list.

## 2026-10-28 — Chosen Champion beside the Legend

- In the Cards view the Chosen Champion now has its own spot to the right of the Legend (Legend · Champion · Runes). It still counts toward the main deck, which reads "40/40 incl. Chosen Champion".

## 2026-10-28 — Pick a card's printing from the deck view

No schema changes (uses the existing per-line preferred printing).

- The card pop-up has a **Printing** section when a card has more than one: a thumbnail for each art (standard, alternate, overnumbered, signature…) plus a list of every printing with its price.
- Picking one swaps the art right away: the deck pictures, the pop-up, list thumbnails, the decks list (for the Legend), shared links and the image export all show the printing you chose. Its card number, price and cost to complete follow it. Save the deck to keep it.
- Cards you've set to a non-default printing get a small label (e.g. "Overnumbered · Foil").

## 2026-10-28 — Deck page shows card pictures

- Decks now open in a **Cards** view like Piltover Archive: Legend and Runes on top, then Battlefields, Main deck (Chosen Champion first) and Sideboard, each with a count against its target (12/12, 3/3, 40/40, 10/10) and a ×N badge on every card.
- Click any card to see its details: picture, type, rarity and domains, Energy / Power / Might, rules text, set and card number. In your own deck you can change the copies right there; the dialog also says how many you own.
- **List** toggle keeps the old rows (printing, proxies, sideboard moves). The choice is remembered; `?view=list` opens it directly.
- Shared deck links show the same picture view (no prices, no ownership).
- Right column: Stats now comes first, with Legality and Cost under it. The column no longer sticks while scrolling, so it scrolls smoothly with the page instead of waiting for the deck to end.

## Deck image options, sideboard 10, new stats panel (2026-10-28)

No schema changes.

- Deck image is always an **A4 page** (portrait, 1240 × 1754 px = 150 dpi); cards shrink to fit.
- Image **layout**: deck order, or **by card type** (Units / Gear / Spells, each with its copies;
  Legend, runes, battlefields and champion stay on top; sideboard last).
- Image **background**: six presets (Paper, White, Sand, Slate, Navy, Black) or any custom colour;
  text switches to light on dark backgrounds. Live preview in the export panel; the last choice is
  remembered on this device.
- **Sideboard** limit is now up to 10 cards (was exactly 0 or 8) — `gameRules.ts`, per the owner's
  update; still `TODO verify` whether it must be exactly 10.
- Deck **Stats** panel (styled after Piltover Archive): Cards / Avg energy / Avg power tiles; energy
  and power curves stacked by domain colour with a value axis, counts and a hover split; a Domains
  bar with chips ("2 active") and a Card types bar with chips ("3 types"). Because some domain colour
  pairs are close for colour-blind readers, segments have 2px gaps, every domain is named with its
  count, hovers list the split, and a screen-reader table carries the numbers.


## Deck image as a card grid (2026-10-28)

No schema changes.

- Deck → Export → **Image** now makes a card-grid PNG: Legend name above the deck name, legality and
  section counts, then every card's art with a ×N badge in deck order (Legend, runes, battlefields
  turned upright, chosen champion, main deck by cost), sideboard below. Frames take the card's domain
  colour. Light theme. **Preview** opens it in a new tab.
- Drawn on the server (`/decks/<id>/image`, next/og + IBM Plex) so card art from the card sites can be
  embedded — a browser canvas can't export images from other sites.


## "I own all of these" on decks (2026-10-28)

No schema changes.

- Deck cost panel: **I own all of these** adds every copy the deck needs that isn't in your
  collection yet — counting any printing you already own — as one order ("From deck: <name>").
  You pick the cost basis (market price, matching cost to complete, or not recorded) and the date.
  Proxied copies are left alone unless you tick that you have the real cards (which also clears the
  proxy marks). Undo by deleting the order. Works from the saved deck.


## Radiance in the catalogue (2026-10-28)

No schema changes.

- Riftcodex (the card database) doesn't list Radiance yet. The card sync now also reads TCGplayer's
  card data (via tcgcsv.com) for any full set Riftcodex is missing: name, type, domains, costs,
  might, text, tags, rarity, number, printing (alternate art, overnumbered, signature) and image.
  Radiance: 167 new cards plus 11 reprints, 333 printings, all with TCGplayer prices.
- When Riftcodex adds such a set, the sync switches those printings to Riftcodex's data in place
  (matched by TCGplayer product id), so lots, decks and watches keep working.
- Card pages built from TCGplayer data say so (costs show as numbers, not symbols).
- Bundles with only a few promo cards (Secret Garden, T1 Worlds bundles, Worlds Bundle 2025) are
  not added this way; Legacy (Jan 2027) will be once TCGplayer lists its cards.
- Radiance has no Standard rotation date yet (`TODO verify` in `config/rotation.ts`).


## Speed-ups (2026-10-28)

No schema changes.

- Date and money formatting reuse their formatters instead of building new ones on every call
  (`dayKey`, `formatMoney`, price stamps, report formatting). Loading a 900-card collection's lots
  went from ~120 ms to ~25 ms, and its card details from ~185 ms to ~60 ms.
- Collection list is paged (50 printings a page) with a "Find a card" box; totals still cover every
  matching card. A 900-printing collection page went from 2.7 MB / 1.6 s to ~170 KB / 0.2 s.
- A thin progress bar appears the moment you click a link, so a slow page never looks like a dead click.
- E2E: price fixtures are re-dated to "today" so the suite doesn't depend on when dev.db was synced;
  extra test servers are stopped with their whole process group.


## After Phase 5 — sign-in, bulk import, deploy (2026-10-26)

No schema changes.

### Added
- **Sign-in gate**: one owner password (`APP_PASSWORD`), signed 30-day session cookie (HMAC, httpOnly,
  Secure behind HTTPS), sign-in page, sign out in Settings, failed attempts slowed down. Share links,
  cron and PWA files stay public; private APIs answer 401. A production server without a password
  answers 503 with setup instructions (opt out with `RIFT_LEDGER_OPEN=1` on a trusted machine).
- **Bulk import** (Collection → Import): paste a list ("3 Jinx - Rebel", "OGN-202 foil") or upload a CSV
  (comma, semicolon or tab; template download; a Rift Ledger lots export imports as-is). Rows are
  matched by set + number, exact name, or a flagged best guess; the preview shows each match, what's
  ambiguous and what's not found. Missing prices use the market price (or 0, your choice). Saved as
  orders grouped by date, seller and currency; storage locations are created by name.
- **Deploy**: Dockerfile (SQLite on a `/data` volume), `fly.toml` (Singapore), start script that runs
  migrations and fills the catalogue on first boot, and a GitHub Actions daily sync.

### Changed
- Cron endpoints no longer trust the Host header to allow unauthenticated calls: without `CRON_SECRET`
  they run only in development or with `RIFT_LEDGER_OPEN=1`.


## Phase 5 — Extras (2026-10-26)

### Schema migrations
- `phase5_sealed_prices_trade_lists`: new `SealedPriceSnapshot` (daily sealed prices, unique on
  product + source + day) and `TradeListItem` (haves/wants); `SealedProduct` gains `manualPrice`,
  `manualCurrency`, `imageUrl`, `storageLocationId`; `Settings.tradeShareToken`. All additive; existing
  sealed rows copied unchanged.
- `phase5_sealed_manual_price_at`: `SealedProduct.manualPriceAt`, so a manual sealed price shows when
  it was set. Rows that already had a manual price get the migration time.

### Added
- Price job stores sealed product prices (packs, displays, cases, bundles) from TCGplayer.
- Sealed: add products (TCGplayer-linked or by name), positions with value, source and time, price
  history, manual price, delete.
- Pack/box opening: search-as-you-type pulls, live pulls-vs-paid result, then one lot per pull with its
  value-weighted share of the box cost (Example C). Opening page with cost ratio, pull stats by rarity
  and special printings, and undo.
- Dashboard: sealed value and cost are in the totals and the value chart; new "Cards vs sealed" breakdown.
- Set completion binder: grid per set, owned vs missing, % complete, cost to complete, base set or
  every printing.
- Trade: two-sided calculator (condition-adjusted, prices match card pages), haves & wants lists with a
  read-only share link.
- Reports: collection value report as PDF (totals by set, top 50 cards with images, graded, sealed,
  valuation source and dates) and CSV; total equals the dashboard.
- Settings → Your data: full JSON export (importable into a fresh database), lots CSV, sales CSV, import.
- PWA: PNG + maskable icons, Apple touch icon, shortcuts, service worker with an offline page.
- Sealed, Trade and Reports appear in the navigation.

### Fixed
- The card picker no longer pulls focus back after a pick if you've already moved to another field.


## Phase 4 — Rulings, alerts & meta (2026-10-26)

### Schema migration `phase4_rulings_watch_alerts_meta`
- `RulingEvent.setCode` (rotation rulings apply to a set), `WatchItem.lastSide` / `lastMoveAlertDay` /
  `deckId`, `Alert.dedupeKey` (unique per user), `MetaDeck.pendingImportLines`. All nullable or defaulted;
  no data rewritten. Generated with `prisma migrate diff` and applied with `migrate deploy`, because
  `migrate dev` needs an interactive terminal to accept the (harmless) uniqueness warning.

### Added
- News & Alerts: alerts inbox (unread badge in the nav), rulings feed, "Add ruling" for errata, bans,
  unbans and rotations, and a ruling page with the errata diff, affected cards you own/play and the
  30-days-before vs after price impact.
- A ruling alerts every user who owns an affected card or has it in a deck (one alert per ruling).
- Decks: "✕ X banned — deck no longer legal", "⚠ N cards errata'd on date" and "↻ N cards rotate in
  N months" badges, on the deck and the decks list. Bans feed the legality checker.
- Rotation: a set's date comes from its latest rotation ruling, else `config/rotation.ts`. Shown on
  cards ("OGN rotates in 14 months"), decks, and the dashboard (value of your cards that rotate, by date).
- Watchlist: watch any printing with a target (at or below / at or above), a ±% in 7 days move, and
  a pre-order price. Alerts fire when the price crosses the target (not every day it stays past it),
  checked after the daily price job and whenever you enter a manual or local price. Still-to-buy
  cards on a deck link to a watch that remembers the deck ("a card your deck needs").
- Pre-release: banner for sets in preview and for 4 weeks after each release; "price since release"
  (pre-order → week 1 → week 4 → now) on card pages.
- Meta ("What can I build?"): paste-import tournament lists with event, placement and date; each shows
  % owned, missing copies, cost to complete (normal and budget); sort by cheapest / % owned / newest,
  filter by Legend, domain and date; one-click copy to your decks. Cards show "in N meta decks".
- Phone navigation: four tabs (Dashboard, Collection, Decks, Alerts) plus a More menu.

### Fixed
- Bans dated "today" didn't apply until 19:00 Bangkok time (dates are now compared as calendar days).

### Tests
- 115 unit tests (watch crossing rules, errata diff, rotation, price impact, meta summary/sorting).
- 32 browser checks across Phases 1–4 (6 new).


## Phase 3 — Decks (2026-10-26)

### Schema migration `phase3_deck_pending_import_lines`
- New `Deck.pendingImportLines` (JSON, default `[]`): decklist lines an import couldn't match, kept
  so they can be fixed later. Existing decks get an empty list.

### Game rules
- `src/config/gameRules.ts` now cites Riftbound Core Rules §103 (via RiftJudge) for every value:
  1 Legend, 1 Chosen Champion matching the Legend's tag, main deck ≥ 40 incl. champion, 3 copies per
  name (champion and sideboard included), ≤ 3 Signature cards sharing the Legend's tag, 12 runes,
  3 unique battlefields, domain identity from the Legend. Sideboard 0 or 8 comes from riftbound.gg's
  official deckbuilding guide (still `TODO verify` against the tournament rules).

### Added
- Deck builder: sections for Legend, Chosen Champion, main deck, runes, battlefields, sideboard;
  add cards by typing (Enter adds one); steppers; move a copy to/from sideboard; make Chosen Champion.
- Live legality checker: one specific, actionable message per broken rule, with the offending
  cards marked in the list.
- Cost panel: deck value, owned vs missing, cost to complete (Example D), budget build at the
  cheapest printing of each card with every swap and its saving, still-to-buy list.
- Proxies / borrowed copies: count for legality, never as owned.
- Per-card "printing to price" choice.
- Stats: energy curve, type and domain split, average energy.
- Versions: every save records a snapshot and a "−2 X, +2 Y" diff; restore any version.
- Paste-a-decklist import: tolerant of common formats and typos; unmatched lines are kept and listed
  with suggestions to fix or dismiss.
- Export: text (round-trips through the importer), CSV with printings and prices, PNG image of the list.
- Read-only share link (no prices, collection or owner shown).
- Match log with win rate overall and by opponent Legend.
- Deck value over time.
- Card page: "Add to deck" and "In your decks".

### Fixed
- Search index kept multi-word champion tags ("Master Yi") intact.
- Match form: a fast second entry could be lost while the previous one saved.

### Tests
- 102 unit tests incl. Example D, a break-and-fix test for every rule, budget ≤ normal, import, diff, win rates.
- 26 browser checks across Phases 1–3 (7 new for decks).


## Phase 2 — Portfolio (2026-10-26)

### Schema migration `phase2_variant_key_tcg_products_lot_total`
- `CardVariant.sourceId` no longer unique; new unique `variantKey` (printing|finish|language|grading|grade),
  backfilled as `sourceId|NORMAL|EN||`. Lets one printing exist as both Normal and Foil.
- New `TcgProduct` table (TCGplayer catalogue: finishes sold, single vs sealed).
- New `Lot.landedTotal` (exact landed cost of a lot), backfilled as `landedUnitCost × quantity`.
- Applied with a Prisma migration; no rows lost (1,451 variants before and after).

### Added
- Purchases: one form for a single card or a whole TCGplayer + forwarder order, with live landed-cost
  preview; landed cost allocated by value (Example A). Order receipt page with per-line landed cost.
- Sales: FIFO consumption with a live preview of which copies are sold and the realized P/L (Example B).
- Collection: positions with cost, value (with source + time), P/L, storage location; filter by
  location and set; move copies between locations from the card page.
- Prices: TCGplayer via tcgcsv.com (daily, free), local Thailand price reports (THB, where seen, when),
  manual override per printing. Daily idempotent price job + cron endpoint + "Update prices now".
- Finish reconciliation from TCGplayer data: 704 printings corrected to foil-only, 454 foil variants added.
- FX: daily USD→THB/EUR from Frankfurter (ECB) with per-currency override; display in THB/USD/EUR (Example E).
- Dashboard: market value, cost basis, unrealized, realized, today's change; portfolio value vs cost
  basis chart (1W–ALL) with crosshair tooltip and table view; top gainers/losers by % or amount;
  biggest positions; breakdowns by set, rarity, domain, printing, finish, language, graded/raw;
  valuation source switcher.
- Card page: price headline, every source with its timestamp, multi-source price chart,
  "Import or buy local?" (TCGplayer × your average landed-cost ratio vs latest local price), your copies.
- Condition multipliers (NM/LP/MP/HP/DMG) in Settings.
- Load demo data: a separate demo account (6 months of history, 4 orders, a sale, local reports) on
  real cards, with its own DEMO price source and a persistent banner; never mixes with your data.
- Chart palette validated for colour-blind separation; manual-override line uses a dashed neutral
  encoding because no fourth hue clears every pair.

### Tests
- 62 unit tests incl. Examples A, B, E, FIFO edge cases, history/movers, import-vs-local, finish planner.
- Browser tests now run on an isolated copy of the database (`prisma/e2e.db`); 11 new Phase 2 checks.


## Phase 1 — Foundation (2026-10-26)

### Added
- Next.js 15 (App Router) + TypeScript + Tailwind v4 project, Prisma 6 on SQLite, Vitest, Playwright.
- Full Prisma domain schema for all phases (catalogue, prices, orders/lots/sales, sealed, decks,
  meta, rulings, alerts, watchlist, settings). Money is integer minor units + currency everywhere.
- Riftcodex card-data provider with Zod validation, pagination, timeouts and 429/5xx backoff.
- Idempotent catalogue sync (`npm run sync:cards`, Settings → Sync now, `/api/cron/sync-cards`):
  8 sets, 938 cards, 1,451 printings as of today. Re-running creates no duplicates; vanished
  printings are removed only if nothing references them.
- Typo-tolerant search (word-level optimal-string-alignment scoring) — "jinks", "yasou",
  "mastr yi honned", "kaisa" all find the right card.
- Cards page: search-as-you-type, set/type/domain filters, paged grid.
- Card detail page: hero art, ticker, type line, domain chips, Energy/Might/Power, rules text
  (keywords and rune/energy/might/exhaust icons rendered safely — no upstream HTML injected),
  flavour, every printing with its own art, ticker, rarity and TCGplayer link.
- ⌘K / Ctrl+K palette for cards, sets and storage locations.
- Settings: storage locations (create / edit / delete, validated) and catalogue status.
- Light-mode design tokens, left rail (desktop) + bottom tab bar (phone). Unbuilt screens are shown
  as non-link "P2…P5" rows, never as links.
- `gameRules.ts`, `rotation.ts`, `domains.ts` config files (values marked `TODO verify`).
- PWA manifest + icon.

### Tests
- 20 unit tests (grouping, variant art mapping, rules-text parser incl. HTML-injection case,
  search ranking against typos).
- 8 Playwright checks covering every Phase 1 Definition of Done item.
