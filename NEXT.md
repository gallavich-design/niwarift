# Next

Open items for what the site does today: card prices, the Market dashboard, cards and errata, decks
(with image export), trades and tournament decks.

## Accounts
- **Multi-user accounts (Auth.js)** — the site is protected by one owner password (`APP_PASSWORD`).
  Every user-owned table already has `userId`, so real accounts can be added if more than one person
  ever needs their own decks and trade lists.

## Prices
- **Cardmarket prices** — a legitimate public route exists (Cardmarket's price-guide download, game 22
  = Riftbound, keyed by Cardmarket expansion ids that Riftcodex already maps), but products carry no
  collector number, so matching is by set + name and is ambiguous for alt arts. Plan: match only
  unambiguous products, list the rest for manual linking.
- Historical FX: values convert at the latest rate.
- Market movers use near-mint prices (condition multipliers apply to trade totals, not to moves).
- Small TCGplayer promo bundles that Riftcodex doesn't list (Secret Garden, T1 Worlds Champion bundles,
  Worlds Bundle 2025) aren't in the catalogue. Full sets missing from Riftcodex come from TCGplayer's
  data until Riftcodex adds them.
- Catalogue sync runs ~60 s (network-bound). Fine daily; could fetch pages in parallel.

## Decks
- **Piltover Archive import** — `piltoverarchive.com/api/external/v1/decks` answers, but the site's
  robots.txt disallows `/api/`, so it isn't used. Ask the site owners for permission or a key; until
  then, paste the list or import from Tournaments (BoundRift).
- Tokens (e.g. "Gold // Buff") can be added to a deck; the Core Rules text read for §103 doesn't
  state they're excluded, so the validator doesn't invent a rule. Revisit with the full rules.

## Errata & bans
- New bans are added to `src/config/banList.ts` by hand when Riot announces them (Riot publishes no
  feed). Errata are read from Riot's errata posts and from nightly card-text changes.

## Tournaments
- Events run on Riot's PlayRiftbound platform publish standings but no decklists.

## Hosting
- The Docker image includes dev dependencies (for `tsx` first-run and sync scripts); a slimmer
  standalone image is possible.
- Prisma `migrate dev` stops on warnings in a non-interactive shell; schema changes with warnings are
  generated with `prisma migrate diff` and applied with `migrate deploy`.

## Verify before relying on them (`TODO verify`)
- `src/config/gameRules.ts` — sourced from Core Rules §103 on 2026-10-26; only the sideboard size (up
  to 10 — confirm whether it must be exactly 10) is still `TODO verify`.
- `src/config/rotation.ts` — rotation dates and which set codes count as Sets 1–5.
- `src/config/domains.ts` — domain hues vs official iconography.

## Future (not scheduled)
- Camera scanning to look up cards by photo.
