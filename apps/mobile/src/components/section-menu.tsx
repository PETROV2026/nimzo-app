import { Fragment, useEffect, useRef } from 'react';
import {
  BackHandler,
  Pressable,
  Text,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import Animated, { cubicBezier, Easing, FadeIn, FadeOut, Keyframe } from 'react-native-reanimated';
import { Icon } from '@/components/icon';
import { sections, type SectionName } from '@/navigation/sections';
import { colors } from '@/theme';

export type Anchor = { x: number; y: number; width: number; height: number };

const easeOut = Easing.bezier(0.23, 1, 0.32, 1);
const pressEasing = cubicBezier(0.23, 1, 0.32, 1);
const menuWidth = 400;
const gutter = 24;

const cardIn = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: -8 }, { scale: 0.96 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }], easing: easeOut },
}).duration(220);

const cardOut = new Keyframe({
  0: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
  100: { opacity: 0, transform: [{ translateY: -6 }, { scale: 0.98 }], easing: easeOut },
}).duration(140);

const hintIn = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: -6 }] },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing: easeOut },
})
  .duration(240)
  .delay(600);

const floating = {
  shadowColor: colors.foreground,
  shadowOpacity: 0.2,
  shadowRadius: 24,
  shadowOffset: { width: 0, height: 12 },
  elevation: 12,
};

type SectionTitleButtonProps = {
  title: string;
  open: boolean;
  onPress: () => void;
  onAnchor: (anchor: Anchor) => void;
};

export function SectionTitleButton({ title, open, onPress, onAnchor }: SectionTitleButtonProps) {
  const ref = useRef<ViewInstance>(null);

  function measure() {
    ref.current?.measureInWindow((x, y, width, height) => onAnchor({ x, y, width, height }));
  }

  return (
    <Pressable
      ref={ref}
      onLayout={measure}
      onPress={() => {
        measure();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`Sección actual: ${title}`}
      accessibilityHint="Abre el menú para cambiar de sección"
      accessibilityState={{ expanded: open }}
      className="-ml-4 self-start"
    >
      {({ pressed }) => (
        <View
          className={`min-h-14 flex-row items-center gap-3 rounded-2xl pl-4 pr-2 ${pressed || open ? 'bg-background/20' : 'bg-background/10'}`}
        >
          <Text numberOfLines={1} className="font-sans-bold text-3xl text-background">
            {title}
          </Text>
          <Animated.View
            className="h-10 w-10 items-center justify-center rounded-full bg-background/15"
            style={{
              transform: [{ rotate: open ? '180deg' : '0deg' }],
              transitionProperty: 'transform',
              transitionDuration: '200ms',
              transitionTimingFunction: pressEasing,
            }}
          >
            <Icon name="chevron-down" size={24} color={colors.background} />
          </Animated.View>
        </View>
      )}
    </Pressable>
  );
}

type SectionMenuProps = {
  anchor: Anchor;
  current: string;
  onSelect: (name: SectionName) => void;
  onClose: () => void;
};

export function SectionMenu({ anchor, current, onSelect, onClose }: SectionMenuProps) {
  const { width } = useWindowDimensions();
  const left = Math.max(gutter, Math.min(anchor.x, width - menuWidth - gutter));

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  return (
    <>
      <Animated.View
        entering={FadeIn.duration(150)}
        exiting={FadeOut.duration(120)}
        className="absolute inset-0 bg-foreground/30"
      >
        <Pressable
          className="flex-1"
          accessibilityRole="button"
          accessibilityLabel="Cerrar el menú de secciones"
          onPress={onClose}
        />
      </Animated.View>
      <Animated.View
        entering={cardIn}
        exiting={cardOut}
        accessibilityRole="menu"
        className="absolute rounded-[28px] border border-background/10 bg-muted p-2"
        style={[
          {
            top: anchor.y + anchor.height + 12,
            left,
            width: menuWidth,
            transformOrigin: 'top left',
          },
          floating,
        ]}
      >
        {sections.map((section) => {
          const selected = section.name === current;
          return (
            <Fragment key={section.name}>
              {section.name === 'profile' ? (
                <View className="mx-4 my-1 h-px bg-background/15" />
              ) : null}
              <Pressable
                accessibilityRole="menuitem"
                accessibilityLabel={section.title}
                accessibilityHint={section.description}
                accessibilityState={{ selected }}
                onPress={() => onSelect(section.name)}
                className={`min-h-[72px] flex-row items-center gap-4 rounded-[20px] px-4 ${selected ? 'bg-danger-strong' : 'active:bg-background/10'}`}
              >
                <View
                  className={`h-11 w-11 items-center justify-center rounded-full ${selected ? 'bg-background/20' : 'bg-background/10'}`}
                >
                  <Icon
                    name={selected ? section.icon.active : section.icon.inactive}
                    size={24}
                    color={selected ? colors['on-danger'] : `${colors.background}CC`}
                  />
                </View>
                <View className="flex-1 gap-0.5">
                  <Text
                    className={`font-sans-semibold text-lg ${selected ? 'text-on-danger' : 'text-background'}`}
                  >
                    {section.title}
                  </Text>
                  <Text
                    numberOfLines={1}
                    className={`font-sans text-sm ${selected ? 'text-on-danger' : 'text-background/70'}`}
                  >
                    {section.description}
                  </Text>
                </View>
                {selected ? <Icon name="checkmark" size={24} color={colors['on-danger']} /> : null}
              </Pressable>
            </Fragment>
          );
        })}
      </Animated.View>
    </>
  );
}

export function SectionHint({ anchor, onDismiss }: { anchor: Anchor; onDismiss: () => void }) {
  return (
    <Animated.View
      entering={hintIn}
      exiting={FadeOut.duration(150)}
      pointerEvents="box-none"
      className="absolute"
      style={[{ top: anchor.y + anchor.height + 14, left: anchor.x }, floating]}
    >
      <View
        className="ml-8 h-4 w-4 rotate-45 rounded-sm bg-foreground"
        style={{ marginBottom: -8 }}
      />
      <Pressable
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel="Toca el título para cambiar de sección. Ocultar sugerencia"
        className="min-h-14 flex-row items-center gap-3 rounded-2xl bg-foreground py-3 pl-4 pr-3"
      >
        <Icon name="swap-vertical" size={22} color={colors.accent} />
        <Text className="font-sans-medium text-base text-background">
          Toca el título para cambiar de sección
        </Text>
        <Icon name="close" size={20} color={colors.background} />
      </Pressable>
    </Animated.View>
  );
}
