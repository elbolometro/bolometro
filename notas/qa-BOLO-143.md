# QA de la épica BOLO-143 «Entradas primero» (cierre, BOLO-154, 26/12/2026)

## Verificado (automático, local)
- `python3 -m pytest -q`: 849 pasan, 1 omitido. `npm test`: 2536 pasan. `npm run check` y `npm run size` en verde (JS inicial 72887 B gzip).
- `npm run test:e2e` (Chromium de Playwright, claro/oscuro x escritorio/móvil, datos de fixture): 274 pasan, 30 omitidos.
- Recorrido `e2e/sales-journey.spec.js`: franja → «Avísame» → `/entradas` → agenda → ficha → volver con el scroll conservado → barra, con axe (sin fallos serious/critical) en portada, hoja, `/entradas` y ficha.
- Panel `/metrics` con los eventos nuevos: test unitario con fixtures (`tests-js/sale-metrics.test.js`), no e2e.
- Textos de urgencia: `tests-js/urgency-honesty.test.js` (caducidad y datos publicados).

## Diferencias con lo pedido
- Honestidad «con `checked_on` vigente», cumplido solo en parte: `data/` no tiene hoy preventas ni `on_sale_at`, así que esa parte sobre datos publicados no se ejercita (sí con fixtures), y `sale.checked_on` solo se exige, sin antigüedad máxima: las ventas anunciadas se muestran aunque la comprobación sea antigua. Decidir un plazo es una decisión de producto.
- Sesgo de medición: el aviso solo sale tras marcar un favorito (o desde el pie), así que `ticket_click` y `quick_filter` solo miden a quien marcó favoritos o abrió las preferencias y aceptó. No sirven como cifra total de «¿funciona?».
- Desde `/entradas` no se puede abrir la ficha: sus tarjetas no enlazan a ella. El recorrido pasa por la agenda.
- El enlace «Entradas» de `/favorites` no emite `ticket_click` (no está entre las ubicaciones pedidas).

## Pendiente en dispositivo o entorno real
- VoiceOver iOS, TalkBack, Safari, Firefox y cambio de hora: tabla en `docs/accesibilidad-revision-manual.md`.
- Safe-area, teclado virtual, z-index de la barra con popover u hoja, F5 al volver.
- Envío real de eventos y panel en producción (Durable Object).
- Validación legal/privacidad de los eventos nuevos y del texto del aviso.
