// @vitest-environment happy-dom
// BOLO-154: ticket_click / quick_filter: consent, allowlists, counters and panel.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyEvent, buildReport, CHIP_IDS, emptyCounters, PLACEMENTS, SALE_KINDS, validateEvent } from "../worker/metrics.js";
import { track } from "../web/src/analytics.js";
import { CONSENT_KEY, CONSENT_VERSION_KEY, hasVitalsConsent, needsReconsent, setConsent } from "../web/src/consent.js";
import { paintMetrics } from "../web/src/metrics-view.js";
import { CHIPS } from "../web/src/quick-filters.js";
import { renderSaleAction } from "../web/src/sale-view.js";
import { initI18n } from "../web/src/i18n.js";

const known = () => true;
const click = { name: "ticket_click", placement: "rail", sale_kind: "limited" };
const chip = { name: "quick_filter", chip: "soon" };

describe("worker: ticket_click and quick_filter", () => {
  it("accepts every value of the closed lists", async () => {
    for (const placement of PLACEMENTS) expect((await validateEvent({ ...click, placement }, known)).event).toBeDefined();
    for (const sale_kind of SALE_KINDS) expect((await validateEvent({ ...click, sale_kind }, known)).event).toBeDefined();
    for (const id of CHIP_IDS) expect((await validateEvent({ ...chip, chip: id }, known)).event).toBeDefined();
  });

  it.each([
    { ...click, placement: "footer" }, { ...click, sale_kind: "x" }, { ...click, band_id: "acdc" }, { ...click, chip: "soon" },
    { ...chip, chip: "acdc" }, { ...chip, placement: "row" }, { name: "visit", returning: true, favorites_count: 0, chip: "soon" },
  ])("rejects %o", async (body) => {
    expect((await validateEvent(body, known)).error).toBeDefined();
  });

  it("the lists match the front (chips and SaleKind)", () => {
    expect(CHIP_IDS).toEqual(CHIPS.map(([id]) => id));
    const source = readFileSync("web/src/shared/sale-state.ts", "utf8");
    const union = source.slice(source.indexOf("export type SaleKind"), source.indexOf("export type SaleAction"));
    expect(SALE_KINDS).toEqual([...union.matchAll(/"(\w+)"/g)].map((m) => m[1]));
  });

  it("counts them and keeps old stored counters working", async () => {
    let counters = { visits: 3 };
    for (const event of [click, click, chip]) counters = applyEvent(counters, event);
    const report = await buildReport(counters, () => null);
    expect(report.ticketClicks.byPlacement.rail).toBe(2);
    expect(report.ticketClicks.byKind.limited).toBe(2);
    expect(report.quickFilters.soon).toBe(1);
    expect(emptyCounters().clicks.placement.rail).toBe(0);
  });
});

describe("front", () => {
  let sent;
  beforeEach(() => {
    localStorage.clear();
    sent = [];
    vi.stubGlobal("fetch", vi.fn((_url, { body }) => { sent.push(JSON.parse(body)); return Promise.resolve(); }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends nothing without consent, and keeps older consent to favorites and vitals only", () => {
    track("ticket_click", { placement: "row", saleKind: "on_sale" });
    localStorage.setItem(CONSENT_KEY, "granted");
    localStorage.setItem(CONSENT_VERSION_KEY, "2");
    track("ticket_click", { placement: "row", saleKind: "on_sale" });
    track("quick_filter", { chip: "soon" });
    expect(sent).toEqual([]);
    expect(hasVitalsConsent()).toBe(true);
    expect(needsReconsent()).toBe(true);
  });

  it("with consent sends placement, sale kind and chip, never a slug", async () => {
    await initI18n("es");
    setConsent("granted");
    const state = { kind: "on_sale", buyUrl: "https://tickets.example/x" };
    const link = renderSaleAction({ slug: "acdc-madrid", artist: "AC/DC", date: "2099-01-01" }, state, { placement: "featured", track: false });
    link.addEventListener("click", (e) => e.preventDefault());
    link.click();
    track("quick_filter", { chip: "limited", slug: "acdc" });
    expect(sent).toEqual([
      { name: "ticket_click", favorites_count: 0, placement: "featured", sale_kind: "on_sale" },
      { name: "quick_filter", favorites_count: 0, chip: "limited" },
    ]);
    for (const body of sent) expect((await validateEvent(body, known)).error).toBeUndefined();
  });

  it("the panel shows clicks, reminders and chips from fixtures", async () => {
    await initI18n("es");
    let counters = emptyCounters();
    for (const event of [click, chip, { name: "reminder_add", channel: "ics", milestone: "presale" }]) counters = applyEvent(counters, event);
    const box = document.createElement("div");
    paintMetrics(box, await buildReport(counters, () => null));
    const rows = [...box.querySelectorAll(".usage-metrics tbody tr")].map((r) => [...r.cells].map((c) => c.textContent).join("="));
    expect(rows).toContain("Franja de la portada=1");
    expect(rows).toContain("Pocas entradas=1");
    expect(rows).toContain("Hito: preventa=1");
    expect(rows.some((r) => r.startsWith("metrics"))).toBe(false);
  });
});
