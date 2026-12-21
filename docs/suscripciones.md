# Suscripción anual por transferencia

Los técnicos contratan Nimzo con una suscripción anual de **$3,500 MXN** (IVA incluido) que pagan con una **transferencia SPEI** a la cuenta de la empresa. No hay proveedor de pagos ni comisiones. Un administrador confirma cada pago en el panel y todo lo demás pasa solo: la cuenta se crea o se extiende, le llega el correo al técnico, se le recuerda la renovación y la cuenta se desactiva si deja de pagar.

## Cómo funciona

**El técnico**
1. Abre la página **Contrata Nimzo** del panel (`/contratar`). Ahí ve el precio y los datos bancarios: banco, beneficiario y CLABE, con un botón para copiarla.
2. Hace la transferencia SPEI desde su banco.
3. En la misma página escribe su nombre, su correo y, si quiere, su teléfono, y toca **Enviar comprobante por WhatsApp**. Se abre WhatsApp con el mensaje listo; solo adjunta la captura o el PDF de la transferencia. Nada de lo que escribe en la página se guarda.

**El administrador**
4. Revisa que la transferencia haya llegado a la cuenta bancaria.
5. En el panel, en **Usuarios**, toca **Registrar pago**. Escribe el correo, el nombre, el teléfono, el monto, la fecha del pago y, de preferencia, la **clave de rastreo** del SPEI (evita registrar el mismo pago dos veces). Antes de guardar, el panel muestra hasta qué fecha quedará vigente.
6. Al registrar el pago:
   - **Si el correo es nuevo**, se crea la cuenta y le llega «Bienvenido a Nimzo: crea tu contraseña», con un botón que funciona una vez durante 24 horas. Al crear la contraseña aparece el botón para descargar la app.
   - **Si el técnico ya tenía cuenta**, se extiende su suscripción (y se reactiva si estaba desactivada) y le llega «Registramos tu pago de Nimzo» con la nueva fecha.
   - **Si el correo no sale**, el pago queda registrado igual y en la caja **Suscripción** del técnico aparece **Reenviar correo**.

**Cada día, a las 8:00 (hora de Ciudad de México)**, el sistema revisa las suscripciones y manda el aviso que corresponda. Cada aviso repite los datos bancarios y el botón de WhatsApp:

| Cuándo | Qué recibe el técnico |
|---|---|
| Faltan 30 días o menos | «Tu suscripción a Nimzo vence el …» |
| Faltan 7 días o menos | El mismo aviso, otra vez |
| Ya venció | «Tu suscripción a Nimzo venció»: la cuenta sigue activa 7 días más |
| Pasaron los 7 días de gracia | «Tu cuenta de Nimzo se desactivó»: la cuenta se desactiva, sin borrar nada |

## Qué pasa en cada caso

| Caso | Qué hace Nimzo |
|---|---|
| Renueva antes de que venza, o dentro de los 7 días de gracia | El nuevo año empieza al día siguiente del vencimiento: el aniversario no se mueve. |
| Paga después de que la cuenta se desactivó | El nuevo año empieza el día del pago y la cuenta se reactiva con todos sus datos. |
| Se registra dos veces el mismo pago con la misma clave de rastreo | Se registra una sola vez; el panel avisa «Ese pago ya estaba registrado». |
| El correo es de un administrador | El panel no deja registrar el pago. |
| Un administrador desactivó la cuenta a mano | Los avisos diarios no la tocan. Solo un pago nuevo la reactiva. |
| Cuentas creadas a mano sin pagos registrados | No vencen; se siguen administrando a mano hasta que se les registra su primer pago. |

Los pagos registrados no se pueden editar ni borrar desde el panel. Si hay un error, lo corrige el líder de software.

## Datos de cobro

En **Herramientas → Cobro** se cambian el precio, el banco, el beneficiario, la CLABE (se revisa su dígito verificador) y el número de WhatsApp que recibe los comprobantes, de México (+52) o de Estados Unidos (+1): se elige el país y se escriben los 10 dígitos sin la lada. Mientras falten esos datos, la página para contratar no muestra cómo pagar y no se mandan avisos.

## Configurar (líder de software, una vez)

1. **Secretos de las funciones.** `RESEND_API_KEY`, `ACCOUNT_EMAIL_FROM` y `PANEL_URL` ya existen. Agrega el secreto del trabajo diario, una cadena aleatoria larga:
   ```bash
   pnpm supabase secrets set SUBSCRIPTION_JOBS_SECRET=<cadena aleatoria>
   ```
   `PANEL_URL` debe ser el dominio del panel en Vercel cuando esté publicado (mientras se prueba en local, `http://localhost:5173`).
2. **Secretos en Vault**, para que el trabajo diario pueda llamar a la función. En el SQL Editor de Supabase:
   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
   select vault.create_secret('<la misma cadena de SUBSCRIPTION_JOBS_SECRET>', 'subscription_jobs_secret');
   ```
3. **Ajustes del proyecto** (reflejados en `supabase/config.toml`): en *Authentication*, **Email OTP Expiration** en `86400` (el enlace del correo dura 24 horas); en *Storage → Settings*, el límite de archivos en **150 MB** (el APK pesa unos 90 MB).
4. Después de revisar el PR, aplica las migraciones, regenera los tipos y despliega las funciones:
   ```bash
   pnpm supabase db push
   pnpm db:types
   pnpm supabase functions deploy subscriptions
   pnpm supabase functions deploy subscription-jobs
   ```
   La migración crea el trabajo diario con `pg_cron` y `pg_net`. Para revisarlo: `select * from cron.job;` y, después de una ejecución, `select * from cron.job_run_details order by start_time desc limit 5;`.
5. En el panel, llena **Herramientas → Cobro** y publica el APK en **Herramientas → App Android**.

## Subir una versión nueva del APK

En el panel, **Herramientas → App Android → Seleccionar archivo .apk**, y confirma **Publicar**. Reemplaza la versión anterior en `app-releases/android/nimzo.apk`. Avisa a los técnicos que la descarguen desde `/descargar`: la app no se actualiza sola.

## Probar

1. Llena los datos de cobro con datos de prueba (por ejemplo, la CLABE de ejemplo `032180000118359719`) y abre `/contratar`.
2. En **Usuarios → Registrar pago**, registra un pago para un correo tuyo que no tenga cuenta (un alias de Gmail como `tunombre+prueba@gmail.com` sirve). Debe llegarte el correo para crear la contraseña.
3. Para probar los avisos sin esperar, el líder de software puede mover la fecha `paid_until` de esa suscripción con SQL en el proyecto y llamar a la función:
   ```bash
   curl -X POST https://<project-ref>.supabase.co/functions/v1/subscription-jobs \
     -H "Authorization: Bearer <SUBSCRIPTION_JOBS_SECRET>"
   ```
   La respuesta dice cuántas suscripciones revisó, cuántos avisos mandó y cuántas cuentas desactivó.
