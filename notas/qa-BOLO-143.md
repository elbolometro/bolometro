# QA de la épica BOLO-143 «Entradas primero» (cierre, BOLO-154, 26/12/2026)

## Verificado (automático, local)
- `python3 -m pytest -q`: 849 pasan, 1 omitido. `npm test`: 2536 pasan. `npm run check` y `npm run size` en verde (JS inicial 72887 B gzip).
- `npm run test:e2e` (Chromium de Playwright, claro/oscuro x escritorio/móvil, datos de fixture): 274 pasan, 30 omitidos.
- Recorrido `e2e/sales-journey.spec.js`: franja → «Avísame» → `/entradas` → agenda → ficha → volver con el scroll conservado → barra, con axe (sin fallos serious/critical) en portada, hoja, `/entradas` y ficha.
- Panel `/metrics` con los eventos nuevos: test unitario con fixtures (`tests-js/sale-metrics.test.js`), no e2e.
- Textos de urgencia: `tests-js/urgency-honesty.test.js` (caducidad y conciertos de `data/*.json` y `data/bands/*.json`).

## Diferencias con lo pedido
- Las preventas, inscripciones y ventas próximas solo se muestran con `sale.checked_on` vigente (máximo 14 días, según `SALE_STALE_AFTER_DAYS`); si falta o caducó, el estado es «unknown». El test de honestidad recorre tanto los ficheros JSON de `data/` como el catálogo `data/bands/`, además de cubrir los casos sintéticos de caducidad.
- Sesgo de medición: el aviso solo sale tras marcar un favorito (o desde el pie), así que `ticket_click` y `quick_filter` solo miden a quien marcó favoritos o abrió las preferencias y aceptó. No sirven como cifra total de «¿funciona?».
- Desde `/entradas` no se puede abrir la ficha: sus tarjetas no enlazan a ella. El recorrido pasa por la agenda.
- El enlace «Entradas» de `/favorites` no emite `ticket_click` (no está entre las ubicaciones pedidas).

## Pendiente en dispositivo o entorno real
- VoiceOver iOS, TalkBack, Safari, Firefox y cambio de hora: tabla en `docs/accesibilidad-revision-manual.md`.
- Safe-area, teclado virtual, z-index de la barra con popover u hoja, F5 al volver.
- Envío real de eventos y panel en producción (Durable Object).
- Validación legal/privacidad de los eventos nuevos y del texto del aviso.

## Revalidación de esta corrección (28/12/2026)
- `npm test -- --run tests-js/urgency-honesty.test.js tests-js/sale-row.test.js`: 15 tests pasan.
- E2E dirigidos a las filas de venta: 36 pasan (cuatro proyectos de Playwright).
- `CI=1 npm run test:e2e`: 273 pasan, 30 omitidos y 1 flaky que pasó al reintentar; el comando terminó con código 0. La ejecución serial completa (`npm run test:e2e -- --workers=1`) pasó 274 y omitió 30 sin fallos.
- `git diff --check`: limpio.
