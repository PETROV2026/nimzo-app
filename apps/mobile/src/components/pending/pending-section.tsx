import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler } from 'react-native';
import { BatchActionBar } from '@/components/pending/batch-action-bar';
import { BatchSendDialog } from '@/components/pending/batch-send-dialog';
import { BatchSignDialog } from '@/components/pending/batch-sign-dialog';
import { SelectionToolbar } from '@/components/pending/selection-toolbar';
import { useToast } from '@/components/toast';
import { useOnline } from '@/lib/use-online';
import { batchPlan } from '@/reports/batch-actions';
import { matchingReports, missingFields, StatusReportList } from '@/reports/report-list';
import type { LocalReport } from '@/reports/reports-db';
import type { LocalServiceForm } from '@/service-forms/service-forms-db';

type PendingSectionProps = {
  reports: LocalReport[];
  forms: LocalServiceForm[];
  search: string;
  profileSignaturePath: string | null;
  onShowHistory: () => void;
};

function signedToast(finished: number, requested: number): [string, string] {
  const title = finished === 1 ? '1 reporte firmado' : `${finished} reportes firmados`;
  if (finished === requested) {
    return [title, finished === 1 ? 'Quedó listo para enviar.' : 'Quedaron listos para enviar.'];
  }
  return [title, `${requested - finished} no se pudo terminar: ábrelo para revisar sus firmas.`];
}

export function PendingSection({
  reports,
  forms,
  search,
  profileSignaturePath,
  onShowHistory,
}: PendingSectionProps) {
  const online = useOnline();
  const { toast, showToast } = useToast();
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [signing, setSigning] = useState<LocalReport[] | null>(null);
  const [sending, setSending] = useState<LocalReport[] | null>(null);

  const byId = useMemo(() => new Map(reports.map((report) => [report.id, report])), [reports]);
  const selectedReports = useMemo(
    () => [...selected].flatMap((id) => byId.get(id) ?? []),
    [selected, byId],
  );
  const plan = batchPlan(selectedReports, missingFields, online);
  const visible = matchingReports(reports, forms, search);
  const allSelected = visible.length > 0 && visible.every((report) => selected.has(report.id));

  const toggle = useCallback((report: LocalReport) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(report.id)) next.delete(report.id);
      else next.add(report.id);
      return next;
    });
  }, []);

  const exit = useCallback(() => {
    setSelecting(false);
    setSelected(new Set());
  }, []);

  useEffect(() => {
    if (!selecting) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      exit();
      return true;
    });
    return () => subscription.remove();
  }, [selecting, exit]);

  const selection = useMemo(
    () => (selecting ? { ids: selected, onToggle: toggle } : undefined),
    [selecting, selected, toggle],
  );

  function toggleAll() {
    setSelected((current) => {
      const next = new Set(current);
      for (const report of visible) {
        if (allSelected) next.delete(report.id);
        else next.add(report.id);
      }
      return next;
    });
  }

  const pick = (ids: string[]) => ids.flatMap((id) => byId.get(id) ?? []);

  return (
    <>
      <SelectionToolbar
        selecting={selecting}
        total={reports.length}
        selected={selectedReports.length}
        allSelected={allSelected}
        onStart={() => setSelecting(true)}
        onExit={exit}
        onToggleAll={toggleAll}
      />
      <StatusReportList reports={reports} status="pending" search={search} selection={selection} />
      {selecting ? (
        <BatchActionBar
          plan={plan}
          onSign={() => setSigning(pick(plan.signable))}
          onSend={() => setSending(pick(plan.sendable))}
        />
      ) : null}
      {signing ? (
        <BatchSignDialog
          reports={signing}
          forms={forms}
          profileSignaturePath={profileSignaturePath}
          onClose={() => setSigning(null)}
          onDone={(finished) => {
            const requested = signing.length;
            setSigning(null);
            setSelected(new Set(finished));
            showToast(...signedToast(finished.length, requested));
          }}
        />
      ) : null}
      {sending ? (
        <BatchSendDialog
          reports={sending}
          forms={forms}
          onClose={() => {
            setSending(null);
            exit();
          }}
          onHistory={() => {
            setSending(null);
            exit();
            onShowHistory();
          }}
        />
      ) : null}
      {toast}
    </>
  );
}
