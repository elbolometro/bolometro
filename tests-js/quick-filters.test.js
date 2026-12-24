import { describe, expect, it } from "vitest";
import { chipCounts, chipParams, readChips, toggleChip } from "../web/src/quick-filters.js";
import { filterConcerts, readFilters, sanitizeFilters, writeFilters } from "../web/src/filters.js";

// Fixed clock: Wednesday 2027-03-10 (weekend = 12-14)
const NOW = new Date("2027-03-10T10:00:00+01:00");
const c = (slug, date, extra = {}) => ({ slug, date, city: "Burgos", bandSlug: slug, artist: slug, venue: "Sala", ticketUrl: "https://tickets.example.org/x", ...extra });
const concerts = [c("a", "2027-03-13"), c("b", "2027-03-20", { ticketUrl: null }), c("d", "2027-04-02")];

describe("chip <-> URL", () => {
  it("each chip maps to params and reads back", () => {
    expect(chipParams("weekend", NOW)).toEqual({ from: "2027-03-12", to: "2027-03-14" });
    expect(chipParams("soon", NOW)).toEqual({ venta: "soon" });
    expect(chipParams("favorites", NOW)).toEqual({ onlyFavorites: true });
    const f = toggleChip({ city: "Burgos" }, "weekend", NOW);
    expect(writeFilters(f)).toBe("?ciudad=Burgos&from=2027-03-12&to=2027-03-14");
    expect(readChips(readFilters(writeFilters(f)), NOW)).toEqual(["weekend"]);
    expect(toggleChip(f, "weekend", NOW)).toEqual({ city: "Burgos" });
  });

  it("sale chips exclude each other and the rest combine", () => {
    let f = toggleChip({}, "on_sale", NOW);
    f = toggleChip(f, "soon", NOW);
    expect(f.venta).toBe("soon");
    f = toggleChip(toggleChip(f, "weekend", NOW), "favorites", NOW);
    expect(readChips(f, NOW).sort()).toEqual(["favorites", "soon", "weekend"]);
    expect(writeFilters(f)).toContain("venta=soon");
  });

  it("an invalid sale value is dropped", () => {
    expect(readFilters("?venta=zzz").venta).toBeUndefined();
    expect(sanitizeFilters({ venta: "zzz" }, { cities: [] }).venta).toBeUndefined();
    expect(sanitizeFilters({ venta: "limited" }, { cities: [] }).venta).toBe("limited");
  });
});

describe("counts", () => {
  it("counts what each chip would leave, including zeros", () => {
    const counts = chipCounts(concerts, {}, ["a"], NOW);
    expect(counts).toEqual({ weekend: 1, on_sale: 2, soon: 0, limited: 0, favorites: 1 });
    expect(filterConcerts(concerts, { venta: "on_sale" }, [], NOW)).toHaveLength(2);
  });
});
