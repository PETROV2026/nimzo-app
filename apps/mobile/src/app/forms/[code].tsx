import {
  formatFolio,
  formDefinitionFor,
  formTitle,
  type FormValues,
  hasAnswer,
  missingRequired,
  visibleValues,
} from '@nimzo/shared';
import { router, Stack, useLocalSearchParams, useNavigation, usePreventRemove } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useSession } from '@/auth/session-provider';
import { announce } from '@/components/announcement-toast';
import { Button } from '@/components/button';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { Notice } from '@/components/notice';
import { LoadingOverlay } from '@/components/loading-overlay';
import {
  EditServiceButton,
  ServicePicker,
  ServiceSummary,
  type ServiceTarget,
  useServiceTargetComplete,
} from '@/components/service-forms/service-client-section';
import { FormRenderer } from '@/forms/form-renderer';
import { FilterButton, useHistoryFilters } from '@/forms/observation-history-filters';
import { ObservationHistoryList, useObservationHistory } from '@/forms/observation-history-panel';
import { SignaturesBlock, validateSignatures } from '@/forms/signatures-block';
import { useOnline } from '@/lib/use-online';
import { isFullySigned } from '@/reports/report-rules';
import { useOpenForm } from '@/reports/photo-cleanup';
import {
  type LocalReport,
  markPending,
  readReport,
  reopen,
  saveAnswers,
} from '@/reports/reports-db';
import { showReportSent } from '@/reports/report-sent';
import { sendReport, type SendResult } from '@/reports/send-report';
import { useReportDraft } from '@/reports/use-report-draft';
import type { ServiceSelection } from '@/service-forms/new-service';
import { useServiceForms } from '@/service-forms/service-forms-db';
import { colors } from '@/theme';

type ServiceParams = {
  code: string;
  client?: string;
  branch?: string;
  system?: string;
  report?: string;
};

function initialTarget(
  { client, branch, system }: ServiceParams,
  report: LocalReport | null,
): ServiceTarget | null {
  if (report) {
    return { clientId: report.clientId, branchId: report.branchId, systemId: report.systemId };
  }
  return client && branch ? { clientId: client, branchId: branch, systemId: system ?? null } : null;
}

type LockedNoticeProps = { message: string; actionLabel: string; onAction: () => void };

function LockedNotice({ message, actionLabel, onAction }: LockedNoticeProps) {
  return (
    <View className="flex-row flex-wrap items-center gap-4 rounded-xl border border-border bg-background p-5">
      <Icon name="lock-closed-outline" size={24} color={colors.muted} />
      <Text className="min-w-64 flex-1 font-sans text-base text-foreground">{message}</Text>
      <Button variant="secondary" icon="create-outline" label={actionLabel} onPress={onAction} />
    </View>
  );
}

const sendMessages: Record<Exclude<SendResult['status'], 'sent'>, [string, string]> = {
  rejected: ['El servidor rechazó el reporte', 'Ábrelo en Pendientes para ver la causa.'],
  unsynced: [
    'No se pudo sincronizar el cliente',
    'Revisa el cliente, la sucursal o el sistema de este reporte en Clientes.',
  ],
  demo: ['Reporte de prueba', 'Los reportes de prueba no se envían.'],
  retry: ['No se pudo enviar', 'El reporte se queda en Pendientes. Vuelve a intentarlo.'],
};

function useReportSender() {
  const online = useOnline();
  const navigation = useNavigation();
  const busy = useRef(false);
  const [sending, setSending] = useState(false);

  async function send(report: LocalReport) {
    if (busy.current) return;
    busy.current = true;
    if (online) {
      setSending(true);
      const result = await sendReport(report).finally(() => setSending(false));
      if (result.status === 'sent') {
        showReportSent(result.folio);
      } else {
        announce(...sendMessages[result.status]);
      }
    } else {
      announce('Sin conexión', 'El reporte se queda en Pendientes hasta que haya internet.');
    }
    if (navigation.isFocused()) router.back();
    else busy.current = false;
  }

  return {
    send,
    busy,
    overlay: <LoadingOverlay visible={sending} message="Enviando reporte…" />,
  };
}

