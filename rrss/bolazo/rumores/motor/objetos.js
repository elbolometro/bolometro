// Objetos en 3D, todos centrados y de 1,2 de ancho aproximado. `r` es el rótulo que llevan escrito.
import { T, COLOR, aro, azar, bola, caja, cartel, cilindro, luz, mat, oro, pieza } from "./base.js";

const papel = { fondo: "#fff4e0", color: "#14101c" }, rojo = { fondo: "#ff2e63", color: "#fff" };
const tumbado = (m) => { m.rotation.x = Math.PI / 2; return m; };
const forma = (puntos, fondo, material, g) => {
  const f = new T.Shape();
  f.moveTo(...puntos[0]);
  for (const p of puntos.slice(1)) f[p.length === 2 ? "lineTo" : "bezierCurveTo"](...p);
  return pieza(new T.ExtrudeGeometry(f, { depth: fondo, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 20 }), material, g, 0, 0, -fondo / 2);
};
export const OBJETOS = {
  casete(g, r) {
    caja(1.15, 0.74, 0.17, mat("#1f8fe0", { emissive: "#1f8fe0", emissiveIntensity: 0.25 }), g);
    cartel(r || "MIX", 0.95, 0.28, g, 0, 0.17, 0.09, { fondo: "#fff" });
    for (const x of [-0.25, 0.25]) { tumbado(cilindro(0.115, 0.115, 0.03, mat(COLOR.blanco), g, x, -0.13, 0.09)); caja(0.03, 0.17, 0.03, mat(COLOR.tinta), g, x, -0.13, 0.11, 0.01); }
  },
  vinilo(g, r) {
    tumbado(cilindro(0.64, 0.64, 0.05, mat("#2b2440", { roughness: 0.2, metalness: 0.3 }), g));
    for (const q of [0.34, 0.44, 0.54]) aro(q, 0.008, mat("#6d6390"), g, 0, 0, 0.027);
    tumbado(cilindro(0.24, 0.24, 0.07, mat(COLOR.rojo), g));
    if (r) cartel(r, 0.4, 0.2, g, 0, 0, 0.04, { color: "#fff" });
  },
  carta(g, r) {
    caja(1.2, 0.8, 0.05, mat(COLOR.crema), g, 0, 0, 0, 0.02);
    for (const s of [-1, 1]) { const l = caja(0.72, 0.02, 0.02, mat(0xb89c70), g, s * 0.3, 0.2, 0.03, 0.01); l.rotation.z = s * 0.58; }
    cartel(r || "URGENTE", 0.86, 0.26, g, 0, -0.2, 0.035, rojo);
  },
  hoja(g, r) {
    caja(0.9, 1.2, 0.04, mat(COLOR.crema), g, 0, 0, 0, 0.02);
    cartel(r || "LETRA", 0.8, 0.34, g, 0, 0.34, 0.03, papel);
    for (let i = 0; i < 5; i++) caja(i % 2 ? 0.5 : 0.66, 0.035, 0.01, mat(0x8d8199), g, i % 2 ? -0.08 : 0, 0.06 - i * 0.12, 0.028, 0.005);
  },
  trofeo(g, r) {
    const o = oro();
    pieza(new T.LatheGeometry([[0, -0.1], [0.12, -0.1], [0.3, 0.05], [0.42, 0.35], [0.45, 0.6], [0.4, 0.6], [0.3, 0.2], [0, 0.1]].map((p) => new T.Vector2(...p)), 40), o, g);
    for (const s of [-1, 1]) aro(0.2, 0.04, o, g, s * 0.46, 0.33, 0);
    cilindro(0.07, 0.12, 0.3, o, g, 0, -0.2, 0);
    caja(0.62, 0.28, 0.5, mat(COLOR.tinta), g, 0, -0.46, 0, 0.04);
    if (r) cartel(r, 0.54, 0.2, g, 0, -0.46, 0.255, { color: "#ffd54a" });
  },
  micro(g) {
    bola(0.27, mat(0xc9c6d6, { metalness: 0.8, roughness: 0.3 }), g, 0, 0.45, 0);
    aro(0.27, 0.035, mat(COLOR.rojo), g, 0, 0.42, 0).rotation.x = Math.PI / 2;
    cilindro(0.19, 0.11, 0.85, mat(COLOR.tinta), g, 0, -0.1, 0);
    g.rotation.z = -0.4;
  },
  guitarra(g) {
    const r = mat(COLOR.rojo, { roughness: 0.25 });
    for (const [q, y] of [[0.4, -0.42], [0.3, 0.02]]) tumbado(cilindro(q, q, 0.17, r, g, 0, y, 0));
    tumbado(cilindro(0.13, 0.13, 0.19, mat(COLOR.tinta), g, 0, -0.12, 0));
    caja(0.12, 0.95, 0.09, mat(COLOR.madera), g, 0, 0.62, 0.05, 0.02);
    caja(0.22, 0.26, 0.09, mat(COLOR.tinta), g, 0, 1.16, 0.05, 0.03);
    for (const x of [-0.03, 0.03]) caja(0.008, 1.5, 0.01, mat(COLOR.blanco), g, x, 0.36, 0.11, 0.003);
    g.rotation.z = -0.35;
  },
  altavoz(g) {
    caja(0.95, 1.35, 0.7, mat(0x2a2338), g);
    for (const [y, q] of [[-0.26, 0.34], [0.38, 0.19]]) { aro(q, 0.045, oro(), g, 0, y, 0.36); bola(q * 0.8, mat(COLOR.tinta), g, 0, y, 0.32).scale.z = 0.35; }
  },
  maleta(g, r) {
    caja(1.15, 0.82, 0.36, mat(COLOR.madera), g, 0, -0.05, 0, 0.08);
    for (const x of [-0.38, 0.38]) caja(0.09, 0.84, 0.38, mat(COLOR.tinta), g, x, -0.05, 0, 0.02);
    aro(0.17, 0.04, mat(COLOR.tinta), g, 0, 0.38, 0, Math.PI);
    if (r) cartel(r, 0.6, 0.26, g, 0, -0.05, 0.19, papel);
  },
  telefono(g, r) {
    caja(0.72, 1.4, 0.1, mat(COLOR.tinta, { roughness: 0.2 }), g, 0, 0, 0, 0.05);
    const p = pieza(new T.PlaneGeometry(0.64, 1.28), new T.MeshBasicMaterial({ color: 0xffffff }), g, 0, 0, 0.055, false);
    p.name = "pantalla";
    if (g.captura) p.material.map = g.captura;
    else { p.material.color.set(0x3a1f5c); cartel(r || "LLAMANDO…", 0.58, 0.4, g, 0, 0.1, 0.06, { color: "#fff" }); }
  },
  corona(g) {
    const o = oro();
    aro(0.46, 0.09, o, g, 0, -0.22, 0).rotation.x = Math.PI / 2;
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; pieza(new T.ConeGeometry(0.15, 0.5, 4), o, g, Math.sin(a) * 0.44, 0.06, Math.cos(a) * 0.44); bola(0.065, mat(COLOR.rojo), g, Math.sin(a) * 0.44, 0.34, Math.cos(a) * 0.44); }
  },
  candado(g, r) {
    caja(0.95, 0.75, 0.36, oro(), g, 0, -0.2, 0, 0.1);
    aro(0.3, 0.08, mat(0xb9b6c8, { metalness: 0.8 }), g, 0, 0.2, 0, Math.PI);
    if (r) cartel(r, 0.8, 0.42, g, 0, -0.2, 0.19);
    else { bola(0.09, mat(COLOR.tinta), g, 0, -0.14, 0.17); caja(0.08, 0.2, 0.05, mat(COLOR.tinta), g, 0, -0.28, 0.18, 0.02); }
  },
  corazon(g, r) {
    forma([[0, -0.6], [-0.75, -0.05, -0.65, 0.55, -0.3, 0.55], [-0.12, 0.55, 0, 0.42, 0, 0.28], [0, 0.42, 0.12, 0.55, 0.3, 0.55], [0.65, 0.55, 0.75, -0.05, 0, -0.6]], 0.28, mat(COLOR.rojo, { roughness: 0.25 }), g);
    if (r) cartel(r, 0.7, 0.34, g, 0, 0.1, 0.19, { color: "#fff" });
  },
  dinero(g, r) {
    const o = oro();
    tumbado(cilindro(0.58, 0.58, 0.12, o, g));
    aro(0.5, 0.03, o, g, 0, 0, 0.07);
    cartel(r || "€", 0.7, 0.7, g, 0, 0, 0.075, { color: "#7a4300" });
  },
  reloj(g) {
    tumbado(cilindro(0.55, 0.55, 0.2, mat(COLOR.rojo), g));
    tumbado(cilindro(0.46, 0.46, 0.22, mat(COLOR.crema), g));
    const m = mat(COLOR.tinta);
    caja(0.05, 0.36, 0.03, m, g, 0, 0.16, 0.125, 0.01);
    caja(0.26, 0.05, 0.03, m, g, 0.12, 0, 0.125, 0.01);
    for (const s of [-1, 1]) { bola(0.17, oro(), g, s * 0.36, 0.52, 0); cilindro(0.04, 0.04, 0.3, m, g, s * 0.3, -0.56, 0).rotation.z = s * 0.4; }
  },
  furgoneta(g, r) {
    caja(1.5, 0.75, 0.75, mat(COLOR.naranja, { roughness: 0.3 }), g, 0, 0.1, 0, 0.14);
    caja(1.52, 0.2, 0.77, mat(COLOR.crema), g, 0, -0.1, 0, 0.06);
    caja(0.34, 0.28, 0.78, mat(COLOR.tinta, { roughness: 0.15 }), g, 0.5, 0.26, 0, 0.04);
    cartel(r || "DE GIRA", 0.85, 0.26, g, -0.2, 0.27, 0.385, { color: "#14101c" });
    for (const x of [-0.45, 0.45]) for (const z of [-0.34, 0.34]) { tumbado(cilindro(0.2, 0.2, 0.14, mat(COLOR.tinta), g, x, -0.3, z)); tumbado(cilindro(0.09, 0.09, 0.16, mat(0xb9b6c8), g, x, -0.3, z)); }
    bola(0.07, luz(0xffe9a8, 2), g, 0.75, 0, 0.2);
    g.scale.setScalar(0.8);
  },
  mazo(g) {
    const m = mat(COLOR.madera), c = new T.Group();
    g.add(c);
    cilindro(0.3, 0.3, 0.75, m, c, 0, 0.35, 0).rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) cilindro(0.32, 0.32, 0.1, oro(), c, s * 0.26, 0.35, 0).rotation.z = Math.PI / 2;
    cilindro(0.07, 0.09, 1.1, m, c, 0, -0.3, 0);
    c.rotation.z = -0.35;
  },
  calendario(g, r) {
    caja(1.05, 1.1, 0.08, mat(COLOR.blanco), g, 0, 0, 0, 0.04);
    caja(1.05, 0.3, 0.1, mat(COLOR.rojo), g, 0, 0.42, 0, 0.04);
    for (const x of [-0.28, 0.28]) cilindro(0.04, 0.04, 0.24, mat(COLOR.tinta), g, x, 0.58, 0);
    cartel(r || "HOY", 0.95, 0.7, g, 0, -0.13, 0.05, { fondo: "#fff" });
  },
  tele(g, r) {
    caja(1.25, 0.95, 0.55, mat(0xff8a3c), g, 0, 0, 0, 0.12);
    cartel(r || "ÚLTIMA HORA", 0.95, 0.68, g, 0, 0, 0.285, { fondo: "#1c2f6b", color: "#fff" });
    for (const s of [-1, 1]) cilindro(0.02, 0.02, 0.5, mat(COLOR.tinta), g, s * 0.18, 0.66, 0).rotation.z = -s * 0.5;
  },
  bocadillo(g) {
    const pan = mat("#d99a4e");
    for (const y of [-0.17, 0.17]) { const b = pieza(new T.CapsuleGeometry(0.24, 0.85, 8, 20), pan, g, 0, y, 0); b.rotation.z = Math.PI / 2; b.scale.set(0.75, 1, 1.1); }
    caja(1.15, 0.07, 0.6, mat("#ffd23f"), g, 0, 0.03, 0, 0.03);
    caja(1.2, 0.06, 0.52, mat("#e2574c"), g, 0, -0.04, 0, 0.03);
  },
  vaso(g, r) {
    cilindro(0.42, 0.31, 1.05, mat(COLOR.lima, { roughness: 0.25 }), g);
    aro(0.42, 0.035, mat(COLOR.blanco), g, 0, 0.52, 0).rotation.x = Math.PI / 2;
    cilindro(0.39, 0.39, 0.04, mat(COLOR.tinta), g, 0, 0.5, 0);
    cilindro(0.035, 0.035, 0.7, mat(COLOR.rosa), g, 0.14, 0.75, 0).rotation.z = -0.22;
    cartel(r || "FEST", 0.5, 0.36, g, 0, 0.02, 0.385, { color: "#16120f" });
  },
  oveja(g) {
    const lana = mat("#fff8ec", { roughness: 1 }), t = mat("#3a3040", { roughness: 0.7 }), r = azar(5);
    bola(0.4, lana, g, -0.08, 0, 0).scale.set(1.15, 0.9, 0.9);
    for (let i = 0; i < 26; i++) { const y = 1 - (2 * (i + 0.5)) / 26, q = Math.sqrt(1 - y * y), a = i * 2.4; bola(0.13 + r() * 0.05, lana, g, -0.08 + Math.cos(a) * q * 0.46, y * 0.36, Math.sin(a) * q * 0.36); }
    for (const x of [-0.32, 0.14]) for (const z of [-0.16, 0.16]) cilindro(0.06, 0.055, 0.36, t, g, x, -0.5, z);
    const k = new T.Group();
    k.position.set(0.16, 0.16, 0.44);
    k.rotation.y = -1.25;
    g.add(k);
    bola(0.23, t, k).scale.set(1.25, 1, 0.85);
    for (const [x, y, z] of [[-0.08, 0.22, 0], [0.02, 0.2, 0.11], [0.02, 0.2, -0.11]]) bola(0.12, lana, k, x, y, z);
    for (const s of [-1, 1]) {
      bola(0.085, mat(COLOR.blanco), k, 0.15, 0.06, s * 0.14);
      bola(0.04, mat(COLOR.tinta), k, 0.215, 0.05 + s * 0.02, s * 0.165);
      bola(0.11, t, k, -0.06, 0.04, s * 0.27).scale.set(0.6, 0.4, 1.4);
    }
    g.scale.set(-0.95, 0.95, 0.95); // mira hacia Bolazo
  },
  cabra(g) {
    const pelo = mat("#f4efe6", { roughness: 0.9 }), t = mat(COLOR.tinta), cuerno = mat("#b08a5a");
    const c = bola(0.42, pelo, g, -0.08, -0.05, 0);
    c.scale.set(1.15, 0.85, 0.8);
    for (const x of [-0.36, 0.18]) for (const z of [-0.17, 0.17]) { cilindro(0.07, 0.06, 0.42, pelo, g, x, -0.45, z); cilindro(0.065, 0.07, 0.1, t, g, x, -0.68, z); }
    const k = new T.Group();
    k.position.set(0.42, 0.34, 0.08);
    k.rotation.y = -0.75;
    g.add(k);
    const h = bola(0.25, pelo, k);
    h.scale.set(1.25, 0.95, 0.85);
    bola(0.15, mat("#e9b8a8"), k, 0.24, -0.06, 0).scale.set(1, 0.8, 0.95);
    for (const s of [-1, 1]) {
      bola(0.075, mat(COLOR.blanco), k, 0.14, 0.11, s * 0.16);
      bola(0.036, t, k, 0.195, 0.11 + s * 0.02, s * 0.185);
      const o = bola(0.11, pelo, k, -0.08, 0.06, s * 0.27);
      o.scale.set(0.6, 0.4, 1.5);
      const q = aro(0.17, 0.045, cuerno, k, -0.12, 0.2, s * 0.1, 2.1);
      q.rotation.z = 0.9;
    }
    pieza(new T.ConeGeometry(0.07, 0.24, 10), pelo, k, 0.22, -0.28, 0).rotation.x = Math.PI;
    bola(0.09, pelo, g, -0.56, 0.12, 0);
    g.scale.set(-0.88, 0.88, 0.88); // mira hacia Bolazo
  },
  tijeras(g) {
    const acero = mat("#8f97b3", { metalness: 0.45, roughness: 0.5 });
    for (const s of [-1, 1]) {
      const h = new T.Group();
      g.add(h);
      h.rotation.z = s * 0.3;
      h.position.z = s * 0.025;
      forma([[-0.07, -0.05], [0.07, -0.05], [0.05, 0.5], [0, 0.72], [-0.07, 0.5]], 0.03, acero, h);
      aro(0.19, 0.055, mat(COLOR.rojo), h, -s * 0.05, -0.36, 0);
      caja(0.09, 0.2, 0.07, mat(COLOR.rojo), h, 0, -0.12, 0, 0.03);
    }
    tumbado(cilindro(0.05, 0.05, 0.14, oro(), g));
  },
  bombilla(g) {
    bola(0.42, new T.MeshStandardMaterial({ color: "#ffe27a", emissive: "#ffc83d", emissiveIntensity: 1.1, roughness: 0.15 }), g, 0, 0.2, 0);
    cilindro(0.3, 0.2, 0.22, luz("#ffd35c", 0.9), g, 0, -0.2, 0);
    for (const y of [-0.36, -0.46, -0.56]) aro(0.17, 0.05, mat("#b9b6c8", { metalness: 0.8 }), g, 0, y, 0).rotation.x = Math.PI / 2;
    bola(0.12, mat(COLOR.tinta), g, 0, -0.62, 0);
  },
  cohete(g, r) {
    pieza(new T.LatheGeometry([[0, -0.5], [0.24, -0.5], [0.33, -0.2], [0.33, 0.15], [0.22, 0.5], [0, 0.8]].map((p) => new T.Vector2(...p)), 36), mat(COLOR.blanco, { roughness: 0.25 }), g);
    pieza(new T.ConeGeometry(0.235, 0.36, 36), mat(COLOR.rojo), g, 0, 0.65, 0);
    tumbado(cilindro(0.13, 0.13, 0.08, mat(COLOR.cian, { roughness: 0.1 }), g, 0, 0.2, 0.3));
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + Math.PI / 2, q = caja(0.07, 0.4, 0.34, mat(COLOR.rojo), g, Math.cos(a) * 0.36, -0.42, Math.sin(a) * 0.36, 0.03); q.rotation.y = -a + Math.PI / 2; }
    pieza(new T.ConeGeometry(0.17, 0.42, 20), luz("#ff9a2e", 2), g, 0, -0.72, 0).rotation.x = Math.PI;
    if (r) cartel(r, 0.5, 0.18, g, 0, -0.14, 0.335, { color: "#14101c" });
    g.rotation.z = -0.3;
  },
  fotos(g, r) {
    [[-0.2, 0.1, 0.16], [0.18, -0.04, -0.12]].forEach(([x, y, a], i) => {
      const f = new T.Group();
      g.add(f);
      f.position.set(x, y, i * 0.05);
      f.rotation.z = a;
      caja(0.86, 1, 0.03, mat(COLOR.blanco), f, 0, 0, 0, 0.02);
      cartel(i ? r || "1996" : "?", 0.74, 0.68, f, 0, 0.09, 0.02, { fondo: i ? "#ff2e63" : "#1f8fe0", color: "#fff" });
    });
  },
};
export function crearObjeto(nombre, texto, captura) {
  const g = new T.Group(), dentro = new T.Group();
  dentro.captura = captura;
  OBJETOS[nombre](dentro, texto);
  g.add(dentro);
  return g;
}
