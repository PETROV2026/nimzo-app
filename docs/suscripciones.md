# Suscripción anual por transferencia

Cada **empresa** contrata Nimzo con una suscripción anual que paga con una **transferencia SPEI** a la cuenta de Nimzo. El precio es **por empresa**, sin importar cuántos técnicos tenga: el precio base es **$3,500 MXN** (IVA incluido) y un administrador puede darle a una empresa un precio propio. Un técnico independiente es una empresa de una persona. No hay proveedor de pagos ni comisiones. Un administrador confirma cada pago en el panel y todo lo demás pasa solo: la empresa y las cuentas de sus técnicos se crean o se extienden, les llega el correo, se les recuerda la renovación y las cuentas se desactivan si la empresa deja de pagar.

## Cómo funciona

**La empresa**
1. Abre la página **Contrata Nimzo** del panel (`/contratar`). Ahí ve el precio base y los datos bancarios: banco, beneficiario y CLABE, con un botón para copiarla.
2. Hace la transferencia SPEI desde su banco, con el concepto «Nimzo» y el nombre de la empresa.
3. En la misma página escribe el nombre de la empresa, su nombre, su correo, su teléfono (opcional) y, si quiere, el nombre y el correo de los otros técnicos. Luego toca **Enviar comprobante por WhatsApp**. Se abre WhatsApp con el mensaje listo; solo adjunta la captura o el PDF de la transferencia. Nada de lo que escribe en la página se guarda.

**El administrador**
4. Revisa que la transferencia haya llegado a la cuenta bancaria.
5. En el panel toca **Registrar pago**: en **Usuarios**, en la caja **Suscripción de la empresa** de una empresa (**Empresas**) o en la de uno de sus técnicos.
   - Elige la empresa, o marca **Empresa nueva** y escribe su nombre y, si quiere, el correo y el teléfono de contacto.
   - Revisa sus técnicos y agrega los nuevos (correo, nombre y teléfono). Una empresa nueva necesita al menos uno.
   - Escribe el monto (el panel sugiere el precio de la empresa o el base), la fecha del pago y, de preferencia, la **clave de rastreo** del SPEI, que evita registrar el mismo pago dos veces. Antes de guardar, el panel muestra hasta qué fecha quedará vigente la empresa.
6. Al registrar el pago:
   - Todos los técnicos de la empresa quedan vigentes hasta la misma fecha.
   - **Cada técnico nuevo** recibe «Bienvenido a Nimzo: crea tu contraseña», con un botón que funciona una vez durante 24 horas. Al crear la contraseña aparece el botón para descargar la app.
   - **Los técnicos que ya tenían cuenta** reciben «Registramos tu pago de Nimzo» con la nueva fecha. Si el sistema los había desactivado por falta de pago, se reactivan.
   - **El correo de contacto de la empresa** recibe un resumen con la fecha y cuántos técnicos cubre.
   - **Si un correo no sale**, el pago queda registrado igual y en la caja **Suscripción de la empresa** de ese técnico aparece **Reenviar correo**.

**Agregar un técnico a mitad del año** no genera cobro. En **Empresas**, abre la empresa y toca **Agregar técnico** en la caja **Técnicos**: la cuenta queda vigente hasta la misma fecha que la empresa y le llega el correo para crear su contraseña. El botón aparece mientras la empresa tenga su suscripción vigente o en periodo de gracia.

**Cambiar el precio de una empresa**: en **Empresas**, abre la empresa y toca **Cambiar precio** en la caja **Suscripción de la empresa**. Vacío significa que paga el precio base. El cambio aplica desde el siguiente pago: los pagos registrados no cambian. Solo los administradores ven el precio de una empresa; sus técnicos solo lo ven en los avisos de renovación.

**Cada día, a las 8:00 (hora de Ciudad de México)**, el sistema revisa las suscripciones y manda el aviso que corresponda al correo de contacto de la empresa y a cada uno de sus técnicos activos. Cada aviso repite el precio de la empresa, los datos bancarios y el botón de WhatsApp:

| Cuándo | Qué reciben |
|---|---|
| Faltan 30 días o menos | «La suscripción a Nimzo de [empresa] vence el …» |
| Faltan 7 días o menos | El mismo aviso, otra vez |
| Ya venció | «La suscripción a Nimzo de [empresa] venció»: las cuentas siguen activas 7 días más |
| Pasaron los 7 días de gracia | «Las cuentas de Nimzo de [empresa] se desactivaron»: se desactivan **todos** los técnicos de la empresa, sin borrar nada |

## Qué pasa en cada caso

| Caso | Qué hace Nimzo |
|---|---|
| Renueva antes de que venza, o dentro de los 7 días de gracia | El nuevo año empieza al día siguiente del vencimiento: el aniversario no se mueve. |
| Paga después de que las cuentas se desactivaron | El nuevo año empieza el día del pago y se reactivan los técnicos que el sistema desactivó, con todos sus datos. |
| Se registra dos veces el mismo pago con la misma clave de rastreo | Se registra una sola vez; el panel avisa «Ese pago ya estaba registrado». Si en el primer intento faltó dar de alta a algún técnico, se da de alta ahora. |
| La clave de rastreo ya se registró para otra empresa | El panel no deja registrar el pago. |
| El correo es de un administrador o de un técnico de otra empresa | El panel no deja registrar el pago ni crea nada. |
| Un administrador desactivó una cuenta a mano | Los avisos diarios no la tocan. El pago la reactiva solo si el administrador marca **Reactivar** junto a ese técnico. |
| Empresas sin pagos registrados | No vencen; sus técnicos se siguen administrando a mano hasta que se registra su primer pago. |

Los pagos registrados no se pueden editar ni borrar desde el panel. Si hay un error, lo corrige el líder de software.

## Datos de cobro

En **Herramientas → Cobro** se cambian el precio base, el banco, el beneficiario, la CLABE (se revisa su dígito verificador) y el número de WhatsApp que recibe los comprobantes, de México (+52) o de Estados Unidos (+1): se elige el país y se escriben los 10 dígitos sin la lada. Mientras falten esos datos, la página para contratar no muestra cómo pagar y no se mandan avisos.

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
2. En **Usuarios → Registrar pago**, marca **Empresa nueva** y registra un pago con un correo tuyo que no tenga cuenta (un alias de Gmail como `tunombre+prueba@gmail.com` sirve). Debe llegarte el correo para crear la contraseña. Después, en **Empresas**, agrega otro técnico con otro alias y revisa que quede vigente hasta la misma fecha.
3. Para probar los avisos sin esperar, el líder de software puede mover la fecha `paid_until` de la suscripción de esa empresa con SQL en el proyecto y llamar a la función:
   ```bash
   curl -X POST https://<project-ref>.supabase.co/functions/v1/subscription-jobs \
     -H "Authorization: Bearer <SUBSCRIPTION_JOBS_SECRET>"
   ```
   La respuesta dice cuántas empresas revisó, a cuántas les mandó aviso y cuántas cuentas de técnicos desactivó.
