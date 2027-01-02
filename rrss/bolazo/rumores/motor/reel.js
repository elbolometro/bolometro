// Monta el vídeo: `window.seek(segundos)` pinta un fotograma. Los datos vienen de /trabajo/reel.json.
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { T, azar, mezcla, lim, rebote, suave } from "./base.js";
import { crearBolazo } from "./bolazo.js";
import { DECORADOS, animarDecorado } from "./decorados.js";
import { crearObjeto } from "./objetos.js";
import { PLANOS } from "./planos.js";

const reel = await (await fetch("/trabajo/reel.json")).json();
await Promise.all([document.fonts.load("40px Anton"), document.fonts.load("800 40px Archivo")]);
const captura = await new T.TextureLoader().loadAsync("/trabajo/web.jpg").then((t) => {
  t.colorSpace = T.SRGBColorSpace;
  const sobra = t.image.height / t.image.width / 2; // la pantalla del móvil es 1:2
  if (sobra > 1) { t.repeat.y = 1 / sobra; t.offset.y = 1 - 1 / sobra; }
  return t;
}, () => null);

const R = new T.WebGLRenderer({ canvas: document.getElementById("lienzo"), antialias: true });
R.setPixelRatio(devicePixelRatio);
R.setSize(720, 1280, false);
R.shadowMap.enabled = true;
R.toneMapping = T.NeutralToneMapping; // respeta los colores de la marca; ACES los apagaba
R.toneMappingExposure = 1;
const S = new T.Scene();
S.background = new T.Color();
S.fog = new T.Fog(0, 13, 36);
S.environment = new T.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture; // reflejos
const camara = new T.PerspectiveCamera(50, 720 / 1280, 0.1, 80);
const comp = new EffectComposer(R);
comp.setPixelRatio(devicePixelRatio);
comp.setSize(720, 1280);
comp.addPass(new RenderPass(S, camara));
comp.addPass(new UnrealBloomPass(new T.Vector2(360, 640), 0.28, 0.5, 1.6));
comp.addPass(new OutputPass());

S.add(new T.HemisphereLight("#9a8cff", "#2a1626", 0.5));
const clave = new T.SpotLight("#fff", 160, 32, 0.62, 0.6);
clave.position.set(3.5, 9, 7);
clave.castShadow = true;
clave.shadow.mapSize.set(1024, 1024);
clave.shadow.bias = -0.0006;
clave.shadow.normalBias = 0.03;
clave.target.position.set(0, 1.7, 0);
const relleno = new T.DirectionalLight("#fff3e2", 1.15); // de frente, para que el ala del gorro no tape la cara
relleno.position.set(-0.6, 1.6, 8);
const contra = new T.PointLight("#fff", 60, 20), extra = new T.PointLight("#fff", 0, 14);
contra.position.set(-4, 4.5, -2.5);
S.add(clave, clave.target, relleno, contra, extra);

// Motas de luz en el aire: dan profundidad cuando se mueve la cámara
const punto = document.createElement("canvas");
punto.width = punto.height = 32;
const px = punto.getContext("2d"), halo = px.createRadialGradient(16, 16, 0, 16, 16, 16);
halo.addColorStop(0, "#fff");
halo.addColorStop(1, "#fff0");
px.fillStyle = halo;
px.fillRect(0, 0, 32, 32);
const r = azar(77), motas = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ map: new T.CanvasTexture(punto), color: "#ffe9c4", size: 0.12, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false }));
motas.geometry.setAttribute("position", new T.Float32BufferAttribute(Array.from({ length: 180 }, (_, i) => (i % 3 === 0 ? (r() - 0.5) * 9 : i % 3 === 1 ? r() * 8 : r() * 8 - 4)), 3));
S.add(motas);

const B = crearBolazo(reel.look);
S.add(B.g);
const decorados = {};
const fijos = { noticia: ["concierto", "escenario"], cierre: ["movil", "festival"] };
const planos = reel.planos.map((p, n) => {
  const [accion, lugar] = fijos[p.tipo] ?? [p.accion, p.decorado];
  if (!decorados[lugar]) {
    const g = new T.Group();
    decorados[lugar] = { g, ...DECORADOS[lugar](g) };
    S.add(g);
  }
  const g = new T.Group();
  S.add(g);
  const objeto = () => crearObjeto(p.objeto, p.rotulo, captura);
  return { ...p, g, lugar: decorados[lugar], mover: PLANOS[accion]({ g, B, p, n, reel, objeto, captura }), espejo: n % 2 ? -1 : 1 };
});

