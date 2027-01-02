// The 3D engine draws in a browser; this covers what does not need WebGL.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const MOTOR = "rrss/bolazo/rumores/motor/";
const leer = (f) => readFileSync(MOTOR + f, "utf8");
const brand = JSON.parse(readFileSync("tokens/brand.json", "utf8")).brand;

describe("Bolazo keeps its identity in the reels", () => {
  const codigo = leer("bolazo.js");
  const bloque = codigo.split("export const LOOKS = {")[1].split("\n};")[0];
  const looks = [...bloque.matchAll(/^ {2}(\w+): \(\) => \((\{.*\})\),$/gm)].map(([, nombre, texto]) => [nombre, texto]);

  it("every look wears a festival hat or bandana", () => {
    expect(looks.length).toBeGreaterThanOrEqual(5);
    expect(looks.length).toBe(bloque.trim().split("\n").length);
    for (const [nombre, texto] of looks) expect(texto, nombre).toMatch(/gorro: \[|banda: "/);
    expect(looks[0][0]).toBe("pescador");
  });
  it("the looks only use brand colors", () => {
    for (const [nombre, texto] of looks) {
      const colores = [...texto.matchAll(/(?:zapas|rayas|banda|rinonera): "(\w+)"/g)].map((m) => m[1]);
      const gorro = texto.match(/gorro: \["(\w+)", "(\w+)"\]/);
      for (const c of [...colores, ...(gorro?.slice(1) ?? [])]) expect(brand, `${nombre}: ${c}`).toHaveProperty(c);
    }
  });
  it("the pick earring is put on once, always", () => {
    const vestir = codigo.split("function vestir(")[1].split("\n}\n")[0];
    const antes = vestir.split("if (look.")[0];
    expect(antes).toContain('pendiente.name = "pendiente"');
    expect(antes).toContain("PUA()");
    expect(codigo.match(/PUA\(\)/g)).toHaveLength(1);
    expect(codigo).toContain("const pendiente = vestir(cuerpo, look);");
  });
  it("there is a single voice", () => {
    const voz = leer("voz.py");
    expect(voz.match(/\bVOZ\b/g)).toHaveLength(2); // the constant and its only use
    expect(voz).toMatch(/g\.sid, [^=]*= VOZ,/);
  });
});

describe("the script cannot inject anything in the page", () => {
  it("texts go in as text", () => {
    for (const f of ["reel.js", "base.js", "bolazo.js", "objetos.js", "decorados.js", "planos.js"]) {
      expect(leer(f), f).not.toMatch(/innerHTML|insertAdjacentHTML|document\.write|eval\(/);
    }
  });
});
