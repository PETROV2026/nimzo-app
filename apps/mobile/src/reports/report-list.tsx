import {
  formDefinitionFor,
  formTitle,
  matchesSearch,
  missingRequired,
  type ReportStatus,
} from '@nimzo/shared';
import { router } from 'expo-router';
import { memo, type ReactElement, useMemo, useState } from 'react';
import { FlatList, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSinglePress } from '@/lib/use-single-press';
import { announce } from '@/components/announcement-toast';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { LoadingOverlay } from '@/components/loading-overlay';
import { EmptyState } from '@/components/empty-state';
import { HighlightedText } from '@/components/highlighted-text';
import { Icon, type IconName } from '@/components/icon';
import { FormIcon } from '@/components/service-forms/form-icon';
import {
  dateLabel,
  folioLabel,
  type ReportCardStatus,
  reportCardStatus,
  type ReportCardTone,
  reportRows,
} from '@/reports/report-card-status';
import {
  awaitsSupervisor,
  reportSection,
  canDeleteReport,
  isFullySigned,
  type ReportSnapshot,
} from '@/reports/report-rules';
import { deleteDraft, type LocalReport, useReports } from '@/reports/reports-db';
import { type LocalServiceForm, useServiceForms } from '@/service-forms/service-forms-db';
import { reportError } from '@/lib/monitoring';
import { useOnline } from '@/lib/use-online';
import { emailBadge } from '@/reports/report-email-rules';
import { ReportPdfError, shareReportPdf } from '@/reports/report-pdf';
import { colors } from '@/theme';

const emptyStates: Record<ReportStatus, { icon: IconName; title: string; description: string }> = {
  draft: {
    icon: 'play-circle-outline',
    title: 'No tienes reportes activos',
    description: 'Cuando empieces un servicio, aparecerá aquí mientras llenas el formato.',
  },
  pending: {
    icon: 'hourglass-outline',
    title: 'No tienes reportes pendientes',
    description:
      'Aquí aparecen los reportes que esperan la firma del supervisor/cliente o que no se pudieron enviar por falta de conexión.',
  },
  sent: {
    icon: 'time-outline',
    title: 'Aún no has enviado reportes',
    description: 'Cuando envíes un reporte, aparecerá aquí con su folio.',
  },
};

export function titleOf(form: LocalServiceForm | undefined) {
  return form ? formTitle(form) : 'Formato';
}

function placeOf(snapshot: ReportSnapshot | null) {
  if (!snapshot) return '';
  return [snapshot.client.name, snapshot.branch.name, snapshot.system?.name]
    .filter(Boolean)
    .join(', ');
}

export function missingFields(report: LocalReport) {
  if (report.status !== 'draft') return 0;
  const definition = formDefinitionFor(report.formCode);
  return definition ? missingRequired(definition, report.answers).length : null;
}

function useCardStatus(report: LocalReport) {
  return useMemo(() => {
    const missing = missingFields(report);
    return reportCardStatus({
      status: report.status,
      hasTarget: report.snapshot !== null,
      missing: missing ?? 0,
      signed: isFullySigned(report.signatures),
      awaitingSupervisor: awaitsSupervisor(report, missing),
      rejected: report.sendError !== null,
    });
  }, [report]);
}

const badgeStyles: Record<
  ReportCardTone,
  { box: string; text: string; icon: IconName; color: string }
> = {
  ready: {
    box: 'bg-primary/10',
    text: 'text-primary-strong',
    icon: 'checkmark-circle',
    color: colors['primary-strong'],
  },
  todo: {
    box: 'bg-accent/30',
    text: 'text-on-accent',
    icon: 'alert-circle-outline',
    color: colors['on-accent'],
  },
  waiting: { box: 'bg-border/60', text: 'text-muted', icon: 'time-outline', color: colors.muted },
};

function StatusBadge({ status }: { status: ReportCardStatus }) {
  const style = badgeStyles[status.tone];
  return (
    <View
      className={`flex-row items-center gap-1.5 self-start rounded-full px-3 py-1 ${style.box}`}
    >
      <Icon name={style.icon} size={18} color={style.color} />
      <Text className={`font-sans-semibold text-sm ${style.text}`}>{status.label}</Text>
    </View>
  );
}

type ReportMetaProps = { report: LocalReport; status: ReportCardStatus; search: string };

function cardBadge(report: LocalReport, status: ReportCardStatus) {
  return report.status === 'sent' ? emailBadge(report.emailStatus, report.emailAttempts) : status;
}

