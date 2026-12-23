import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Notice } from '@/components/notice';
import { FormIcon } from '@/components/service-forms/form-icon';
import { TextField } from '@/components/text-field';
import { copyProfileSignature } from '@/forms/signature-files';
import { SignaturePad } from '@/forms/signature-pad';
import { cachedProfileSignature } from '@/lib/profile-signature';
import { deletePhoto } from '@/lib/save-photo';
import { signAndFinish } from '@/reports/batch-sign';
import { titleOf } from '@/reports/report-list';
import type { LocalReport } from '@/reports/reports-db';
import type { LocalServiceForm } from '@/service-forms/service-forms-db';
import { colors } from '@/theme';

type BatchSignDialogProps = {
  reports: LocalReport[];
  forms: LocalServiceForm[];
  profileSignaturePath: string | null;
  onDone: (finishedIds: string[]) => void;
  onClose: () => void;
};

function reportsLabel(count: number) {
  return count === 1 ? '1 reporte' : `${count} reportes`;
}

export function BatchSignDialog({
  reports,
  forms,
  profileSignaturePath,
  onDone,
  onClose,
}: BatchSignDialogProps) {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const byCode = new Map(forms.map((form) => [form.code, form]));
  const first = reports[0];
  const [supervisorName, setSupervisorName] = useState(
    () =>
      reports.find((report) => report.signatures.supervisorName.trim())?.signatures
        .supervisorName ?? '',
  );
  const [supervisorSignature, setSupervisorSignature] = useState<string | null>(null);
  const [technicianPad, setTechnicianPad] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsTechnician = reports.some((report) => report.signatures.technicianSignature === null);
  const profileFile = profileSignaturePath ? cachedProfileSignature(profileSignaturePath) : null;
  const profileSignature = profileFile ? profileSignaturePath : null;
  const technicianReady = !needsTechnician || profileSignature !== null || technicianPad !== null;
  const ready = supervisorName.trim() !== '' && supervisorSignature !== null && technicianReady;
  const label = reportsLabel(reports.length);

  function close() {
    if (supervisorSignature) deletePhoto(supervisorSignature);
    if (technicianPad) deletePhoto(technicianPad);
    onClose();
  }

  function submit() {
    if (!ready || !supervisorSignature) return;
    const technicianSignature = needsTechnician
      ? profileSignature
        ? copyProfileSignature(profileSignature)
        : technicianPad
      : null;
    try {
      const finished = signAndFinish(
        reports.map((report) => report.id),
        { supervisorName: supervisorName.trim(), supervisorSignature, technicianSignature },
      );
      if (technicianPad && technicianSignature !== technicianPad) deletePhoto(technicianPad);
      onDone(finished);
    } catch {
      setError('No se pudieron guardar las firmas. Intenta de nuevo.');
    }
  }

  const summary = (
    <View className="gap-5">
      {first?.snapshot ? (
        <View className="gap-1.5 rounded-2xl border border-border bg-surface px-6 py-5">
          <Text className="font-sans text-sm text-muted">Cliente y sucursal</Text>
          <Text className="font-sans-bold text-lg text-primary-strong">
            {first.snapshot.client.name}
            <Text className="font-sans text-lg text-primary-strong">
              {' '}
              | {first.snapshot.branch.name}
            </Text>
          </Text>
        </View>
      ) : null}
      <View className="gap-2.5">
        <Text className="font-sans-bold text-base text-foreground">Se firmarán estos reportes</Text>
        {reports.map((report) => {
          const form = byCode.get(report.formCode);
          return (
            <View
              key={report.id}
              className="flex-row items-center gap-3.5 rounded-xl border border-border px-4 py-3.5"
            >
              <FormIcon form={form} size={48} />
              <View className="flex-1 gap-0.5">
                <Text className="font-sans-bold text-base leading-5 text-foreground">
                  {titleOf(form)}
                </Text>
                {report.snapshot?.system?.name ? (
                  <Text className="font-sans text-sm text-muted">
                    Sistema: {report.snapshot.system.name}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
      <Notice
        message={`Al firmar, ${reports.length === 1 ? 'el reporte queda terminado y listo' : `los ${label} quedan terminados y listos`} para enviar. Las firmas ya no se podrán cambiar.`}
      />
    </View>
  );

  const signatures = (
    <View className="gap-6">
      <TextField
        label="Nombre del supervisor/cliente que revisó el servicio *"
        value={supervisorName}
        onChangeText={setSupervisorName}
        autoCapitalize="words"
      />
      <SignaturePad
        label="Firma del supervisor/cliente"
        value={supervisorSignature}
        onChange={setSupervisorSignature}
        onDrawingChange={setDrawing}
      />
      {needsTechnician && !profileSignature ? (
        <SignaturePad
          label="Tu firma"
          value={technicianPad}
          onChange={setTechnicianPad}
          onDrawingChange={setDrawing}
        />
      ) : needsTechnician && profileSignature ? (
        <View className="flex-row items-center gap-4 rounded-xl border border-border px-4 py-3">
          <View className="h-14 w-32 items-center justify-center rounded-lg bg-surface">
            {profileFile ? (
              <Image
                source={{ uri: profileFile.uri }}
                contentFit="contain"
                style={{ width: 112, height: 48 }}
                accessibilityLabel="Tu firma"
              />
            ) : null}
          </View>
          <View className="flex-1 gap-0.5">
            <View className="flex-row items-center gap-1.5">
              <Icon name="checkmark" size={20} color={colors['primary-strong']} />
              <Text className="font-sans-semibold text-base text-foreground">Tu firma</Text>
            </View>
            <Text className="font-sans text-sm text-muted">
              Se usa la firma de tu Perfil en los reportes que no la tienen.
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );

  return (
    <Modal animationType="slide" onRequestClose={close}>
      <View className="flex-1 bg-background">
        <View className="min-h-[72px] flex-row items-center border-b border-border bg-surface px-4">
          <Pressable
            accessibilityRole="button"
            onPress={close}
            className="min-h-14 justify-center rounded-lg px-4 active:bg-primary/10"
          >
            <Text className="font-sans-semibold text-lg text-primary-strong">Cancelar</Text>
          </Pressable>
          <Text
            accessibilityRole="header"
            className="flex-1 text-center font-sans-bold text-xl text-foreground"
          >
            Firmar y terminar {label}
          </Text>
          <View className="w-28" />
        </View>
        <ScrollView
          scrollEnabled={!drawing}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName={
            wide ? 'flex-row items-start gap-8 px-8 py-6' : 'gap-8 px-6 py-6'
          }
        >
          <View className={wide ? 'w-[440px]' : ''}>{summary}</View>
          <View className={wide ? 'flex-1' : ''}>{signatures}</View>
        </ScrollView>
        <View className="flex-row flex-wrap items-center justify-between gap-4 border-t border-border px-8 py-4">
          <Text
            className={`shrink font-sans text-base ${error ? 'text-destructive' : 'text-muted'}`}
          >
            {error ?? 'Revisa la lista con el supervisor/cliente antes de firmar.'}
          </Text>
          <Button
            icon="checkmark"
            label={`Firmar y terminar ${label}`}
            disabled={!ready}
            onPress={submit}
          />
        </View>
      </View>
    </Modal>
  );
}
