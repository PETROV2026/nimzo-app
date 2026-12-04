import { createContext, type ReactNode, useContext } from 'react';
import { Text, View } from 'react-native';
import type { FormField } from '@nimzo/shared';

type FieldFrameProps = {
  field: Pick<FormField, 'label' | 'help' | 'required' | 'highlight'>;
  error?: string;
  hideLabel?: boolean;
  labelAccessory?: ReactNode;
  children: ReactNode;
};

export const InlineFieldContext = createContext(false);

export function FieldFrame({ field, error, hideLabel, labelAccessory, children }: FieldFrameProps) {
  const inline = useContext(InlineFieldContext);
  const notes = (
    <>
      {field.help ? <Text className="font-sans text-sm text-muted">{field.help}</Text> : null}
      {error ? (
        <Text accessibilityLiveRegion="polite" className="font-sans text-sm text-destructive">
          {error}
        </Text>
      ) : null}
    </>
  );
  if (inline) {
    return (
      <View className="min-h-16 flex-row items-center gap-4 py-2">
        <View className="basis-2/5 flex-row items-center gap-1">
          <Text className="shrink font-sans-medium text-base text-foreground">
            {field.label}
            {field.required ? <Text className="text-danger-strong"> *</Text> : null}
          </Text>
          {labelAccessory}
        </View>
        <View className="flex-1 gap-1">
          {children}
          {notes}
        </View>
      </View>
    );
  }
  return (
    <View className={`gap-1.5 rounded-lg ${field.highlight ? 'bg-surface p-3' : ''}`}>
      {hideLabel ? null : (
        <View className="flex-row items-center gap-1">
          <Text className="shrink font-sans-medium text-base text-foreground">
            {field.label}
            {field.required ? <Text className="text-danger-strong"> *</Text> : null}
          </Text>
          {labelAccessory}
        </View>
      )}
      {children}
      {notes}
    </View>
  );
}
