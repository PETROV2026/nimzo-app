import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { File } from 'expo-file-system';
import { observationFields } from '@nimzo/shared';
import { FormDialog } from '@/components/form-dialog';
import { Icon } from '@/components/icon';
import { PhotoViewer } from '@/components/photo-viewer';
import {
  type HistoryEntry,
  historyDate,
  historyDetails,
  optionLabel,
  severityTone,
} from '@/reports/history-view';
import { colors } from '@/theme';

type ViewedPhoto = { uri: string; label: string };

export const severityMarks = {
  neutral: { mark: 'bg-muted', text: 'text-foreground' },
  danger: { mark: 'bg-danger-strong', text: 'text-danger-strong' },
  destructive: { mark: 'bg-destructive', text: 'text-destructive' },
} as const;

function fileExists(uri: string) {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

function Photos({ photos, onOpen }: { photos: string[]; onOpen: (photo: ViewedPhoto) => void }) {
  const available = useMemo(() => photos.map(fileExists), [photos]);
  return (
    <View className="flex-row flex-wrap gap-3">
      {photos.map((uri, index) => {
        const label = `Foto ${index + 1} de ${photos.length}`;
        return available[index] ? (
          <Pressable
            key={`${index}:${uri}`}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Ver ${label.toLowerCase()}`}
            onPress={() => onOpen({ uri, label })}
            className="size-40 overflow-hidden rounded-xl bg-surface active:opacity-80"
          >
            <Image source={uri} contentFit="cover" style={{ flex: 1 }} />
            <View className="absolute bottom-2 left-2 size-10 items-center justify-center rounded-lg bg-foreground/60">
              <Icon name="expand-outline" size={22} color={colors.background} />
            </View>
          </Pressable>
        ) : (
          <View
            key={`${index}:${uri}`}
            accessible
            accessibilityLabel={`${label} no disponible en este dispositivo`}
            className="size-40 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3"
          >
            <Icon name="image-outline" size={28} color={colors['border-strong']} />
            <Text className="text-center font-sans text-sm text-muted">
              No está en este dispositivo
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function ObservationPreviewDialog({
  entry,
  onClose,
}: {
  entry: HistoryEntry;
  onClose: () => void;
}) {
  const [viewing, setViewing] = useState<ViewedPhoto | null>(null);
  const { observation } = entry;
  const classification = optionLabel(
    observationFields,
    'classification',
    observation.classification,
  );
  const status = optionLabel(observationFields, 'status', observation.status);
  const mark = severityMarks[severityTone(observation.classification)];
  const details = historyDetails(observationFields, observation);

  if (viewing) {
    return <PhotoViewer uri={viewing.uri} label={viewing.label} onClose={() => setViewing(null)} />;
  }

  return (
    <FormDialog
      title={`Observación del ${historyDate(entry.date)}`}
      description={entry.formTitle}
      dirty={false}
      cancelable={false}
      submitLabel="Cerrar"
      submitVariant="primary"
      closeOnBackdrop
      onSubmit={onClose}
      onClose={onClose}
    >
      <View className="gap-6">
        {classification || status ? (
          <View className="flex-row flex-wrap items-center gap-x-6 gap-y-2">
            {classification ? (
              <View className="flex-row items-center gap-2">
                <View className={`size-3 rounded-sm ${mark.mark}`} />
                <Text className={`font-sans-semibold text-base ${mark.text}`}>
                  {classification}
                </Text>
              </View>
            ) : null}
            {status ? (
              <View className="flex-row items-center gap-2">
                <Icon
                  name={
                    observation.status === 'closed'
                      ? 'checkmark-circle'
                      : observation.status === 'not_applicable'
                        ? 'remove-circle-outline'
                        : 'ellipse-outline'
                  }
                  size={18}
                  color={observation.status === 'closed' ? colors['primary-strong'] : colors.muted}
                />
                <Text className="font-sans-medium text-base text-foreground">{status}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
        {observation.observation ? (
          <Text className="font-sans text-lg leading-7 text-foreground">
            {observation.observation}
          </Text>
        ) : null}
        {details.length > 0 ? (
          <View className="flex-row flex-wrap border-t border-border">
            {details.map((detail) => (
              <View
                key={detail.label}
                style={{ flexBasis: '50%' }}
                className="gap-1 border-b border-border py-3 pr-4"
              >
                <Text className="font-sans-medium text-sm text-muted">{detail.label}</Text>
                <Text className="font-sans text-base text-foreground">{detail.value}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {observation.photos.length > 0 ? (
          <View className="gap-3">
            <Text className="font-sans-semibold text-base text-foreground">Fotos</Text>
            <Photos photos={observation.photos} onOpen={setViewing} />
          </View>
        ) : null}
      </View>
    </FormDialog>
  );
}
