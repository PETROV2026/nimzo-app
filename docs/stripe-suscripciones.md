# Suscripción anual con Stripe

> **En prueba.** Por ahora se usa solo el **modo de prueba** de Stripe: no hay cobros reales y nadie externo recibe el enlace de pago. El equipo todavía está evaluando si Stripe es la mejor opción. Para pasar a cobros reales hay que repetir la configuración en modo real (paso 1 de *Configurar Stripe*) y cambiar los secretos `STRIPE_WEBHOOK_SECRET` y `STRIPE_PORTAL_URL` por los de modo real.

Los técnicos contratan Nimzo pagando una suscripción anual de **$3,500 MXN** (IVA incluido) con tarjeta de crédito o débito. Al pagar se les crea la cuenta sola, sin que un administrador intervenga.

## Cómo funciona

1. El técnico abre el **enlace de pago** de Stripe (un Payment Link) y paga con su tarjeta. Stripe le pide su correo, su nombre y su teléfono.
2. Stripe lo regresa a la página **Recibimos tu pago** del panel (`/gracias`).
3. Stripe avisa a la Edge Function `stripe-webhook`, que:
   - crea la cuenta de técnico con ese correo, nombre y teléfono; si el correo ya tenía una cuenta de técnico, la reactiva;
   - guarda la suscripción en la tabla `subscriptions`;
   - le manda por Resend un correo con el botón **Crear mi contraseña**.
4. El botón abre `/activar` en el panel. El técnico escribe su contraseña dos veces y toca **Activar mi cuenta**. Aparece el botón **Descargar Nimzo para Android** con los pasos para instalarla.
5. Para descargar la app otra vez (una tableta nueva o una versión nueva), el técnico entra a `/descargar` con su correo y su contraseña.

La contraseña nunca viaja por correo. El enlace del correo funciona una sola vez durante 24 horas.

## Qué pasa en cada caso

| Caso | Qué hace Nimzo |
|---|---|
| Paga por primera vez | Crea la cuenta y manda el correo de bienvenida. |
| La renovación anual se cobra bien | Nada; la cuenta sigue activa. |
| La tarjeta falla en la renovación | La cuenta sigue activa mientras Stripe reintenta el cobro (estado **Pago pendiente**). |
| Stripe agota los reintentos | La cuenta se desactiva. No se borra nada. |
| Cancela la renovación desde el portal | La cuenta sigue activa hasta que termina el año pagado; entonces se desactiva. |
| Vuelve a pagar con el mismo correo | La misma cuenta se reactiva con todos sus datos y le llega un correo para crear una contraseña nueva, si la necesita. |
| Un administrador desactivó la cuenta a mano | La renovación normal **no** la reactiva. Solo se reactiva si la suscripción se había quedado sin pagar y vuelve a pagarse. |
| El correo es de un administrador | No se toca la cuenta. El aviso queda en los logs de la función. |
| Paga dos veces la misma persona | Se vincula la suscripción más reciente y el aviso queda en los logs, para reembolsar la otra desde Stripe. |
| Cuentas creadas a mano desde el panel | No dependen de Stripe; se siguen administrando a mano. |

En el panel, **Usuarios → editar** muestra la caja **Suscripción** con el estado, la fecha de renovación y el cliente de Stripe.

## Configurar Stripe (líder de software, una vez)

Haz todo en **modo de prueba** (el interruptor *Test mode* de Stripe). El modo de prueba no pide activar la cuenta, ni datos fiscales ni cuenta bancaria. Repítelo en modo real solo cuando el equipo decida cobrar con Stripe.

1. Crea la cuenta de Stripe de la empresa (México). Para la prueba basta con crearla; los datos fiscales y la cuenta bancaria solo se piden al activar los cobros reales.
2. **Producto:** en *Product catalog*, crea el producto **Nimzo** con un precio de **3,500 MXN**, recurrente, cada **año**.
3. **Enlace de pago:** en *Payment Links*, crea uno para ese precio:
   - Métodos de pago: solo tarjeta.
   - Activa *Collect customers' phone numbers*.
   - Desactiva *Allow customers to adjust quantity*.
   - En *After payment*, elige *Don't show confirmation page* y redirige a `https://<dominio del panel>/gracias`.
