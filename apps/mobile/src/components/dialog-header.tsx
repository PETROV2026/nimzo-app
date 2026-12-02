import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from '@/components/icon';
import { colors } from '@/theme';

type DialogHeaderProps = {
  title: string;
  overline?: string;
  badge?: ReactNode;
  description?: string;
  onClose: () => void;
  disabled?: boolean;
};

export function DialogHeader({
  title,
  overline,
  badge,
  description,
  onClose,
  disabled,
}: DialogHeaderProps) {
  return (
    <View className="gap-6">
      <View className="flex-row items-center justify-between gap-4">
        <View className="flex-1 gap-2">
          {overline ? (
            <Text className="font-sans-medium text-sm text-muted">{overline}</Text>
          ) : null}
          <View className="flex-row items-center gap-3">
            {badge}
            <Text
              accessibilityRole="header"
              className="flex-1 font-sans-bold text-2xl text-foreground"
            >
              {title}
            </Text>
          </View>
        </View>
        <Pressable
          onPress={onClose}
          disabled={disabled}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          className={`min-h-14 flex-row items-center gap-2 rounded-lg px-3 active:bg-border ${disabled ? 'opacity-50' : ''}`}
        >
          <Icon name="close" size={24} color={colors.muted} />
          <Text className="font-sans-medium text-base text-muted">Cerrar</Text>
        </Pressable>
      </View>
      {description ? <Text className="font-sans text-base text-muted">{description}</Text> : null}
    </View>
  );
}
