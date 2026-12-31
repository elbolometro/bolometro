// Kit de animación «pro»: funciones puras del tiempo. Cada fotograma se dibuja entero a partir de t, así el render es repetible.
// Se inyecta tras marca/bolazo.mjs, de donde salen C, INK, FACES, eye, line y character.
const W = 1080, H = 1920, B = 0.4;
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mez = (a, b, k) => a + (b - a) * k;
const tramo = (t, a, d) => lim((t - a) / d);
const suave = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2), sale = (k) => 1 - (1 - k) ** 4, entra = (k) => k ** 3;
const rebote = (k, s = 2.2) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + (s + 1) * (k - 1) ** 3 + s * (k - 1) ** 2);
const pulso = (t) => Math.exp(-((t % B) / B) * 5);
const temblor = (t, a, f = 40, d = 0.45) => { const k = t - a; if (k < 0 || k > d) return [0, 0]; const e = f * (1 - k / d) ** 2; return [e * Math.sin(k * 95), e * Math.cos(k * 121)]; };
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const g = (tr, s, extra = "") => `<g transform="${tr}" ${extra}>${s}</g>`;
const mover = (x, y, s = 1, r = 0) => `translate(${x.toFixed(2)},${y.toFixed(2)}) rotate(${r.toFixed(2)}) scale(${s.toFixed(4)})`;
const caja = (x, y, w, h, r, f, b = 12) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" stroke="${INK}" stroke-width="${b}"/>`;
const lienzo = document.createElement("canvas").getContext("2d");
const ancho = (s, px, f = "Anton") => { lienzo.font = `100px ${f}`; return (lienzo.measureText(s).width * px) / 100; };
const cuerpo = (s, max, tope, f) => Math.min(tope, (max / ancho(s, 100, f)) * 100);
const tx = (s, x, y, px, f = INK, o = "") => `<text x="${x}" y="${y}" font-size="${px}" fill="${f}" ${o}>${esc(s)}</text>`;
const ui = (s, x, y, px, f = INK, o = "") => tx(s, x, y, px, f, `font-family="Archivo" font-weight="700" ${o}`);

// Titular cinético: cada palabra entra a golpe; la palabra entre *asteriscos* va en caja de color.
function titular(lineas, t, { y = 250, alto = 210, max = 900, tinta = C.white, marca = C.lima, paso = 0.09, x = 60, ya = false } = {}) {
  let n = 0, s = "";
  for (const l of lineas) {
    const limpio = l.replace(/\*/g, ""), px = cuerpo(limpio, max - (l.includes("*") ? 50 : 0), alto), base = y + px * 1.02; let cx = x;
    for (const p of l.split(" ")) {
      const m = p.startsWith("*"), q = p.replace(/\*/g, ""), w = ancho(q, px), k = ya ? 1 : tramo(t, n++ * paso, 0.2), e = rebote(k, 2.6);
      const d = m ? `<rect x="${-w / 2 - 22}" y="${-px * 0.98}" width="${w + 44}" height="${px * 1.17}" fill="${marca}" stroke="${INK}" stroke-width="10"/>` : "";
      if (m) cx += 24;
      if (k > 0) s += g(mover(cx + w / 2, base + (1 - e) * 60, mez(0.4, 1, e), m ? -2 : 0), d + `<text text-anchor="middle" font-size="${px}" fill="${m ? INK : tinta}" ${m ? "" : `stroke="${INK}" stroke-width="${tinta === INK ? 0 : 16}" paint-order="stroke" stroke-linejoin="round"`}>${esc(q)}</text>`);
      cx += w + px * 0.22 + (m ? 24 : 0);
    }
    y = base + px * 0.2;
  }
  return s;
}
const etiqueta = (s, x, y, k, f = C.amarillo, px = 64) => { const w = ancho(s, px) + 56; return k <= 0 ? "" : g(mover(x + w / 2, y, rebote(k), -3), `<rect x="${-w / 2 + 8}" y="${-px * 0.72 + 9}" width="${w}" height="${px * 1.5}" fill="${INK}"/>` + caja(-w / 2, -px * 0.72, w, px * 1.5, 0, f, 9) + `<text text-anchor="middle" y="${px * 0.4}" font-size="${px}" fill="${INK}">${esc(s)}</text>`); };

