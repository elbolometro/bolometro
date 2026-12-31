// Pinta el reel fotograma a fotograma en Chromium y lo codifica con ffmpeg.
// Uso: node render.mjs <carpeta de trabajo> <salida.mp4> | node render.mjs <carpeta> <carpeta de salida> --hoja 0.5,1.2,...
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { cpus } from "node:os";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = await import(process.env.PLAYWRIGHT || "@playwright/test");
const [, , trabajo, salida, modo, lista] = process.argv;
const motor = fileURLToPath(new URL(".", import.meta.url)), raiz = resolve(motor, "../../../..");
const RUTAS = [["/trabajo/", resolve(trabajo)], ["/three/", join(raiz, "node_modules/three")], ["/fonts/", join(raiz, "web/public/fonts")], ["/brand.json", join(raiz, "tokens/brand.json")], ["/", motor]];
const TIPOS = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
const servidor = createServer((q, r) => {
  const ruta = normalize(decodeURIComponent(q.url.split("?")[0])), [base, dir] = RUTAS.find(([b]) => ruta.startsWith(b));
  try {
    const cuerpo = readFileSync(base.endsWith("/") ? join(dir, ruta.slice(base.length) || "index.html") : dir);
    r.setHeader("content-type", TIPOS[extname(ruta) || ".html"] ?? "application/octet-stream");
    r.end(cuerpo);
  } catch { r.statusCode = 404; r.end(); }
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const nav = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const abrir = async (escala) => {
  const pag = await nav.newPage({ viewport: { width: 720, height: 1280 }, deviceScaleFactor: escala });
  let fallo = null;
  pag.on("pageerror", (e) => { fallo = e; console.error(e.message); });
  await pag.goto(`http://127.0.0.1:${servidor.address().port}/`);
  await pag.waitForFunction("window.listo", null, { timeout: 120_000 }).catch((e) => { throw fallo ?? e; });
  return pag;
};
const foto = async (pag, s) => { await pag.evaluate((x) => window.seek(x), s); return pag.screenshot({ type: "jpeg", quality: 94 }); };
try {
  if (modo === "--hoja") {
    const pag = await abrir(1);
    for (const [i, s] of lista.split(",").entries()) writeFileSync(join(salida, `h${String(i).padStart(2, "0")}.jpg`), await foto(pag, +s));
  } else {
    const FPS = 30, pags = await Promise.all(Array.from({ length: Math.max(2, Math.min(4, cpus().length)) }, () => abrir(1.5)));
    const total = Math.round((await pags[0].evaluate("window.fin")) * FPS);
    const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", "-i", join(trabajo, "audio.wav"),
      "-af", "loudnorm=I=-15:TP=-1.5:LRA=9,aresample=48000", "-c:a", "aac", "-b:a", "192k", "-shortest",
      "-vf", "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
      "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-movflags", "+faststart", salida], { stdio: ["pipe", "inherit", "inherit"] });
    const hecho = new Promise((ok, mal) => ff.on("close", (c) => (c ? mal(new Error("ffmpeg " + c)) : ok())));
    // Cada pestaña va a su ritmo y los fotogramas se escriben en orden
    const listos = new Map();
    let siguiente = 0, escrito = 0;
    await Promise.all(pags.map(async (pag) => {
      while (siguiente < total) {
        const i = siguiente++;
        listos.set(i, await foto(pag, i / FPS));
        while (listos.has(escrito)) { const f = listos.get(escrito); listos.delete(escrito++); if (!ff.stdin.write(f)) await new Promise((r) => ff.stdin.once("drain", r)); }
      }
    }));
    ff.stdin.end();
    await hecho;
    console.log(`${total} fotogramas -> ${salida}`);
  }
} finally {
  await nav.close();
  servidor.close();
}
