import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { montar, ritmo, sonido } from "../rrss/bolazo/rumores/motor/montar.mjs";

const DIR = "rrss/bolazo/rumores/guiones";
const guiones = readdirSync(DIR).map((f) => JSON.parse(readFileSync(join(DIR, f), "utf8")));

describe("reels de rumores", () => {
  it.each(guiones.map((g) => [g.id, g]))("%s dura lo justo y el remate cae dentro de su escena", (_id, guion) => {
    const g = ritmo(guion);
    expect(g.total).toBeGreaterThan(15);
    expect(g.total).toBeLessThan(28);
    let fin = 0;
    for (const e of g.escenas) {
      expect(e.ini).toBeCloseTo(fin, 2);
      expect(e.golpe).toBeGreaterThan(e.ini);
      expect(e.golpe).toBeLessThan(e.ini + e.dur);
      fin = e.ini + e.dur;
    }
    const s = sonido(g);
    expect(s.musica.reduce((n, [a, z]) => n + z - a, 0)).toBe(g.golpes);
    expect(s.fx.every(([t]) => t >= 0 && t < g.total)).toBe(true);
  });
  it("un guion no puede salirse de su <script>", () => {
    const dir = mkdtempSync(join(tmpdir(), "reel-"));
    montar({ ...guiones[0], banda: "</script><script>alert(1)" }, dir);
    expect(readFileSync(join(dir, "index.html"), "utf8")).not.toContain("<script>alert(1)");
  });
});
