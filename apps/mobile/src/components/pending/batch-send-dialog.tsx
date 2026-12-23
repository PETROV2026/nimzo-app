import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { sendRow, sendSummary, type SendRowState } from '@/reports/batch-actions';
import { titleOf } from '@/reports/report-list';
import { readReport, type LocalReport } from '@/reports/reports-db';
import { sendReport } from '@/reports/send-report';
import type { LocalServiceForm } from '@/service-forms/service-forms-db';
import { colors } from '@/theme';

type Row = { id: string; title: string; place: string; state: SendRowState; detail: string };

type BatchSendDialogProps = {
  reports: LocalReport[];
  forms: LocalServiceForm[];
  onClose: () => void;
  onHistory: () => void;
};

const stoppedDetail = 'No se envió: detuviste el envío';

function RowMark({ state }: { state: SendRowState }) {
  if (state === 'sent') {
    return (
      <View className="size-9 items-center justify-center rounded-full bg-primary-strong">
        <Icon name="checkmark" size={22} color={colors['on-primary']} />
      </View>
    );
  }
  if (state === 'sending') {
    return (
      <View className="size-9 items-center justify-center">
        <ActivityIndicator color={colors['primary-strong']} />
      </View>
    );
  }
  if (state === 'failed') {
    return (
      <View className="size-9 items-center justify-center rounded-full bg-accent">
        <Icon name="alert" size={22} color={colors['on-accent']} />
      </View>
    );
  }
  return (
    <View className="size-9 items-center justify-center rounded-full border-2 border-border-strong">
      <Icon name="time-outline" size={18} color={colors.muted} />
    </View>
  );
}

export function BatchSendDialog({ reports, forms, onClose, onHistory }: BatchSendDialogProps) {
  const byCode = new Map(forms.map((form) => [form.code, form]));
  const [rows, setRows] = useState<Row[]>(() =>
    reports.map((report) => ({
      id: report.id,
      title: titleOf(byCode.get(report.formCode)),
      place: report.snapshot
        ? `${report.snapshot.client.name}  |  ${report.snapshot.branch.name}`
        : '',
      state: 'waiting',
      detail: 'En espera',
    })),
  );
  const [done, setDone] = useState(false);
  const [stopping, setStopping] = useState(false);
  const stop = useRef(false);

  const queue = useRef(reports);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const update = (id: string, patch: Partial<Row>) =>
      setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));

    async function run() {
      for (const report of queue.current) {
        if (stop.current) {
          update(report.id, { state: 'failed', detail: stoppedDetail });
          continue;
        }
        update(report.id, { state: 'sending', detail: 'Enviando…' });
        const current = readReport(report.id);
        const result =
          current && current.status === 'pending'
            ? await sendReport(current).catch(() => ({ status: 'retry' as const }))
            : null;
        update(report.id, sendRow(result));
      }
      setDone(true);
    }

    void run();
  }, []);

  const sent = rows.filter((row) => row.state === 'sent').length;
  const stopped = rows.filter((row) => row.detail === stoppedDetail).length;
  const failed = rows.filter((row) => row.state === 'failed').length - stopped;
  const finished = rows.filter((row) => row.state === 'sent' || row.state === 'failed').length;
  const summary = sendSummary({ sent, failed, stopped });
  const progress = rows.length > 0 ? finished / rows.length : 0;

  return (
    <Modal
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={() => (done ? onClose() : undefined)}
    >
      <View className="flex-1 items-center justify-center bg-foreground/45 px-8">
        <View
          accessibilityViewIsModal
          className="max-h-[92%] w-full max-w-[720px] gap-5 rounded-3xl bg-background p-8"
        >
          {done ? (
            <View className="flex-row items-center gap-4">
              <View
                className={`size-16 items-center justify-center rounded-full ${sent > 0 ? 'bg-primary-strong' : 'bg-accent'}`}
              >
                <Icon
                  name={sent > 0 ? 'checkmark' : 'alert'}
                  size={34}
                  color={sent > 0 ? colors['on-primary'] : colors['on-accent']}
                />
              </View>
              <View className="flex-1 gap-1">
                <Text
                  accessibilityRole="header"
                  className="font-sans-bold text-2xl text-foreground"
                >
                  {summary.title}
                </Text>
                <Text accessibilityLiveRegion="polite" className="font-sans text-base text-muted">
                  {summary.detail}
                </Text>
              </View>
            </View>
          ) : (
            <View className="gap-4">
              <View className="gap-1.5">
                <Text
                  accessibilityRole="header"
                  className="font-sans-bold text-2xl text-foreground"
                >
                  Enviando {rows.length === 1 ? '1 reporte' : `${rows.length} reportes`}
                </Text>
                <Text className="font-sans text-base text-muted">
                  Deja la app abierta. Cada reporte se envía a la nube y su correo sale al cliente
                  de su sucursal.
                </Text>
              </View>
              <View className="gap-2">
                <Text
                  accessibilityLiveRegion="polite"
                  className="font-sans-semibold text-base text-foreground"
                >
                  {finished} de {rows.length} listos
                </Text>
                <View
                  accessibilityRole="progressbar"
                  accessibilityValue={{ min: 0, max: rows.length, now: finished }}
                  className="h-2.5 overflow-hidden rounded-full bg-border"
                >
                  <View
                    className="h-full rounded-full bg-primary-strong"
                    style={{ width: `${Math.round(progress * 100)}%` }}
                  />
                </View>
              </View>
            </View>
          )}

          <ScrollView
            className="rounded-2xl border border-border"
            contentContainerClassName="grow-0"
          >
            {rows.map((row, index) => (
              <View
                key={row.id}
                className={`min-h-[76px] flex-row items-center gap-4 px-5 py-3 ${index > 0 ? 'border-t border-border' : ''} ${row.state === 'failed' ? 'bg-accent/10' : row.state === 'sending' ? 'bg-primary/5' : ''}`}
              >
                <RowMark state={row.state} />
                <View className="flex-1 gap-0.5">
                  <Text className="font-sans-bold text-base text-foreground">{row.title}</Text>
                  {row.place ? (
                    <Text className="font-sans text-sm text-muted">{row.place}</Text>
                  ) : null}
                </View>
                <Text
                  className={`max-w-[220px] text-right font-sans-semibold text-sm ${row.state === 'sent' ? 'text-primary-strong' : 'text-foreground'}`}
                >
                  {row.detail}
                </Text>
              </View>
            ))}
          </ScrollView>

          {done ? (
            <View className="flex-row justify-end gap-3">
              {sent > 0 ? (
                <Button variant="outline" label="Ver Historial" onPress={onHistory} />
              ) : null}
              <Button label="Listo" onPress={onClose} />
            </View>
          ) : (
            <View className="flex-row flex-wrap items-center justify-between gap-4">
              <Text className="shrink font-sans text-sm text-muted">
                Si se pierde la conexión, los que falten se quedan en Pendientes.
              </Text>
              <Button
                variant="secondary"
                label={stopping ? 'Se detendrá al terminar este' : 'Detener al terminar este'}
                disabled={stopping}
                onPress={() => {
                  stop.current = true;
                  setStopping(true);
                }}
              />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}
