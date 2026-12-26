// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { favorites } from "../web/src/favorites.js";
import { renderList } from "../web/src/render.js";

// the actions load in a lazy chunk
const loaded = () => vi.waitFor(() => expect(document.querySelector(".empty-actions button:not(:last-child)") ?? document.querySelector(".empty-soon h2")).not.toBeNull());
import { setLanguage, t } from "../web/src/i18n.js";

const concert = (slug, date, city, extra = {}) => ({ slug, date, fullDate: date, dateParts: { day: "1", month: "m", weekday: "w" }, isNext: false,
  daysLeft: null, timeInfo: "21:00", when: date, time: "21:00", timePending: false, city, venue: "Sala Uno", artist: slug, bandSlug: slug,
  ticketUrl: null, ...extra });
const view = (extra = []) => ({ updated: "2027-03-01", sources: [], concerts: [concert("a", "2027-03-20", "Burgos"), ...extra] });
let container;
const $$ = (s) => [...container.querySelectorAll(s)];
const button = (text) => $$("#no-concerts button").find((b) => b.textContent === text);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-03-10T10:00:00+01:00"));
  setLanguage("es", { storage: null });
  document.body.replaceChildren();
  container = document.createElement("div");
  document.body.append(container);
});
afterEach(() => vi.useRealTimers());

describe("useful empty state", () => {
  it("every active filter has a working remove button", async () => {
    const state = { filters: { city: "Burgos", q: "zzz", venta: "limited", from: "2027-05-01", to: "2027-05-31", onlyFavorites: true } };
    renderList(container, view(), state, { linkBands: true });
    await loaded();
    const labels = $$("#no-concerts button").map((b) => b.textContent);
    const remove = (filter) => t("emptyRemove", { filter });
    const names = [t("saleLimited"), t("onlyFavorites"), "Burgos", "zzz"].map(remove);
    expect(labels).toEqual(expect.arrayContaining([...names, t("emptyWiden")]));
    button(t("emptyRemove", { filter: "Burgos" })).click();
    await loaded();
    expect(state.filters.city).toBe("");
    button(t("emptyWiden")).click();
    await loaded();
    expect(state.filters.from).toBeUndefined();
    button(t("emptyRemove", { filter: t("saleLimited") })).click();
    expect(state.filters.venta).toBeUndefined();
    expect(state.filters.q).toBe("zzz");
  });

  it("says which filter leaves the list empty", async () => {
    renderList(container, view(), { filters: { city: "Burgos", venta: "limited" } }, { linkBands: true });
    await loaded();
    expect(document.querySelector(".empty-blocker").textContent).toBe(t("emptyBlocker", { filters: `«${t("saleLimited")}»` }));
    renderList(container, view(), { filters: { q: "zzz", venta: "limited" } }, { linkBands: true });
    await loaded();
    expect(document.querySelector(".empty-blocker").textContent).toBe(t("emptyBlockerCombo"));
  });

  it("keeps the focus on the pressed chip and repaints the favorites count", async () => {
    const two = view([concert("b", "2027-03-13", "Burgos")]);
    renderList(container, two, { filters: {} }, { linkBands: true });
    const chip = (id) => container.querySelector(`#quick-chips [data-chip="${id}"]`);
    expect(chip("favorites").textContent).toContain("0");
    favorites.add("b");
    expect(chip("favorites").textContent).toContain("1");
    chip("weekend").click();
    chip("favorites").click();
    expect(document.activeElement).toBe(chip("favorites"));
    favorites.remove("b");
  });

  it("shows the 3 nearest sales, and nothing without them", async () => {
    const soon = (slug, at) => concert(slug, "2027-06-01", "Burgos", { ticketUrl: "https://t.example/e", sale: { checked_on: "2027-03-10", on_sale_at: at } });
    renderList(container, view([1, 2, 3, 4].map((n) => soon(`s${n}`, `2027-03-1${n}T10:00`))), { filters: { q: "zzz" } }, { linkBands: true });
    await loaded();
    expect($$(".empty-soon li.concert")).toHaveLength(3);
    renderList(container, view([soon("far", "2027-05-01T10:00")]), { filters: { q: "zzz" } }, { linkBands: true });
    await loaded();
    expect($$(".empty-soon li.concert")).toHaveLength(1);
    renderList(container, view(), { filters: { q: "zzz" } }, { linkBands: true });
    await loaded();
    expect($$(".empty-soon li.concert")).toHaveLength(0);
  });
});
