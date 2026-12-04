import { Icon } from '@/components/icon';
import { Pressable, Text } from 'react-native';
import type { FormField } from '@nimzo/shared';
import type { CheckboxValue, FieldProps } from '@/forms/types';
import { colors } from '@/theme';
import { FieldFrame } from './field-frame';

type CheckboxFieldProps = FieldProps<Extract<FormField, { type: 'checkbox' }>, CheckboxValue>;

export function CheckboxField({ field, value, onChange, error }: CheckboxFieldProps) {
  const checked = value === true;

  return (
    <FieldFrame field={field} error={error} hideLabel>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        onPress={() => onChange(!checked)}
        className={`min-h-14 flex-row items-center gap-3 self-start rounded-lg border-2 py-2 pl-3 pr-5 ${checked ? 'border-primary-strong bg-primary/10' : 'border-border bg-background active:bg-surface'}`}
      >
        <Icon
          name={checked ? 'checkbox' : 'square-outline'}
          size={28}
          color={checked ? colors['primary-strong'] : colors['border-strong']}
        />
        <Text className="font-sans-medium text-base text-foreground">
          {field.label}
          {field.required ? <Text className="text-danger-strong"> *</Text> : null}
        </Text>
      </Pressable>
    </FieldFrame>
  );
}
