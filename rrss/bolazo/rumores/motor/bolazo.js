// Bolazo en 3D: cuerpo, cara y extremidades. `pose` lo coloca entero en cada fotograma.
import { T, COLOR, V, aro, bola, caja, cartel, lim, mat, mezcla, pieza, vinilo } from "./base.js";

// Cada cara: párpado (0 abierto, 1 cerrado), cejas (altura y ángulo), ojos, boca abierta (ancho, alto) o línea de boca (1 sonríe, -1 triste, 0 seria)
export const GESTOS = {
  feliz: () => ({ parpado: 0.1, ceja: 0.05, boca: [1.5, 0.95] }),
  risa: () => ({ parpado: 0.75, ceja: 0.12, boca: [1.8, 1.25] }),
  sorpresa: () => ({ ceja: 0.2, ojos: 1.14, boca: [0.8, 1.15] }),
  grito: () => ({ ceja: 0.2, angulo: 0.35, ojos: 1.2, boca: [1.2, 1.55] }),
  miedo: () => ({ ceja: 0.16, angulo: 0.4, ojos: 1.12, boca: [1.5, 0.5] }),
  pena: () => ({ parpado: 0.35, ceja: 0.06, angulo: 0.42, linea: -1 }),
  sospecha: () => ({ parpado: 0.5, angulo: -0.22, linea: 0.35 }),
  guino: () => ({ parpado: 0.1, guino: true, ceja: 0.08, linea: 1 }),
  chulo: () => ({ parpado: 0.55, ceja: 0.1, chula: true, linea: 0.35, reojo: true }),
  lengua: () => ({ parpado: 0.62, ceja: 0.12, boca: [1.6, 1], lengua: true }),
  chicle: () => ({ parpado: 0.35, ceja: 0.06, linea: 0, chicle: true, reojo: true }),
  serio: () => ({ parpado: 0.3, angulo: -0.12, linea: 0 }),
};

