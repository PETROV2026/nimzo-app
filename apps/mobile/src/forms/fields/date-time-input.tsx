import { Icon } from '@/components/icon';
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useContext, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { colors } from '@/theme';
import { InlineFieldContext } from './field-frame';

type DateTimeInputProps = {
  label: string;
  mode: 'date' | 'time';
  value?: Date;
  displayText?: string;
  placeholder: string;
  onChange: (date: Date) => void;
};

export function DateTimeInput({
  label,
  mode,
  value,
  displayText,
  placeholder,
  onChange,
}: DateTimeInputProps) {
  const [open, setOpen] = useState(false);
  const inline = useContext(InlineFieldContext);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: displayText ?? placeholder }}
        onPress={() => setOpen(true)}
        className={`min-h-14 flex-row items-center gap-3 rounded-lg ${inline ? 'self-stretch' : 'min-w-48 self-start'} border-2 border-border-strong bg-background px-4`}
      >
        <Icon
          name={mode === 'date' ? 'calendar-outline' : 'time-outline'}
          size={24}
          color={colors.muted}
        />
        <Text className={`font-sans text-base ${displayText ? 'text-foreground' : 'text-muted'}`}>
          {displayText ?? placeholder}
        </Text>
      </Pressable>
      {open ? (
        <DateTimePicker
          value={value ?? new Date()}
          mode={mode}
          is24Hour
          presentation="dialog"
          accentColor={colors['primary-strong']}
          onValueChange={(_, date) => {
            setOpen(false);
            onChange(date);
          }}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
