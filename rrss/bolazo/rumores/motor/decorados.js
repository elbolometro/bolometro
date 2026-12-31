// Decorados. Cada uno devuelve su grupo y su luz; Bolazo actúa siempre en el centro, mirando a cámara.
import { T, COLOR, V, azar, bola, caja, cartel, cilindro, luz, mat, oro, pieza } from "./base.js";

const suelo = (g, color) => { pieza(new T.PlaneGeometry(80, 80), mat(color, { roughness: 0.6 }), g).rotation.x = -Math.PI / 2; };
const muro = (g, color, z = -5) => pieza(new T.PlaneGeometry(44, 18), mat(color, { roughness: 0.9 }), g, 0, 9, z);
const bombillas = (g, y, z, n = 13) => {
  const tonos = [COLOR.amarillo, COLOR.rosa, COLOR.lima, COLOR.cian];
  const curva = new T.QuadraticBezierCurve3(V(-6, y + 1.2, z), V(0, y - 1, z), V(6, y + 1.2, z));
  pieza(new T.TubeGeometry(curva, 30, 0.018, 6), mat(COLOR.tinta), g);
  for (let i = 0; i < n; i++) { const p = curva.getPoint((i + 0.5) / n); bola(0.1, luz(tonos[i % 4], 2), g, p.x, p.y - 0.12, p.z); }
};
export const DECORADOS = {
  festival(g) {
    suelo(g, "#1d3a2c");
    const r = azar(3);
    for (const [x, z, c, k] of [[-3.7, -4.2, COLOR.naranja, 1.1], [3.9, -5, COLOR.azul, 1.25], [-6, -8, COLOR.rosa, 1.4], [6.4, -8.5, COLOR.amarillo, 1.4], [1.8, -9, COLOR.lima, 1.2]]) {
      const t = pieza(new T.ConeGeometry(1.5 * k, 1.7 * k, 4), mat(c, { roughness: 0.8 }), g, x, 0.85 * k, z);
      t.rotation.y = Math.PI / 4;
      const p = pieza(new T.ConeGeometry(0.55 * k, 1 * k, 3), mat(COLOR.tinta), g, x, 0.5 * k, z + 0.86 * k);
      p.scale.z = 0.3;
    }
    const n = new T.Group();
    n.name = "noria";
    n.position.set(-1.6, 6.4, -15);
    g.add(n);
    pieza(new T.TorusGeometry(4.2, 0.07, 8, 60), luz("#8b5cf6", 1.3), n);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const b = caja(0.06, 8.4, 0.06, mat("#5b4a86"), n); b.rotation.z = a / 2; bola(0.3, luz([COLOR.amarillo, COLOR.rosa, COLOR.cian][i % 3], 1.6), n, Math.cos(a) * 4.2, Math.sin(a) * 4.2, 0.1); }
    bombillas(g, 5.4, -2.6);
    for (let i = 0; i < 40; i++) bola(0.03 + r() * 0.03, new T.MeshBasicMaterial({ color: "#fff" }), g, (r() - 0.5) * 34, 7 + r() * 12, -20);
    return { fondo: "#150f33", clave: "#ffdcb0", contra: COLOR.rosa, fuerza: 1 };
  },
  estudio(g) {
    suelo(g, "#2a1840");
    muro(g, "#3a1f5c");
    const m = mat("#4b2a78", { roughness: 1 });
    for (let i = -8; i < 9; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) caja(0.95, 0.95, 0.35, m, g, i, 1 + j, -4.85, 0.12);
    for (const s of [-1, 1]) { caja(1.5, 2.6, 1.1, mat("#15121d"), g, s * 3.6, 1.3, -3.6); for (const [y, r] of [[0.85, 0.5], [1.95, 0.3]]) { cilindro(r, r, 0.12, oro(), g, s * 3.6, y, -3.02).rotation.x = Math.PI / 2; bola(r * 0.8, mat(COLOR.tinta), g, s * 3.6, y, -2.98).scale.z = 0.3; } }
    return { fondo: "#0b0718", clave: "#ffe2b8", contra: COLOR.rosa, fuerza: 1 };
  },
  sotano(g) {
    suelo(g, "#3a2a24");
    muro(g, "#4a2b22");
    const r = azar(9), ladrillos = [mat("#8a4a35", { roughness: 1 }), mat("#74392a", { roughness: 1 }), mat("#9b5a40", { roughness: 1 })];
    for (let j = 0; j < 13; j++) for (let i = -5; i < 6; i++) if (r() > 0.12) caja(1.12, 0.5, 0.2, ladrillos[Math.floor(r() * 3)], g, i * 1.2 + (j % 2) * 0.6, 0.3 + j * 0.58, -4.9, 0.05);
    for (const [x, y, k] of [[-3.3, 0.45, 0.9], [-3.1, 1.25, 0.7], [3.4, 0.55, 1.1]]) caja(k * 1.3, k, k, mat("#c08a52", { roughness: 0.95 }), g, x, y, -2.9, 0.03);
    cilindro(0.014, 0.014, 4, mat(COLOR.tinta), g, 1.2, 7.6, -1);
    bola(0.17, luz("#ffd58a", 3), g, 1.2, 5.55, -1);
    return { fondo: "#120a08", clave: "#ffc98a", contra: COLOR.naranja, fuerza: 0.9 };
  },
  calle(g) {
    suelo(g, "#23263d");
    const r = azar(21), encendida = luz("#ffd98a", 1.1), apagada = mat("#2a3157");
    for (let i = 0; i < 12; i++) {
      const s = i % 2 ? 1 : -1, x = s * (3.6 + (i % 3) * 2.1 + r()), z = -2.5 - Math.floor(i / 2) * 2.2, h = 4 + r() * 6;
      caja(2.2, h, 2, mat(["#3b3f73", "#51407e", "#2f4a78"][i % 3], { roughness: 0.8 }), g, x, h / 2, z, 0.05);
      for (let y = 0.8; y < h - 0.6; y += 0.85) for (const q of [-0.6, 0, 0.6]) caja(0.34, 0.45, 0.05, r() > 0.45 ? encendida : apagada, g, x + q, y, z + 1.01, 0.02);
    }
    for (let i = 0; i < 9; i++) caja(0.22, 0.02, 1, mat("#d9d4c4"), g, 0, 0.01, 3 - i * 2.2, 0.01);
    return { fondo: "#101535", clave: "#ffe0c0", contra: COLOR.neon, fuerza: 1 };
  },
  juzgado(g) {
    suelo(g, "#4a3524");
    muro(g, "#5b2f35");
    const marmol = mat("#e9dfd2", { roughness: 0.5 });
    for (const x of [-5.6, -2.9, 2.9, 5.6]) { cilindro(0.42, 0.48, 7, marmol, g, x, 3.6, -4); caja(1.3, 0.35, 1.3, marmol, g, x, 0.17, -4); caja(1.3, 0.35, 1.3, marmol, g, x, 7.1, -4); }
    caja(13, 0.7, 1.5, marmol, g, 0, 7.6, -4);
    caja(4, 1.5, 0.9, mat(COLOR.madera), g, 0, 0.75, -3.6);
    cartel("AQUÍ SE LÍA", 3.2, 0.8, g, 0, 0.85, -3.13, { color: "#ffd54a" });
    return { fondo: "#170b10", clave: "#ffe6c6", contra: COLOR.morado, fuerza: 1 };
  },
  escenario(g) {
    caja(12, 0.5, 7, mat("#241b3a"), g, 0, -0.25, -1.4, 0.05);
    pieza(new T.PlaneGeometry(80, 80), mat("#0d0a18"), g, 0, -1.6, 0).rotation.x = -Math.PI / 2;
    muro(g, "#1b1236", -5.4);
    const f = mat("#8f8aa8", { metalness: 0.7, roughness: 0.35 });
    for (const x of [-4.6, 4.6]) caja(0.35, 9, 0.35, f, g, x, 4.5, -3.6);
    caja(10, 0.35, 0.35, f, g, 0, 8.4, -3.6);
    [COLOR.rosa, COLOR.lima, COLOR.cian, COLOR.amarillo].forEach((c, i) => {
      const h = new T.Group();
      h.name = "foco";
      h.userData.fase = i * 1.7;
      h.position.set(-3.6 + i * 2.4, 8.1, -3.4);
      g.add(h);
      cilindro(0.2, 0.26, 0.45, mat(COLOR.tinta), h, 0, 0, 0);
      const haz = pieza(new T.ConeGeometry(1.5, 9, 32, 1, true), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.13, blending: T.AdditiveBlending, side: T.DoubleSide, depthWrite: false }), h, 0, -4.6, 0, false);
      haz.renderOrder = 2;
    });
    // El público son otros bolos, de espaldas: siluetas con gorro
    const cuerpo = new T.LatheGeometry([[0, 0], [0.5, 0], [0.62, 0.35], [0.3, 1.1], [0.42, 1.55], [0.3, 1.85], [0, 1.95]].map((p) => new T.Vector2(...p)), 18), tonos = [COLOR.azul, COLOR.naranja, COLOR.rosa, COLOR.lima];
    for (let i = 0; i < 9; i++) {
      const p = new T.Group();
      p.name = "publico";
      p.userData.fase = i * 2.1;
      p.position.set(-3.6 + i * 0.9, -2.1, 2.7 + (i % 2) * 0.6);
      g.add(p);
      pieza(cuerpo, mat("#3a2f58"), p);
      cilindro(0.3, 0.52, 0.34, mat(tonos[i % 4], { roughness: 0.8 }), p, 0, 1.86, 0);
    }
    return { fondo: "#0a0618", clave: "#fff0d8", contra: COLOR.rosa, fuerza: 1.1 };
  },
};
export const animarDecorado = (g, t) => g.traverse((o) => {
  if (o.name === "noria") o.rotation.z = t * 0.12;
  if (o.name === "foco") o.rotation.set(0.32, 0, Math.sin(t * 1.3 + o.userData.fase) * 0.4);
  if (o.name === "publico") o.position.y = -2.1 + Math.abs(Math.sin(t * 6.6 + o.userData.fase)) * 0.22;
});
