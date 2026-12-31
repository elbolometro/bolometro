// Atrezo de los reels. Cada objeto es una función (u, k, r): segundos desde que entra, avance del remate (0-1) y rótulo.
// Se dibuja centrado en 0,0 y cabe en unos 460x520. Nada de fotos, portadas ni logotipos: todo es dibujo propio.
const cen = (s, x, y, px, f = INK, o = "") => tx(s, x, y, px, f, `text-anchor="middle" ${o}`);
const cenMax = (s, x, y, max, tope, f = INK, o = "") => cen(s, x, y, cuerpo(s, max, tope), f, o);
const forma = (d, f, b = 12, o = "") => `<path d="${d}" fill="${f}" stroke="${INK}" stroke-width="${b}" stroke-linejoin="round" stroke-linecap="round" ${o}/>`;
const bola = (x, y, r, f, b = 12) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${INK}" stroke-width="${b}"/>`;
const sombra = (w, h, r = 24, dx = 14, dy = 18) => `<rect x="${-w / 2 + dx}" y="${-h / 2 + dy}" width="${w}" height="${h}" rx="${r}" fill="${INK}"/>`;
const placa = (w, h, r, f) => sombra(w, h, r) + caja(-w / 2, -h / 2, w, h, r, f, 13);
const nota = (x, y, s, f, r = 0) => g(mover(x, y, s, r), `<path d="M-14,34 V-44 L44,-58 V20" fill="none" stroke="${INK}" stroke-width="26" stroke-linejoin="round"/><path d="M-14,34 V-44 L44,-58 V20" fill="none" stroke="${f}" stroke-width="11" stroke-linejoin="round"/>` + bola(-28, 36, 20, f, 9) + bola(30, 22, 20, f, 9));
const notas = (t, cols, n = 5, x0 = 0, y0 = 0, amp = 190) => Array.from({ length: n }, (_, i) => { const q = (t * 0.55 + i / n) % 1; return nota(x0 + Math.sin(i * 2.4 + t * 1.6) * amp * (0.4 + q), y0 - q * 360, 0.95 * Math.min(1, q * 6) * (1 - q * 0.55), cols[i % cols.length], Math.sin(t * 3 + i) * 16); }).join("");
const brillo = (t, col, r = 340) => { let d = ""; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + t * 0.6; d += `M0,0L${(r * 1.6 * Math.cos(a)).toFixed(1)},${(r * 1.6 * Math.sin(a)).toFixed(1)}L${(r * 1.6 * Math.cos(a + 0.24)).toFixed(1)},${(r * 1.6 * Math.sin(a + 0.24)).toFixed(1)}Z`; } return `<path d="${d}" fill="${col}" opacity=".55"/>`; };
const sello = (s, x, y, k, f = C.coral, rot = -9, max = 400, tope = 150) => { if (k <= 0) return ""; const px = cuerpo(s, max - 60, tope), w = ancho(s, px) + 60, h = px * 1.32; return g(mover(x, y, mez(2.6, 1, sale(k)), rot), `<rect x="${-w / 2 + 10}" y="${-h / 2 + 12}" width="${w}" height="${h}" fill="${INK}"/>` + caja(-w / 2, -h / 2, w, h, 0, f, 12) + cen(s, 0, px * 0.38, px, f === C.lima || f === C.amarillo || f === C.cian || f === C.white ? INK : "#fff")); };
const garabato = (x, y, w, sem, f = INK) => { let d = `M${x},${y}`; for (let i = 0; i < w / 34; i++) { const q = (sem * 7 + i * 5) % 4; d += q === 0 ? "q8,-34 17,0 t17,0" : q === 1 ? "l10,-26 l12,26 l12,0" : q === 2 ? "c0,-40 34,-40 26,-8 s-18,14 8,8" : "l17,-4 m0,-22 l0,30 l17,-4"; } return `<path d="${d}" fill="none" stroke="${f}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`; };

