// BOLO-153: quick filter chips <-> URL params (pure, no DOM)
import { presetRange } from "./date-range.js";
import { todayInMadrid } from "./shared/dates.ts";
import { filterConcerts } from "./filters.js";

/** [id, text key]. The three sale chips exclude each other. */
export const CHIPS = [["weekend", "preset_weekend"], ["on_sale", "chipOnSale"], ["soon", "chipSoon"], ["limited", "saleLimited"], ["favorites", "favoritesLink"]];

/** Filter params a chip sets. */
export function chipParams(id, now = new Date()) {
  if (id === "weekend") return presetRange("weekend", todayInMadrid(now));
  if (id === "favorites") return { onlyFavorites: true };
  return { venta: id };
}

/** Ids of the active chips. */
export function readChips(filters, now = new Date()) {
  const weekend = presetRange("weekend", todayInMadrid(now));
  return CHIPS.map(([id]) => id).filter((id) => (id === "weekend" ? filters.from === weekend.from && filters.to === weekend.to
    : id === "favorites" ? filters.onlyFavorites : filters.venta === id));
}

/** Filters after pressing a chip: removes it if active, else adds it (a sale chip replaces the previous one). */
export function toggleChip(filters, id, now = new Date()) {
  const next = { ...filters };
  const active = readChips(filters, now).includes(id);
  if (!active) return Object.assign(next, chipParams(id, now));
  for (const key of id === "weekend" ? ["from", "to"] : [id === "favorites" ? "onlyFavorites" : "venta"]) delete next[key];
  return next;
}

/** Count per chip: results left with that chip pressed (the current ones if it already is). */
export function chipCounts(concerts, filters, favorites = [], now = new Date()) {
  return Object.fromEntries(CHIPS.map(([id]) => {
    const on = readChips(filters, now).includes(id);
    const next = on ? filters : toggleChip(filters, id, now);
    return [id, filterConcerts(concerts, next, favorites, now).length];
  }));
}
