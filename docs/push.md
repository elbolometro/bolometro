# Notificaciones push: suscripciones (BOLO-180)

Solo el servidor: alta y baja de suscripciones Web Push con los grupos favoritos. Todavía no hay envío
de notificaciones ni nada en el front o en el service worker. Contrato en `docs/openapi.yaml`.

## Qué se guarda

En Workers KV (binding `PUSH_SUBSCRIPTIONS`), clave `sub:<SHA-256 del endpoint>` y valor
`{endpoint, p256dh, auth, bands}`. No se guardan IP, user agent, cookies ni `expirationTime`, y el
endpoint no se escribe en los logs.

## Activación (manual)

Hasta completar estos pasos, `/api/push/*` responde 503 y el resto de la web no cambia.

1. Crear el almacén: `npx wrangler kv namespace create PUSH_SUBSCRIPTIONS`.
2. Descomentar `kv_namespaces` en `wrangler.jsonc` con el id que devuelve (el id no es secreto).
3. Generar un par de claves VAPID fuera del repo, por ejemplo con `npx web-push generate-vapid-keys`.
4. Guardarlas como secretos: `npx wrangler secret put VAPID_PUBLIC_KEY` y
   `npx wrangler secret put VAPID_PRIVATE_KEY`. No ponerlas en el repo.

En local, los secretos van en `.dev.vars` (ignorado por git).

## Antes de activar en producción

- Privacidad: el endpoint identifica un navegador y va unido a sus favoritos. Hay que explicarlo en
  `/privacidad`, pedir consentimiento expreso y validarlo legalmente (ver `docs/favoritos-decisiones.md`,
  que dejaba fuera la sincronización en servidor).
- Límite de frecuencia: no hay. Se rechazan peticiones de otros sitios, pero un cliente que no sea un
  navegador puede llenar el almacén o agotar las escrituras de KV. Conviene una regla de rate limiting
  en Cloudflare para `/api/push/*`.

## Pendiente

- Caducidad de suscripciones y borrado de las que respondan 404/410 al enviar.
- El envío deberá limitar los hosts de destino a los servicios push conocidos (SSRF): al guardar solo
  se exige https, un nombre de host público y el puerto por defecto.
- KV es de consistencia eventual: un alta o baja puede tardar en verse desde otra ubicación.
