import { useContext, useState } from 'react';
import { Text } from 'react-native';
import type { FormField } from '@nimzo/shared';
import { TextField } from '@/components/text-field';
import { cleanNumber, numberError, toNumber } from '@/forms/to-number';
import type { FieldProps, TextValue } from '@/forms/types';
import { commentsSectionId } from '@/forms/section-pages';
import { FieldFrame, InlineFieldContext } from './field-frame';

type TextFormFieldProps = FieldProps<Extract<FormField, { type: 'text' }>, TextValue>;

export function TextFormField({ field, value, onChange, error, bare }: TextFormFieldProps) {
  const [text, setText] = useState(value?.toString() ?? '');
  const inline = useContext(InlineFieldContext);
  const numeric = field.inputMode === 'numeric' || field.inputMode === 'decimal';
  const label = field.required ? `${field.label} *` : field.label;
  const decimal = field.inputMode === 'decimal';
  const external = value?.toString() ?? '';
  if (numeric ? toNumber(text, decimal) !== toNumber(external, decimal) : text !== external) {
    setText(external);
  }
  const shownError = error ?? (numeric ? numberError(text, decimal) : undefined);
  const comments = field.id === commentsSectionId;

  return (
    <FieldFrame
      field={bare ? { ...field, help: undefined } : field}
      hideLabel={bare || (!inline && Boolean(shownError))}
    >
      <TextField
        dense
        label={shownError && !bare && !inline ? label : undefined}
        error={shownError}
        accessibilityLabel={field.label}
        inputMode={field.inputMode}
        multiline={field.multiline}
        numberOfLines={comments ? 8 : field.multiline ? 4 : undefined}
        textAlignVertical={field.multiline ? 'top' : 'center'}
        placeholder={comments ? 'Escribe aquí los comentarios del servicio' : undefined}
        style={comments ? { minHeight: 200, paddingVertical: 14 } : undefined}
        value={text}
        onChangeText={(next) => {
          const clean = numeric ? cleanNumber(next) : next;
          setText(clean);
          onChange(numeric ? toNumber(clean, decimal) : clean);
        }}
        rightAccessory={
          field.unit ? (
            <Text className="px-3 font-sans text-base text-muted">{field.unit}</Text>
          ) : null
        }
      />
    </FieldFrame>
  );
}
