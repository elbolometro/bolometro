import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("web/src/styles.css", "utf8");
const html = readFileSync("web/index.html", "utf8");
const es = JSON.parse(readFileSync("web/src/locales/es.json", "utf8"));
const en = JSON.parse(readFileSync("web/src/locales/en.json", "utf8"));

describe("BOLO-157: mejoras con CSS/HTML nativos", () => {
  it("equilibra titulares y pule prosa", () => {
    expect(css).toMatch(/h1, h2, h3 \{ text-wrap: balance; \}/);
    expect(css).toMatch(/\.prose, \.notes \{ text-wrap: pretty; \}/);
  });
  it("nav#extras tiene nombre accesible traducido", () => {
    expect(html).toMatch(/<nav id="extras" aria-label="[^"]+" data-i18n-aria-label="extrasAriaLabel">/);
    expect(es.extrasAriaLabel).toBeTruthy();
    expect(en.extrasAriaLabel).toBeTruthy();
  });
  it("el tema declara color-scheme en el CSS generado", () => {
    expect(readFileSync("scripts/build-tokens.mjs", "utf8")).toContain("color-scheme: light dark;");
  });
});
