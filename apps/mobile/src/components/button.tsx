import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Icon, type IconName } from '@/components/icon';
import { colors } from '@/theme';

const variants = {
  primary: {
    pressed: 'bg-foreground/20',
    container: 'bg-primary-strong',
    text: 'text-on-primary',
    tint: colors['on-primary'],
  },
  secondary: {
    pressed: 'bg-foreground/10',
    container: 'border-2 border-border-strong bg-background',
    text: 'text-foreground',
    tint: colors.foreground,
  },
  outline: {
    pressed: 'bg-primary/10',
    container: 'border border-border bg-background',
    text: 'text-primary-strong',
    tint: colors['primary-strong'],
  },
  ghost: {
    pressed: 'bg-primary/10',
    container: '',
    text: 'text-primary-strong',
    tint: colors['primary-strong'],
  },
  danger: {
    pressed: 'bg-foreground/20',
    container: 'bg-danger-strong',
    text: 'text-on-danger',
    tint: colors['on-danger'],
  },
  success: {
    pressed: 'bg-foreground/20',
    container: 'bg-success',
    text: 'text-on-success',
    tint: colors['on-success'],
  },
  destructive: {
    pressed: 'bg-foreground/20',
    container: 'bg-destructive',
    text: 'text-on-destructive',
    tint: colors['on-destructive'],
  },
  'destructive-outline': {
    pressed: 'bg-destructive/10',
    container: 'border-2 border-destructive bg-background',
    text: 'text-destructive',
    tint: colors.destructive,
  },
};

type ButtonProps = {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: keyof typeof variants;
  icon?: IconName;
  iconPosition?: 'start' | 'end';
  accessibilityLabel?: string;
};

export function Button({
  label,
  onPress,
  loading,
  disabled,
  variant = 'primary',
  icon,
  iconPosition = 'start',
  accessibilityLabel,
}: ButtonProps) {
  const style = variants[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      onPress={onPress}
      disabled={disabled || loading}
      className={`min-h-16 items-center justify-center overflow-hidden rounded-lg px-6 ${disabled ? 'opacity-50' : ''} ${style.container}`}
    >
      {({ pressed }) => (
        <>
          {pressed ? (
            <View pointerEvents="none" className={`absolute inset-0 ${style.pressed}`} />
          ) : null}
          {loading ? (
            <ActivityIndicator color={style.tint} />
          ) : (
            <View
              className={`shrink items-center gap-2.5 ${iconPosition === 'end' ? 'flex-row-reverse' : 'flex-row'}`}
            >
              {icon ? <Icon name={icon} size={22} color={style.tint} /> : null}
              <Text className={`shrink text-center font-sans-semibold text-lg ${style.text}`}>
                {label}
              </Text>
            </View>
          )}
        </>
      )}
    </Pressable>
  );
}
