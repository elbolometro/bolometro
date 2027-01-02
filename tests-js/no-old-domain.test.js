// BOLO-231: the site lives at elbolometro.es; the old *.workers.dev origin must not come back to web/ or worker/.
// BOLO-272: bolometro.es (without "el") is another company's site and must never appear.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SITE_ORIGIN } from "../web/src/site.js";

// Only allowed mention: the HSTS comment in the security headers
const ALLOWED = { "worker/security-headers.js": "// no preload: workers.dev is a shared domain" };
const BINARY = /\.(png|jpe?g|webp|ico|woff2)$/;

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "node_modules" ? [] : files(join(dir, e.name))) : [join(dir, e.name)],
  );

describe("canonical domain", () => {
  it("is elbolometro.es", () => {
    expect(SITE_ORIGIN).toBe("https://elbolometro.es");
  });

  it("web/ and worker/ never mention workers.dev", () => {
    const offenders = [...files("web"), ...files("worker")]
      .filter((path) => !BINARY.test(path))
      .filter((path) => {
        const text = readFileSync(path, "utf8");
        return text.replace(ALLOWED[path] ?? "", "").toLowerCase().includes("workers.dev");
      });
    expect(offenders).toEqual([]);
  });

  it("nothing links to bolometro.es, which is not ours", () => {
    const offenders = [...files("web"), ...files("worker"), "README.md", "CLAUDE.md", "docs/openapi.yaml", "wrangler.jsonc"]
      .filter((path) => !BINARY.test(path))
      .filter((path) => /(?<![a-z])bolometro\.es/i.test(readFileSync(path, "utf8")));
    expect(offenders).toEqual([]);
  });
});
