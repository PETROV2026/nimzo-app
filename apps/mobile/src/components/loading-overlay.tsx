import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Modal, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { hideDelay, showAfterMs, slowAfterMs } from '@/lib/loading-timing';

const size = 96;
const center = size / 2;
const ticks = [-90, -60, -30, 0, 30, 60, 90];

function Gauge() {
  const reduceMotion = useReducedMotion();
  const sweep = useSharedValue(0.5);

  useEffect(() => {
    if (reduceMotion) return;
    sweep.value = 0;
    sweep.value = withRepeat(
      withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.cubic) }),
      -1,
      true,
    );
    return () => cancelAnimation(sweep);
  }, [reduceMotion, sweep]);

  const needle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${interpolate(sweep.value, [0, 1], [-62, 62])}deg` }],
  }));

  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: center + 8 }}
      className="overflow-hidden"
    >
      <View
        style={{ width: size, height: size }}
        className="absolute rounded-full border-[7px] border-border"
      />
      {ticks.map((angle) => (
        <View
          key={angle}
          style={{
            position: 'absolute',
            left: center - 1,
            top: 12,
            width: 2,
            height: angle === 0 ? 10 : 7,
            transform: [{ rotate: `${angle}deg` }],
            transformOrigin: [1, center - 12, 0],
          }}
          className="rounded-full bg-border-strong"
        />
      ))}
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: center - 2,
            top: center - 34,
            width: 4,
            height: 34,
            transformOrigin: ['50%', '100%', 0],
          },
          needle,
        ]}
        className="rounded-full bg-primary-strong"
      />
      <View
        style={{ position: 'absolute', left: center - 7, top: center - 7, width: 14, height: 14 }}
        className="rounded-full bg-foreground"
      />
    </View>
  );
}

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
          className="w-full max-w-[400px] items-center gap-5 rounded-3xl bg-background px-8 pb-8 pt-9"
        >
          <Gauge />
          <View className="items-center gap-2">
            <Text className="text-center font-sans-semibold text-xl text-foreground">
              {message}
            </Text>
            {slow ? (
              <Text className="text-center font-sans text-base text-muted">
                Está tardando más de lo normal. Revisa tu conexión.
              </Text>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}
