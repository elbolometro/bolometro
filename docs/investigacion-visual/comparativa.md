# BOLO-254 · Cinco tratamientos para el cartel

Abre [el índice local](index.html) desde el repositorio. Usa las pestañas de tratamiento, «Filtrar por ciudad» y «Ver ficha». El selector de idioma conserva el tratamiento. No requiere servidor ni conexión. Lee Anton, Archivo y el SVG oficial de Bolazo de los assets locales de la web. Cada ficha enlaza el JSON de origen en `data/bands/`. Las seis fechas son una muestra fija para comparar diseños, sin consulta de entradas en vivo.

A 375 px la agenda se apila y el selector de tratamientos desliza dentro de su propia franja con scroll-snap. En escritorio, una container query da tres columnas a bento y alinea el resto como filas. Los diálogos nativos son hojas inferiores en móvil y modales centrados en escritorio, con altura máxima de 85dvh y scroll interno. El estudio se limita al cartel claro. Usa papel, tinta, gris, rojo y tintas compatibles con la paleta de marca. Anton titula y Archivo informa. Bolazo conserva proporciones y pegatina sobre papel plano, fuera de las capas de efectos.

## Pantallas y coste de implementación

| Tratamiento | Cabecera | Lista y filas/tarjetas | Filtros y diálogo | Ficha | Pros, contras y esfuerzo |
| --- | --- | --- | --- | --- | --- |
| Bento grid | Cartela de póster plana para conservar protagonismo de Bolazo | Primer concierto destacado en una pieza doble. El resto sigue por fecha en el DOM y en orden visual. En móvil se apila | Barra y hoja opacas. Introducir módulos dentro de la hoja dificultaría la lectura lineal del formulario | Hoja plana con fecha, sala y procedencia juntas | Jerarquía editorial coherente con Anton y la pegatina. Pierde densidad si se extiende a todo el histórico y destacar el primer resultado filtrado puede parecer patrocinio. **M** |
| Glassmorphism | Marca plana para que el contorno de Bolazo se lea | Filas opacas para conservar el ritmo del cartel. La luz aparece detrás de la barra | Barra y hoja de filtros con blanco al 90 % y desenfoque de 8 px cuando hay soporte. Papel opaco como alternativa | Hoja opaca para evitar ruido bajo los datos | Diferencia el plano de filtros. Con mucho desenfoque diluye la estética de tinta y pone en riesgo coste de composición. **M** |
| Neumorphism | Fondo plano para preservar el borde duro de Bolazo | Tarjetas redondeadas con sombra de relieve, cercanas al papel del cartel pero alejadas del trazo duro | Botones con relieve y borde de tinta. Hoja opaca para conservar su separación con el fondo | Hoja opaca con relieve limitado a Cerrar | Sugiere tactilidad. Sombras suaves y pegatina de sombra dura compiten. El relieve solo no identifica límites ni estados. **M** |
| Parallax | Franjas decorativas de la cabecera editorial se desplazan con el scroll. Marca y titular quedan fijos respecto a su caja | Filas quietas para seguir fechas y preservar legibilidad al desplazarse | Barra y hoja quietas para mantener referencias al tocar o usar teclado | Hoja plana para leer sin desplazamiento decorativo | Evoca las diagonales de un cartel. Introduce distracción y coste de composición durante el scroll. **L** |
| Gradient mesh | Tres tintas bajo un titular en papel opaco. Bolazo queda en su cabecera plana | Filas opacas para separar la navegación del recurso editorial | Barra y hoja opacas para que el color no compita con los estados de control | Hoja plana para que manden fecha, sitio y procedencia | Buena llamada de atención sobre una cartela, con tintas de marca. Resulta menos cercano a la impresión plana y la animación puede competir con el anuncio. **S** estático, **M** animado |

## Contraste y movimiento

Ratios calculados a partir de los colores sRGB del prototipo con luminancia relativa WCAG. Para vidrio se toma blanco al 90 % sobre negro como límite conservador del fondo filtrado, redondeado a #e6e6e6. AA pide 4,5:1 para texto normal (3:1 para texto grande) y 3:1 para información visual necesaria de controles y estados. Las superficies opacas evitan que las franjas y la malla alteren el contraste.

| Variante | Peor par de texto de la superficie examinada | Borde de tinta del control respecto a la superficie | Resultado |
| --- | --- | --- | --- |
| Bento | Gris #574c43 sobre verde #d3dd9f, **5,80:1** | Tinta #16120f sobre verde, **12,96:1** | AA en los pares evaluados |
| Glass | Gris sobre #e6e6e6, **6,68:1** | Tinta sobre #e6e6e6, **14,92:1** | AA en los pares evaluados |
| Neo | Gris sobre papel #efe7db, **6,79:1** | Tinta sobre papel, **15,19:1** | AA en los controles. El borde decorativo #d9cdbd sobre papel queda en **1,28:1**, insuficiente si identificara un control. Por eso la tarjeta es estructural y el botón tiene borde propio |
| Parallax | Gris sobre crema #fff6e8, **7,78:1** | Tinta sobre papel, **15,19:1**, más conservador que sobre crema | AA en los pares evaluados |
| Mesh | Gris sobre crema, **7,78:1** | Tinta sobre papel, **15,19:1**, más conservador que sobre crema | AA en los pares evaluados |

