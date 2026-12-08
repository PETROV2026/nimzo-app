import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { reportError } from '@/lib/monitoring';
import { supabase } from '@/lib/supabase';
import { SyncTimeoutError, syncErrorToReport, withTimeout } from '@/lib/sync-errors';
import { useOnline } from '@/lib/use-online';
import {
  type CloudDelivery,
  emailCheckDue,
  emailCheckIntervalMs,
  maxEmailAttempts,
  nextEmailStep,
} from '@/reports/report-email-rules';
import { ensureCloudPdf, requestReportEmail } from '@/reports/report-pdf';
import {
  emailPendingCount,
  emailPendingReports,
  type LocalReport,
  setEmailStatus,
  subscribeReports,
} from '@/reports/reports-db';

const reportsPerRun = 10;

function isConnectionProblem(error: unknown) {
  return (
    error instanceof SyncTimeoutError ||
    (error instanceof Error && /network|fetch|timed out|connection/i.test(error.message))
  );
}

let running: Promise<void> | null = null;
let rerun = false;
let lastCheck: { technicianId: string; at: number } | null = null;

async function cloudDeliveries(ids: string[]) {
  const { data, error } = await withTimeout((signal) =>
    supabase
      .from('report_deliveries')
      .select('report_id, status, attempts, last_attempt_at')
      .in('report_id', ids)
      .abortSignal(signal),
  );
  if (error) throw error;
  return new Map<string, CloudDelivery>(
    data.map((row) => [
      row.report_id,
      { status: row.status, attempts: row.attempts, lastAttemptAt: row.last_attempt_at },
    ]),
  );
}

async function emailReport(report: LocalReport, delivery: CloudDelivery | null) {
  const step = nextEmailStep(delivery, Date.now());
  setEmailStatus(report.id, step.status, step.attempts);
  if (!step.send) return;
  try {
    await ensureCloudPdf(report);
  } catch (error) {
    if (!isConnectionProblem(error)) setEmailStatus(report.id, 'failed', step.attempts + 1);
    throw error;
  }
  const status = await requestReportEmail(report.id);
  const attempted = status === 'sent' || status === 'failed';
  setEmailStatus(report.id, status, step.attempts + (attempted ? 1 : 0));
}

async function run(technicianId: string) {
  const reports = emailPendingReports(technicianId, maxEmailAttempts, reportsPerRun);
  if (reports.length === 0) return;
  const deliveries = await cloudDeliveries(reports.map((report) => report.id));
  for (const report of reports) {
    try {
      await emailReport(report, deliveries.get(report.id) ?? null);
    } catch (error) {
      const problem = syncErrorToReport(error, 'Report email');
      if (problem) reportError(problem);
    }
  }
}

export function syncReportEmails(technicianId: string, force = false) {
  if (running) {
    if (force) rerun = true;
    return running;
  }
  const now = Date.now();
  const last = lastCheck?.technicianId === technicianId ? lastCheck.at : null;
  if (!emailCheckDue(last, now, force)) return Promise.resolve();
  lastCheck = { technicianId, at: now };
  running = run(technicianId)
    .catch((error: unknown) => {
      const problem = syncErrorToReport(error, 'Report email check');
      if (problem) reportError(problem);
    })
    .finally(() => {
      running = null;
      if (rerun) {
        rerun = false;
        void syncReportEmails(technicianId, true);
      }
    });
  return running;
}

export function useReportEmailSync(technicianId: string) {
  const online = useOnline();
  const pending = useSyncExternalStore(subscribeReports, () =>
    technicianId ? emailPendingCount(technicianId, maxEmailAttempts) : 0,
  );

  useEffect(() => {
    if (!technicianId || !online || pending === 0) return;
    void syncReportEmails(technicianId);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncReportEmails(technicianId);
    });
    const timer = setInterval(() => void syncReportEmails(technicianId), emailCheckIntervalMs);
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [technicianId, online, pending]);
}
