// BOLO-154: every urgency text must come from a dated datum that is still current.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BACK_ON_SALE_DAYS, LIMITED_STALE_AFTER_DAYS, NEW_DAYS, SALE_STALE_AFTER_DAYS, saleState, saleTexts } from "../web/src/shared/sale-state.ts";
import { buildStrip } from "../web/src/ticket-strip.js";
import { addDays, daysBetween, todayInMadrid } from "../web/src/shared/dates.ts";

const now = new Date("2026-12-26T10:00:00Z");
const today = todayInMadrid(now);
const ago = (days) => addDays(today, -days);
const concert = { date: addDays(today, 90), time: "21:00", city: "Madrid", ticket_url: "https://tickets.example/x" };
const limited = (checkedOn) => ({ ...concert, ticket_check: { state: "ok", availability: "limited", checked_on: checkedOn } });
const reopened = (on) => ({ ...concert, history: [{ change: "status", from: "sold_out", to: "on_sale", on }] });
const keys = (c) => saleTexts(saleState(c, now), now).map((t) => t.key);

describe("urgency texts need a current datum", () => {
  it("«limited» disappears without a recent check", () => {
    expect(saleState(limited(ago(LIMITED_STALE_AFTER_DAYS)), now).kind).toBe("limited");
    for (const bad of [ago(LIMITED_STALE_AFTER_DAYS + 1), addDays(today, 1), undefined]) expect(saleState(limited(bad), now).kind).toBe("on_sale");
    expect(keys(limited(ago(30)))).not.toContain("saleLimited");
  });

  it("«back on sale» and «new» expire", () => {
    expect(saleState(reopened(ago(BACK_ON_SALE_DAYS)), now).kind).toBe("back_on_sale");
    expect(saleState(reopened(ago(BACK_ON_SALE_DAYS + 1)), now).kind).toBe("on_sale");
    expect(saleState({ ...concert, announced_on: ago(NEW_DAYS) }, now).isNew).toBe(true);
    expect(saleState({ ...concert, announced_on: ago(NEW_DAYS + 1) }, now).isNew).toBe(false);
  });

  it("presale, registration and sale countdowns need a future instant", () => {
    const past = `${ago(1)}T10:00`;
    const sale = { on_sale_at: past, presales: [{ starts_at: `${ago(3)}T10:00`, ends_at: past, registration_ends_at: `${ago(4)}T10:00` }] };
    expect(saleState({ ...concert, sale }, now).kind).toBe("on_sale");
    expect(buildStrip([{ ...concert, sale }], { now })).toEqual([]);
  });

  it("registration, presale and upcoming sale each come from their sale date", () => {
    const soon = `${addDays(today, 2)}T10:00`;
    const later = `${addDays(today, 5)}T10:00`;
    const cases = [
      ["registration_open", { presales: [{ starts_at: later, registration_ends_at: soon }] }],
      ["presale_open", { presales: [{ starts_at: `${ago(1)}T10:00`, ends_at: soon }] }],
      ["on_sale_soon", { on_sale_at: soon }],
    ];
    for (const [kind, sale] of cases) {
      const c = { ...concert, sale: { ...sale, checked_on: today } };
      expect(saleState(c, now).kind).toBe(kind);
      expect(buildStrip([c], { now }).length).toBeGreaterThan(0);
      expect(saleState({ ...concert, sale: {} }, now).kind).toBe("on_sale");
      for (const checked_on of [ago(SALE_STALE_AFTER_DAYS + 1), addDays(today, 1), undefined]) {
        const stale = { ...concert, sale: { ...sale, checked_on } };
        expect(saleState(stale, now).kind).toBe("unknown");
        expect(keys(stale)).toEqual(["saleUnknown"]);
        expect(buildStrip([stale], { now })).toEqual([]);
      }
    }
  });

  it("in the published data, every urgency text has a dated source", () => {
    const rootFiles = readdirSync("data").filter((f) => f.endsWith(".json"));
    const bandFiles = readdirSync("data/bands").filter((f) => f.endsWith(".json"));
    expect(bandFiles.length).toBeGreaterThan(0);
    const files = [
      ...rootFiles.map((f) => `data/${f}`),
      ...bandFiles.map((f) => `data/bands/${f}`),
    ];
    const all = files.flatMap((f) => JSON.parse(readFileSync(f, "utf8")).concerts ?? []);
    expect(all.length).toBeGreaterThan(0);
    for (const c of all) {
      const state = saleState(c, now);
      if (["presale_open", "registration_open", "on_sale_soon"].includes(state.kind)) expect(c.sale?.checked_on, JSON.stringify(c.sale)).toBeDefined();
      if (["presale_open", "registration_open", "on_sale_soon"].includes(state.kind)) expect(daysBetween(c.sale.checked_on, today)).toBeLessThanOrEqual(SALE_STALE_AFTER_DAYS);
      if (state.kind === "limited") expect(daysBetween(c.ticket_check.checked_on, today)).toBeLessThanOrEqual(LIMITED_STALE_AFTER_DAYS);
      if (state.kind === "back_on_sale") expect(c.history.some((h) => h.from === "sold_out" && daysBetween(h.on, today) <= BACK_ON_SALE_DAYS)).toBe(true);
      if (state.isNew) expect(daysBetween(c.announced_on, today)).toBeLessThanOrEqual(NEW_DAYS);
    }
  });
});
