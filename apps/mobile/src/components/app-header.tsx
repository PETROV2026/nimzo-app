import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConnectionStatus } from '@/components/connection-status';
import { type Anchor, SectionTitleButton } from '@/components/section-menu';

const dateFormat = new Intl.DateTimeFormat('es-MX', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

function today() {
  const text = dateFormat.format(new Date());
  return text.charAt(0).toUpperCase() + text.slice(1);
}

type Switcher = {
  open: boolean;
  onPress: () => void;
  onAnchor: (anchor: Anchor) => void;
};

type AppHeaderProps = {
  title: string;
  variant: 'rail' | 'dock';
  actions?: ReactNode;
  search?: ReactNode;
  switcher?: Switcher;
};

export function AppHeader({ title, variant, actions, search, switcher }: AppHeaderProps) {
  const compact = variant === 'rail';
  const insets = useSafeAreaInsets();
  return (
    <View className="bg-muted" style={{ paddingTop: insets.top }}>
      <View
        className={`flex-row items-center gap-4 ${compact ? 'min-h-16 py-1 pl-6' : 'min-h-24 py-3 pl-8'}`}
        style={{ paddingRight: insets.right + 24 }}
      >
        {search ? (
          <View className="flex-1">{search}</View>
        ) : (
          <View className={compact ? 'flex-1 flex-row items-baseline gap-4' : 'flex-1 gap-0.5'}>
            {switcher ? (
              <SectionTitleButton
                title={title}
                open={switcher.open}
                onPress={switcher.onPress}
                onAnchor={switcher.onAnchor}
              />
            ) : (
              <Text
                accessibilityRole="header"
                numberOfLines={1}
                className={`font-sans-bold text-background ${compact ? 'text-2xl' : 'text-3xl'}`}
              >
                {title}
              </Text>
            )}
            <Text numberOfLines={1} className="font-sans text-base text-background/70">
              {today()}
            </Text>
          </View>
        )}
        {search ? null : <ConnectionStatus />}
        {actions}
      </View>
    </View>
  );
}
