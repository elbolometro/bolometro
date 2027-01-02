import { describe, expect, it } from "vitest";
import { listRumors, validateRumor } from "../worker/rumors.js";
import { handle } from "../worker/index.js";
import { createRepository } from "../worker/repository.js";
import examples from "../tests/fixtures/rumors/examples.json";

const base = examples.rumors;

describe("rumors", () => {
  it("accepts the fixtures", () => {
    for (const r of base) expect(validateRumor(r)).toEqual([]);
  });
  it("rejects missing sources, http, tracking, long text, stored expired", () => {
    const r = base[1];
    expect(validateRumor({ ...r, sources: [] })).toContain("sources");
    expect(validateRumor({ ...r, sources: [{ ...r.sources[0], url: "http://a.example/" }] })).toContain("sources");
    expect(validateRumor({ ...r, sources: [{ ...r.sources[0], url: "https://a.example/?utm_source=x" }] })).toContain("sources");
    expect(validateRumor({ ...r, summary: { es: "x".repeat(201), en: "ok" } })).toContain("summary");
    expect(validateRumor({ ...r, status: "expired" })).toContain("status");
  });
  it("accepts a sale date with or without the hour and rejects the rest", () => {
    for (const ok of ["2026-12-30", "2026-12-30T13:00", undefined]) expect(validateRumor({ ...base[1], on_sale_at: ok })).toEqual([]);
    for (const bad of ["30/12/2026", "2026-02-31", "2026-12-30T25:00"]) expect(validateRumor({ ...base[1], on_sale_at: bad })).toEqual(["on_sale_at"]);
  });
  it("lists only active ones by default and computes expiry", () => {
    expect(listRumors(base, "2026-12-12").map((r) => r.id)).toEqual(["ejemplo-gira-oficial", "ejemplo-album-medios"]);
    const all = listRumors(base, "2027-03-01", true);
    expect(all.find((r) => r.id === "ejemplo-album-medios").status).toBe("expired");
    expect(listRumors(base, "2027-03-01").length).toBe(0);
  });
  it("serves GET /api/rumors", async () => {
    const repository = createRepository({ bands: [], styles: [], coords: { cities: [], venues: [] }, rumors: base });
    const get = async (q) => handle(new Request(`https://x.test/api/rumors${q}`), { ASSETS: { fetch: () => new Response("") } }, { repository, now: new Date("2027-03-01T12:00:00Z"), cache: null });
    const res = await get("");
    expect(res.status).toBe(200);
    expect((await res.json()).rumors).toEqual([]);
    expect((await (await get("?all=1")).json()).rumors.length).toBe(3);
    expect((await get("?all=2")).status).toBe(400);
  });
});
