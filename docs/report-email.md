# Correo de los reportes (Resend)

Cuando el técnico toca **Enviar**, la tableta sube las fotos y firmas, registra el reporte en la nube (que le asigna su folio), arma el PDF con la misma plantilla que usa el panel y lo sube como `report.pdf` a la carpeta del reporte. Después llama a la Edge Function `send-report-email`, que adjunta ese PDF y manda el correo con [Resend](https://resend.com):

- **Para:** el correo de contacto de la sucursal. Si la sucursal no tiene, el del cliente.
- **Copia:** a Nimzo (`REPORT_EMAIL_COPY`). Si no hay correo de contacto, el reporte llega solo a Nimzo.
- **Al técnico no le llega copia.** Las respuestas del cliente sí le llegan a él.
- **Nunca se manda a los dominios falsos de los datos de demo** (`ejemplo.com`, `example.com`, `example.org`, `example.net`). En esos casos solo llega la copia a Nimzo.

Cada envío queda registrado en la tabla `report_deliveries`: a quién se mandó, cuántos intentos llevó, el último error y el id que devuelve Resend. Un reporte que ya se mandó no se vuelve a mandar solo. Reenviarlo lo hace un administrador desde el panel, en **Reportes → detalle → Correo**.

En la tableta, cada tarjeta del **Historial** dice cómo va el correo (**Correo enviado**, **Enviando correo**, **Correo pendiente** o **Correo no enviado**) y tiene un botón para compartir el PDF por correo, WhatsApp o cualquier otra app.

Si el correo no sale (por ejemplo, no se pudo armar o subir el PDF, o Resend falló), la tableta lo reintenta sola cada vez que hay conexión: al abrir la app, al volver a ella y cada 5 minutos mientras quede alguno pendiente. Antes de reintentar se asegura de que el PDF esté en la nube; si no está, lo sube de la copia guardada o lo arma de nuevo con los datos de la nube. Después de 5 intentos fallidos deja de reintentar y la tarjeta dice **Correo no enviado**; entonces se reenvía desde el panel.

## Configurar Resend (líder de software, una vez)

1. Crea la cuenta de Resend del equipo. El plan gratuito permite 100 correos al día y 3,000 al mes; cada destinatario cuenta, así que un reporte con copia a Nimzo gasta 2.
2. En **Domains**, agrega el dominio desde el que saldrán los correos (de preferencia un subdominio, por ejemplo `notificaciones.<dominio>`) y copia en el DNS los registros SPF, DKIM y MX que te da Resend, más uno de DMARC.
3. En **API Keys**, crea una clave con permiso **Sending access** limitada a ese dominio.
4. Guarda los secretos en Supabase. No van en ningún `.env` ni en las apps.
   ```bash
   pnpm supabase secrets set RESEND_API_KEY=re_xxx REPORT_EMAIL_FROM=reportes@<dominio> REPORT_EMAIL_COPY=<buzón de Nimzo>
   ```
   - `REPORT_EMAIL_FROM`: solo la dirección. La función le pone como nombre "<técnico> vía Nimzo".
   - `REPORT_EMAIL_COPY`: el buzón de Nimzo que recibe copia de cada reporte.
5. Después de revisar el PR, aplica las migraciones y despliega la función:
   ```bash
   pnpm supabase db push
   pnpm db:types
   pnpm supabase functions deploy send-report-email
   ```

Sin `REPORT_EMAIL_FROM` la función responde que el envío no está configurado y no registra nada. Sin `RESEND_API_KEY`, el intento queda como fallido con ese error.

## Pausar los correos durante las pruebas

Para probar el envío de reportes sin gastar los correos del plan gratuito, pausa el envío con un secreto de Supabase (no es un `.env`: la función corre en la nube y lee sus secretos de ahí):

```bash
pnpm supabase secrets set REPORT_EMAIL_ENABLED=false
```

El cambio aplica en la siguiente llamada, sin volver a desplegar la función. Mientras está en pausa:

- La función hace todo lo demás: revisa permisos, calcula los destinatarios y confirma que el PDF esté en la nube. Solo no llama a Resend, así que no gasta correos.
- Cada intento queda registrado como fallido con el error `Report emails are paused (REPORT_EMAIL_ENABLED=false); nothing was sent.`, con los destinatarios a los que habría ido.
- La función responde 503 con "El envío de correos está en pausa.". La tableta muestra **Correo pendiente** y luego **Correo no enviado** tras sus 5 intentos; el panel muestra ese mensaje si se intenta enviar desde ahí.

Para volver a enviar correos:

```bash
pnpm supabase secrets unset REPORT_EMAIL_ENABLED
```

Sin el secreto, o con cualquier valor distinto de `false`, `0`, `off` o `no`, los correos se envían. Como hay un solo proyecto de Supabase, la pausa aplica a todos, también a cualquier cuenta real: quítala antes del lanzamiento. Los reportes que se enviaron durante la pausa no se mandan solos después. Una tableta todavía puede reintentar alguno si no ha agotado sus 5 intentos (uno cada 5 minutos). Desde el panel se puede mandar con **Enviar correo**.

## Revisar los envíos

En el panel, **Herramientas → Consultas SQL → Correos de reportes sin entregar** lista los reportes cuyo correo falló o nunca se intentó. El detalle de cada reporte muestra su caja **Correo**.

```sql
select r.folio, d.status, d.attempts, d.recipients, d.copies, d.last_error, d.sent_at
from public.report_deliveries d
join public.reports r on r.id = d.report_id
order by d.last_attempt_at desc
limit 50;
```

- Un envío fallido se reintenta con **Enviar correo** en el panel. Cada intento usa su propia clave de idempotencia (`report-email/<id>/<intento>`).
- Si un intento se queda colgado, se puede volver a intentar a los 2 minutos.
- Si falta el PDF en la nube (por ejemplo, un reporte enviado antes de este cambio), el intento falla con `The report PDF was not found in the report folder.`. Al compartir ese reporte desde el Historial, la tableta lo arma de nuevo y lo sube, y después ya se puede reenviar.

## Datos de prueba

- **Tableta:** con las herramientas de desarrollo activas, Perfil → **Crear reportes de prueba** agrega también seis reportes enviados con folio 900001 a 900006 en el Historial. Se pueden compartir; nunca se mandan por correo.
- **Panel:** `supabase/seeds/demo-deliveries.sql` agrega estados de correo (enviado, fallido y sin enviar) a los reportes de demo, sin mandar nada:
  ```bash
  pnpm supabase db query --linked -f supabase/seeds/demo-deliveries.sql
  ```
