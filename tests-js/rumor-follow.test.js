// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from "vitest";
import { initI18n } from "../web/src/i18n.js";
import { installPopoverPolyfill } from "./helpers/popover-polyfill.js";
import { announceConfirmed, confirmedToAnnounce, follow, FOLLOW_KEY, isFollowing, parseFollows, readFollows, unfollow } from "../web/src/rumor-follow.js";
import { favorites } from "../web/src/favorites.js";
import { paintRumors } from "../web/src/rumors-view.js";

const rumor = { id: "alfa-gira", band: "grupo-alfa", kind: "tour", status: "rumor", reliability: "media", title: { es: "Gira 2027", en: "2027 tour" }, summary: { es: "x", en: "x" }, first_seen: "2026-12-01", checked_on: "2026-12-02", sources: [] };

beforeEach(() => { installPopoverPolyfill(); localStorage.clear(); initI18n(); document.body.innerHTML = ""; });

describe("rumor follow", () => {
  it("drops garbage and follows/unfollows, adding the band to favorites", () => {
    expect(parseFollows("nope")).toEqual([]);
    expect(parseFollows(JSON.stringify({ items: [{ id: "<x>", band: "a" }, { id: "ok", band: "b" }] }))).toEqual([{ id: "ok", band: "b", notified: false }]);
    expect(follow(rumor)).toBe(true);
    expect(isFollowing("alfa-gira")).toBe(true);
    expect(favorites.has("grupo-alfa")).toBe(true);
    expect(unfollow("alfa-gira")).toBe(true);
    expect(isFollowing("alfa-gira")).toBe(false);
  });
  it("detects only confirmed, not yet announced", () => {
    const f = [{ id: "a", band: "b", notified: false }, { id: "c", band: "b", notified: true }];
    const rs = [{ id: "a", status: "confirmed" }, { id: "c", status: "confirmed" }];
    expect(confirmedToAnnounce(f, rs).map((r) => r.id)).toEqual(["a"]);
    expect(confirmedToAnnounce(f, [{ id: "a", status: "rumor" }])).toEqual([]);
  });
  it("announces a confirmation once and does not fetch with nothing pending", async () => {
    const fetchFn = vi.fn(async () => ({ rumors: [{ ...rumor, status: "confirmed", confirmed_concert: "grupo-alfa-2027-03-01-madrid" }] }));
    expect(await announceConfirmed({ fetchFn })).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
    follow(rumor);
    expect(await announceConfirmed({ fetchFn })).toBe(true);
    expect(document.getElementById("toast").textContent).toContain("Gira 2027");
    expect(readFollows()[0].notified).toBe(true);
    expect(await announceConfirmed({ fetchFn })).toBe(false);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(FOLLOW_KEY)).toContain("notified");
  });
  it("paints a toggle button in the card, one click to leave", () => {
    const c = document.createElement("div");
    paintRumors(c, [rumor]);
    const b = c.querySelector("button.rumor-follow");
    expect(b.getAttribute("aria-pressed")).toBe("false");
    b.click();
    expect(b.getAttribute("aria-pressed")).toBe("true");
    b.click();
    expect(b.getAttribute("aria-pressed")).toBe("false");
  });
});
