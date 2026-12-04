import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Modal, View } from 'react-native';
import { hideDelay, showAfterMs } from '@/lib/loading-timing';
import { colors } from '@/theme';

type LoadingOverlayProps = { visible: boolean; message: string };

export function LoadingOverlay({ visible, message }: LoadingOverlayProps) {
  const [shownAt, setShownAt] = useState<number | null>(null);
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
      },
      hideDelay(shown.current, Date.now()),
    );
    return () => clearTimeout(timer);
  }, [visible]);

  useEffect(() => {
    if (shownAt !== null) AccessibilityInfo.announceForAccessibility(message);
  }, [shownAt, message]);

  if (shownAt === null) return null;

  return (
    <Modal transparent statusBarTranslucent animationType="fade" onRequestClose={() => undefined}>
      <View className="flex-1 items-center justify-center bg-foreground/40 p-8">
        <View
          accessible
          accessibilityViewIsModal
          accessibilityRole="progressbar"
          accessibilityLabel={message}
          accessibilityLiveRegion="polite"
          className="size-24 items-center justify-center rounded-2xl bg-background"
        >
          <ActivityIndicator size="large" color={colors['primary-strong']} />
        </View>
      </View>
    </Modal>
  );
}
