// Motor propio: recorre la línea de tiempo fotograma a fotograma en Chromium y codifica con ffmpeg.
// Uso: node render.mjs <carpeta> <salida.mp4> [--hoja 0.5,1.2,...]
import { spawn } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const { chromium } = await import(process.env.PLAYWRIGHT || "@playwright/test");
const [, , carpeta, salida, modo, lista] = process.argv;
const { fin } = JSON.parse(readFileSync(`${carpeta}/tiempos.json`, "utf8"));
const FPS = 30, total = Math.round(fin * FPS);
const nav = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const abrir = async () => {
  const pag = await nav.newPage({ viewport: { width: 1080, height: 1920 } });
  await pag.goto(pathToFileURL(resolve(carpeta, "index.html")).href);
  await pag.evaluate(() => document.fonts.ready.then(() => 0));
  await pag.evaluate(() => Promise.all([...document.images].map((i) => i.decode())).then(() => 0));
  await pag.waitForTimeout(150);
  return pag;
};
// GSAP no aplica los set() de t=0 al buscar 0 exacto: sin este mínimo, el primer fotograma (y la portada) sale vacío.
const foto = async (pag, s) => { s = Math.max(s, 0.001); await pag.evaluate((x) => { window.__timelines.root.seek(x, false); }, s); return pag.screenshot({ type: "jpeg", quality: 95 }); };
if (modo === "--hoja") {
  const pag = await abrir();
  const { writeFileSync } = await import("node:fs");
  for (const [i, s] of lista.split(",").entries()) writeFileSync(`${salida}/h${String(i).padStart(2, "0")}.jpg`, await foto(pag, +s));
} else {
  const audio = `${carpeta}/audio.wav`;
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", ...(existsSync(audio) ? ["-i", audio, "-af", "alimiter=level=disabled:limit=0.56:attack=2:release=40,aresample=48000", "-c:a", "aac", "-b:a", "192k", "-shortest"] : []),
    "-vf", "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-movflags", "+faststart", salida], { stdio: ["pipe", "inherit", "inherit"] });
  const hecho = new Promise((ok, mal) => ff.on("close", (c) => (c ? mal(new Error("ffmpeg " + c)) : ok())));
  const N = 4, pags = await Promise.all(Array.from({ length: N }, abrir));
  for (let i = 0; i < total; i += N) {
    const lote = await Promise.all(pags.map((pag, j) => (i + j < total ? foto(pag, (i + j) / FPS) : null)));
    for (const f of lote) if (f && !ff.stdin.write(f)) await new Promise((r) => ff.stdin.once("drain", r));
  }
  ff.stdin.end(); await hecho; console.log(`${total} fotogramas -> ${salida}`);
}
await nav.close();
