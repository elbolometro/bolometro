// Piezas comunes del motor 3D: materiales, formas, rótulos y curvas de movimiento.
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export { T };
// Los colores de Bolazo son los de la marca (tokens/brand.json); aquí solo se añaden los del decorado
const { brand } = await (await fetch("/brand.json")).json();
const marca = Object.fromEntries(Object.entries(brand).filter(([n]) => !n.startsWith("$")).map(([n, v]) => [n, v.$value]));
export const COLOR = { ...marca, crema: marca.cream, tinta: marca.ink, blanco: marca.white, rojo: marca.coral, neon: "#39b6ff", oro: "#ffc21a" };
export const mat = (color, extra = {}) => new T.MeshStandardMaterial({ color, roughness: 0.42, ...extra });
// Acabado de juguete de vinilo: una capa de barniz que recoge el reflejo de los focos
export const vinilo = (color, extra = {}) => new T.MeshPhysicalMaterial({ color, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.12, ...extra });
export const luz = (color, fuerza = 1.6) => new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: fuerza });
export const oro = () => mat(COLOR.oro, { metalness: 0.75, roughness: 0.28, emissive: 0x5a3500, emissiveIntensity: 0.7 });
export const pieza = (geo, material, padre, x = 0, y = 0, z = 0, sombra = true) => {
  const m = new T.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = sombra;
  padre?.add(m);
  return m;
};
export const caja = (w, h, d, material, padre, x = 0, y = 0, z = 0, r = 0.06) =>
  pieza(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), material, padre, x, y, z);
export const bola = (r, material, padre, x = 0, y = 0, z = 0) => pieza(new T.SphereGeometry(r, 28, 20), material, padre, x, y, z);
export const cilindro = (r1, r2, h, material, padre, x = 0, y = 0, z = 0) => pieza(new T.CylinderGeometry(r1, r2, h, 40), material, padre, x, y, z);
export const aro = (r, g, material, padre, x = 0, y = 0, z = 0, arco = Math.PI * 2) => pieza(new T.TorusGeometry(r, g, 12, 48, arco), material, padre, x, y, z);

// Texto en una textura, siempre dentro del ancho disponible
export function rotulo(texto, w, h, { fondo = null, color = "#14101c", borde = null } = {}) {
  const c = document.createElement("canvas"), k = 512 / w;
  c.width = 512;
  c.height = Math.round(h * k);
  const x = c.getContext("2d");
  if (fondo) { x.fillStyle = fondo; x.fillRect(0, 0, c.width, c.height); }
  if (borde) { x.strokeStyle = borde; x.lineWidth = 16; x.strokeRect(8, 8, c.width - 16, c.height - 16); }
  const palabras = texto.split(" ");
  const partir = (n) => {
    const filas = Array.from({ length: n }, () => ""), tope = texto.length / n;
    let i = 0;
    for (const p of palabras) { if (filas[i] && i < n - 1 && filas[i].length + p.length / 2 > tope) i++; filas[i] += (filas[i] ? " " : "") + p; }
    return filas.filter(Boolean);
  };
  // La división que deja la letra más grande
  const opciones = [1, 2, 3].map((n) => {
    const filas = partir(n);
    x.font = "100px Anton";
    const ancho = Math.max(...filas.map((f) => x.measureText(f).width));
    return { filas, cuerpo: Math.min((c.width * 0.88 * 100) / ancho, (c.height * 0.82) / filas.length / 1.12) };
  });
  const { filas, cuerpo } = opciones.sort((a, b) => b.cuerpo - a.cuerpo)[0];
  x.fillStyle = color;
  x.font = `${cuerpo}px Anton`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  filas.forEach((f, i) => x.fillText(f, c.width / 2, c.height / 2 + (i - (filas.length - 1) / 2) * cuerpo * 1.12 + cuerpo * 0.04));
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// `brilla`: se ve igual con cualquier luz (pantallas y carteles)
export const cartel = (texto, w, h, padre, x, y, z, { brilla, ...estilo } = {}) =>
  pieza(new T.PlaneGeometry(w, h), new (brilla ? T.MeshBasicMaterial : T.MeshStandardMaterial)({ map: rotulo(texto, w, h, estilo), transparent: !estilo.fondo }), padre, x, y, z, false);

// Azar repetible: el mismo guion da siempre el mismo vídeo
export const azar = (semilla) => { let s = semilla * 7919 + 17; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
export const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const suave = (t, a, b) => { const x = lim((t - a) / (b - a)); return x * x * (3 - 2 * x); };
export const mezcla = (a, b, k) => a + (b - a) * k;
export const rebote = (t, a, b) => { const x = lim((t - a) / (b - a)) - 1; return 1 + 2.7 * x * x * x + 1.7 * x * x; };
export const caida = (t, a, b) => { const x = lim((t - a) / (b - a)); return x * x; };
export const V = (x, y, z) => new T.Vector3(x, y, z);