// Identidad: lo que Bolazo lleva SIEMPRE es el pendiente de púa (uno solo), las dos rayas del cuello y la pulsera de festival.
// Lo que cambia de un vídeo a otro es el look, y todos son de festival. No se añade ninguno sin nada en la cabeza.
export const LOOKS = {
  pescador: () => ({ gorro: ["azul", "lima"], zapas: "lima", rayas: "coral" }),
  vip: () => ({ gorro: ["azul", "lima"], pase: true, zapas: "rosa", rayas: "azul" }),
  camping: () => ({ gorro: ["lima", "morado"], rinonera: "rosa", zapas: "morado", rayas: "morado" }),
  solazo: () => ({ gorro: ["rosa", "amarillo"], gafas: "gorro", zapas: "amarillo", rayas: "rosa" }),
  resaca: () => ({ gorro: ["naranja", "azul"], gafas: "ojos", pase: true, zapas: "azul", rayas: "naranja" }),
  pogo: () => ({ banda: "coral", rinonera: "amarillo", zapas: "naranja", rayas: "ink" }),
};
const PUA = () => {
  const f = new T.Shape();
  f.moveTo(0, 0.15);
  f.bezierCurveTo(0.13, 0.15, 0.18, 0.08, 0.14, -0.03);
  f.bezierCurveTo(0.1, -0.13, 0.04, -0.2, 0, -0.22);
  f.bezierCurveTo(-0.04, -0.2, -0.1, -0.13, -0.14, -0.03);
  f.bezierCurveTo(-0.18, 0.08, -0.13, 0.15, 0, 0.15);
  return new T.ExtrudeGeometry(f, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
};

function vestir(cuerpo, look) {
  const tela = (c) => mat(COLOR[c], { roughness: 0.75 });
  const pendiente = new T.Group();
  pendiente.name = "pendiente";
  pendiente.position.set(-0.6, 2.5, 0.2);
  cuerpo.add(pendiente);
  aro(0.065, 0.017, mat(COLOR.metal, { metalness: 0.9, roughness: 0.2 }), pendiente, 0, -0.02, 0);
  pieza(PUA(), mat(COLOR.lima, { roughness: 0.25, emissive: COLOR.lima, emissiveIntensity: 0.25 }), pendiente, 0, -0.24, 0);
  if (look.gorro) {
    const [tono, cinta] = look.gorro, g = new T.Group();
    g.name = "gorro";
    g.position.y = 3.07;
    g.rotation.set(-0.2, 0, 0.07);
    cuerpo.add(g);
    const t = tela(tono);
    t.side = T.DoubleSide;
    const lado = [[0.9, -0.2], [0.87, -0.19], [0.74, -0.03], [0.6, 0.1], [0.585, 0.16], [0.53, 0.52], [0.49, 0.57], [0.42, 0.59], [0, 0.6]].map((p) => new T.Vector2(...p));
    pieza(new T.LatheGeometry(lado, 48), t, g);
    aro(0.59, 0.035, tela(cinta), g, 0, 0.17, 0).rotation.x = Math.PI / 2;
    for (const [r, y] of [[0.68, 0.04], [0.8, -0.1]]) aro(r, 0.007, tela(cinta), g, 0, y, 0).rotation.x = Math.PI / 2;
  }
  if (look.banda) {
    aro(0.58, 0.075, tela(look.banda), cuerpo, 0, 2.98, 0).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) { const n = caja(0.13, 0.42, 0.04, tela(look.banda), cuerpo, 0.56, 2.86, -0.18, 0.02); n.rotation.z = 0.35 + s * 0.22; }
  }
  if (look.gafas) {
    const g = new T.Group(), n = mat(COLOR.tinta, { roughness: 0.08, metalness: 0.3 });
    cuerpo.add(g);
    if (look.gafas === "ojos") g.position.set(0, 2.63, 0.63);
    else { g.position.set(0, 3.3, 0.5); g.rotation.x = -0.35; }
    for (const s of [-1, 1]) { caja(0.42, 0.27, 0.07, n, g, s * 0.235, 0, 0, 0.09); caja(0.1, 0.03, 0.02, mat(COLOR.cian, { emissive: COLOR.cian, emissiveIntensity: 0.6 }), g, s * 0.235 - 0.09, 0.06, 0.04, 0.01).rotation.z = 0.5; }
    caja(0.14, 0.06, 0.06, n, g, 0, 0.05, 0, 0.02);
  }
  if (look.pase) {
    for (const s of [-1, 1]) { const c = caja(0.035, 0.85, 0.02, tela("ink"), cuerpo, s * 0.2, 1.42, 0.55, 0.01); c.rotation.set(-0.42, 0, s * 0.36); }
    const p = new T.Group();
    p.position.set(0, 0.92, 0.88);
    p.rotation.set(-0.16, 0, -0.08);
    cuerpo.add(p);
    caja(0.5, 0.44, 0.04, mat(COLOR.amarillo), p, 0, 0, 0, 0.05);
    cartel("VIP", 0.42, 0.3, p, 0, 0, 0.025, { color: "#16120f" });
  }
  if (look.rinonera) {
    aro(0.86, 0.045, tela("ink"), cuerpo, 0, 0.62, 0).rotation.x = Math.PI / 2;
    caja(0.6, 0.32, 0.2, tela(look.rinonera), cuerpo, 0.12, 0.6, 0.92, 0.09);
    caja(0.4, 0.025, 0.02, mat(COLOR.metal, { metalness: 0.8 }), cuerpo, 0.12, 0.65, 1.025, 0.008);
  }
  return pendiente;
}