function FinishedReport({ report, onReopen }: { report: LocalReport; onReopen: () => void }) {
  const session = useSession();
  const technicianId = session.status === 'signed-in' ? session.session.user.id : '';
  const definition = formDefinitionFor(report.formCode);
  const [confirming, setConfirming] = useState(false);
  const sender = useReportSender();

  const target = {
    clientId: report.clientId,
    branchId: report.branchId,
    systemId: report.systemId,
  };

  if (!definition || !technicianId) {
    return (
      <EmptyState
        icon="document-text-outline"
        title="Este formato aún no está disponible"
        description="Actualiza la app para poder verlo."
      />
    );
  }

  const incomplete =
    report.status !== 'sent' && missingRequired(definition, report.answers).length > 0;

  return (
    <>
      <FormRenderer
        definition={definition}
        defaultValues={report.answers}
        readOnly
        header={
          report.status === 'sent' ? (
            <Notice
              message={`Este reporte ya se envió con el folio ${formatFolio(report.folio ?? 0)}.`}
            />
          ) : (
            <View className="gap-4">
              <LockedNotice
                message={
                  report.sendError
                    ? `El servidor rechazó este reporte. ${report.sendError} Reábrelo para corregirlo.`
                    : incomplete
                      ? 'A este reporte le falta información obligatoria para enviarse. Reábrelo para completarlo.'
                      : 'Este reporte ya está terminado. Para cambiarlo, reábrelo.'
                }
                actionLabel="Reabrir"
                onAction={() => setConfirming(true)}
              />
              {report.sendError || incomplete ? null : (
                <Button
                  icon="send-outline"
                  label="Enviar"
                  onPress={() => void sender.send(report)}
                />
              )}
            </View>
          )
        }
        lead={{
          title: 'Cliente y sucursal',
          icon: 'business-outline',
          complete: true,
          children: <ServiceSummary technicianId={technicianId} target={target} />,
        }}
        closing={{
          title: 'Firmas',
          icon: 'create-outline',
          complete: true,
          children: <SignaturesBlock value={report.signatures} />,
        }}
      />
      {sender.overlay}
      {confirming ? (
        <ConfirmDialog
          title="¿Reabrir el reporte?"
          message="Se borrarán las dos firmas y tendrán que firmar otra vez."
          confirmLabel="Reabrir"
          tone="destructive"
          onClose={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            onReopen();
          }}
        />
      ) : null}
    </>
  );
}

export default function FillFormScreen() {
  useOpenForm();
  const params = useLocalSearchParams<ServiceParams>();
  const form = useServiceForms().find((item) => item.code === params.code);
  const [initial, setInitial] = useState(() => (params.report ? readReport(params.report) : null));
  const title = form ? formTitle(form) : 'Formato';

  if (initial && initial.status !== 'draft') {
    return (
      <>
        <Stack.Screen options={{ title }} />
        <FinishedReport
          report={initial}
          onReopen={() => {
            const id = reopen(initial.id);
            if (id) setInitial(readReport(id));
          }}
        />
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title }} />
      <ReportForm key={initial?.status ?? 'new'} params={params} initial={initial} />
    </>
  );
}