const OBJETOS = {
  carta(u, k, r) {
    const ab = sale(tramo(u, 0.1, 0.35)), y = mez(60, -118, ab);
    return g(mover(0, y, 1, Math.sin(u * 2.2) * 1.5), sombra(380, 430, 6) + caja(-190, -215, 380, 430, 6, "#fff", 12) + `<rect x="-150" y="-178" width="300" height="70" fill="${C.coral}"/>` + cenMax(r || "AVISO", 0, -122, 270, 66, "#fff") + [0, 1, 2, 3].map((i) => `<path d="M-148,${-66 + i * 38} H${[148, 120, 148, 60][i]}" stroke="${INK}" stroke-width="10" stroke-linecap="round" opacity=".75"/>`).join(""))
      + forma("M-225,20 L0,175 L225,20 L225,270 L-225,270 Z", C.amarillo, 13) + forma("M-225,270 L-30,135 M225,270 L30,135", "none", 11) + bola(0, 172, 34, C.coral, 10);
  },
  casete(u, k, r) {
    const giro = u * 240, carrete = (x) => g(mover(x, 14, 1, giro), bola(0, 0, 47, "#fff", 11) + [0, 60, 120].map((a) => `<rect x="-6" y="-47" width="12" height="28" fill="${INK}" transform="rotate(${a})"/><rect x="-6" y="19" width="12" height="28" fill="${INK}" transform="rotate(${a})"/>`).join(""));
    let cinta = ""; if (k > 0) { let d = "M-60,170"; for (let i = 0; i < 9; i++) d += ` q${40 * (i % 2 ? -1 : 1)},${24 * k} ${(i % 2 ? -36 : 62) * k},${30 * k}`; cinta = line(d, 15, INK) + line(d, 6, C.madera); }
    return cinta + placa(470, 310, 26, C.azul) + caja(-200, -128, 400, 74, 10, C.cream, 9) + cenMax(r || "MIX", 0, -72, 360, 58) + `<rect x="-160" y="-46" width="320" height="120" rx="60" fill="${INK}"/>` + carrete(-98) + carrete(98) + forma("M-130,155 L-104,94 H104 L130,155 Z", C.lima, 11);
  },
  vinilo(u, k, r) {
    const x = 40 + 150 * rebote(k, 1.2);
    const disco = g(mover(x, 0, 1, u * 200), bola(0, 0, 196, INK, 6) + [160, 130, 100].map((q) => `<circle r="${q}" fill="none" stroke="#fff" stroke-width="3" opacity=".28"/>`).join("") + bola(0, 0, 66, C.coral, 8) + `<circle r="11" fill="#fff"/><path d="M-120,-130 A178,178 0 0 1 -30,-176" stroke="#fff" stroke-width="16" fill="none" stroke-linecap="round" opacity=".5"/>` + cen("★", 0, -26, 40, "#fff"));
    return disco + g(mover(-40, 0, 1, -3), placa(400, 400, 8, C.rosa) + `<circle cx="0" cy="-30" r="104" fill="${C.amarillo}" stroke="${INK}" stroke-width="12"/>` + nota(-6, -26, 1.7, "#fff", -8) + cenMax(r || "EL DISCO", 0, 158, 340, 82, "#fff", `stroke="${INK}" stroke-width="12" paint-order="stroke"`));
  },
  trofeo(u, k, r) {
    return g(mover(0, 0, 1 + 0.05 * pulso(u) + 0.14 * Math.sin(Math.min(1, k) * Math.PI), Math.sin(u * 3) * 3), forma("M-120,-170 H120 Q124,20 0,60 Q-124,20 -120,-170Z", C.amarillo, 14) + forma("M-120,-140 Q-222,-150 -206,-62 Q-190,6 -96,-6", "none", 26) + line("M-120,-140 Q-222,-150 -206,-62 Q-190,6 -96,-6", 9, C.amarillo) + line("M120,-140 Q222,-150 206,-62 Q190,6 96,-6", 26) + line("M120,-140 Q222,-150 206,-62 Q190,6 96,-6", 9, C.amarillo) + forma("M-22,56 H22 V112 H-22Z", C.amarillo) + `<rect x="-132" y="112" width="286" height="118" fill="${INK}"/>` + caja(-143, 104, 286, 116, 8, C.madera, 13) + caja(-116, 128, 232, 68, 4, C.cream, 7) + cenMax(r || "PREMIO", 0, 182, 205, 54) + nota(-8, -62, 1.8, "#fff") + `<path d="M-86,-130 Q-92,-40 -50,6" stroke="#fff" stroke-width="15" fill="none" stroke-linecap="round" opacity=".8"/>`);
  },
  sotano(u, k) {
    const luz = k > 0 ? (k < 0.5 && Math.floor(u * 22) % 2 ? 0.3 : 1) : 0;
    return `<rect x="-216" y="-118" width="460" height="390" fill="${INK}"/>` + forma("M-262,-100 L0,-292 L262,-100Z", C.coral, 15) + caja(-216, -106, 432, 152, 0, C.cream, 13) + caja(-168, -74, 92, 84, 0, C.cian, 10) + caja(76, -74, 92, 84, 0, C.cian, 10) + caja(-42, -84, 84, 126, 0, C.madera, 10) + `<circle cx="22" cy="-16" r="7" fill="${INK}"/>`
      + caja(-216, 40, 432, 224, 0, luz ? C.amarillo : "#3b3a47", 13) + `<path d="M0,40 V78" stroke="${luz ? INK : "#8a8996"}" stroke-width="8"/><circle cx="0" cy="92" r="17" fill="${luz ? "#fff" : "#8a8996"}" stroke="${INK}" stroke-width="7"/>`
      + (luz ? `<g opacity="${luz}">` + g("translate(-120,214) scale(.62)", OBJETOS.altavoz(u, 0)) + g("translate(26,204)", `<path d="M0,-30 V50 M-28,52 H28" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>` + bola(0, -46, 22, C.metal, 9)) + caja(92, 158, 100, 92, 6, C.azul, 9) + [0, 1, 2].map((i) => `<path d="M${114 + i * 28},176 V232" stroke="#fff" stroke-width="7"/><rect x="${105 + i * 28}" y="${186 + ((i * 13 + Math.floor(u * 5) * 7) % 28)}" width="18" height="13" fill="${C.lima}" stroke="${INK}" stroke-width="4"/>`).join("") + "</g>" + notas(u, [C.lima, C.rosa, C.cian], 5, 0, 40, 200) : `<circle cx="-40" cy="160" r="15" fill="#fff"/><circle cx="14" cy="160" r="15" fill="#fff"/><circle cx="-37" cy="162" r="7" fill="${INK}"/><circle cx="17" cy="162" r="7" fill="${INK}"/>`);
  },
  altavoz(u) {
    const p = 1 + 0.12 * pulso(u);
    return placa(270, 430, 20, "#3b3a47") + g(mover(0, -112, p), bola(0, 0, 56, C.metal) + bola(0, 0, 21, INK, 0)) + g(mover(0, 74, p), bola(0, 0, 98, C.metal) + bola(0, 0, 62, C.cream, 9) + bola(0, 0, 28, INK, 0)) + [0, 1, 2].map((i) => { const q = (u * 1.25 + i / 3) % 1; return `<path d="M${160 + q * 80},-70 Q${196 + q * 110},50 ${160 + q * 80},170" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round" opacity="${1 - q}"/>`; }).join("");
  },
  micro(u, k) {
    return `<path d="M0,20 V250 M-100,262 H100" stroke="${INK}" stroke-width="30" stroke-linecap="round"/><path d="M0,20 V246" stroke="${C.metal}" stroke-width="9"/>` + g(mover(0, -90, 1.25 + 0.05 * pulso(u), 12 + Math.sin(u * 4) * 4), forma("M-46,36 L46,36 L26,170 L-26,170Z", C.coral, 13) + bola(0, -26, 82, C.metal, 14) + `<path d="M-74,-52 H74 M-80,-20 H80 M-66,14 H66 M-34,-96 Q-54,-20 -34,48 M34,-96 Q54,-20 34,48" stroke="${INK}" stroke-width="7" fill="none"/>` + caja(-88, 18, 176, 32, 14, C.amarillo, 10)) + notas(u, [C.lima, "#fff", C.cian], 5, 0, -40, 210);
  },
  guitarra(u, k) {
    return g(mover(-10, 30, 1.28, -52 + Math.sin(u * 7) * (k > 0 ? 7 : 2)), `<rect x="40" y="-18" width="270" height="36" fill="${C.mastil}" stroke="${INK}" stroke-width="11"/>` + forma("M300,-34 L380,-42 L392,0 L380,42 L300,34Z", INK) + forma("M-170,0 C-170,-112 -72,-112 -48,-66 C-24,-104 66,-92 66,0 C66,92 -24,104 -48,66 C-72,112 -170,112 -170,0Z", C.coral, 14) + bola(-46, 0, 34, INK, 0) + [-9, 0, 9].map((y) => `<path d="M-130,${y} H372" stroke="#fff" stroke-width="3.5"/>`).join("")) + (k > 0 ? notas(u, [C.lima, "#fff", C.amarillo], 6, 0, 0, 220) : "");
  },
  furgoneta(u, k, r) {
    const bote = -Math.abs(Math.sin(u * 13)) * 9, rueda = (x) => g(mover(x, 142, 1, u * 540), bola(0, 0, 54, INK, 6) + bola(0, 0, 25, C.metal, 7) + `<rect x="-4" y="-25" width="8" height="50" fill="${INK}"/>`);
    return [0, 1, 2].map((i) => { const q = (u * 2 + i / 3) % 1; return `<circle cx="${-262 - q * 110}" cy="${110 - q * 36 - i * 8}" r="${13 + q * 32}" fill="#fff" opacity="${0.75 * (1 - q)}"/>`; }).join("")
      + g(`translate(0,${bote.toFixed(1)})`, `<g transform="translate(-72,-196) rotate(-4)">${caja(-92, -48, 184, 60, 10, C.madera, 10)}<path d="M-50,-48 V-70 H-4 V-48" fill="none" stroke="${INK}" stroke-width="10"/></g>` + forma("M-240,120 V-130 Q-240,-160 -208,-160 H110 Q150,-160 176,-112 L216,-34 Q240,-26 240,10 V120Z", C.amarillo, 15) + `<path d="M-233,28 H236 V113 H-233Z" fill="${C.coral}"/>` + forma("M92,-124 H122 Q140,-120 156,-92 L186,-30 H92Z", C.cian, 10) + caja(-206, -124, 258, 100, 14, C.cream, 10) + cenMax(r || "DE GIRA", -77, -48, 226, 86) + bola(228, 62, 18, "#fff", 9)) + rueda(-140) + rueda(140);
  },
  libreta(u, k, r) {
    let hojas = ""; if (k > 0) for (let i = 0; i < 9; i++) { const a = -2.7 + i * 0.29, d = 330 * sale(k) + 26 * Math.sin(u * 5 + i); hojas += g(mover(Math.cos(a) * d, Math.sin(a) * d * 0.92, 0.55, i * 41 + u * 60), caja(-70, -90, 140, 180, 4, "#fff", 13) + garabato(-46, -30, 90, i) + garabato(-46, 26, 90, i + 3)); }
    return hojas + g(mover(0, 0, 1, 4 + Math.sin(u * 2.4) * 2), placa(380, 460, 16, C.cream) + [0, 1, 2, 3, 4].map((i) => garabato(-120, -98 + i * 72, Math.max(0, Math.min(1, u * 2.6 - i * 0.5)) * 250, i * 3 + 1, [INK, C.azul][i % 2])).join("") + `<rect x="-184" y="-224" width="368" height="66" rx="12" fill="${C.azul}"/>` + [-130, -65, 0, 65, 130].map((x) => `<path d="M${x},-252 V-196" stroke="${INK}" stroke-width="15" stroke-linecap="round"/>`).join("") + (r ? sello(r, 30, 170, tramo(u, 0.35, 0.2), C.amarillo, -5, 330, 84) : ""));
  },
  reloj(u, k, r) {
    const a = u * 330;
    return g(mover(0, 0, 1, k > 0 && k < 1 ? Math.sin(u * 60) * 7 : 0), `<circle cx="14" cy="18" r="224" fill="${INK}"/>` + bola(0, 0, 220, "#fff", 18) + Array.from({ length: 12 }, (_, i) => `<path d="M0,-188 V-${i % 3 ? 170 : 154}" stroke="${INK}" stroke-width="${i % 3 ? 9 : 16}" stroke-linecap="round" transform="rotate(${i * 30})"/>`).join("") + g(`rotate(${(a / 5).toFixed(1)})`, `<path d="M0,16 V-92" stroke="${INK}" stroke-width="25" stroke-linecap="round"/>`) + g(`rotate(${a.toFixed(1)})`, `<path d="M0,22 V-146" stroke="${C.coral}" stroke-width="15" stroke-linecap="round"/>`) + bola(0, 0, 20, C.amarillo, 9)) + (r ? sello(r, 0, 92, k, C.lima, -7, 430, 175) : "");
  },
  bocadillo(u, k, r) {
    return forma("M-110,130 L-190,262 L-10,150Z", INK) + placa(480, 330, 70, "#fff") + forma("M-104,140 L-184,246 L-6,146", "#fff", 12) + `<path d="M-98,136 L-10,138" stroke="#fff" stroke-width="20"/>` + (r ? cenMax(r, 0, 42, 400, 130) : [0, 1, 2].map((i) => garabato(-180, -66 + i * 80, Math.max(0, Math.min(1, u * 2.4 - i * 0.6)) * 350, i * 4 + Math.floor(u * 1.2), [C.coral, C.azul, C.morado][i])).join(""));
  },
  hoja(u, k, r) {
    const q = Math.max(0, Math.min(1, k * 1.5));
    return g(mover(0, 0, 1, -3), placa(400, 480, 8, "#fff") + cenMax(r || "LA LETRA", 0, -142, 340, 78) + [0, 1, 2, 3, 4].map((i) => `<path d="M-150,${-88 + i * 60} H${[150, 96, 138, 70, 120][i]}" stroke="${INK}" stroke-width="13" stroke-linecap="round" opacity=".8"/>`).join("") + (q ? line(`M-165,-100 L${-165 + 330 * q},${-100 + 280 * q}`, 26, C.coral) + (q > 0.6 ? line("M165,-100 L-165,180", 26, C.coral) : "") : ""));
  },
  tele(u, k, r) {
    return line("M-10,-190 L-96,-292 M10,-190 L86,-284", 14) + bola(-98, -294, 13, C.coral, 7) + bola(88, -286, 13, C.coral, 7) + placa(500, 380, 34, C.morado) + caja(-216, -156, 344, 312, 40, k > 0 ? C.cian : "#3b3a47", 12) + (k > 0 ? cenMax(r || "EN DIRECTO", -44, 36, 300, 130) : Array.from({ length: 40 }, (_, i) => `<rect x="${-200 + ((i * 83 + Math.floor(u * 18) * 47) % 306)}" y="${-138 + ((i * 59 + Math.floor(u * 18) * 31) % 270)}" width="28" height="9" fill="#fff" opacity=".7"/>`).join("")) + bola(186, -92, 26, C.amarillo, 10) + bola(186, -16, 26, C.amarillo, 10);
  },
  corona(u, k) {
    return g(mover(0, -Math.abs(Math.sin(u * 4)) * 22, 1.3, Math.sin(u * 3) * 5), forma("M-160,110 L-186,-92 L-84,0 L0,-150 L84,0 L186,-92 L160,110Z", C.amarillo, 15) + caja(-164, 78, 328, 60, 8, C.coral, 12) + bola(-186, -98, 19, C.rosa) + bola(0, -156, 21, C.cian) + bola(186, -98, 19, C.rosa) + [-90, 0, 90].map((x) => bola(x, 108, 13, C.lima, 7)).join(""));
  },
  maleta(u, k, r) {
    return `<path d="M-74,-140 V-206 H74 V-140" fill="none" stroke="${INK}" stroke-width="28" stroke-linejoin="round"/>` + g(`rotate(${(Math.sin(u * 5) * 2).toFixed(2)})`, placa(460, 330, 30, C.naranja) + [-150, 150].map((x) => `<rect x="${x - 21}" y="-160" width="42" height="320" fill="${C.madera}" stroke="${INK}" stroke-width="9"/>`).join("") + sello(r || "GIRA", 0, 6, 1, C.lima, -8, 270, 110));
  },
  candado(u, k) {
    return g(mover(0, 40, 1, k > 0 ? 0 : Math.sin(u * 30) * 3), `<path d="M-92,-90 V-170 A92,92 0 0 1 92,-170 V${k > 0 ? -140 : -90}" fill="none" stroke="${INK}" stroke-width="58" ${k > 0 ? `transform="rotate(${(24 * sale(k)).toFixed(1)} -92 -90)"` : ""}/><path d="M-92,-90 V-170 A92,92 0 0 1 92,-170 V${k > 0 ? -140 : -90}" fill="none" stroke="${C.metal}" stroke-width="32" ${k > 0 ? `transform="rotate(${(24 * sale(k)).toFixed(1)} -92 -90)"` : ""}/>` + `<g transform="translate(0,60)">${placa(340, 280, 34, C.amarillo)}${bola(0, -26, 34, INK, 0)}<path d="M-16,-14 H16 L26,72 H-26Z" fill="${INK}"/></g>`);
  },
  corazon(u, k) {
    return g(mover(0, 10, 1.5 + 0.14 * pulso(u)), forma("M0,150 C-210,10 -150,-150 -20,-84 L0,-58 L20,-84 C150,-150 210,10 0,150Z", C.coral, 11) + `<path d="M-104,-50 Q-92,-88 -56,-88" stroke="#fff" stroke-width="16" fill="none" stroke-linecap="round"/>` + (k > 0 ? forma("M-10,-66 L22,-14 L-18,26 L16,84 L0,140", "none", 13) : ""));
  },
  telefono(u, k, r) {
    const n = Math.min(6, Math.floor(u * 4));
    return g(mover(0, 0, 1, k > 0 && k < 1 ? Math.sin(u * 70) * 5 : 4), placa(300, 520, 44, INK) + `<rect x="-128" y="-236" width="256" height="472" rx="30" fill="${C.cream}"/>` + Array.from({ length: n }, (_, i) => { const l = i % 2, y = -204 + i * 70; return caja(l ? -18 : -114, y, 132, 48, 22, l ? C.lima : "#fff", 7) + `<path d="M${l ? 6 : -90},${y + 24} h${[70, 84, 52][i % 3]}" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>`; }).join("")) + (r ? sello(r, 20, 150, k, C.coral, -8, 400, 110) : "");
  },
  dinero(u, k, r) {
    return Array.from({ length: 5 }, (_, i) => g(mover((i % 2 ? 10 : -10), 140 - i * 62 * sale(tramo(u, i * 0.09, 0.2)), 1, (i % 2 ? 3 : -3)), caja(-200, -84, 400, 168, 12, i % 2 ? C.lima : "#a8e02c", 12) + bola(0, 0, 50, C.cream, 9) + cen("€", 0, 28, 74))).join("") + (r ? sello(r, 0, -10, k, C.coral, -7, 440, 160) : "");
  },
};
const BRILLAN = new Set(["trofeo", "micro", "corona"]); // el resplandor se pinta detrás de Bolazo