export function crearBolazo(nombreLook = "pescador") {
  const look = LOOKS[nombreLook]();
  const g = new T.Group(), cuerpo = new T.Group();
  cuerpo.position.y = 0.35;
  g.add(cuerpo);
  const crema = vinilo(COLOR.crema), tinta = mat(COLOR.tinta), blanco = mat(COLOR.blanco, { roughness: 0.3 }), rayas = mat(COLOR[look.rayas], { roughness: 0.35 }), suela = mat(COLOR[look.zapas], { roughness: 0.4 });
  const perfil = [[0, 0], [0.52, 0], [0.72, 0.12], [0.86, 0.45], [0.87, 0.75], [0.76, 1.1], [0.55, 1.42], [0.36, 1.68], [0.3, 1.86], [0.33, 2.02], [0.47, 2.24], [0.58, 2.5], [0.6, 2.72], [0.54, 2.98], [0.36, 3.2], [0.15, 3.29], [0, 3.3]];
  const puntos = new T.SplineCurve(perfil.map((p) => new T.Vector2(...p))).getPoints(90).map((p) => new T.Vector2(Math.max(0, p.x), p.y));
  pieza(new T.LatheGeometry(puntos, 56), crema, cuerpo);
  for (const [y, r] of [[1.75, 0.345], [1.93, 0.325]]) aro(r, 0.055, rayas, cuerpo, 0, y, 0).rotation.x = Math.PI / 2;
  const pendiente = vestir(cuerpo, look);
  const cara = new T.Group();
  cara.position.y = 2.6;
  cuerpo.add(cara);
  const ojos = [-0.23, 0.23].map((x) => {
    const o = new T.Group();
    o.position.set(x, 0.03, 0.5);
    cara.add(o);
    bola(0.2, blanco, o).scale.set(0.85, 1.1, 0.55);
    bola(0.21, tinta, o, 0, 0, -0.045).scale.set(0.89, 1.13, 0.45);
    const pupila = bola(0.095, tinta, o, 0, 0, 0.09);
    pupila.scale.z = 0.5;
    bola(0.03, new T.MeshBasicMaterial({ color: 0xffffff }), pupila, 0.035, 0.045, 0.09);
    const parpado = pieza(new T.SphereGeometry(0.225, 28, 14, 0, 7, 0, 1.5), crema, o);
    parpado.scale.set(0.88, 1.12, 0.66);
    const ceja = caja(0.3, 0.065, 0.08, tinta, o, 0, 0.27, 0.06, 0.03);
    return { o, pupila, parpado, ceja };
  });
  const boca = bola(0.13, tinta, cara, 0, -0.25, 0.45);
  bola(0.07, mat(COLOR.lengua), boca, 0, -0.06, 0.09);
  const lengua = bola(0.12, mat(COLOR.lengua), cara, 0.03, -0.42, 0.56);
  lengua.scale.set(0.85, 1.25, 0.4);
  const chicle = bola(0.27, mat(COLOR.rosa, { roughness: 0.08, transparent: true, opacity: 0.82 }), cara, 0.13, -0.42, 0.72);
  const curva = (k) => {
    const l = pieza(new T.TubeGeometry(new T.QuadraticBezierCurve3(V(-0.17, 0.05 * k, 0), V(0, -0.11 * k, 0.09), V(0.17, 0.05 * k, 0)), 16, 0.022, 8), tinta, cara, 0, -0.25, 0.5);
    return { k, l };
  };
  const lineas = [1, 0.35, 0, -1].map(curva);
  const limbo = () => pieza(new T.BufferGeometry(), tinta, cuerpo);
  const brazos = [-1, 1].map((s) => ({ s, tubo: limbo(), mano: bola(0.15, blanco, cuerpo), pulsera: s > 0 ? aro(0.085, 0.032, mat(COLOR.lima), cuerpo) : aro(0.085, 0.032, mat(COLOR.rosa), cuerpo) }));
  const pies = [-1, 1].map(() => {
    const p = new T.Group();
    g.add(p);
    const a = bola(0.24, blanco, p, 0, 0.16, 0.1);
    a.scale.set(0.85, 0.62, 1.3);
    caja(0.42, 0.09, 0.66, suela, p, 0, 0.05, 0.1, 0.04);
    return p;
  });
  const brazo = (b, p, codo) => {
    const hombro = V(b.s * 0.48, 1.45, 0.1), medio = p.clone().add(hombro).multiplyScalar(0.5).add(codo);
    b.mano.position.copy(p);
    b.tubo.geometry.dispose();
    const curva = new T.QuadraticBezierCurve3(hombro, medio, p);
    b.tubo.geometry = new T.TubeGeometry(curva, 14, 0.055, 8);
    b.pulsera.position.copy(curva.getPoint(0.8));
    b.pulsera.quaternion.setFromUnitVectors(V(0, 0, 1), curva.getTangent(0.8));
  };
  // La boca sigue a la locución: la abre `hablar` (0 callado, 1 del todo abierta) en todos los planos, sin pedirlo cada uno
  let voz = 0;
  const hablar = (v) => { voz = v; };
  // izq y der son las manos en coordenadas del cuerpo; `mira` es [x, y] entre -1 y 1; `anda` es la fase del paso
  const pose = ({ x = 0, y = 0, z = 0, giro = 0, lado = 0, inclina = 0, salto = 0, izq = [-0.95, 1.15, 0.4], der = [0.95, 1.15, 0.4], codo = 0.15, gesto = "feliz", mira = [0, 0], anda = null, sentado = false, t = 0 }) => {
    g.position.set(x, y + Math.max(0, salto), z);
    g.rotation.y = giro;
    cuerpo.rotation.set(inclina, 0, lado);
    const estira = salto > 0 ? 1 + Math.min(0.06, salto * 0.12) : 1 + salto;
    cuerpo.scale.set(1 / Math.sqrt(estira), estira, 1 / Math.sqrt(estira));
    brazo(brazos[0], V(...izq), V(-0.12, -codo, 0.05));
    brazo(brazos[1], V(...der), V(0.12, -codo, 0.05));
    pies.forEach((p, i) => {
      const f = anda === null ? 0 : Math.sin(anda + i * Math.PI);
      p.visible = !sentado;
      p.position.set(i ? 0.32 : -0.32, anda === null ? 0 : Math.max(0, Math.cos(anda + i * Math.PI)) * 0.12, 0.12 + f * 0.26);
      p.rotation.y = i ? 0.25 : -0.25;
    });
    const c = GESTOS[gesto](), pestaneo = !c.guino && t % 2.9 > 2.76 ? 1 : 0;
    ojos.forEach((q, i) => {
      const cierra = Math.max(pestaneo, c.guino && i ? 1 : (c.parpado ?? 0));
      q.pupila.position.set(lim(mira[0] || (c.reojo ? 0.7 : 0), -1, 1) * 0.075, lim(mira[1], -1, 1) * 0.08, 0.09);
      q.parpado.rotation.x = mezcla(-1.35, 0.75, cierra);
      q.pupila.visible = cierra < 0.95;
      q.ceja.position.y = 0.26 + (c.ceja ?? 0) * 0.5;
      q.ceja.rotation.z = c.chula ? (i ? 0.28 : 0.05) : (i ? -1 : 1) * (c.angulo ?? 0);
      q.o.scale.setScalar(c.ojos ?? 1);
    });
    const dice = voz > 0.1;
    const abierta = c.boca ? [c.boca[0], c.boca[1] * (dice ? 0.35 + 0.8 * voz : 0.8)] : dice ? [1.25 - 0.3 * voz, 0.25 + 0.95 * voz] : null;
    boca.visible = Boolean(abierta);
    if (abierta) boca.scale.set(abierta[0], abierta[1], 1.3);
    lengua.visible = Boolean(c.lengua);
    chicle.visible = Boolean(c.chicle);
    chicle.scale.setScalar((0.35 + 0.65 * Math.abs(Math.sin(t * 1.7))) * (1 - 0.35 * voz));
    pendiente.rotation.set(0, 0, Math.sin(t * 5.2) * 0.16 - lado * 0.9);
    lineas.forEach(({ k, l }) => { l.visible = !abierta && k === c.linea; });
  };
  // Punto del mundo en coordenadas del cuerpo, para que las manos toquen objetos
  const local = (p) => { g.updateWorldMatrix(true, true); return cuerpo.worldToLocal(p.clone()).toArray(); };
  return { g, pose, local, hablar };
}