Blanco sobre rojo #9c2c19 da **7,53:1** en las acciones y la pestaña activa, que también conserva subrayado y estado accesible. El foco es un contorno azul #2a37bb con separación clara. Azul sobre crema da **8,30:1** y sobre el verde de bento **6,19:1**. La hoja nativa mantiene el foco en el diálogo y admite Escape. Con movimiento reducido se conserva el diseño estático y se oculta la acción de animar. Con contraste reforzado también se desactiva el movimiento y se sustituye el vidrio por papel opaco y los bordes de relieve por tinta. Sin soporte para animaciones ligadas al scroll, las franjas quedan estáticas.

## Rendimiento

**Medido localmente.** La hoja compartida pesa 6040 B sin comprimir y 1983 B con gzip de Node. Incluye toda la maqueta y sus cinco variantes, así que el dato no representa el incremento de CSS del producto. El contraste anterior es un cálculo sobre colores, no una auditoría de navegador.

**Estimado.** Los presupuestos de la app son LCP 2000 ms, CLS 0,05, TBT 150 ms y CSS de 15 360 B. El margen de CSS es reducido. Las estimaciones siguientes se refieren a móviles modestos y requieren un build de la app para comprobar el margen real.

| Variante | CSS incremental previsto | LCP, CLS y coste al interactuar |
| --- | --- | --- |
| Bento | Bajo si reutiliza rejilla y tokens | Grid y container query no requieren pintura continua. El módulo grande puede cambiar el candidato LCP. Reservar tamaños y decidir el destacado en el primer render evita reordenaciones y saltos |
| Glass | Bajo en reglas, alto en composición | Una gran superficie con `backdrop-filter` puede encarecer la primera pintura y reprocesar píxeles al hacer scroll. Acotar a una superficie pequeña y quieta. CLS bajo con idéntica geometría en el fallback |
| Neo | Bajo a medio según estados y temas | Sombras repetidas elevan el coste de rasterizado de una lista larga. LCP potencialmente peor si el destacado acumula sombras. CLS bajo si los bordes mantienen grosor entre estados |
| Parallax | Bajo en CSS si es nativo, alto si exige compatibilidad adicional | La demo transforma una capa, lo que evita modificar el layout, pero una textura grande consume memoria y puede perder fluidez. Puede competir con el primer render por rasterizado. El titular quieto y la caja reservada limitan CLS |
| Mesh | Bajo estático, medio con reglas de movimiento | Tres gradientes estáticos se pintan al montar o redimensionar. Animar sus posiciones repintaría el fondo cada cuadro. La demo transforma la capa ya pintada durante dos segundos. Aun así consume memoria y composición. CLS bajo con caja estable y LCP sujeto al coste de pintura |

**Verificación local en Chromium (28/12/2026, archivo `file://`, modo offline).** No hubo solicitudes fuera de `file://`; a 320 y 375 px el `scrollWidth` fue igual al ancho de viewport; el diálogo de filtros abrió, Escape lo cerró y el foco volvió al botón; con `prefers-reduced-motion: reduce`, la capa tuvo `animation-name: none`. Las fuentes, el logo y los datos resuelven desde rutas locales. El cálculo de contraste se cubrió con los pares declarados en la tabla. No se midió en dispositivos reales ni se capturaron LCP, CLS o fluidez; esas cifras siguen estimadas.

## Recomendación para Jaime

1. **Adoptar bento** para el destacado en escritorio y conservar la secuencia cronológica y la lectura apilada en móvil.
2. **Adoptar gradient mesh con límites**, estático en una sola cabecera editorial, bajo una cartela opaca y lejos de Bolazo.
3. **Adoptar glassmorphism con límites** solo si una prueba de una hoja de filtros pequeña, con color opaco alternativo, cabe en los presupuestos. Mantener la barra y el listado de producción en papel.
4. **Descartar parallax** en la agenda. El desplazamiento aporta espectáculo, pero no ayuda a encontrar conciertos.
5. **Descartar neumorphism**. El sombreado compromete la claridad de controles y se aleja del borde de tinta y de la pegatina.

Bento con malla estática funciona si la malla queda fuera de las tarjetas. Bento y vidrio pueden convivir en planos distintos, con vidrio solo en la hoja. Vidrio sobre malla animada o sobre parallax multiplica coste y ruido. Neumorfismo y vidrio mezclan dos señales de profundidad. Malla animada y parallax disputan la atención al recorrer la página.

**Decisión de evaluación (28/12/2026):** adoptar bento para el destacado y gradient mesh estático en una sola cabecera. Descartar parallax y neumorphism. Dejar glassmorphism en pausa hasta medirlo en móviles modestos, porque el resultado actual no incluye datos de composición ni LCP/CLS reales. No se autoriza ningún cambio en producción con esta decisión de investigación.

El siguiente trabajo, si se implementa, sería abrir por separado un ticket para el **destacado bento** con orden DOM, tema oscuro y pruebas de layout y CLS, y otro para la **malla estática** con contraste y medición de peso y LCP. El vidrio requiere una PoC de rendimiento móvil antes de proponer su implementación.
