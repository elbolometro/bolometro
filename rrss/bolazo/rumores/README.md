# Reels de rumores (BOLO-271)

Cada vez que se fusiona un PR de «Rumores del día», `.github/workflows/reels-rumores.yml` prepara un reel por rumor
nuevo (máximo 2 por tanda). **Nunca publica**: lo deja como borrador en Buffer y comenta la ficha en ese PR.

1. **Buscar.** Claude (solo con búsqueda web) propone páginas sobre el grupo; las descarga nuestro código.
2. **Escribir.** Otro Claude, sin herramientas, escribe el guion con una cita literal por dato (`editor.md`).
3. **Comprobar.** `src/rumor_reels.py` rechaza citas que no estén en la página, cifras o fechas sin respaldo y temas
   delicados. Después lo repasa otro Claude (`juez.md`). Si no pasa en 3 intentos, no hay reel y se dice por qué.
4. **Montar.** `motor/` dibuja, pone el sonido y genera el MP4 (1080x1920).
5. **Borrador.** Se sube a Buffer; una persona lo mira y lo publica. El vídeo también queda 30 días en la ejecución.

Dice «anunciado» solo si la noticia está en dos sitios independientes; si no, «se rumorea». Los rumores que solo salen
en medios del 28 de diciembre o del 1 de abril se descartan por si son inocentadas.

## Configuración

- Secreto `CLAUDE_CODE_OAUTH_TOKEN` (el mismo de los rumores).
- Para el borrador: secreto `BUFFER_API_KEY` y variables `BUFFER_ORG_ID` y `BUFFER_CHANNEL_ID`. Sin ellos, el vídeo
  se descarga de la ejecución.
- `config.json`: modelo, reels por tanda, intentos y fuentes.

## A mano

- Repetir o forzar uno: Actions > Reels de rumores > Run workflow, con el id de `data/rumors.json`.
- En local: carpeta `salida/<id>/guion.json` y `python3 -m src.rumor_reels render salida` (necesita `npm ci`,
  Chromium de Playwright, ffmpeg, numpy y scipy).
- `guiones/` tiene dos ejemplos comprobados a mano, que sirven de referencia de tono.
