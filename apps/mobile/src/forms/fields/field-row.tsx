import type { ReactNode } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import type { FormField } from '@nimzo/shared';

export type RowTone = 'positive' | 'negative' | 'neutral' | 'empty';

const accents: Record<RowTone, string> = {
  positive: 'bg-primary',
  negative: 'bg-danger',
  neutral: 'bg-border-strong',
  empty: 'bg-border',
};

type FieldRowProps = {
  field: Pick<FormField, 'label' | 'help' | 'required' | 'highlight'>;
  number?: string;
  tone: RowTone;
  error?: string;
  control: ReactNode;
  children?: ReactNode;
};

const inlineMinWidth = 700;

export function FieldRow({ field, number, tone, error, control, children }: FieldRowProps) {
  const { width } = useWindowDimensions();
  const indent = number ? 'pl-[44px]' : '';
  const label = (
    <View className="flex-row gap-3">
      {number ? (
        <Text className="min-w-8 font-sans-semibold text-base text-muted">{number}</Text>
      ) : null}
      <Text
        className={`flex-1 font-sans-medium text-base ${field.highlight ? 'text-danger-strong' : 'text-foreground'}`}
      >
        {field.label}
        {field.required ? <Text className="text-danger-strong"> *</Text> : null}
      </Text>
    </View>
  );
  const help = field.help ? (
    <Text className={`font-sans text-sm text-muted ${indent}`}>{field.help}</Text>
  ) : null;
  const message = error ? (
    <Text
      accessibilityLiveRegion="polite"
      className={`font-sans-medium text-sm text-destructive ${indent}`}
    >
      {error}
    </Text>
  ) : null;

  if (width >= inlineMinWidth) {
    return (
      <View className={`gap-1.5 py-2.5 pl-6 pr-4 ${error ? 'bg-danger/5' : ''}`}>
        <View className={`absolute bottom-2.5 left-2 top-2.5 w-1 rounded-full ${accents[tone]}`} />
        <View className="flex-row items-center gap-4">
          <View className="min-w-0 flex-1 gap-1">
            {label}
            {help}
          </View>
          <View className="flex-row flex-wrap items-end justify-end gap-3">
            {children}
            <View>{control}</View>
          </View>
        </View>
        {message}
      </View>
    );
  }

  return (
    <View className={`gap-2 py-3 pl-6 pr-4 ${error ? 'bg-danger/5' : ''}`}>
      <View className={`absolute bottom-3 left-2 top-3 w-1 rounded-full ${accents[tone]}`} />
      {label}
      {help}
      <View className={`flex-row flex-wrap items-end gap-3 ${indent}`}>
        <View>{control}</View>
        {children}
      </View>
      {message}
    </View>
  );
}
