# Reels de rumores (BOLO-271, estilo 3D en BOLO-286)

Cada vez que se fusiona un PR de «Rumores del día», `.github/workflows/reels-rumores.yml` prepara un reel por rumor
nuevo (máximo 2 por tanda). **Nunca publica**: lo deja como borrador en Buffer y comenta la ficha en ese PR.

1. **Buscar.** Claude (solo con búsqueda web) propone páginas sobre el grupo; las descarga nuestro código.
2. **Escribir.** Otro Claude, sin herramientas, escribe el guion con una cita literal por dato (`editor.md`).
3. **Comprobar.** `src/rumor_reels.py` rechaza citas que no estén en la página, cifras o fechas sin respaldo y temas
   delicados. Después lo repasa otro Claude (`juez.md`). Si no pasa en 6 intentos, no hay reel y se dice por qué.
4. **Montar.** `motor/` pone la voz (`voz.py`), calcula los tiempos de cada palabra, mezcla el sonido (`audio.py`) y
   pinta a Bolazo en 3D (`reel.js`, con Three.js) hasta el MP4 (1080x1920).
5. **Borrador.** Se sube a Buffer con el gancho completo como portada; una persona lo mira y lo publica. El vídeo también queda 30 días en la ejecución.

**Antes de la venta (BOLO-294).** Si el rumor trae `on_sale_at`, el texto dice cuándo salen las entradas y el borrador lleva
propuesta una hora anterior (10:00, 12:00 o 19:00; mejor la tarde de antes). La ficha avisa si va muy justo, si las entradas
ya han salido o si no consta la fecha. Proponer la hora no programa nada: sigue siendo un borrador.

Dice «anunciado» solo si la noticia está en dos sitios independientes; si no, «se rumorea». Cuando el guion
solo cita un sitio y otra página descargada trae el grupo y la fecha, se le pide una vez la segunda cita. Los rumores que solo salen
en medios del 28 de diciembre o del 1 de abril se descartan por si son inocentadas.

## Identidad de Bolazo

Bolazo es festivalero, gamberro y con humor, y tiene que reconocerse en todos los vídeos. En `motor/bolazo.js`:

- **Siempre:** un solo pendiente con una púa de guitarra, las dos rayas del cuello, la pulsera de festival, los colores
  de `tokens/brand.json` y la misma voz.
- **Cambia en cada vídeo:** el look (`LOOKS`). Todos llevan gorro de pescador o pañuelo. No se añade uno sin nada en la
  cabeza ni uno que no sea de festival. Lo vigila `tests-js/rumor-reels.test.js`.

Reglas de marca: `docs/marca.md`.

## Piezas del vídeo

`planos.js` (qué hace Bolazo), `objetos.js`, `decorados.js` y las caras de `bolazo.js` son una caja cerrada: el
guion solo elige y combina. Al añadir una pieza hay que ponerla también en `src/rumor_reels.py` y en `editor.md`; un
test avisa si falta. Un minuto de vídeo tarda unos 15 minutos en pintarse sin tarjeta gráfica.

Lo que se ve tiene que ser lo que se dice: si ningún objeto pega con la frase, el plano va sin objeto (`hablar`). La boca
sigue el volumen de la voz (`boca` en `voz.json`).

## Configuración

- Secreto `CLAUDE_CODE_OAUTH_TOKEN` (el mismo de los rumores).
- Para el borrador: secreto `BUFFER_API_KEY` y `BUFFER_ORG_ID` y `BUFFER_CHANNEL_ID` (variables o secretos). Sin ellos, el vídeo
  se descarga de la ejecución.
- `config.json`: modelo, reels por tanda, intentos y fuentes.

## A mano

- Repetir o forzar uno: Actions > Reels de rumores > Run workflow, con el id de `data/rumors.json`.
- En local: carpeta `salida/<id>/guion.json` y `python3 -m src.rumor_reels render salida` (necesita `npm ci`,
  Chromium de Playwright, ffmpeg, `motor/requirements.txt` y la voz: los archivos de Supertonic 3 que descarga el
  workflow, en la carpeta que diga `BOLAZO_VOZ`).
- Ver fotogramas sueltos: `node motor/render.mjs <trabajo> <salida> --hoja 0.5,3,8`.
- `guiones/` tiene ejemplos comprobados a mano, que sirven de referencia de tono.
