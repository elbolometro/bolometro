# Auditoría modern-web-guidance (BOLO-157)

## Método y guía usada
Se ejecutó la skill con `modern-web-guidance@1.0.4` (la copia está en `agentes-lab/.claude/skills`):
- `legacy-scan web/src --json`: 76 ficheros, 38 guías, 1 hallazgo (`js/copying-array-methods`, `concert-map.js:21`: `[...g.venues].sort()` → `toSorted()`). No aplicado: es cosmético, sin impacto de usuario; queda como trabajo posterior.
- `search` + guía: «balance heading text wrap» → `improve-text-layout-and-legibility` y `typography` (base de `text-wrap: balance/pretty`); «navigation landmark label» → `accessibility`, `html` y `navbar` (base del nombre de `nav#extras`); «prevent layout shift» → `performance` y `css-layout` (base de descartar `content-visibility` sin medir).
- La auditoría añade criterio manual sobre `web/index.html`, `web/src/styles.css` y el generador de tokens.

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

Diferencia: +54 B de JS (bucle de `aria-label`) y +29 B de CSS.

### Medidas a 375 px y a 1280 px (Playwright, Chromium, datos de fixture)
«Antes» = mismas páginas con `text-wrap: wrap !important` inyectado; «después» = estado actual. Alto del documento (`scrollHeight`) y suma de alturas de h1-h3, en px:

| Ruta | Ancho | Alto antes → después | Títulos antes → después | Desborde horizontal |
|---|---|---|---|---|
| `/` | 375 | 6795 → 6697 | 1451 → 1451 | 0 |
| `/bands/:slug` | 375 | 3060 → 3060 | 559 → 559 | 0 |
| `/conciertos/:slug` | 375 | 1422 → 1422 | 99 → 99 | 0 |
| `/` | 1280 | 5903 → 5903 | 1805 → 1805 | 0 |
| `/bands/:slug` | 1280 | 3416 → 3416 | 850 → 850 | 0 |
| `/conciertos/:slug` | 1280 | 1408 → 1408 | 217 → 217 | 0 |

La mejora no añade altura ni desborde; en la portada a 375 px ahorra ~98 px por el balance de líneas de la prosa. No son capturas de pantalla (se midió el DOM). Las medidas son con datos sintéticos, no con producción.

### Accesibilidad
`npx playwright test e2e/a11y.spec.js`: 32/32 en verde (axe, 4 proyectos claro/oscuro x escritorio/móvil, 6 rutas más aviso de consentimiento e inglés). `npm test` y `pytest` en verde.

## Trabajo posterior
- `concert-map.js:21`: usar `toSorted()` (hallazgo de `legacy-scan`).
- Evaluar `content-visibility: auto` + `contain-intrinsic-size` en `li.month-group` (comprobar h2 sticky y CLS).
- Capturas de pantalla reales (solo se midió el DOM) y Lighthouse/CLS en producción.
- Alturas en móvil: BOLO-116. Arquitectura CSS y migración de literales: BOLO-91. Entradas primero: BOLO-143.
