import Grid from '@mui/material/Grid2';
import Skeleton from '@mui/material/Skeleton';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import PictureAsPdfOutlined from '@mui/icons-material/PictureAsPdfOutlined';
import Button from '@mui/material/Button';
import {
  formatFolio,
  formDefinitionFor,
  formTitle,
  type Report,
  reportFolder,
  type ReportPdfSnapshot,
  serviceFrequencyLabels,
  type ServiceFrequency,
} from '@nimzo/shared';
import { useList, useNotification } from '@refinedev/core';
import { useParams } from 'react-router';
import { useState } from 'react';

import { Breadcrumbs } from '@/components/breadcrumbs';
import { DetailItem } from '@/components/detail-item';
import { Notice } from '@/components/notice';
import { PageHeader } from '@/components/page-header';
import { Postbox } from '@/components/postbox';
import { listPath } from '@/lib/list-path';

import { formatSentAt } from './format';
import { ClientBox } from './client-box';
import { EmailBox } from './email-box';
import { ReportAnswers } from './report-answers';
import { SignaturesBox } from './signatures-box';
import { printReport } from './print-report';

export type ReportDetail = Report & {
  technician: {
    full_name: string;
    email: string | null;
    phone: string | null;
    company: { logo_path: string | null } | null;
  } | null;
  form: { name: string; subtitle: string | null } | null;
  package: { frequency: ServiceFrequency } | null;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ReportShow() {
  const { id = '' } = useParams();
  const validId = uuidPattern.test(id);
  const { result, query } = useList<ReportDetail>({
    resource: 'reports',
    filters: [{ field: 'id', operator: 'eq', value: id }],
    pagination: { pageSize: 1 },
    meta: {
      select:
        '*, technician:profiles(full_name, email, phone, company:companies(logo_path)), form:service_forms(name, subtitle), package:service_packages(frequency)',
    },
    queryOptions: { enabled: validId },
  });

  const report = result.data[0];
  const notFound = !validId || (query.isSuccess && !report);
  const folio = report ? formatFolio(report.folio) : undefined;

  const definition = report ? formDefinitionFor(report.form_code) : null;
  const { open } = useNotification();
  const [printing, setPrinting] = useState(false);

  async function downloadPdf() {
    if (!report || !definition) return;
    setPrinting(true);
    try {
      await printReport(report, definition);
    } catch {
      open?.({
        type: 'error',
        message: 'No se pudo preparar el PDF',
        description: 'Revisa tu conexión o que el reporte tenga sus firmas, e intenta de nuevo.',
      });
    } finally {
      setPrinting(false);
    }
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Reportes', to: listPath('/reports') },
          { label: folio && `Folio ${folio}` },
        ]}
      />
      <PageHeader title={folio ? `Reporte ${folio}` : 'Reporte'} />
      {notFound ? (
        <Notice severity="warning" title="No existe este reporte">
          Revisa el enlace o regresa a Reportes para buscarlo.
        </Notice>
      ) : query.isError ? (
        <Notice severity="error" title="No se pudo cargar el reporte">
          Revisa tu conexión o que tu sesión siga activa, y recarga la página.
        </Notice>
      ) : !report ? (
        <Skeleton variant="rectangular" height={240} />
      ) : (
        <Grid container spacing={2.5} sx={{ alignItems: 'flex-start' }}>
          <Grid size={{ xs: 12, lg: 8, xl: 9 }}>
            <Stack spacing={2.5}>
              <ClientBox snapshot={report.snapshot} />
              <ReportAnswers
                formCode={report.form_code}
                formVersion={report.form_version}
                answers={report.answers}
                folder={reportFolder(report)}
              />
              <SignaturesBox
                signers={[
                  {
                    path: report.supervisor_signature_path,
                    name: report.supervisor_name,
                    role: 'Supervisor/Cliente',
                  },
                  {
                    path: report.technician_signature_path,
                    name: report.technician?.full_name ?? 'Técnico',
                    role: 'Técnico',
                  },
                ]}
              />
            </Stack>
          </Grid>
          <Grid size={{ xs: 12, lg: 4, xl: 3 }}>
            <Stack spacing={2}>
              <Postbox title="Detalles">
                <DetailItem label="Folio">{folio}</DetailItem>
                <DetailItem label="Formato">
                  {report.form ? formTitle(report.form) : report.form_code}
                </DetailItem>
                {report.package && (
                  <DetailItem label="Paquete">
                    {serviceFrequencyLabels[report.package.frequency]}
                  </DetailItem>
                )}
                <DetailItem label="Enviado">{formatSentAt(report.sent_at)}</DetailItem>
                <DetailItem label="Técnico">
                  {report.technician?.full_name ?? '—'}
                  {report.technician?.email && (
                    <Typography variant="body2" color="text.secondary">
                      {report.technician.email}
                    </Typography>
                  )}
                </DetailItem>
              </Postbox>
              <EmailBox
                reportId={report.id}
                folio={folio ?? ''}
                snapshot={report.snapshot as ReportPdfSnapshot}
              />
              {definition && (
                <Button
                  variant="contained"
                  fullWidth
                  startIcon={<PictureAsPdfOutlined />}
                  onClick={downloadPdf}
                  loading={printing}
                >
                  Descargar PDF
                </Button>
              )}
            </Stack>
          </Grid>
        </Grid>
      )}
    </>
  );
}
