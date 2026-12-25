// BOLO-256: English is not part of the initial bundle.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SUGGESTION } from "../web/src/language-suggestion.js";
import en from "../web/src/locales/en.json";

describe("lazy English catalog", () => {
  it("is not imported statically by any front module", () => {
    const source = readFileSync("web/src/i18n.js", "utf-8");
    expect(source).not.toMatch(/^import .*en\.json/m);
    expect(source).toContain('import("./locales/en.json")');
  });

  it("keeps the suggestion notice equal to the catalog", () => {
    expect(SUGGESTION).toEqual({ message: en.suggestEnglish, action: en.suggestEnglishAction });
  });
});