function ReportMeta({ report, status, search }: ReportMetaProps) {
  const folio = folioLabel(report);
  const badge = cardBadge(report, status);
  return (
    <View className="mt-1 flex-row flex-wrap items-center gap-x-3 gap-y-1.5">
      {badge ? <StatusBadge status={badge} /> : null}
      {folio ? (
        <HighlightedText
          text={folio}
          term={search}
          className="font-sans-semibold text-sm text-foreground"
        />
      ) : null}
      <Text className="font-sans text-sm text-muted">{dateLabel(report)}</Text>
    </View>
  );
}

type ReportCardProps = {
  report: LocalReport;
  form?: LocalServiceForm;
  search: string;
  selected?: boolean;
  onDelete: (report: LocalReport) => void;
  onShare: (report: LocalReport) => void;
  onOpen: (report: LocalReport) => void;
  onToggle?: (report: LocalReport) => void;
};

function SelectionMark({ selected }: { selected: boolean }) {
  return selected ? (
    <View className="size-8 items-center justify-center rounded-full bg-primary-strong">
      <Icon name="checkmark" size={20} color={colors['on-primary']} />
    </View>
  ) : (
    <View className="size-8 rounded-full border-2 border-border-strong bg-background" />
  );
}

const ReportCard = memo(function ReportCard({
  report,
  form,
  search,
  selected = false,
  onDelete,
  onShare,
  onOpen,
  onToggle,
}: ReportCardProps) {
  const title = titleOf(form);
  const status = useCardStatus(report);
  const { snapshot } = report;
  const sent = report.status === 'sent';
  const label = [
    title,
    snapshot?.client.name,
    snapshot?.branch.name,
    folioLabel(report),
    cardBadge(report, status)?.label,
    sent ? dateLabel(report) : null,
  ]
    .filter(Boolean)
    .join(', ');
  const body = (
    <>
      <FormIcon form={form} size={56} />
      <View className="flex-1 gap-1.5">
        {snapshot ? (
          <View className="flex-row flex-wrap items-center gap-x-2">
            <HighlightedText
              text={snapshot.client.name}
              term={search}
              numberOfLines={1}
              className="shrink font-sans-semibold text-base text-primary-strong"
            />
            <View className="h-4 w-px bg-border-strong" />
            <HighlightedText
              text={snapshot.branch.name}
              term={search}
              numberOfLines={1}
              className="shrink font-sans text-base text-primary-strong"
            />
          </View>
        ) : null}
        <HighlightedText
          text={title}
          term={search}
          numberOfLines={2}
          className="font-sans-bold text-lg leading-6 text-foreground"
        />
        {snapshot?.system?.name ? (
          <HighlightedText
            text={`Sistema: ${snapshot.system.name}`}
            term={search}
            numberOfLines={1}
            className="font-sans text-sm text-muted"
          />
        ) : null}
        <ReportMeta report={report} status={status} search={search} />
      </View>
    </>
  );
  if (onToggle) {
    return (
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
        accessibilityLabel={label}
        onPress={() => onToggle(report)}
        className={`min-h-28 flex-1 flex-row items-center gap-4 overflow-hidden rounded-2xl py-4 pl-4 pr-4 ${selected ? 'border-2 border-primary-strong bg-primary/5' : 'border border-border bg-background active:bg-surface'}`}
      >
        <SelectionMark selected={selected} />
        {body}
      </Pressable>
    );
  }
  return (
    <View className="flex-1 flex-row items-center overflow-hidden rounded-2xl border border-border bg-background">
      {sent ? (
        <View
          accessible
          accessibilityLabel={label}
          className="min-h-28 flex-1 flex-row items-center gap-4 py-4 pl-4 pr-4"
        >
          {body}
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={() => onOpen(report)}
          className="min-h-28 flex-1 flex-row items-center gap-4 py-4 pl-4 pr-2 active:bg-surface"
        >
          {body}
          <Icon name="chevron-forward" size={24} color={colors.muted} />
        </Pressable>
      )}
      {sent ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Compartir el PDF de ${title}`}
          onPress={() => onShare(report)}
          className="mr-2 size-14 items-center justify-center rounded-lg active:bg-primary/10"
        >
          <Icon name="share-social-outline" size={24} color={colors['primary-strong']} />
        </Pressable>
      ) : null}
      {canDeleteReport(report.status) ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Eliminar ${title}`}
          onPress={() => onDelete(report)}
          className="mr-2 size-14 items-center justify-center rounded-lg active:bg-destructive/10"
        >
          <Icon name="trash-outline" size={24} color={colors.destructive} />
        </Pressable>
      ) : null}
    </View>
  );
});

export type ReportSelection = {
  ids: ReadonlySet<string>;
  onToggle: (report: LocalReport) => void;
};

type ReportListProps = {
  reports: LocalReport[];
  empty: ReactElement;
  search?: string;
  header?: ReactElement;
  selection?: ReportSelection;
};

