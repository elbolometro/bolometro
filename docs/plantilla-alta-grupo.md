# Plantilla: Añadir grupo

Copia este texto en la descripción del ticket Jira (tipo `Tarea`, resumen «Añadir grupo: <nombre>»).

- **Nombre**: nombre oficial del grupo.
- **Slug propuesto**: kebab-case (`a-z`, `0-9`, guiones); será el nombre de `data/bands/<slug>.json`.
- **Estilo principal**: un `slug` de `data/styles.json`.
- **Estilos secundarios**: opcionales, también de `data/styles.json` (sin repetir el principal). Si falta un estilo, no se inventa: se propone en `notas/investigacion.md`.
- **Web y redes oficiales**: URLs `https://`.
- **Fuente principal**: URL de la agenda de conciertos.
- **Criterios de homónimo**: ciudad de origen, discográfica, años de actividad u otros datos para no confundirlo con otro grupo del mismo nombre.
- **Criterio de aceptación**:
  - `data/bands/<slug>.json` válido (`python3 -m pytest -q` en verde).
  - Solo conciertos futuros, cada uno con 2 fuentes de hosts distintos (`source` + `ticket_url` o `confirmed_by`).
  - Reprogramaciones y avisos del concierto: campo opcional `notes` (máx. 200 caracteres, sin HTML), no en `venue`.
  - Cada concierto futuro lleva `ticket_url` oficial de la ticketera (sin enlaces de afiliado ni parámetros de seguimiento) o `ticket_note`
    (`not_on_sale_yet`, `no_official_seller`, `free`, `door_only`), y `price` con `source` si la página de venta lo publica.
    Si no se puede, se justifica en `notes` o en `notas/investigacion.md`.
  - Datos de venta: al dar de alta un concierto se busca inscripción, preventas, venta general (con horas), límite por persona,
    precio dinámico, canales oficiales (incluida la sala o recinto y su taquilla) y reventa oficial. Es oficial lo que diga el grupo,
    el promotor o la sala. Se rellena `sale` (ver `data/README.md`) solo con fuente verificable. Si aún no está a la venta,
    `ticket_note: not_on_sale_yet` y `sale.on_sale_at` si se conoce.
  - Homónimos descartados registrados en `notas/investigacion.md`.
  - Si no hay 2 fuentes para ningún concierto futuro, el ticket se bloquea sin inventar datos.

Nota (BOLO-73): el buscador de la agenda enlaza «Sugiere un grupo» al formulario de issues de GitHub con el título «Band suggestion: <búsqueda>». Esos issues pueden usar esta plantilla para el alta.

## Campos opcionales de perfil (BOLO-71)
`website`, `social` (spotify, youtube, instagram, bandcamp, x, facebook) y `bio` (es/en, máx. 200 caracteres). Solo se rellenan si se verifican en la web oficial del grupo; la bio se redacta en 1-2 líneas, no se copia. Ver `data/README.md`.
