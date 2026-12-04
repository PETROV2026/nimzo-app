import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Modal, Text, View } from 'react-native';
import { hideDelay, showAfterMs, slowAfterMs } from '@/lib/loading-timing';
import { colors } from '@/theme';

type LoadingOverlayProps = { visible: boolean; message: string };

export function LoadingOverlay({ visible, message }: LoadingOverlayProps) {
  const [shownAt, setShownAt] = useState<number | null>(null);
  const [slow, setSlow] = useState(false);
  const shown = useRef<number | null>(null);

  useEffect(() => {
    if (visible) {
      const timer = setTimeout(() => {
        const now = Date.now();
        shown.current = now;
        setShownAt(now);
      }, showAfterMs);
      return () => clearTimeout(timer);
    }
    if (shown.current === null) return;
    const timer = setTimeout(
      () => {
        shown.current = null;
        setShownAt(null);
        setSlow(false);
      },
      hideDelay(shown.current, Date.now()),
    );
    return () => clearTimeout(timer);
  }, [visible]);

  useEffect(() => {
    if (shownAt === null) return;
    AccessibilityInfo.announceForAccessibility(message);
    const timer = setTimeout(() => setSlow(true), slowAfterMs - showAfterMs);
    return () => clearTimeout(timer);
  }, [shownAt, message]);

  if (shownAt === null) return null;

  return (
    <Modal transparent statusBarTranslucent animationType="fade" onRequestClose={() => undefined}>
      <View className="flex-1 items-center justify-center bg-foreground/40 p-8">
        <View
          accessible
          accessibilityViewIsModal
          accessibilityRole="progressbar"
          accessibilityLabel={slow ? `${message} Está tardando más de lo normal.` : message}
          accessibilityLiveRegion="polite"
          className="w-full max-w-[420px] flex-row items-center gap-5 rounded-2xl bg-background px-6 py-5"
        >
          <ActivityIndicator size="large" color={colors['primary-strong']} />
          <View className="flex-1 gap-1">
            <Text className="font-sans-semibold text-lg text-foreground">{message}</Text>
            {slow ? (
              <Text className="font-sans text-base text-muted">
                Está tardando más de lo normal. Revisa tu conexión.
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}