// Cara articulada: mirada, párpado, cejas y boca se animan por separado.
function cara({ px = 0, py = 0, lid = 0, r = 28, cejas = 0, boca = "sonrisa", guino = false }) {
  const o = guino ? line("M-66,-14 Q-40,4 -16,-14") + line("M16,-14 Q40,4 66,-14") : eye(-42, -15, px, py, lid, r) + eye(42, -15, px, py, lid, r);
  const b = {
    sonrisa: line("M-28,48 Q12,68 50,38"), plana: line("M-26,54 L30,54"), miedo: line("M-44,56 L-26,44 L-8,58 L10,44 L28,58 L46,46", 11),
    o: `<ellipse cx="2" cy="58" rx="19" ry="23" fill="${INK}"/>`, triste: line("M-34,66 Q2,34 38,66"),
    grito: `<ellipse cx="0" cy="62" rx="42" ry="46" fill="${INK}"/><ellipse cx="0" cy="86" rx="23" ry="14" fill="${C.lengua}"/>`,
    risa: `<path d="M-50,32 Q0,104 50,32 Z" fill="${INK}" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/><path d="M-20,60 Q0,92 24,60 Z" fill="${C.lengua}"/>`,
  }[boca];
  return o + line(`M-72,${-66 - cejas} L-20,${-66 + cejas}`) + line(`M72,${-66 - cejas} L20,${-66 + cejas}`) + b;
}
const parpadea = (t, f = 0) => (t + f) % 1.9 < 0.1;
// Bolazo articulado con acabado de pegatina (silueta blanca y sombra dura) sin filtros.
function bolazo({ x, y, s = 1, r = 0, sq = 0, gesto = {}, manos, pies, franja = C.coral, zapato = C.lima, frente = "", detras = "", liso = false }) {
  FACES.vivo = cara(gesto);
  const c = character({ face: "vivo", stripe: franja, shoeColor: zapato, front: frente, back: detras, ...(manos ? { hands: manos } : {}), ...(pies ? { legs: pies } : {}) });
  const sil = liso ? "" : `<g class="sil n" transform="translate(16,18)">${c}</g><g class="sil b">${c}</g>`;
  return `<g transform="translate(${x.toFixed(2)},${y.toFixed(2)}) rotate(${r.toFixed(2)}) scale(${(s * (1 + sq * 0.6)).toFixed(4)},${(s * (1 - sq)).toFixed(4)}) translate(0,-540)">${sil}${c}</g>`; // apoyado en los pies
}
const gotas = (x, y, t, s = 1) => [0, 1, 2].map((i) => { const k = (t * 1.6 + i / 3) % 1, a = -2.4 + i * 0.85; return g(mover(x + Math.cos(a) * (130 + k * 130) * s, y + Math.sin(a) * (110 + k * 90) * s, s * (1.5 - k), a * 57 + 90), `<path d="M0,-22 Q16,0 0,14 Q-16,0 0,-22Z" fill="${C.cian}" stroke="${INK}" stroke-width="6"/>`); }).join("");

// Fondos con profundidad: rayos que giran y trama de puntos que late.
function fondo(col, t, { cx = 540, cy = 1100, rayos = 0.09, puntos = true, som = INK } = {}) {
  let s = `<rect x="-200" y="-200" width="${W + 400}" height="${H + 400}" fill="${col}"/>`, a0 = t * 9;
  if (rayos) { let d = ""; for (let i = 0; i < 14; i++) { const a = ((a0 + i * 25.714) * Math.PI) / 180, b = a + 0.224; d += `M${cx},${cy}L${(cx + 2400 * Math.cos(a)).toFixed(0)},${(cy + 2400 * Math.sin(a)).toFixed(0)}L${(cx + 2400 * Math.cos(b)).toFixed(0)},${(cy + 2400 * Math.sin(b)).toFixed(0)}Z`; } s += `<path d="${d}" fill="${som}" opacity="${rayos}"/>`; }
  if (puntos) { const p = pulso(t); let d = ""; for (let j = 0; j < 9; j++) for (let i = 0; i < 20; i++) { const r = (3 + j * 2.3) * (1 + p * 0.18), x = i * 60 + (j % 2) * 30 - 30, y = 1430 + j * 58; d += `M${x - r},${y}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`; } s += `<path d="${d}" fill="${som}" opacity=".13"/>`; }
  return s;
}
const lineasAccion = (t, col = C.white, cx = 540, cy = 1000) => { let d = "", q = Math.floor(t * 15); for (let i = 0; i < 34; i++) { const a = (i / 34) * 6.283 + ((q * 37 + i * 13) % 10) * 0.012, r = 520 + ((q * 53 + i * 71) % 260), w = 0.012 + ((i * 7 + q) % 5) * 0.005; d += `M${cx + r * Math.cos(a)},${cy + r * 1.25 * Math.sin(a)}L${cx + 2200 * Math.cos(a - w)},${cy + 2200 * Math.sin(a - w)}L${cx + 2200 * Math.cos(a + w)},${cy + 2200 * Math.sin(a + w)}Z`; } return `<path d="${d}" fill="${col}"/>`; };
const confeti = (t, a, n = 46) => { const k = t - a; if (k < 0 || k > 2) return ""; let s = ""; for (let i = 0; i < n; i++) { const an = -Math.PI / 2 + (((i * 73) % 100) / 100 - 0.5) * 2.3, v = 900 + ((i * 47) % 100) * 12; s += `<rect x="-13" y="-8" width="26" height="16" fill="${[C.lima, C.amarillo, C.cian, C.rosa, C.white][i % 5]}" stroke="${INK}" stroke-width="4" transform="translate(${540 + Math.cos(an) * v * k},${1250 + Math.sin(an) * v * k + 1500 * k * k}) rotate(${k * 500 + i * 40}) scale(1,${Math.cos(k * 14 + i)})"/>`; } return s; };
