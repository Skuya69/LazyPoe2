# Trade filters Implementation Plan

> Executed inline (superpowers:executing-plans), test first for the query logic.

**Goal:** official trade-site filters, stat groups with autocomplete, and saved searches.
**Architecture:** pure modules build the query and search the modifier list; small Vue components
edit one `ExtraFilters` object owned by `TradePanel.vue`; saved searches live in the settings.
**Tech Stack:** Vue 3, TypeScript, Vitest, Tauri 2 / Rust.
**Spec:** docs/superpowers/specs/2026-12-20-trade-filters-design.md

## Global Constraints
- No extra filter set → byte-identical query to upstream's.
- Filter ids exactly as `/api/trade2/data/filters` lists them.
- No request caused by editing a filter.

## Review Focus
- Min above max, empty or non-numeric boxes → bound ignored or sent as typed, never NaN.
- Count larger than the number of modifiers → capped, not zero results.
- A group left empty → not sent.
- A modifier the site lists under several ids → any of them matches.
- Gems (own query path) → the same item and trade filters apply.

### Task 1: `src/item/trade-filters.ts`
`ExtraFilters`, `emptyFilters()`, `activeFilters(f): number`, `applyFilters(query, f): object`.
Tests: every field's place in the query; defaults unchanged; groups; gems; the review focus.

### Task 2: `scripts/build-trade-stats.mjs`, `src/data/trade-stats.json`, `src/item/stat-search.ts`
`searchStats(text, limit): TradeStat[]`. Tests: "all spell" finds "# to Level of all Spell
Skills" first; word order free; options ("Allocates …"); no match → [].

### Task 3: `StatPicker.vue`, `MoreFilters.vue`, wired in `TradePanel.vue`
Replaces the separate payment-currency choice (moved to Buyout Price).

### Task 4: saved searches
`src/saved-searches.ts`, `SavedSearches.vue`, settings field `savedSearches` on both sides.

### Task 5: safety
Remove `trade_session.rs`, `trade_travel`, the login UI and permissions; single capture in
`labels.rs`; tests on both sides.

### Task 6: fork identity
English default, updater off, neutral user agent, README.

### Task 7: verify
`npm test`, `npm run build`, `cargo test`, `cargo clippy`, installer build, live query check.
