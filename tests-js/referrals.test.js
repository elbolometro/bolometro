// BOLO-140: visits arriving from social networks (?ref=), counted without cookies or personal data.
import { describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { applyRef, emptyCounters, MetricsDO } from "../worker/metrics.js";
import { createRepository } from "../worker/repository.js";

const BASE = "https://bolometro.example";
const NOW = new Date("2026-12-02T10:00:00Z");
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 Instagram 360.0";
const repository = createRepository({
  bands: [{ slug: "alfa", name: "Alfa", styles: { primary: "jazz" }, sources: [], concerts: [] }],
  styles: [{ slug: "jazz", parent: null }],
});
const HTML = '<!doctype html><html lang="es"><head><title>x</title><link rel="canonical" href="x"></head><body><div id="listing"></div></body></html>';
const env = () => ({
  CF_VERSION_METADATA: { id: "v1" },
  ASSETS: { fetch: vi.fn(async () => new Response(HTML, { headers: { "content-type": "text/html" } })) },
});
function store() {
  let refs = {};
  return {
    recordRef: vi.fn(async (ref, day) => { refs = applyRef(refs, ref, day); }),
    refs: async () => refs,
    counters: async () => emptyCounters(),
  };
}
const request = (path, { method = "GET", ...headers } = {}) =>
  new Request(BASE + path, { method, headers: { "user-agent": UA, accept: "text/html", ...headers } });
const get = (metrics, path, init, options = {}) => handle(request(path, init), env(), { now: NOW, repository, metrics, cache: null, ...options });

describe("Worker: ?ref=", () => {
  it.each(["/?ref=instagram", "/en?ref=instagram", "/bands/alfa?ref=instagram"])("counts %s once", async (path) => {
    const s = store();
    await get(s, path);
    expect(s.recordRef).toHaveBeenCalledExactlyOnceWith("instagram", "2026-12-02");
  });

  it("uses the Madrid day and waitUntil", async () => {
    const s = store();
    const waitUntil = vi.fn();
    await get(s, "/?ref=instagram", {}, { now: new Date("2026-12-02T23:30:00Z"), waitUntil });
    expect(s.recordRef).toHaveBeenCalledWith("instagram", "2026-12-03");
    expect(waitUntil).toHaveBeenCalledOnce();
  });

  it.each([
    ["navigation forwarded by the service worker", { "sec-fetch-dest": "empty", "sec-fetch-mode": "navigate" }],
    ["Cubot phone in the Instagram browser", { "user-agent": "Mozilla/5.0 (Linux; Android 13; CUBOT KingKong) Instagram 300.0" }],
  ])("counts: %s", async (_, headers) => {
    const s = store();
    await get(s, "/?ref=instagram", headers);
    expect(s.recordRef).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["unknown ref", "/?ref=tiktok"], ["case", "/?ref=Instagram"], ["empty", "/?ref="], ["no ref", "/"],
    ["HEAD", "/?ref=instagram", { method: "HEAD" }], ["POST", "/?ref=instagram", { method: "POST" }],
    ["prefetch", "/?ref=instagram", { "sec-purpose": "prefetch" }],
    ["prerender", "/?ref=instagram", { "sec-purpose": "prefetch;prerender" }],
    ["bot", "/?ref=instagram", { "user-agent": "Googlebot/2.1" }],
    ["link preview", "/?ref=instagram", { "user-agent": "facebookexternalhit/1.1" }],
    ["no user agent", "/?ref=instagram", { "user-agent": "" }],
    ["not a document", "/?ref=instagram", { "sec-fetch-dest": "empty" }],
    ["no html accept", "/?ref=instagram", { accept: "*/*" }],
    ["API", "/api/styles?ref=instagram"],
  ])("does not count: %s", async (_, path, init) => {
    const s = store();
    await get(s, path, init);
    expect(s.recordRef).not.toHaveBeenCalled();
  });

  it("counts cache hits too, keeping the same key, body and a canonical without ref", async () => {
    const s = store();
    const entries = new Map();
    const cache = {
      match: async (req) => entries.get(req.url)?.clone(),
      put: async (req, res) => { entries.set(req.url, res.clone()); },
    };
    const plain = await (await get(s, "/", {}, { cache })).text();
    const first = await (await get(s, "/?ref=instagram", {}, { cache })).text();
    const second = await (await get(s, "/?ref=instagram", {}, { cache })).text();
    expect(entries.size).toBe(1);
    expect([first, second]).toEqual([plain, plain]);
    expect(first).toMatch(/rel="canonical" href="[^"?]+"/);
    expect(s.recordRef).toHaveBeenCalledTimes(2);
  });

  it("a failing store does not break the page", async () => {
    const s = { recordRef: () => { throw new Error("down"); } };
    expect((await get(s, "/?ref=instagram")).status).toBe(200);
  });

  it("GET /api/metrics exposes totals and days, newest first", async () => {
    const s = store();
    await s.recordRef("instagram", "2026-12-01");
    await s.recordRef("instagram", "2026-12-02");
    await s.recordRef("instagram", "2026-12-02");
    const body = await (await get(s, "/api/metrics")).json();
    expect(body.referrals).toEqual({
      totals: { instagram: 3 },
      days: [{ date: "2026-12-02", instagram: 2 }, { date: "2026-12-01", instagram: 1 }],
    });
  });

  it("MetricsDO /refs adds, prunes old days and leaves counters alone", async () => {
    const data = new Map();
    const object = new MetricsDO({ storage: { get: async (k) => data.get(k), put: async (k, v) => { data.set(k, v); } } });
    const post = (day) => object.fetch(new Request("https://metrics/refs", { method: "POST", body: JSON.stringify({ ref: "instagram", day }) }));
    await post("2026-01-01");
    await post("2026-12-02");
    expect(await (await object.fetch(new Request("https://metrics/refs"))).json()).toEqual({ "2026-12-02": { instagram: 1 } });
    expect([...data.keys()]).toEqual(["refs"]);
  });
});
