// @vitest-environment happy-dom
// BOLO-140: ?ref= leaves the URL; the panel and the privacy page explain the count.
import { describe, expect, it, vi } from "vitest";
import { stripRef } from "../web/src/ref.js";
import { paintMetrics } from "../web/src/metrics-view.js";
import { paintPrivacy } from "../web/src/privacy-view.js";
import { initI18n } from "../web/src/i18n.js";
import es from "../web/src/locales/es.json";

describe("front", () => {
  it("removes ref keeping filters, hash and history.state", () => {
    const hist = { state: { from: "/" }, replaceState: vi.fn() };
    stripRef({ pathname: "/en", search: "?g=a,b&ref=instagram&fav=1", hash: "#x" }, hist);
    expect(hist.replaceState).toHaveBeenCalledWith({ from: "/" }, "", "/en?g=a,b&fav=1#x");
    stripRef({ pathname: "/", search: "?ref=other", hash: "" }, hist);
    expect(hist.replaceState).toHaveBeenLastCalledWith({ from: "/" }, "", "/");
    stripRef({ pathname: "/", search: "?fav=1", hash: "" }, hist);
    expect(hist.replaceState).toHaveBeenCalledTimes(2);
  });

  it("panel shows visits per day, or that there is no data", () => {
    initI18n();
    const box = document.createElement("div");
    const base = { visits: 0, indicators: {}, counts: {}, topBands: [] };
    paintMetrics(box, { ...base, referrals: { totals: { instagram: 2 }, days: [{ date: "2026-12-02", instagram: 2 }] } });
    const section = box.querySelector(".referrals");
    expect(section.querySelector('tbody th[scope="row"]').textContent).toBe("2026-12-02");
    expect(section.querySelector("tbody td").textContent).toBe("2");
    paintMetrics(box, base);
    expect(box.querySelector(".referrals").textContent).toContain(es.metricsNoData);
  });

  it("privacy page explains the count", () => {
    initI18n();
    const box = document.createElement("div");
    paintPrivacy(box);
    expect(box.textContent).toContain(es.privacyRefText);
  });
});
