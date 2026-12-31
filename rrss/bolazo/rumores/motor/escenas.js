// Escenas de los reels de rumores. GUION llega con los tiempos ya calculados por montar.mjs (ini, dur y golpe en segundos).
const FONDOS = [C.azul, C.naranja, C.morado, C.rosa, C.amarillo, C.lima], NBSP = "\u00a0";
const marcaPara = (f) => (f === C.lima || f === C.amarillo ? C.rosa : f === C.rosa ? C.cian : f === C.naranja ? C.amarillo : C.lima);
const GESTOS = {
  miedo: (u) => ({ boca: "miedo", cejas: -12, r: 32, px: Math.sin(u * 9) * 6 }), sorpresa: () => ({ boca: "o", cejas: -10, r: 33 }),
  risa: () => ({ boca: "risa", cejas: -6, r: 31 }), pena: () => ({ boca: "triste", cejas: -14, r: 31, py: 5 }), guino: () => ({ boca: "sonrisa", guino: true, cejas: -6 }),
  sospecha: (u) => ({ boca: "plana", lid: 22, cejas: 7, px: Math.sin(u * 2.4) * 11 }), grito: () => ({ boca: "grito", cejas: -14, r: 35 }),
  serio: (u) => ({ boca: "plana", lid: parpadea(u) ? 40 : 10, px: 8 }), feliz: (u) => ({ boca: "sonrisa", cejas: -5, guino: parpadea(u, 0.4), px: 8 }),
};
const brazos = (gesto, u, lado) => {
  const q = Math.sin(u * 8), a = [[-205, -50 + q * 22], [205, -60 - q * 22]];
  if (gesto === "miedo") return [[-104, 40 + q * 5], [104, 40 - q * 5]]; // manos a la cara
  if (gesto === "pena") return [[-120, -66], [120, -66]];
  if (gesto === "sospecha") return [[-170, 300], [66, 84]]; // mano a la barbilla
  if (["risa", "grito"].includes(gesto)) return a;
  return lado > 0 ? [[-190, 260], [212, 60 + q * 14]] : [[-212, 60 + q * 14], [190, 260]]; // señala el objeto
};
const tira = (t) => {
  const f = GUION.tira, col = C.amarillo; let x = 380 - t * 170, s = `<rect x="-20" y="1430" width="1120" height="520" fill="${INK}"/><rect x="-20" y="1430" width="1120" height="96" fill="${col}" stroke="${INK}" stroke-width="12"/>`;
  for (let i = 0; i < 40 && x < 1100; i++) { const p = f[i % f.length], w = ancho(p, 56); if (x > -w - 60) s += tx(p, x, 1499, 56) + `<circle cx="${x + w + 40}" cy="1478" r="10" fill="${C.coral}"/>`; x += w + 80; }
  for (let j = 0; j < 3; j++) s += tx("BULÓMETRO  BULÓMETRO  BULÓMETRO", -60 - j * 190 - ((t * 30) % 190), 1682 + j * 140, 130, "none", 'stroke="#fff" stroke-width="3" opacity=".16"');
  const av = t / GUION.total; // avance del vídeo en el borde de la tira
  return s + `<rect x="0" y="1526" width="${1080 * av}" height="10" fill="${C.coral}"/><rect x="-20" y="1430" width="338" height="96" fill="${C.coral}" stroke="${INK}" stroke-width="12"/>` + tx("BULÓMETRO", 30, 1501, 64, "#fff");
};
const punto = (t, s, k = 1) => g(mover(60, 212, rebote(k)), (() => { const w = ancho(s, 56) + 96; return `<rect x="8" y="8" width="${w}" height="78" fill="${INK}"/>` + caja(0, 0, w, 78, 0, C.coral, 9) + `<circle cx="42" cy="39" r="14" fill="#fff" opacity="${t % 0.8 < 0.4 ? 1 : 0.25}"/>` + tx(s, 72, 60, 56, "#fff"); })());
const unir = (l) => l.map((x) => x.replace(/\*[^*]+\*/g, (m) => m.replace(/ /g, NBSP))); // la marca abarca varias palabras
const titulo = (l, u, col, o = {}) => titular(unir(l), u, { y: 296, alto: 164, max: 940, marca: marcaPara(col), tinta: "#fff", paso: 0.07, ...o });
const altoTitulo = (l, alto = 164) => l.reduce((y, x) => y + cuerpo(x.replace(/\*/g, ""), 940 - (x.includes("*") ? 50 : 0), alto) * 1.22, 296);

