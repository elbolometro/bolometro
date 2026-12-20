# Auditoría modern-web-guidance (BOLO-157)

## Método y guía usada
La skill `modern-web-guidance` no está en `.claude/skills` de este repo (la inyecta el despachador desde `agentes-lab`) y no estaba disponible en esta ejecución: no se pudieron lanzar `legacy-scan`, `search` ni `retrieve`. La auditoría es manual, con criterio propio sobre CSS y HTML nativos y WCAG 2.2 AA, y revisando `web/index.html`, `web/src/styles.css` y el generador de tokens. Cada mejora cita el principio aplicado; conviene repetir el escaneo con la skill cuando esté disponible.

## Hallazgos por impacto
**Alto**
- Presupuesto CSS casi agotado (BOLO-152): cualquier mejora debe ser neutra. Posterior: fusionar selectores y migrar literales del baseline (BOLO-91).
- Altura en móvil (`--vh-small`, barra inferior, hoja de filtros): coordinar con BOLO-116. No tocado.
- Orden «entradas primero» en la ficha y la portada: BOLO-143. No tocado.

**Medio**
- `nav#extras` sin nombre accesible: con `nav.site-nav` y el pie hay varias regiones de navegación y no se distinguían. Aplicado.
- Titulares largos del cartel (Anton, grandes) se parten dejando palabras sueltas en 360-390 px. Aplicado.
- `content-visibility: auto` en `li.month-group`: puede romper el `h2` sticky y reservar mal la altura (CLS). No aplicado; requiere medir en navegador real.

**Bajo**
- Texto de lectura (`.prose`, `.notes`) con viudas. Aplicado.
- `color-scheme: light dark`: ya lo genera `scripts/build-tokens.mjs`. Sin cambios.

## Mejoras aplicadas
| Mejora | Archivo | Guía/principio |
|---|---|---|
| `text-wrap: balance` en h1-h3 | `web/src/styles.css` (capa base) | Tipografía nativa: equilibrar titulares sin JS ni saltos manuales |
| `text-wrap: pretty` en `.prose`, `.notes` | `web/src/styles.css` | Evitar líneas huérfanas en prosa |
| `aria-label` traducido en `nav#extras` (`data-i18n-aria-label`, claves `extrasAriaLabel` es/en) | `web/index.html`, `web/src/i18n.js`, locales | WCAG 1.3.1/2.4.1: landmarks del mismo tipo con nombre distinto |

Sin literales nuevos de color o tamaño, sin estilos inline (CSP) y sin frameworks.

## Antes / después (gzip, `npm run size`)
| | Antes | Después |
|---|---|---|
| JS | 94867 B | 94921 B |
| CSS | 11136 B | 11165 B |

Diferencia: +54 B de JS (bucle de `aria-label`) y +29 B de CSS. No hay capturas a 375 px ni en escritorio porque no hay navegador en esta ejecución. Estimación razonada: `text-wrap` solo cambia los saltos de línea de titulares y prosa, sin cambiar cajas ni altura (como mucho una línea más o menos en titulares de varias líneas), y `aria-label` no tiene efecto visual. Pendiente medir CLS/altura con `npm run test:e2e` y Lighthouse.

## Trabajo posterior
- Repetir el escaneo con `legacy-scan`/`search`/`retrieve` y registrar la guía de cada hallazgo.
- Evaluar `content-visibility: auto` + `contain-intrinsic-size` en `li.month-group` (comprobar h2 sticky y CLS).
- Capturas antes/después a 375 px y escritorio.
- Alturas en móvil: BOLO-116. Arquitectura CSS y migración de literales: BOLO-91. Entradas primero: BOLO-143.
