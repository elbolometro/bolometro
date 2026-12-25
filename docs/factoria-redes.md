# BOLO-221 · Redes como módulo opcional

## Decisión

Extender [rrss-autopiloto](../plugins/rrss-autopiloto/CONTRATOS.md), que ya genera fondos y carruseles. El [agente editorial](../plugins/rrss-autopiloto/editor.md) decide temas y escribe planos. La [CLI de Python](../plugins/rrss-autopiloto/reels.py) valida y compone material local. La marca, la voz, los días y los temas viven en cada proyecto. Mantener el montaje de Bolazo en su carpeta. Así una academia puede usar lunes y jueves con pilares «Ejercicio» y «Solución» cambiando perfil y guion, sin importar la mascota, el Worker ni el catálogo.

El despachador actual procesa tickets y despliegues. La integración propuesta es un trabajo semanal independiente que consume los hitos ya publicados y los trata como candidatos. Una caída de redes jamás bloquea una release. No se modifica la lista de skills de terceros de agentes-lab ni se instala MCP dentro de .claude. Para activar, configurar explícitamente el trabajo y un perfil con enabled=true. El ejemplo habilita la preparación local. Para parar, desactivar el trabajo y revisar aparte lo ya programado en Buffer.

## Ejecutar la prueba desde la raíz

```sh
python3 plugins/rrss-autopiloto/reels.py rrss/bolazo/perfil.json rrss/bolazo/cola.json rrss/bolazo/salida/flow --start 2026-12-16
node rrss/bolazo/preview.mjs
node rrss/bolazo/check.mjs
```

Solo la última orden necesita Playwright con Chromium. Abrir index.html en la salida. Cada clic avanza un plano. La animática muda usa el dibujo vectorial del proyecto. El archivo planos.png sirve para revisión. La CLI requiere Python 3.9 o posterior y conserva versiones existentes. Para modificar la pieza usar otra carpeta y actualizar la ruta de la previsualización específica del episodio.

El calendario reparte pilares por orden desde la fecha de inicio, lunes=0. Es una propuesta de seis huecos, sin consulta de festivos ni reservas. Mantener el mismo día semanal de inicio para conservar la rotación. Revisar especialmente el 25 de diciembre. El [contexto de la venta](../rrss/bolazo/contexto.md) queda fuera del copy salvo la referencia al homenaje. El nombre del artista no aparece en los dibujos.

## Dry-run con el módulo de ARQ (BOLO-227)

El motor de RRSS vive en ARQ (`scripts/rrss.py`, ARQ-213; BOLO-235). Bolazo conserva aquí su identidad, tono, estrategia, contenidos y fuentes (`rrss/bolazo/`, con `sources` en el perfil y la pieza, tomadas del [contexto](../rrss/bolazo/contexto.md)). El lanzador no copia el motor: recibe su ruta.

```sh
ARQ_RRSS_MODULE=<repo-de-ARQ>/scripts/rrss.py python3 rrss/bolazo/paquete.py --start 2026-12-16
```

También admite `--modulo` y `--out`. Escribe en `rrss/bolazo/salida/arq/` (ignorada por git) un borrador `draft` con `approval_required: true`; la entrega es `dry_run` con `published: false`. No pisa una versión distinta. Sin el módulo falla sin escribir. Web, Worker, build y CI no lo necesitan ni lo cargan.

Medición del 25 de diciembre de 2026: menos de 0,1 s, 0 USD (sin llamadas externas ni proveedores de generación). **La publicación requiere aprobación manual**; este lanzador no publica.

Paridad con `reels.py` en `cola-503`: `prompts.md`, `subtitulos.srt` y `buffer.json` idénticos; mismas fechas y pilares en `calendario.csv` (ARQ añade `project` y `status`, y `metadata.json`). **No hay paridad en `motores.md`**: el de ARQ solo conserva los fotogramas y pierde los bloques de animación de Flow, sus tiempos y las instrucciones de continuidad. Hasta que la haya, el kit de Flow sale de `reels.py` y `plugins/rrss-autopiloto/` no se elimina (tampoco `componer.mjs` ni `fondos.mjs`, sin equivalente en ARQ). Para comprobarlo: `ARQ_RRSS_MODULE=... python3 -m pytest -q tests/test_bolazo_paquete.py`.