// Subtítulos: frases cortas en trozos de dos líneas; las palabras se encienden al decirse
const sub = document.getElementById("subtitulo"), num = document.getElementById("cifra"), marca = document.getElementById("marca");
const trozos = planos.map((p) => {
  const largo = p.palabras.reduce((n, w) => n + w.t.length + 1, 0), tope = largo / Math.ceil(largo / 36), out = [[]];
  let llevo = 0;
  p.palabras.forEach((w, j) => {
    // Se corta al llenar el trozo, mejor tras una coma, pero nunca por medio de lo marcado
    const margen = /[,.:?!…]$/.test(p.palabras[j - 1]?.t ?? "") ? 14 : 3;
    if (out.at(-1).length && llevo >= tope * out.length - margen && !(w.clave && p.palabras[j - 1].clave)) out.push([]);
    out.at(-1).push(w);
    llevo += w.t.length + 1;
  });
  return out;
});
function subtitulo(i, t) {
  const trozo = trozos[i].findLast((x, j) => j === 0 || t >= x[0].ini) , nodos = [];
  let marcado = null;
  trozo.forEach((w, j) => {
    const s = document.createElement("span");
    s.textContent = w.t;
    if (t >= w.ini) s.className = "ya";
    if (j) (w.clave && marcado ? marcado : { append: (x) => nodos.push(x) }).append(" ");
    if (w.clave) {
      if (!marcado) { marcado = document.createElement("mark"); nodos.push(marcado); }
      if (t >= w.ini) marcado.className = "ya";
      marcado.append(s);
    } else { marcado = null; nodos.push(s); }
  });
  sub.replaceChildren(...nodos);
}
function cifra(p, u) {
  if (!p.cifra) { num.style.opacity = 0; return; }
  const k = p.golpe - p.ini, millones = /^MILL[OÓ]N/.test(p.cifra.unidad), valor = p.cifra.valor * (millones ? 1e6 : 1);
  num.style.opacity = suave(u, 0.15, 0.4);
  num.style.transform = `scale(${0.8 + 0.2 * rebote(u, k, k + 0.3)})`;
  num.firstElementChild.textContent = Math.round(valor * suave(u, 0.1, k + 0.15)).toLocaleString("es-ES", { useGrouping: valor > 9999 });
  num.lastElementChild.textContent = millones ? p.cifra.unidad.replace(/^MILL[OÓ]N(ES)?( DE)?\s*/, "") : p.cifra.unidad;
}

window.seek = (segundos) => {
  // El último instante ya es el primer plano: al repetirse, el vídeo no da un salto
  const vuelta = segundos >= reel.vuelta, t = vuelta ? 0 : segundos;
  const i = planos.findLastIndex((p) => t >= p.ini), p = planos[i], u = t - p.ini, d = p.dur, k = p.golpe - p.ini;
  planos.forEach((q) => { q.g.visible = q === p; });
  Object.values(decorados).forEach(({ g }) => { g.visible = g === p.lugar.g; g.position.z = 0; });
  animarDecorado(p.lugar.g, t);
  const boca = p.boca ?? [], q = (t - p.voz) * 30, j = Math.floor(q);
  B.hablar(q < 0 ? 0 : mezcla(boca[j] ?? 0, boca[j + 1] ?? 0, q - j));
  const c = p.mover(u, d, k, t), l = p.lugar, fuerza = (c.luz ?? 1) * l.fuerza;
  S.background.set(l.fondo).multiplyScalar(c.luz ? Math.max(0.3, c.luz) : 1);
  S.fog.color.copy(S.background);
  clave.color.set(l.clave);
  clave.intensity = 128 * fuerza;
  relleno.intensity = 0.8 * fuerza;
  contra.color.set(l.contra);
  contra.intensity = (60 + (c.pulso ?? 0) * 110) * fuerza;
  extra.intensity = c.extra?.fuerza ?? 0;
  if (c.extra) { extra.color.set(c.extra.color); extra.position.set(...c.extra.pos); }
  if (c.fondoCorre) p.lugar.g.position.z = -(c.fondoCorre % 2.2);
  S.environmentIntensity = 0.3 * fuerza;
  motas.position.set(Math.sin(t * 0.3) * 0.5, Math.sin(t * 0.23) * 0.4, 0);
  const tiembla = c.tiembla ?? 0;
  // Pulso de cámara en mano, y entrada con latigazo en cada corte (el primero no, que es la portada)
  const pulso = [Math.sin(t * 1.9) * 0.05 + Math.sin(t * 4.3) * 0.015, Math.cos(t * 1.6) * 0.04], corte = i && !vuelta ? (1 - suave(u, 0, 0.26)) ** 2 : 0;
  camara.position.set(c.de[0] * p.espejo + pulso[0] + Math.sin(t * 71) * tiembla, c.de[1] + pulso[1] + Math.cos(t * 83) * tiembla, c.de[2]);
  // Golpe de zoom en la palabra marcada, y otro suave a mitad de los planos largos
  camara.fov = 50 + 16 * corte - 4 * rebote(u, k, k + 0.22) - (d > 3.2 ? 2 * suave(u, d * 0.72, d * 0.72 + 0.2) : 0);
  camara.updateProjectionMatrix();
  camara.lookAt(...c.a);
  camara.rotateZ(corte * 0.1 * p.espejo + Math.sin(t * 1.3) * 0.006);
  subtitulo(i, t);
  cifra(p, u);
  marca.style.opacity = lim(c.marca ?? 0);
  comp.render();
  R.getContext().finish();
};
window.fin = reel.fin;
window.seek(0);
window.listo = true;
