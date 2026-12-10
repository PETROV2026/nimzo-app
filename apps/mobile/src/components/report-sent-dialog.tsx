import { formatFolio } from '@nimzo/shared';
import { useEffect, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Modal, Pressable, Text, View } from 'react-native';
import Animated, { Easing, Keyframe, ReduceMotion } from 'react-native-reanimated';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import {
  currentReportSent,
  dismissReportSent,
  reportSentAnnouncement,
  subscribeReportSent,
} from '@/reports/report-sent';
import { colors } from '@/theme';

const easeOut = Easing.bezier(0.23, 1, 0.32, 1);

const cardIn = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 12 }, { scale: 0.96 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }], easing: easeOut },
})
  .duration(280)
  .reduceMotion(ReduceMotion.System);

const badgeIn = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.6 }] },
  60: { opacity: 1, transform: [{ scale: 1.06 }], easing: easeOut },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: Easing.inOut(Easing.quad) },
})
  .duration(420)
  .delay(120)
  .reduceMotion(ReduceMotion.System);

const checkIn = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.5 }, { rotate: '-20deg' }] },
  100: { opacity: 1, transform: [{ scale: 1 }, { rotate: '0deg' }], easing: easeOut },
})
  .duration(260)
  .delay(320)
  .reduceMotion(ReduceMotion.System);

const ringOut = new Keyframe({
  0: { opacity: 0.5, transform: [{ scale: 1 }] },
  100: { opacity: 0, transform: [{ scale: 1.6 }], easing: easeOut },
})
  .duration(700)
  .delay(380)
  .reduceMotion(ReduceMotion.System);

const textIn = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: 6 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing: easeOut },
})
  .duration(240)
  .delay(260)
  .reduceMotion(ReduceMotion.System);

export function ReportSentDialog() {
  const sent = useSyncExternalStore(subscribeReportSent, currentReportSent);

  useEffect(() => {
    if (sent) AccessibilityInfo.announceForAccessibility(reportSentAnnouncement(sent.folio));
  }, [sent]);

  if (!sent) return null;

  return (
    <Modal
      key={sent.id}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={dismissReportSent}
    >
      <View className="flex-1 items-center justify-center p-8">
        <Pressable
          accessible={false}
          onPress={dismissReportSent}
          className="absolute inset-0 bg-foreground/50"
        />
        <Animated.View
          entering={cardIn}
          accessibilityViewIsModal
          className="w-full max-w-[480px] items-center rounded-3xl bg-background px-8 pb-8 pt-10"
          style={{ elevation: 12 }}
        >
          <View className="size-28 items-center justify-center">
            <Animated.View
              entering={ringOut}
              pointerEvents="none"
              className="absolute size-24 rounded-full border-4 border-success"
              style={{ opacity: 0 }}
            />
            <Animated.View
              entering={badgeIn}
              className="size-24 items-center justify-center rounded-full bg-success"
            >
              <Animated.View entering={checkIn}>
                <Icon name="checkmark" size={56} color={colors['on-success']} />
              </Animated.View>
            </Animated.View>
          </View>
          <Animated.View entering={textIn} className="mt-6 w-full items-center gap-3">
            <Text accessibilityRole="header" className="font-sans-bold text-3xl text-foreground">
              Reporte enviado
            </Text>
            <View className="rounded-full bg-canvas px-4 py-1.5">
              <Text className="font-sans-semibold text-lg text-foreground">
                Folio {formatFolio(sent.folio)}
              </Text>
            </View>
            <Text className="text-center font-sans text-base text-muted">
              Puedes compartir el PDF y ver el estado del correo en Historial.
            </Text>
          </Animated.View>
          <View className="mt-8 w-full">
            <Button label="Listo" onPress={dismissReportSent} />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}