Relación con otros tickets: BOLO-221 creó el módulo opcional y la prueba con `reels.py`; este cambio separa la identidad del motor sobre esa base. BOLO-120 se coordina sobre la misma identidad de `rrss/bolazo/`. El radar y el descubrimiento de conciertos siguen en el producto. El enfoque editorial no cambia: Bolazo descubre planes para quien lee, no hace publicidad del festival.

## De los planos a Instagram

1. Para otros motores llevar cada bloque de prompts.md al motor elegido. Probar primero el salto del tercer plano para detectar deformaciones. Usar como referencia el dibujo de Bolazo sin rótulos. [Runway](https://docs.dev.runwayml.com/changelog/) ofrece modelos verticales de imagen a vídeo. [Veo](https://ai.google.dev/gemini-api/docs/video) es una alternativa. Verificar duración y referencias compatibles por modelo. Si requiere más de cuatro segundos, recortar antes de sincronizar. Conservar modelo, semilla si existe y coste por intento. Presupuesto inicial de generación externa cero hasta fijar límite.
2. Montar cinco clips de cuatro segundos en vertical, exportar MP4 H.264 1080 × 1920 con audio AAC propio, aplicar subtitulos.srt o los rótulos diseñados una sola vez. Revisar a pantalla pequeña con controles de Instagram. Usar el plano del 503 como portada. Confirmar derechos y vigencia.
3. En Buffer seleccionar la cuenta de Instagram, Reel, adjuntar MP4, copiar caption de buffer.json y guardar borrador. El JSON es una ficha interna. Revisar cuenta, portada y hora de Madrid antes de programar.
4. Para operación asistida probar el [MCP oficial de Buffer](https://developers.buffer.com/guides/integrations/mcp.html) con OAuth en una sesión separada. Para automatización repetible preferir un adaptador GraphQL con canal permitido por proyecto, [activo de vídeo](https://developers.buffer.com/examples/create-video-post.html) y [createPost con saveToDraft](https://developers.buffer.com/types/CreatePostInput.html). Verificar capacidades y permisos de la cuenta en un borrador de prueba antes de activar escrituras. No dar al redactor credenciales de publicación.

## Operación propuesta para producción

Cada miércoles a las 09:00 locales conciliar primero calendario, registro y cola de Buffer. Rellenar solo huecos libres de los próximos 14 días. Alertar si quedan menos de dos piezas aprobadas para siete días. Revisar el miércoles siguiente alcance y compartidos. Respetar pausas y retirar campañas caducadas con supervisión. Sin contenido verificado, usar el fondo editorial atemporal.

Guardar en almacenamiento persistente por proyecto una clave única (proyecto, canal, pieza, revisión), hash de vídeo y texto, aprobación, vencimiento, fecha UTC, zona IANA e ID remoto. Transiciones de propuesta a revisada, borrador remoto, programada y publicada. Al editar, invalidar aprobación. Ante timeout en escritura consultar Buffer antes de repetir. Si no se puede conciliar, bloquear y avisar. Reintentar lecturas con espera creciente y límite. Mantener fuera de Git secretos y vídeos. Aislar cuentas y presupuestos.

Esta POC llega a la entrega local. Quedan por conectar el programador semanal, el registro persistente, el motor, la escritura en Buffer y la recogida de métricas.

## Entrega preferente a otra cuenta

Usar salida/flow/motores.md y [el retrato](../marca/bolazo.jpg). El campo opcional still describe la pose previa a la acción y debe estar en todos los planos si se usa. [Nano Banana](https://ai.google.dev/gemini-api/docs/image-generation) prepara el fotograma y [Flow](https://support.google.com/flow/answer/16353334) lo anima. No arrastrar el cartel de la animática al motor. Es un boceto de ritmo con la variante SVG sin sombrero. El kit sigue el retrato con sombrero. Si cambia el personaje entre imágenes, volver al primer fotograma aprobado y regenerar solo la pose incorrecta. Comprobar especialmente que la pompa desaparece en el segundo plano y vuelve en el quinto.