// Un plano con historia: planteamiento, golpe (remate) y reacción de Bolazo.
function plano(e, t, i) {
  const u = t - e.ini, v = t - e.golpe, k = e.golpe < e.ini + e.dur ? tramo(t, e.golpe, 0.22) : 0, col = e.color;
  const [g0, g1] = e.gesto, gesto = k > 0 ? g1 : g0, [sx, sy] = temblor(t, e.golpe, 26, 0.35), zoom = 1 + (e.tipo === "gancho" ? 0.1 * Math.exp(-u * 9) : 0) + 0.035 * suave(tramo(u, 0, e.dur)) + 0.06 * Math.exp(-Math.max(0, v) * 7) * (k > 0 ? 1 : 0);
  const salto = Math.abs(Math.sin((t / B) * Math.PI)) * (gesto === "risa" || gesto === "grito" ? 38 : 10), aplasta = k > 0 ? 0.12 * Math.exp(-v * 9) : 0.05 * Math.exp(-u * 8);
  const lado = i % 2 ? -1 : 1, y0 = altoTitulo(e.lineas), obj = OBJETOS[e.objeto], ent = e.tipo === "gancho" ? 1 : rebote(tramo(u, 0.08, 0.32), 1.5);
  let s = fondo(col, t, { cy: 1040 });
  if (k > 0 && k < 1.01 && v < 0.5) s += `<g opacity="${(1 - v / 0.5).toFixed(2)}">${lineasAccion(t, "#fff", 540, 1010)}</g>`;
  const ox = e.plano === "asoma" ? 540 : 540 + lado * 236, oy = e.plano === "asoma" ? 1180 : (e.cifra ? 965 : e.remate ? 1035 : 1070) + (y0 > 800 ? 60 : 0);
  let m = k > 0 && BRILLAN.has(e.objeto) ? g(mover(ox, oy, 1.25), brillo(u, "#fff")) : "";
  if (e.plano === "asoma") { // objeto en primer término y Bolazo detrás
    m += bolazo({ x: 540 + Math.sin(u * 2) * 26, y: 1400 - 60 * ent - salto + (y0 > 800 ? 60 : 0), s: 1.0, sq: aplasta, gesto: GESTOS[gesto](u), manos: brazos(gesto, u, lado) }) + g(mover(ox, oy + 500 * (1 - ent), 1.0 + 0.04 * pulso(t), 0), obj(u, k, e.rotulo));
  } else {
    const esc = e.plano === "cerca" ? 1.42 : 1.04;
    m += bolazo({ x: 540 - lado * (e.plano === "cerca" ? 250 : 262), y: (e.plano === "cerca" ? 1690 : 1452) - salto, s: esc, r: Math.sin(u * 5) * 2.5 * lado, sq: aplasta, franja: [C.coral, C.azul][i % 2], zapato: [C.lima, C.rosa][i % 2], gesto: GESTOS[gesto](u), manos: brazos(gesto, u, lado) })
      + g(mover(ox + lado * 700 * (1 - ent), oy + Math.sin(t * 2.6) * 9, e.cifra ? 0.84 : 0.94, lado * 3), obj(u, k, e.rotulo));
  }
  if (["miedo", "sorpresa"].includes(gesto)) m += gotas(e.plano === "asoma" ? 540 : 540 - lado * 262, e.plano === "asoma" ? 860 : 940, t, 0.9);
  s += g(`translate(${(540 + sx).toFixed(1)},${(1000 + sy).toFixed(1)}) scale(${zoom.toFixed(4)}) translate(-540,-1000)`, m);
  if (e.cifra) { const n = Math.round(e.cifra.valor * sale(tramo(u, 0.35, e.golpe - e.ini - 0.35))); s += g(mover(540, 1326, 1 + 0.1 * Math.exp(-Math.max(0, v) * 6) * (k > 0), -3), (() => { const txt = `${n}${NBSP}${e.cifra.unidad}`, px = cuerpo(txt, 800, 190), w = ancho(`${e.cifra.valor}${NBSP}${e.cifra.unidad}`, px) + 70; return `<rect x="${-w / 2 + 12}" y="${-px * 0.62 + 14}" width="${w}" height="${px * 1.3}" fill="${INK}"/>` + caja(-w / 2, -px * 0.62, w, px * 1.3, 0, k > 0 ? C.lima : "#fff", 13) + cen(txt, 0, px * 0.41, px); })()); }
  if (e.remate) s += sello(e.remate, 540, e.cifra ? 1150 : 1346, k, e.tono === "si" ? C.lima : e.tono === "no" ? C.coral : C.amarillo, -4, 900, 168);
  if (e.confeti && k > 0) s += confeti(t, e.golpe);
  s += tira(t) + (e.etiqueta ? punto(t, e.etiqueta, e.tipo === "gancho" ? 1 : tramo(u, 0, 0.2)) : "") + titulo(e.lineas, u, col, { ya: e.tipo === "gancho" });
  return s;
}
// La noticia: calendario con la fecha y la aguja del Bulómetro, que va de «bulo» a «confirmado» o se queda en «rumor».
function aguja(k, t, fin) {
  const a = mez(-78, fin, rebote(k, 2.4)) + (k >= 1 ? Math.sin(t * 17) * 1.6 : Math.sin(t * 30) * 5), arco = (d, h, f) => { const p = (x, r) => [Math.sin((x * Math.PI) / 180) * r, -Math.cos((x * Math.PI) / 180) * r].map((n) => n.toFixed(1)).join(","); return `<path d="M${p(d, 210)} A210,210 0 0 1 ${p(h, 210)} L${p(h, 122)} A122,122 0 0 0 ${p(d, 122)}Z" fill="${f}" stroke="${INK}" stroke-width="12" stroke-linejoin="round"/>`; };
  return `<path d="M-248,64 V0 A248,248 0 0 1 248,0 V64Z" fill="${INK}" transform="translate(14,18)"/>` + forma("M-248,64 V0 A248,248 0 0 1 248,0 V64Z", C.cream, 14) + arco(-90, -32, C.coral) + arco(-30, 28, C.amarillo) + arco(30, 90, C.lima) + g(`rotate(${a.toFixed(1)})`, forma("M-15,10 L0,-196 L15,10Z", INK, 6)) + bola(0, 4, 30, C.coral, 10);
}
function noticia(e, t, i) {
  const u = t - e.ini, k = tramo(t, e.golpe, 0.3), col = e.color, ok = GUION.certeza === "anunciado", ent = rebote(tramo(u, 0.05, 0.3), 1.5), y0 = Math.max(0, altoTitulo(e.lineas) - 690);
  let s = fondo(col, t, { cy: 1040 }) + (k > 0 && t - e.golpe < 0.45 ? lineasAccion(t, "#fff", 540, 1000) : "");
  s += bolazo({ x: 250, y: 1452 - Math.abs(Math.sin((t / B) * Math.PI)) * (k > 0 ? 34 : 6), s: 0.98, gesto: k > 0 ? GESTOS.risa(u) : GESTOS.sorpresa(u), manos: brazos(k > 0 ? "risa" : "sorpresa", u, 1) });
  s += g(mover(735, 880 + y0 + 600 * (1 - ent), 0.72), aguja(k, t, ok ? 58 : 0));
  const f = e.fecha ?? { dia: "?", mes: "PRONTO" };
  s += g(mover(735, 1118 + y0 * 0.6 + 700 * (1 - rebote(tramo(u, 0.2, 0.3), 1.4)), 0.74, 3), `<rect x="-226" y="-176" width="480" height="370" fill="${INK}"/>` + caja(-240, -190, 480, 370, 18, "#fff", 13) + `<path d="M-233,-84 V-172 Q-233,-183 -222,-183 H222 Q233,-183 233,-172 V-84Z" fill="${C.coral}"/>` + cenMax(f.mes, 0, -104, 420, 74, "#fff") + (f.dia ? cen(f.dia, 0, 140, 250) : cenMax(f.anio, 0, 110, 400, 220)));
  if (k > 0) s += sello(ok ? "ANUNCIADO" : "SE RUMOREA", 560, 1366, k, ok ? C.lima : C.amarillo, -3, 640, 118);
  if (ok && k > 0) s += confeti(t, e.golpe, 60);
  return s + tira(t) + punto(t, e.etiqueta || (ok ? "ÚLTIMA HORA" : "OJO AL RUMOR"), tramo(u, 0, 0.2)) + titulo(e.lineas, u, col);
}
const camWeb = (t, e) => { const u = t - e.ini; return { s: 0.63, x: 775, y: mez(2400, 1130, rebote(tramo(u, 0.15, 0.4), 1.1)) + Math.sin(t * 2.5) * 6, r: 5 }; };
function cierre(e, t) {
  const u = t - e.ini, q = Math.abs(Math.sin((t / B) * Math.PI));
  return bolazo({ x: 285, y: 1540 - q * 26, s: 1.02, sq: 0.05 * (1 - q) ** 4, r: Math.sin(u * 7.85) * 3, gesto: GESTOS.feliz(u), manos: [[-190, 250], [215, 60 + q * 14]] }) + titulo(e.lineas, u, e.color, { y: 205, alto: 178 })
    + g(mover(500, 1490, rebote(tramo(u, 0.9, 0.22)), -2), `<rect x="-388" y="-82" width="800" height="176" fill="${INK}"/>` + caja(-400, -94, 800, 176, 0, C.coral, 13) + cen("elbolometro.es", 0, 46, 122, "#fff", `stroke="${INK}" stroke-width="11" paint-order="stroke"`));
}
const ESC = GUION.escenas; ESC.forEach((e, i) => (e.color = e.tipo === "cierre" ? C.lima : e.tipo === "noticia" ? C.rosa : FONDOS[(i + GUION.paleta) % 3 === 2 && i % 2 ? 2 : (i + GUION.paleta) % 5]));
for (let i = 1; i < ESC.length; i++) if (ESC[i].color === ESC[i - 1].color) ESC[i].color = FONDOS.find((f) => f !== ESC[i - 1].color && f !== ESC[i + 1]?.color);
function pintar(t) {
  t = Math.min(t, GUION.total - 1e-4); const i = ESC.findLastIndex((e) => t >= e.ini), e = ESC[i], web = e.tipo === "cierre";
  document.getElementById("detras").innerHTML = web ? fondo(e.color, t, { cy: 1200 }) : e.tipo === "noticia" ? noticia(e, t, i) : plano(e, t, i);
  let ex = ""; ESC.slice(1).forEach((n, j) => { const k = (t - n.ini) / 0.17; if (Math.abs(k) < 1) ex += `<path d="M-900,-100 L1100,-100 L1500,960 L1100,2020 L-900,2020 Z" fill="${[C.lima, C.rosa, C.amarillo, C.cian][j % 4]}" stroke="${INK}" stroke-width="30" transform="translate(${k * 1900 - 100},0)"/>`; });
  const m = document.getElementById("movil"); m.style.visibility = web ? "visible" : "hidden";
  if (web) { const c = camWeb(t, e); m.style.transform = `translate(${c.x}px,${c.y}px) rotate(${c.r}deg) scale(${c.s}) translate(-410px,-640px)`; }
  document.getElementById("delante").innerHTML = (web ? cierre(e, t) : "") + ex;
}
