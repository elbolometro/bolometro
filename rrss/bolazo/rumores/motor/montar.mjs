// Convierte un guion (JSON) en una página animada autónoma y calcula su ritmo, su música y sus efectos.
// Uso: node montar.mjs <guion.json> <carpeta> [captura.jpg]
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { COLORS } from "../../../../scripts/marca/bolazo.mjs";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "../../../..");
const B = 0.4;
const FX_OBJETO = { carta: "flip", casete: "cinta", vinilo: "rebobina", trofeo: "coro", sotano: "clic", micro: "yuju", guitarra: "yuju", furgoneta: "pasos", libreta: "teclas", reloj: "tic", bocadillo: "msj", hoja: "flip", tele: "clic", telefono: "msj2", candado: "clic", dinero: "flip" };
const FX_GESTO = { grito: "grito", risa: "yuju", pena: "pena", sorpresa: "yuju", miedo: "pena" };

const palabras = (e) => [...e.lineas, e.remate ?? "", e.cifra ? "x x" : ""].join(" ").split(/\s+/).filter(Boolean).length;
/** Duración de cada escena en golpes de música, según lo que haya que leer. */
export function ritmo(guion) {
  let golpe = 0;
  const escenas = guion.escenas.map((e) => {
    const lectura = 0.75 + 0.27 * palabras(e) + (e.tipo === "noticia" ? 1.3 : 0) + (e.tipo === "cierre" ? 0.9 : 0);
    const n = Math.min(11, Math.max(e.tipo === "gancho" ? 6 : 7, Math.round(lectura / B)));
    const remate = Math.round(n * (e.tipo === "noticia" ? 0.42 : 0.55));
    const r = { ...e, ini: +(golpe * B).toFixed(3), dur: +(n * B).toFixed(3), golpe: +((golpe + remate) * B).toFixed(3), n, g0: golpe };
    golpe += n;
    return r;
  });
  return { ...guion, escenas, golpes: golpe, total: +(golpe * B).toFixed(3) };
}
export function sonido(g) {
  const fx = [[0, "golpe", 0.6]], musica = [];
  g.escenas.forEach((e, i) => {
    if (i) fx.push([+(e.ini - 0.12).toFixed(2), "barrido", 0.75]);
    if (e.tipo === "cierre") { musica.push([e.g0, e.g0 + e.n, "lleno"]); fx.push([e.ini + 0.3, "barrido2", 0.6], [e.ini + 0.9, "pop", 0.8], [e.ini + 1.2, "yuju", 0.6]); return; }
    const m = Math.round((e.golpe - e.ini) / B);
    // Se tensa hasta el golpe y suelta después: el oído también espera el remate.
    musica.push([e.g0, e.g0 + m, e.tipo === "gancho" ? "groove" : i % 2 ? "chat" : "tension"], [e.g0 + m, e.g0 + e.n, i === g.escenas.length - 2 ? "lleno" : "groove"]);
    if (FX_OBJETO[e.objeto]) fx.push([+(e.ini + 0.25).toFixed(2), FX_OBJETO[e.objeto], 0.6]);
    if (e.cifra) for (let t = e.ini + 0.4; t < e.golpe - 0.05; t += 0.1) fx.push([+t.toFixed(2), "tic", 0.35]);
    if (e.tipo === "noticia") fx.push([+Math.max(0, e.golpe - 0.9).toFixed(2), "flip", 0.6]);
    fx.push([e.golpe, "golpe", 0.85], [+(e.golpe + 0.02).toFixed(2), e.tono === "no" ? "error" : "exito", e.tono === "no" ? 0.6 : 0.8]);
    const voz = FX_GESTO[e.gesto?.[1] ?? "risa"];
    if (voz) fx.push([+(e.golpe + 0.18).toFixed(2), voz, 0.55]);
  });
  return { B, fin: g.total, fx, musica };
}

export function montar(guion, carpeta, captura) {
  const g = ritmo(guion);
  g.paleta = [...g.id].reduce((s, c) => s + c.charCodeAt(0), 0) % 5;
  mkdirSync(carpeta, { recursive: true });
  for (const f of ["anton-latin-400-normal", "archivo-latin-700-normal"]) copyFileSync(join(raiz, `web/public/fonts/${f}.woff2`), join(carpeta, `${f}.woff2`));
  if (captura && existsSync(captura)) copyFileSync(captura, join(carpeta, "web.jpg"));
  const marca = readFileSync(join(raiz, "scripts/marca/bolazo.mjs"), "utf8")
    .replace(/^import .*$/m, "").replace(/const tokens = JSON\.parse\([\s\S]*?\)\.brand;\nexport const COLORS = [\s\S]*?\n\);/, `const COLORS = ${JSON.stringify(COLORS)};`).replace(/^export /gm, "");
  if (!marca.includes("const COLORS = {")) throw new Error("scripts/marca/bolazo.mjs ha cambiado: revisar montar.mjs");
  // «<» escapado: el guion viene de un modelo y va dentro de un <script>.
  const datos = JSON.stringify(g).replace(/</g, "\\u003c");
  writeFileSync(join(carpeta, "tiempos.json"), JSON.stringify(sonido(g)));
  writeFileSync(join(carpeta, "index.html"), `<!doctype html><html lang="es"><meta charset="utf-8"><style>
@font-face{font-family:Anton;src:url(anton-latin-400-normal.woff2)}@font-face{font-family:Archivo;font-weight:700;src:url(archivo-latin-700-normal.woff2)}
*{margin:0;box-sizing:border-box}body{width:1080px;height:1920px;overflow:hidden;background:#16120f}
svg{position:absolute;inset:0;width:1080px;height:1920px;font-family:Anton}
.sil *{stroke-width:52px!important}.sil.b *{stroke:#fff!important}.sil.n *{stroke:#16120f!important}.sil.b :not([fill=none]){fill:#fff!important}.sil.n :not([fill=none]){fill:#16120f!important}
#movil{position:absolute;left:0;top:0;width:820px;height:1500px;background:#e8e0d4;transform-origin:0 0;border-radius:52px;overflow:hidden;box-shadow:0 0 0 14px #16120f,20px 24px 0 14px #16120f}#movil img{display:block;width:820px}
</style><svg id="detras" viewBox="0 0 1080 1920"></svg><div id="movil">${captura && existsSync(captura) ? '<img src="web.jpg" alt="">' : ""}</div><svg id="delante" viewBox="0 0 1080 1920"></svg><script>
const GUION = ${datos};
${marca}
${["kit", "objetos"].map((f) => readFileSync(join(aqui, `${f}.js`), "utf8")).join("\n")}
Promise.all([document.fonts.load("100px Anton"),document.fonts.load("700 100px Archivo")]).then(()=>{
${readFileSync(join(aqui, "escenas.js"), "utf8")}
pintar(0);window.__timelines={root:{seek:pintar}}});
</script></html>`);
  return g;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [, , guion, carpeta, captura] = process.argv;
  const g = montar(JSON.parse(readFileSync(guion, "utf8")), carpeta, captura);
  console.log(`${g.escenas.length} escenas, ${g.total} s`);
}