function ReportForm({ params, initial }: { params: ServiceParams; initial: LocalReport | null }) {
  const session = useSession();
  const technicianId = session.status === 'signed-in' ? session.session.user.id : '';
  const profileSignaturePath =
    session.status === 'signed-in' ? (session.profile?.signaturePath ?? null) : null;
  const definition = formDefinitionFor(params.code);
  const [target, setTarget] = useState<ServiceTarget | null>(() => initialTarget(params, initial));
  const [editing, setEditing] = useState(() => initialTarget(params, initial) === null);
  const [picking, setPicking] = useState<ServiceSelection | null>(null);
  const [answered, setAnswered] = useState(false);
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const [signatureErrors, setSignatureErrors] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const sender = useReportSender();
  const targetComplete = useServiceTargetComplete(technicianId, target);
  const complete = targetComplete && !editing;
  const draft = useReportDraft({
    technicianId,
    definition,
    target,
    editingTarget: editing,
    initial,
    profileSignaturePath,
  });

  const historyBranchId =
    definition?.code === 'observations_report' && technicianId ? target?.branchId : undefined;
  const history = useObservationHistory(technicianId, historyBranchId, draft.reportId);
  const historyFilters = useHistoryFilters(history.visits);
  const extraSections = useMemo(
    () =>
      history.visits.length > 0
        ? [
            {
              id: 'observation_history',
              before: 'observations',
              title: 'Observaciones anteriores',
              icon: 'time-outline' as const,
              note: history.note,
              aside: historyFilters.available ? (
                <FilterButton
                  count={historyFilters.active}
                  onPress={() => historyFilters.setEditing(true)}
                />
              ) : undefined,
              content: <ObservationHistoryList filtering={historyFilters} />,
            },
          ]
        : undefined,
    [history, historyFilters],
  );

  usePreventRemove(answered && !draft.reportId, ({ repeat }) => setLeaving(() => repeat));

  function track(values: FormValues) {
    setAnswered(Object.values(values).some(hasAnswer));
    draft.saveValues(values);
  }

  function finish(values: FormValues) {
    if (!definition || !draft.reportId || sender.busy.current) return;
    draft.flush();
    saveAnswers(draft.reportId, visibleValues(definition, values));
    if (!markPending(draft.reportId)) {
      setSignatureErrors(true);
      return;
    }
    const report = readReport(draft.reportId);
    if (report) void sender.send(report);
  }

  const signatures = draft.signatures;

  return (
    <>
      {definition && technicianId ? (
        <FormRenderer
          definition={definition}
          defaultValues={initial?.answers}
          onValuesChange={track}
          onFinish={finish}
          scrollEnabled={!drawing}
          readOnly={draft.sealed}
          header={
            draft.sealed ? (
              <LockedNotice
                message="El supervisor ya firmó. El reporte solo se puede ver."
                actionLabel="Cambiar reporte"
                onAction={() => setUnlocking(true)}
              />
            ) : undefined
          }
          lead={{
            title: 'Cliente y sucursal',
            icon: 'business-outline',
            complete,
            action:
              complete && !editing && !draft.sealed ? (
                <EditServiceButton onPress={() => setEditing(true)} />
              ) : (
                <View />
              ),
            children:
              editing || !target || !targetComplete ? (
                <ServicePicker
                  technicianId={technicianId}
                  selection={picking ?? target ?? {}}
                  onSelectionChange={setPicking}
                  onSave={(next) => {
                    setTarget(next);
                    setPicking(null);
                    setEditing(false);
                  }}
                  onCancel={
                    target && targetComplete
                      ? () => {
                          setPicking(null);
                          setEditing(false);
                        }
                      : undefined
                  }
                />
              ) : (
                <ServiceSummary technicianId={technicianId} target={target} />
              ),
          }}
          extraSections={extraSections}
          closing={{
            title: 'Firmas',
            icon: 'create-outline',
            complete: Boolean(signatures && isFullySigned(signatures)),
            onMissing: () => setSignatureErrors(true),
            children: signatures ? (
              <>
                {draft.signaturesRemoved ? (
                  <Notice message="Las firmas se borraron porque el reporte cambió. Tienen que firmar otra vez." />
                ) : null}
                <SignaturesBlock
                  value={signatures}
                  onChange={draft.changeSignatures}
                  errors={signatureErrors ? validateSignatures(signatures) : undefined}
                  onDrawingChange={setDrawing}
                />
              </>
            ) : (
              <Text className="font-sans text-base text-muted">
                Elige primero el cliente y la sucursal. Después podrán firmar aquí.
              </Text>
            ),
          }}
        />
      ) : (
        <EmptyState
          icon="document-text-outline"
          title="Este formato aún no está disponible"
          description="Actualiza la app para poder llenarlo."
        />
      )}
      {sender.overlay}
      {unlocking ? (
        <ConfirmDialog
          title="¿Cambiar el reporte firmado?"
          message="El supervisor ya firmó. Para cambiar el reporte se borrarán las dos firmas y tendrán que firmar otra vez."
          confirmLabel="Borrar firmas"
          tone="destructive"
          onClose={() => setUnlocking(false)}
          onConfirm={() => {
            setUnlocking(false);
            draft.removeSignatures();
          }}
        />
      ) : null}
      {leaving ? (
        <ConfirmDialog
          title="¿Salir del formato?"
          message="Lo que llenaste se va a perder, porque aún no eliges el cliente y la sucursal."
          confirmLabel="Salir"
          tone="destructive"
          onClose={() => setLeaving(null)}
          onConfirm={() => {
            const leave = leaving;
            setLeaving(null);
            leave();
          }}
        />
      ) : null}
    </>
  );
}
