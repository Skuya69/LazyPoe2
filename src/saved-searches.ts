// Saved searches: a price check's search kept under a name, to open it again on the official trade
// site with every filter filled in (its live search can then be turned on there). LazyPoe2 only
// opens the page: it watches nothing and sends nothing by itself.

import { getSettings, saveSettings, type SavedSearch } from "./settings";

export const MAX_NAME = 80;

/** The list with this search added at the top; the same name replaces the one before. */
export function withSearch(list: readonly SavedSearch[], name: string, query: object, id: string): SavedSearch[] {
  const clean = name.trim().slice(0, MAX_NAME);
  if (!clean) return [...list];
  return [{ id, name: clean, query }, ...list.filter((s) => s.name.toLowerCase() !== clean.toLowerCase())];
}

// Read again just before each change: the overlay and the options can both change the list.
const current = async () => (await getSettings()).savedSearches ?? [];
export const saveSearch = async (name: string, query: object) =>
  saveSettings({ savedSearches: withSearch(await current(), name, query, crypto.randomUUID()) });
export const deleteSearch = async (id: string) => saveSettings({ savedSearches: (await current()).filter((s) => s.id !== id) });