4. **Portal del cliente:** en *Settings → Billing → Customer portal*:
   - activa el portal y permite **actualizar el método de pago** y **cancelar la suscripción al final del periodo**;
   - copia el enlace de inicio de sesión del portal (`https://billing.stripe.com/p/login/…`).
5. **Correos y reintentos:**
   - En *Settings → Billing → Subscriptions and emails*, activa los recibos y el aviso de renovación próxima.
   - En *Revenue recovery → Retries*, deja los reintentos inteligentes y elige qué pasa si todos fallan: **cancelar la suscripción** o **marcarla como sin pagar**. Las dos desactivan la cuenta.
6. **Webhook:**
   - En *Developers → Webhooks*, agrega el endpoint `https://<project-ref>.supabase.co/functions/v1/stripe-webhook`.
   - Elige los eventos `checkout.session.completed`, `customer.subscription.updated` y `customer.subscription.deleted`.
   - Copia el *Signing secret* (`whsec_…`).
7. **Secretos en Supabase.** No van en ningún `.env` ni en las apps:
   ```bash
   pnpm supabase secrets set \
     STRIPE_WEBHOOK_SECRET=whsec_xxx \
     STRIPE_PORTAL_URL=https://billing.stripe.com/p/login/xxx \
     PANEL_URL=https://<dominio del panel> \
     ACCOUNT_EMAIL_FROM="Nimzo <cuentas@<dominio de Resend>>"
   ```
   `RESEND_API_KEY` ya existe (lo usa el correo de los reportes). El remitente debe ser del dominio verificado en Resend.
8. **Ajustes del proyecto de Supabase** (están reflejados en `supabase/config.toml`):
   - *Authentication → Email → Email OTP Expiration*: **86400** segundos (24 horas), para que el enlace del correo dure un día.
   - *Storage → Settings → Upload file size limit*: **150 MB**, porque el APK pesa unos 90 MB. El plan Pro lo permite.
9. Después de revisar el PR, aplica la migración, regenera los tipos y despliega la función:
   ```bash
   pnpm supabase db push
   pnpm db:types
   pnpm supabase functions deploy stripe-webhook
   ```
   `config.toml` ya le quita a esta función la verificación de JWT: Stripe no manda una sesión de Supabase, y la función comprueba la firma de Stripe.

Stripe no cobra mensualidad, solo una comisión por cada pago. Tampoco emite facturas CFDI: por ahora se hacen a mano.

## Subir una versión nueva del APK

El APK vive en el bucket privado `app-releases`, siempre con el mismo nombre: `android/nimzo.apk`. Solo los técnicos activos y los administradores pueden descargarlo, y siempre con un enlace que vence en 10 minutos.

1. Compila el APK de release.
2. En el panel, entra a **Herramientas → App Android**. Ahí se ve cuándo se publicó la versión actual y cuánto pesa, y se puede descargar para revisarla.
3. Toca **Seleccionar archivo .apk**, elige el archivo y confirma **Publicar**. El panel lo sube con el nombre y el tipo correctos y reemplaza la versión anterior. No acepta archivos `.aab` (esos son solo para Google Play) ni de más de 150 MB.
4. Avisa a los técnicos que descarguen la versión nueva desde `/descargar`. La app no se actualiza sola.

## Probar en modo de prueba

1. Abre el enlace de pago de prueba y paga con la tarjeta `4242 4242 4242 4242`, cualquier fecha futura y cualquier CVC. Usa un correo real tuyo: los dominios de demo (`ejemplo.com`, `example.com`…) reciben cuenta pero no correo.
2. Revisa que llegue el correo, que `/activar` deje crear la contraseña y que la app inicie sesión con ella.
3. Para probar el fin de la suscripción, cancélala de inmediato desde el dashboard de Stripe: la cuenta debe quedar inactiva en el panel. Para probar la renovación sin esperar un año, usa un *test clock* de Stripe.
4. En *Developers → Webhooks* se ve cada evento con la respuesta de la función. Un 500 significa que falló algo y Stripe lo reintentará solo durante 3 días; el detalle queda en los logs de la función (*Edge Functions → stripe-webhook → Logs*).
