// Coreografías: qué hacen Bolazo, el objeto y la cámara en cada plano.
// Cada una prepara lo suyo y devuelve `(u, d, k, t) => {camara, ...}`: u = segundos dentro del plano, d = duración,
// k = momento de la palabra marcada (ahí pasa lo importante), t = segundos del vídeo.
import { T, COLOR, V, aro, azar, bola, caida, caja, cartel, cilindro, luz, mat, mezcla, oro, pieza, rebote, rotulo, suave } from "./base.js";
import { crearObjeto } from "./objetos.js";

const paso = (u) => u * 11;
// Por dónde se coge un objeto: abajo y por delante. Se mide una vez y la mano va ahí aunque se mueva, gire o cambie de tamaño
const asidero = (o) => {
  const c = new T.Box3().setFromObject(o), punto = V(c.min.x * 0.35 + c.max.x * 0.15, c.min.y * 0.72, c.max.z + 0.06);
  return () => { o.updateWorldMatrix(true, false); return o.localToWorld(punto.clone()); };
};
export const PLANOS = {
  // Se acerca de puntillas, agarra el objeto del pedestal y lo levanta
  coger({ g, B, p, objeto }) {
    const o = objeto(), ped = new T.Group(), asa = asidero(o);
    g.add(o, ped);
    ped.position.set(1.3, 0, 0.3);
    cilindro(0.6, 0.72, 1.45, mat(COLOR.morado), ped, 0, 0.72, 0);
    aro(0.61, 0.035, luz(COLOR.neon, 1.5), ped, 0, 1.45, 0).rotation.x = Math.PI / 2;
    return (u, d, k, t) => {
      const w = suave(u, 0, k * 0.8), a = suave(u, k * 0.75, k), l = rebote(u, k, k + 0.4);
      o.position.set(mezcla(1.3, 0.92, a * l), mezcla(2.05, 3.05, l), mezcla(0.3, 1, l));
      o.rotation.set(0, mezcla(Math.sin(t * 1.5) * 0.5, -0.15, a), l * 0.14);
      const base = { x: mezcla(-1.55, -0.4, w), z: 0.35, giro: mezcla(0.95, 0.4, a), anda: w < 1 ? paso(u) : null, gesto: l > 0.3 ? p.gesto : "chulo", mira: [1 - l, 0], lado: w < 1 ? Math.sin(paso(u)) * 0.05 : 0, t };
      B.pose(base);
      const mano = B.local(asa());
      B.pose({ ...base, der: a > 0 ? mano.map((v, i) => mezcla([0.85, 1.5, 0.5][i], v, a)) : [0.85, 1.5, 0.5], izq: [-0.8, 1.6, 0.5] });
      return { de: [mezcla(2.4, 0.4, u / d), mezcla(1.6, 2.7, u / d), 8.6], a: [mezcla(0, 0.3, w), 2.75, 0] };
    };
  },
  // Encima de un radiocasete gigante que lleva el objeto dentro
  equipo({ g, B, p, objeto }) {
    const x = new T.Group(), o = objeto();
    g.add(x);
    caja(4.2, 2.2, 1, mat(COLOR.rojo, { roughness: 0.3 }), x, 0, 1.1, 0, 0.2);
    caja(1.5, 1, 0.1, mat(COLOR.tinta), x, 0, 1.4, 0.5);
    x.add(o);
    const conos = [-1.4, 1.4].map((q) => { const c = new T.Group(); c.position.set(q, 1.05, 0.52); x.add(c); cilindro(0.62, 0.62, 0.12, mat(COLOR.tinta), c).rotation.x = Math.PI / 2; aro(0.55, 0.05, oro(), c, 0, 0, 0.07); bola(0.4, mat("#3a3347"), c, 0, 0, 0.02).scale.z = 0.4; return c; });
    aro(1.2, 0.09, mat(COLOR.tinta), x, 0, 2.15, -0.2, Math.PI).scale.y = 0.45;
    const barras = [...Array(9)].map((_, i) => pieza(new T.BoxGeometry(0.11, 1, 0.05), luz([COLOR.lima, COLOR.amarillo, COLOR.rosa][i % 3], 1.2), x, -0.55 + i * 0.137, 0.35, 0.54, false));
    return (u, d, k, t) => {
      const e = rebote(u, 0.05, 0.45), pum = Math.exp(-((t * 2.2) % 1) * 5), b = Math.sin(t * 6.9);
      x.scale.set(1 + pum * 0.04, 1 - pum * 0.04, 1);
      conos.forEach((c) => c.scale.setScalar(1 + pum * 0.13));
      barras.forEach((q, j) => { const h = 0.12 + 0.5 * Math.abs(Math.sin(t * 11 + j * 1.7)); q.scale.y = h; q.position.y = 0.2 + h / 2; });
      o.position.set(0, mezcla(4.4, 1.4, e), mezcla(1.8, 0.66, e));
      o.rotation.x = mezcla(-0.9, 0, e);
      o.scale.setScalar(0.95);
      B.pose({ y: 1.95 + pum * 0.1, z: -0.3, lado: b * 0.13, sentado: true, izq: [-1.1, 2.25 + b * 0.35, 0.5], der: [1.1, 2.25 - b * 0.35, 0.5], gesto: p.gesto, t });
      return { de: [mezcla(-1.9, 1.3, u / d), 2.9, mezcla(10.4, 9.4, u / d)], a: [0, 3.75, 0], pulso: pum };
    };
  },
  // Llueven copias del objeto hasta formar montañas alrededor
  montana({ g, B, p, objeto, n }) {
    const r = azar(n + 7), torres = [], piezas = [];
    for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1, z = -4.2 + r() * 4.2; torres.push({ x: s * ((z > -1.6 ? 1.35 : 0.5) + r() * 2.6), z, alto: 3 + Math.floor(r() * 5), d: r() * 0.4 }); }
    for (const q of torres) for (let j = 0; j < q.alto; j++) { const o = objeto(); o.scale.setScalar(0.85); g.add(o); piezas.push({ o, q, j, a: (r() - 0.5) * 0.9 }); }
    return (u, d, k, t) => {
      for (const { o, q, j, a } of piezas) {
        const c = caida(u, q.d + j * 0.09, q.d + j * 0.09 + 0.32);
        o.visible = c > 0;
        o.position.set(q.x + a * 0.2, mezcla(9, 0.3 + j * 0.42, c), q.z);
        o.rotation.set(-1.25 * c, a, 0);
      }
      const b = Math.abs(Math.sin(t * 5.6));
      B.pose({ salto: b * 0.4, lado: Math.sin(t * 5.6) * 0.08, izq: [-1, 2.7 + b * 0.2, 0.3], der: [1, 2.7 + b * 0.2, 0.3], gesto: p.gesto, t });
      return { de: [mezcla(0, 2, u / d), mezcla(1.7, 5.4, suave(u, 0.2, d)), mezcla(7.6, 12, suave(u, 0.2, d))], a: [0, mezcla(3.7, 3.3, u / d), -0.5] };
    };
  },
  // Se apaga todo, se enciende un letrero de neón y Bolazo se gira a leerlo
  letrero({ g, B, p, n }) {
    const s = new T.Group(), texto = p.rotulo || "¿?";
    s.position.set(0, 5.5, -3.2);
    g.add(s);
    const cara = pieza(new T.PlaneGeometry(5.2, 1.9), new T.MeshBasicMaterial({ map: rotulo(texto, 5.2, 1.9, { color: "#fff" }), transparent: true }), s, 0, 0, 0.1, false);
    const tono = new T.Color([COLOR.cian, COLOR.lima, COLOR.rosa][n % 3]);
    const marco = luz(COLOR.neon, 2);
    for (const y of [-1.1, 1.1]) caja(5.6, 0.08, 0.08, marco, s, 0, y, 0, 0.03);
    for (const x of [-2.8, 2.8]) caja(0.08, 2.28, 0.08, marco, s, x, 0, 0, 0.03);
    return (u, d, k, t) => {
      const c = p.tipo === "gancho" ? 0.12 : Math.max(0.25, k - 0.2), e = u < c ? 0 : u < c + 0.35 ? (Math.sin(u * 70) > 0 ? 1 : 0.1) : 1;
      cara.material.color.copy(tono).multiplyScalar(e * 1.25 + 0.03);
      marco.emissiveIntensity = e * 1.6;
      const q = suave(u, c + 0.1, c + 0.5) * (1 - suave(u, d - 0.55, d - 0.2));
      B.pose({ giro: q * 2.5, inclina: -0.1 * q, izq: [-0.95, mezcla(1.3, 2, q), 0.4], der: [0.95, mezcla(1.3, 2, q), 0.4], gesto: u > c ? p.gesto : "chulo", mira: [0, u > c ? 1 : 0], t });
      return { de: [0, mezcla(2.4, 1.5, u / d), mezcla(8.4, 9.6, u / d)], a: [0, mezcla(3.2, 3.9, suave(u, c, c + 0.8)), 0], luz: mezcla(0.95, 0.34, suave(u, 0, 0.25)), extra: { pos: [0, 5.2, -1], color: tono, fuerza: e * 60 } };
    };
  },
  // Le caen encima un montón de copias mientras se lleva las manos a la cabeza
  lluvia({ g, B, p, objeto, n }) {
    const r = azar(n + 31), cosas = [...Array(26)].map((_, i) => { const o = objeto(), a = r() * 6.28, q = 1.2 + r() * 2.1; o.scale.setScalar(0.85); g.add(o); const z = Math.sin(a) * q * 0.8 + 0.2, x = Math.cos(a) * q; return { o, x: z > 0 && Math.abs(x) < 1.5 ? 1.5 * Math.sign(x) : x, z, /* ninguna tapa la cara */ d: r() * 0.62, rx: r() * 6, ry: r() * 6, h: (i % 4) * 0.05 }; });
    return (u, d, k, t) => {
      for (const c of cosas) {
        const q = caida(u, c.d * d, c.d * d + 0.75), f = 1 - q;
        c.o.visible = q > 0;
        c.o.position.set(c.x, mezcla(9, 0.08 + c.h, q), c.z);
        c.o.rotation.set((-Math.PI / 2) * q + c.rx * f, c.ry * f, c.ry * 0.5);
      }
      const v = Math.sin(t * 44) * 0.018;
      B.pose({ x: v, izq: [-0.68, 2.62 + v, 0.42], der: [0.68, 2.62 - v, 0.42], codo: -0.1, gesto: p.gesto, mira: [Math.sin(u * 3), 0.5], salto: -0.05, t });
      return { de: [Math.sin(u * 0.7) * 0.8, 2.8, mezcla(9.2, 6.6, suave(u, 0, d))], a: [0, mezcla(3.4, 3.3, u / d), 0] };
    };
  },
  // Enseña el objeto como si fuera un trofeo de tómbola; con `confeti`, fiesta
  ensenar({ g, B, p, objeto, n }) {
    const o = objeto(), rayos = new T.Group(), r = azar(n + 5), asa = asidero(o);
    g.add(o, rayos);
    rayos.position.set(0.95, 3.3, -1.2);
    for (let i = 0; i < 10; i++) { const q = pieza(new T.PlaneGeometry(0.28, 4.4), new T.MeshBasicMaterial({ color: COLOR.amarillo, transparent: true, opacity: 0.13, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), rayos, 0, 0, 0, false); q.rotation.z = (i / 10) * Math.PI; }
    const papeles = p.confeti ? [...Array(90)].map((_, i) => ({ m: pieza(new T.PlaneGeometry(0.13, 0.2), new T.MeshStandardMaterial({ color: [COLOR.lima, COLOR.rosa, COLOR.amarillo, COLOR.cian][i % 4], side: T.DoubleSide }), g, 0, 0, 0, false), x: (r() - 0.5) * 7, z: (r() - 0.5) * 4, v: 1.4 + r() * 1.8, f: r() * 6 })) : [];
    return (u, d, k, t) => {
      const e = rebote(u, Math.max(0, k - 0.25), k + 0.15), b = Math.abs(Math.sin(t * 5)) * 0.12 * e;
      o.position.set(mezcla(0.4, 0.98, e), mezcla(1.6, 3.3, e) + b, 0.95);
      o.rotation.set(0, mezcla(-1.6, 0.05 + Math.sin(t * 1.6) * 0.3, e), 0);
      o.scale.setScalar(mezcla(0.4, 1.12, e));
      rayos.rotation.z = t * 0.5;
      rayos.scale.setScalar(e + 0.001);
      papeles.forEach((q) => { const c = u - k; q.m.visible = c > 0; q.m.position.set(q.x + Math.sin(c * 3 + q.f) * 0.3, 7.6 - c * q.v * 1.5 - (q.f % 1) * 2, q.z); q.m.rotation.set(c * 5 + q.f, c * 4, q.f); });
      const base = { x: -0.55, giro: 0.14, lado: 0.05 * Math.sin(t * 4), salto: p.confeti && u > k ? b * 2 : 0, izq: [-0.85, mezcla(1.2, p.confeti ? 2.8 : 1.4, e), 0.45], gesto: e > 0.4 ? p.gesto : "chulo", mira: [0.8, 0.5], t };
      B.pose(base);
      B.pose({ ...base, der: B.local(asa()) });
      return { de: [mezcla(-1.2, 0.9, u / d), 2.8, mezcla(8.4, 7.6, u / d)], a: [0.1, 3.1, 0] };
    };
  },
  // Un objeto gigante cae al lado y lo hace saltar del susto
  gigante({ g, B, p, objeto }) {
    const o = objeto();
    o.scale.setScalar(2.3);
    g.add(o);
    const polvo = [...Array(14)].map((_, i) => ({ m: bola(0.22, mat("#cbbfd8", { transparent: true, opacity: 0.6 }), g), a: (i / 14) * 6.28 }));
    return (u, d, k, t) => {
      const c = caida(u, Math.max(0, k - 0.3), k), q = u - k, s = q > 0 ? Math.exp(-q * 7) : 0;
      o.position.set(1.05, mezcla(10, 1.75, c) , -0.5);
      o.rotation.set(0, -0.2, q > 0 ? 0.07 * Math.sin(q * 18) * Math.exp(-q * 4) - 0.06 : 0.3);
      polvo.forEach(({ m, a }) => { m.visible = q > 0 && q < 0.7; m.position.set(1.05 + Math.cos(a) * (0.8 + q * 3), 0.2 + q * 0.6, -0.3 + Math.sin(a) * (0.5 + q * 2)); m.scale.setScalar(Math.max(0.01, 1 - q * 1.4)); });
      B.pose({ x: mezcla(-0.5, -0.9, suave(u, k, k + 0.2)), z: 0.6, giro: 0.35, lado: q > 0 ? 0.1 : 0, salto: q > 0 && q < 0.5 ? Math.sin((q / 0.5) * Math.PI) * 0.7 : 0, izq: [-1, q > 0 ? 2.5 : 1.2, 0.4], der: [0.95, q > 0 ? 2.3 : 1.4, 0.6], gesto: q > 0 ? p.gesto : "chicle", mira: [q > 0 ? 1 : 0, q > 0 ? 0.6 : 0], t });
      return { de: [mezcla(-0.7, 0.5, u / d), 2.3, mezcla(9.8, 9.2, u / d)], a: [0.1, 3.1, 0], tiembla: s * 0.16 };
    };
  },
  // Corre hacia cámara perseguido por el objeto
  persecucion({ g, B, p, objeto }) {
    const o = objeto();
    o.scale.setScalar(1.5);
    g.add(o);
    return (u, d, k, t) => {
      const z = u * 1.1, b = Math.abs(Math.sin(t * 9));
      o.position.set(Math.sin(t * 3) * 0.35 + 1.05, 3.3 + b * 0.5, -2.4 + suave(u, 0, k) * 1.2 + suave(u, k, d) * 0.7);
      o.rotation.set(0.25, Math.sin(t * 4) * 0.4, Math.sin(t * 9) * 0.3);
      B.pose({ x: Math.sin(t * 2.2) * 0.3 - 0.2, z: 0.6, anda: t * 17, lado: Math.sin(t * 17) * 0.1, inclina: 0.16, salto: b * 0.14, izq: [-1.05, 2.2 + Math.sin(t * 17) * 0.45, 0.5], der: [1.05, 2.2 - Math.sin(t * 17) * 0.45, 0.5], gesto: p.gesto, mira: [Math.sin(t * 5), 0.2], t });
      return { de: [mezcla(1.6, -1, u / d), 1.9 + b * 0.08, 8.3], a: [0.1, 3, 0], fondoCorre: z * 2.2 };
    };
  },
  // Confidencia a cámara, en primer plano, con el objeto flotando al lado
  hablar({ g, B, p, objeto }) {
    const o = p.objeto ? objeto() : new T.Group(), asa = p.objeto && asidero(o);
    g.add(o);
    return (u, d, k, t) => {
      const e = rebote(u, Math.max(0.05, k - 0.2), k + 0.2);
      o.position.set(0.98, 3.1 + Math.sin(t * 2) * 0.06, 0.95);
      o.scale.setScalar(Math.max(0.001, e) * 0.85);
      o.rotation.set(0, -0.25 + Math.sin(t * 1.4) * 0.2, 0.1);
      // Sin objeto, la mano hace de pantalla junto a la boca, como quien cuenta un secreto
      const base = { x: p.objeto ? -0.4 : -0.1, giro: 0.12, lado: Math.sin(t * 2.4) * 0.05 + 0.04, inclina: 0.06, izq: [-0.85, 1.5 + Math.sin(t * 5) * 0.12, 0.6], der: [0.6, 2.4, 0.75], gesto: p.gesto, mira: [0, 0], t };
      B.pose(base);
      if (asa) B.pose({ ...base, der: B.local(asa()).map((v, i) => mezcla(base.der[i], v, Math.min(1, e))) });
      return { de: [mezcla(-0.5, 0.4, u / d), 2.9, mezcla(7.5, 6.4, u / d)], a: [0.12, 3.25, 0] };
    };
  },
  // La noticia: Bolazo en un escenario con el cartel del concierto detrás. Fija para la escena «noticia»
  concierto({ g, B, p, reel }) {
    const c = new T.Group(), micro = crearObjeto("micro");
    c.position.set(0, 6.18, -3.1);
    g.add(c, micro);
    micro.scale.setScalar(0.62);
    caja(5.3, 3.4, 0.15, new T.MeshBasicMaterial({ color: "#0d0820" }), c, 0, 0, -0.1);
    const neon = luz(COLOR.rosa, 1.8);
    for (const y of [-1.72, 1.72]) caja(5.5, 0.07, 0.1, neon, c, 0, y, 0, 0.03);
    for (const x of [-2.72, 2.72]) caja(0.07, 3.5, 0.1, neon, c, x, 0, 0, 0.03);
    const f = p.fecha, etiqueta = reel.certeza === "anunciado" ? "ANUNCIADO" : "SE RUMOREA";
    cartel(etiqueta, 2.2, 0.4, c, 0, 1.4, 0.02, { fondo: reel.certeza === "anunciado" ? "#c6ff3d" : "#ffd23f", brilla: true });
    cartel(p.rotulo || reel.banda.toUpperCase(), 4.8, 1.05, c, 0, 0.62, 0, { color: "#ffffff", brilla: true });
    if (f) cartel(`${f.dia} ${f.mes} ${f.anio}`, 4.4, 0.6, c, 0, -0.22, 0, { color: "#ffd23f", brilla: true });
    if (p.etiqueta) cartel(p.etiqueta, 4.4, 0.42, c, 0, -0.76, 0, { color: "#7cf7ff", brilla: true });
    return (u, d, k, t) => {
      const e = rebote(u, 0.05, 0.5), b = Math.abs(Math.sin(t * 5.6));
      c.scale.setScalar(Math.max(0.01, e * 0.9));
      const base = { z: 0.7, salto: b * 0.1, lado: Math.sin(t * 5.6) * 0.07, izq: [-1.05, 2.6 + b * 0.25, 0.4], der: [0.42, 2.15, 0.8], gesto: p.gesto, t };
      B.pose(base);
      B.g.updateWorldMatrix(true, true);
      micro.position.copy(B.g.children[0].localToWorld(V(0.36, 2.2, 0.86)));
      micro.rotation.z = 0.35;
      return { de: [mezcla(-1.5, 1.3, u / d), 2.5, mezcla(11.4, 10.2, u / d)], a: [0, 4.45, 0], marca: suave(u, 0.5, 0.9) };
    };
  },
  // Cierre: enseña el móvil con la web. Fijo para la escena «cierre»
  movil({ g, B, p, captura }) {
    const o = crearObjeto("telefono", "EL BOLÓMETRO", captura), asa = asidero(o);
    o.scale.setScalar(1.6);
    g.add(o);
    return (u, d, k, t) => {
      const e = rebote(u, 0.05, 0.5);
      o.position.set(0.98, mezcla(-1.5, 2.6, e), 0.9);
      o.rotation.set(0, -0.28 + Math.sin(t * 1.5) * 0.08, 0.06);
      const base = { x: -0.75, giro: 0.2, lado: Math.sin(t * 3) * 0.05, izq: [-0.9, 2.3 + Math.sin(t * 9) * 0.25, 0.5], gesto: p.gesto, mira: [0.5, 0], t };
      B.pose(base);
      B.pose({ ...base, der: B.local(asa()) });
      return { de: [mezcla(-0.6, 0.5, u / d), 2.7, mezcla(9, 8.4, u / d)], a: [0.12, 3.1, 0], marca: suave(u, 0.3, 0.7) };
    };
  },
};