export function matchingReports(reports: LocalReport[], forms: LocalServiceForm[], search: string) {
  const byCode = new Map(forms.map((form) => [form.code, form]));
  return reports.filter((report) =>
    matchesSearch(
      `${titleOf(byCode.get(report.formCode))}\n${placeOf(report.snapshot)}\n${folioLabel(report)}`,
      search,
    ),
  );
}

export function useStatusReports(technicianId: string, status: ReportStatus | undefined) {
  const drafts = useReports(technicianId, 'draft');
  const reports = useReports(technicianId, status ?? 'draft');
  return useMemo(() => {
    if (!status) return [];
    if (status === 'sent') return reports;
    const complete = drafts.filter(
      (report) => reportSection(report, missingFields(report)) === 'pending',
    );
    if (status === 'draft') {
      const completeIds = new Set(complete.map((report) => report.id));
      return reports.filter((report) => !completeIds.has(report.id));
    }
    return [...complete, ...reports].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [drafts, reports, status]);
}

export function StatusReportList({
  reports,
  status,
  search,
  selection,
}: {
  reports: LocalReport[];
  status: ReportStatus;
  search: string;
  selection?: ReportSelection;
}) {
  return (
    <ReportList
      reports={reports}
      empty={<EmptyState {...emptyStates[status]} />}
      search={search}
      selection={selection}
    />
  );
}

export function ReportList({ reports, empty, search = '', header, selection }: ReportListProps) {
  const forms = useServiceForms();

  const byCode = new Map(forms.map((form) => [form.code, form]));
  const [deleting, setDeleting] = useState<LocalReport | null>(null);
  const [sharing, setSharing] = useState(false);
  const [shareFailure, setShareFailure] = useState<{ report: LocalReport; message: string } | null>(
    null,
  );
  const online = useOnline();
  const { width } = useWindowDimensions();
  const columns = width >= 1000 ? 2 : 1;
  const shown = matchingReports(reports, forms, search);
  const rows = reportRows(shown, columns);

  const singlePress = useSinglePress();

  function open(report: LocalReport) {
    singlePress(() =>
      router.push({
        pathname: '/forms/[code]',
        params: { code: report.formCode, report: report.id },
      }),
    );
  }

  function remove(report: LocalReport) {
    setDeleting(null);
    if (deleteDraft(report.id)) announce('Reporte eliminado');
  }

  async function share(report: LocalReport) {
    setShareFailure(null);
    setSharing(true);
    try {
      await shareReportPdf(report, online);
    } catch (error) {
      if (!(error instanceof ReportPdfError)) reportError(error);
      setShareFailure({
        report,
        message:
          error instanceof ReportPdfError
            ? error.message
            : 'No se pudo preparar el PDF. Revisa tu conexión e intenta de nuevo.',
      });
    } finally {
      setSharing(false);
    }
  }

  return (
    <>
      <FlatList
        data={rows}
        keyExtractor={(row) => row.map((report) => report.id).join(':')}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={5}
        renderItem={({ item }) => (
          <View className="flex-row gap-3">
            {item.map((report) => (
              <ReportCard
                key={report.id}
                report={report}
                form={byCode.get(report.formCode)}
                search={search}
                selected={selection?.ids.has(report.id)}
                onDelete={setDeleting}
                onShare={share}
                onOpen={open}
                onToggle={selection?.onToggle}
              />
            ))}
            {item.length < columns ? <View className="flex-1" /> : null}
          </View>
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={
          reports.length === 0 ? (
            empty
          ) : (
            <Text className="py-10 text-center font-sans text-base text-muted">
              Ningún reporte coincide con «{search.trim()}». Revisa cómo lo escribiste.
            </Text>
          )
        }
        contentContainerClassName="flex-grow gap-3 px-6 pb-6 pt-2"
      />
      {deleting ? (
        <ConfirmDialog
          title="¿Eliminar este reporte?"
          message={`${titleOf(byCode.get(deleting.formCode))}${deleting.snapshot ? `, ${deleting.snapshot.client.name}` : ''}. Se eliminarán sus respuestas, fotos y firmas de este dispositivo y no podrán recuperarse.`}
          confirmLabel="Eliminar"
          tone="destructive"
          onConfirm={() => remove(deleting)}
          onClose={() => setDeleting(null)}
        />
      ) : null}
      {shareFailure ? (
        <ConfirmDialog
          title="No se pudo compartir el PDF"
          message={shareFailure.message}
          confirmLabel="Volver a intentar"
          onConfirm={() => share(shareFailure.report)}
          onClose={() => setShareFailure(null)}
        />
      ) : null}
      <LoadingOverlay visible={sharing} message="Preparando el PDF del reporte…" />
    </>
  );
}
