# Correo de los reportes (Resend)

Cuando un reporte llega a la nube, la Edge Function `send-report-email` lo manda por correo con el PDF adjunto a través de [Resend](https://resend.com):

- **Para:** el correo de contacto de la sucursal. Si la sucursal no tiene, el del cliente.
- **Copia:** a Nimzo y al técnico. Si no hay correo de contacto, el reporte llega solo a ellos.
- **Respuestas:** van al técnico.

Cada envío queda registrado en la tabla `report_deliveries`: a quién se mandó, cuántos intentos llevó, el último error y el id que devuelve Resend. Un reporte que ya se mandó no se vuelve a mandar.

## Qué falta para que funcione

1. **El PDF en el servidor** (#128). `renderPdf` en `supabase/functions/send-report-email/index.ts` todavía no regresa nada, así que cada intento queda como fallido con el error `The report PDF is not generated on the server yet.` y no sale ningún correo.
2. **Que la app llame a la función** después de enviar el reporte, con la sesión del técnico:
   ```ts
   supabase.functions.invoke('send-report-email', { body: { report_id } })
   ```
3. **El dominio, el remitente y la dirección de copia de Nimzo** (pasos de abajo).

## Configurar Resend (líder de software, una vez)

1. Crea la cuenta de Resend del equipo.
2. En **Domains**, agrega el dominio desde el que saldrán los correos y copia en su DNS los registros SPF y DKIM que te da Resend. Agrega también un registro DMARC. Hasta que el dominio aparezca como verificado, Resend solo deja enviar desde `onboarding@resend.dev` y únicamente al correo de la cuenta, así que no sirve para probar con clientes.
3. En **API Keys**, crea una clave con permiso **Sending access** limitada a ese dominio.
4. Guarda los secretos en Supabase. No van en ningún `.env` ni en las apps.
   ```bash
   pnpm supabase secrets set RESEND_API_KEY=re_xxx REPORT_EMAIL_FROM=reportes@<dominio> REPORT_EMAIL_COPY=<correo de Nimzo>
   ```
   - `REPORT_EMAIL_FROM`: solo la dirección. La función le pone como nombre "<técnico> vía Nimzo".
   - `REPORT_EMAIL_COPY`: el buzón de Nimzo que recibe copia de cada reporte. Es opcional.
5. Aplica la migración (`pnpm supabase db push`) y despliega la función, después de revisar el PR:
   ```bash
   pnpm supabase functions deploy send-report-email
   ```

Sin `REPORT_EMAIL_FROM` la función responde que el envío no está configurado y no registra nada. Sin `RESEND_API_KEY`, el intento queda como fallido con ese error.

## Revisar los envíos

```sql
select r.folio, d.status, d.attempts, d.recipients, d.copies, d.last_error, d.sent_at
from public.report_deliveries d
join public.reports r on r.id = d.report_id
order by d.last_attempt_at desc
limit 50;
```

- Un envío fallido se reintenta llamando otra vez a la función con el mismo `report_id`. Cada intento usa su propia clave de idempotencia (`report-email/<id>/<intento>`).
- Si un intento se queda colgado, se puede volver a intentar a los 2 minutos.
