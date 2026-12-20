# Trade filters, stat groups and saved searches (fork)

**Why:** the price check should ask for what the official PoE2 trade site can ask for, stay in
English, and not put the user's account at risk. Game version: 1.0.0c.

## What the user gets

- **More filters** (collapsed, badge with the number of active filters, one-click reset):
  - open modifiers: Empty Prefixes, Empty Suffixes, Empty Modifiers (min / max);
  - item: Item Level, Quality, Rune Sockets (min / max); Corrupted, Mirrored, Sanctified,
    Fractured, Desecrated (Any / Yes / No);
  - trade: Listings status, Listed age, Buyout Price (currency, min / max), Collapse by account.
- **Add modifier** with autocomplete: type "all spell", pick with the arrows, Enter confirms.
- **Groups** for added modifiers: And, Not, Count (at least N). The item's own ticked modifiers
  can also be searched as "at least N of them".
- **Saved searches**: name the current search; one click opens it on the official trade site with
  every filter filled in, ready for the site's own live search. Listed in the price check and in
  the options.

## Rules

- Untouched filters leave the query exactly as before. Corrupted starts at the item's own state,
  the status at the option's. A new item resets everything.
- Changing a filter sends nothing. Requests go out when the price check opens (as before, and as
  Exiled Exchange 2 does) and on "Search prices", inside the existing rate limiter.
- No live search inside the app, no travel to a seller, no trade-site login (POESESSID): removed.
- Screen read: one capture per key press. Labels go after 20 s or when the game loses focus.
- English by default. The fork never offers the original project's updates.

## Approaches considered

1. Browser only: the letter of GGG's policy; no prices in the overlay.
2. **Chosen by the user: as Exiled Exchange 2** — prices in the overlay through the trade site's
   undocumented API, rate limited, no login. Formal risk remains and is documented in the README.
3. As upstream, with login and travel: rejected, it acts on the account.

The modifier list is bundled (`src/data/trade-stats.json`, from `/api/trade2/data/stats`) rather
than fetched at run time: no extra requests, works offline; `npm run data:stats` refreshes it.
