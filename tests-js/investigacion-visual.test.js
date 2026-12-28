import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext, Script } from "node:vm";
import { gzipSync } from "node:zlib";
import { describe, it } from "vitest";

const base = new URL("../docs/investigacion-visual/", import.meta.url);
const file = (name) => new URL(name, base);
const read = (name) => readFileSync(file(name), "utf8");
const html = read("index.html");
const css = read("cartel.css");
const report = read("comparativa.md");
const app = read("cartel.js");
const variants = ["bento", "glass", "neo", "parallax", "mesh"];
const context = {};
for (const name of ["locales/es.js", "locales/en.js", "muestra.js"]) {
  runInNewContext(read(name), context);
}

describe("visual research prototype", () => {
  it("links five variants to the agenda, filters, and details", () => {
    assert.deepEqual([...html.matchAll(/href="#(\w+)"/g)].map((match) => match[1]), variants);
    assert.doesNotThrow(() => new Script(app));
    for (const id of ["variant", "agenda", "concerts", "filter-sheet", "detail-sheet"]) {
      assert.ok(html.includes('id="' + id + '"'));
    }
    for (const locale of [context.visualEs, context.visualEn]) {
      assert.deepEqual(Object.keys(locale.descriptions), variants);
      for (const [, key] of html.matchAll(/data-text="(\w+)"/g)) {
        assert.ok(locale[key], key);
      }
    }
    assert.match(app, /hashchange", showVariant/);
    assert.match(app, /filterSheet\.showModal\(\)/);
    assert.match(app, /detailSheet\.showModal\(\)/);
  });

  it("keeps a stable sample of six concerts and two Barcelona entries", () => {
    const sample = context.visualSample;
    assert.equal(sample.length, 6);
    assert.equal(sample.filter((row) => row.city === "Barcelona").length, 2);
    assert.deepEqual(Array.from(sample, (row) => row.date), Array.from(sample, (row) => row.date).sort());
    for (const row of sample) {
      assert.ok(row.artist);
      assert.match(row.date, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(row.city);
      assert.ok(row.venue);
      assert.ok(row.source.startsWith("data/bands/"));
    }
  });

  it("uses local resources and adapts layout to available space", () => {
    for (const [, url] of (html + css).matchAll(/(?:src=|href=|url\()"([^"#]+)"/g)) {
      if (url.startsWith("?")) continue;
      const resource = file(url);
      assert.equal(resource.protocol, "file:");
      readFileSync(resource);
    }
    assert.match(html, /web\/public\/logo\.svg/);
    assert.match(css, /font-family: (Anton|Archivo)/);
    assert.match(css, /scroll-snap-type: x proximity/);
    assert.match(css, /overflow-x: auto/);
    assert.match(css, /@container \(min-width: 42rem\)/);
    assert.match(css, /max-block-size: 85dvh/);
    assert.match(css, /@media \(max-width: 40rem\)[\s\S]*?margin: auto 0 0/);
  });

  it("matches AA contrast pairs and the relief failure from the report", () => {
    const luminance = (hex) => {
      const weights = [0.2126, 0.7152, 0.0722];
      return hex.match(/../g).reduce((sum, pair, index) => {
        const channel = Number.parseInt(pair, 16) / 255;
        const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
        return sum + weights[index] * linear;
      }, 0);
    };

    for (const [front, back, expected, threshold] of [
      ["574c43", "d3dd9f", "5.80", 4.5],
      ["574c43", "e6e6e6", "6.68", 4.5],
      ["16120f", "e6e6e6", "14.92", 3],
      ["574c43", "efe7db", "6.79", 4.5],
      ["574c43", "fff6e8", "7.78", 4.5],
      ["16120f", "efe7db", "15.19", 3],
      ["ffffff", "9c2c19", "7.53", 4.5],
      ["2a37bb", "d3dd9f", "6.19", 3],
      ["d9cdbd", "efe7db", "1.28", 3],
    ]) {
      const [dark, light] = [luminance(front), luminance(back)].sort((a, b) => a - b);
      const ratio = (light + 0.05) / (dark + 0.05);
      assert.equal(ratio.toFixed(2), expected);
      assert.equal(ratio >= threshold, expected !== "1.28");
      assert.ok(report.includes(expected.replace(".", ",") + ":1"));
    }
    assert.match(css, /:focus-visible\s*\{[^}]*outline:/);
    assert.match(css, /prefers-reduced-motion: no-preference.*prefers-contrast: no-preference/);
    assert.match(css, /prefers-contrast: more[\s\S]*backdrop-filter: none/);
  });

  it("reports stylesheet size and covers five treatments and the decision", () => {
    assert.ok(report.includes(Buffer.byteLength(css) + " B"));
    assert.ok(report.includes(gzipSync(css).length + " B"));
    for (const name of ["Bento", "Glassmorphism", "Neumorphism", "Parallax", "Gradient mesh", "LCP", "CLS", "Jaime"]) {
      assert.ok(report.includes(name), name);
    }
    assert.match(report, /Adoptar bento[\s\S]*Adoptar gradient mesh con l\u00edmites[\s\S]*Adoptar glassmorphism con l\u00edmites[\s\S]*Descartar parallax[\s\S]*Descartar neumorphism/);
  });
});
