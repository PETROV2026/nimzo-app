import { Image } from 'expo-image';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useCallback, useEffect, useState } from 'react';
import { type LayoutChangeEvent, Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  cubicBezier,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Icon, type IconName } from '@/components/icon';
import { sectionFor } from '@/navigation/sections';
import { colors } from '@/theme';

const moveEasing = Easing.bezier(0.77, 0, 0.175, 1);
const pressEasing = cubicBezier(0.23, 1, 0.32, 1);

type Box = { x: number; y: number; width: number; height: number };

function sameBox(a: Box | undefined, b: Box) {
  return a?.x === b.x && a?.y === b.y && a?.width === b.width && a?.height === b.height;
}

function useBoxes() {
  const [boxes, setBoxes] = useState<Record<string, Box>>({});
  const measure = useCallback(
    (id: string) => (event: LayoutChangeEvent) => {
      const box = event.nativeEvent.layout;
      setBoxes((current) => (sameBox(current[id], box) ? current : { ...current, [id]: box }));
    },
    [],
  );
  return { boxes, measure };
}

function Indicator({ box }: { box?: Box }) {
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const width = useSharedValue(0);
  const height = useSharedValue(0);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!box) {
      opacity.set(0);
      return;
    }
    if (opacity.get() === 0 || reduced) {
      x.set(box.x);
      y.set(box.y);
      width.set(box.width);
      height.set(box.height);
      opacity.set(withTiming(1, { duration: reduced ? 0 : 150 }));
      return;
    }
    const config = { duration: 250, easing: moveEasing };
    x.set(withTiming(box.x, config));
    y.set(withTiming(box.y, config));
    width.set(withTiming(box.width, config));
    height.set(withTiming(box.height, config));
  }, [box, height, opacity, reduced, width, x, y]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    width: width.get(),
    height: height.get(),
    transform: [{ translateX: x.get() }, { translateY: y.get() }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      className="absolute left-0 top-0 rounded-[20px] bg-danger-strong"
      style={style}
    />
  );
}

const brandMark = require('@nimzo/brand/logos/icon-color.webp');

function useTallestHeight() {
  const { width, height } = useWindowDimensions();
  const windowKey = `${width}x${height}`;
  const [tallest, setTallest] = useState({ windowKey, height: 0 });
  const current = tallest.windowKey === windowKey ? tallest.height : 0;
  return {
    minHeight: current > 0 ? current : undefined,
    onLayout: (event: LayoutChangeEvent) => {
      const measured = event.nativeEvent.layout.height;
      if (measured > current) setTallest({ windowKey, height: measured });
    },
  };
}

type NavigationBarProps = BottomTabBarProps;

type ItemProps = {
  label: string;
  accessibilityLabel: string | undefined;
  testID: string | undefined;
  icon: { active: IconName; inactive: IconName };
  badge: string | number | undefined;
  focused: boolean;
  onPress: () => void;
  onLongPress: () => void;
};

export function NavigationBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: NavigationBarProps) {
  const { minHeight, onLayout } = useTallestHeight();
  const { boxes, measure } = useBoxes();
  const items = state.routes
    .map((route, index) => ({
      route,
      focused: state.index === index,
      section: sectionFor(route.name),
    }))
    .flatMap(({ route, focused, section }) => {
      if (!section) return [];
      const { options } = descriptors[route.key];
      const label = typeof options.title === 'string' ? options.title : section.title;

      function handlePress() {
        const event = emitter.emit({
          type: 'tabPress',
          target: route.key,
          canPreventDefault: true,
        });
        if (!focused && !event.defaultPrevented) navigateToTab(route.key);
      }

      function handleLongPress() {
        emitter.emit({ type: 'tabLongPress', target: route.key });
      }

      const props: ItemProps = {
        label,
        accessibilityLabel: options.tabBarAccessibilityLabel,
        testID: options.tabBarButtonTestID,
        icon: section.icon,
        badge: options.tabBarBadge,
        focused,
        onPress: handlePress,
        onLongPress: handleLongPress,
      };
      return [{ name: route.name, focused, props }];
    });

  const groupOf = (name: string) => (name === 'profile' ? 'profile' : 'main');
  const active = items.find((item) => item.focused);
  const group = active ? boxes[`group:${groupOf(active.name)}`] : undefined;
  const item = active ? boxes[`item:${active.name}`] : undefined;
  const indicator =
    group && item
      ? { x: group.x + item.x, y: group.y + item.y, width: item.width, height: item.height }
      : undefined;
  const railItem = (entry: (typeof items)[number]) => (
    <NavigationItem key={entry.name} {...entry.props} onLayout={measure(`item:${entry.name}`)} />
  );

  return (
    <View
      accessibilityRole="tablist"
      className="w-[120px] items-center bg-muted"
      onLayout={onLayout}
      style={{
        minHeight,
        paddingTop: insets.top + 16,
        paddingBottom: insets.bottom + 16,
        paddingLeft: insets.left,
      }}
    >
      <Indicator box={indicator} />
      <View className="w-full items-center justify-center">
        <Image
          source={brandMark}
          style={{ width: 42, height: 54 }}
          contentFit="contain"
          accessibilityLabel="Nimzo"
        />
      </View>
      <View
        className="w-full flex-1 items-center justify-center gap-3"
        onLayout={measure('group:main')}
      >
        {items.filter((entry) => groupOf(entry.name) === 'main').map(railItem)}
      </View>
      <View className="mb-3 h-px w-14 bg-background/20" />
      <View className="w-full items-center" onLayout={measure('group:profile')}>
        {items.filter((entry) => groupOf(entry.name) === 'profile').map(railItem)}
      </View>
    </View>
  );
}

function spoken({ accessibilityLabel, label, badge }: ItemProps) {
  const name = accessibilityLabel ?? label;
  return badge === undefined ? name : `${name}, ${badge} pendientes`;
}

function Badge({ value }: { value: string | number | undefined }) {
  if (value === undefined) return null;
  return (
    <View className="absolute -right-1 -top-1 h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1">
      <Text maxFontSizeMultiplier={1.2} className="font-sans-bold text-xs text-on-accent">
        {value}
      </Text>
    </View>
  );
}

function NavigationItem(props: ItemProps & { onLayout: (event: LayoutChangeEvent) => void }) {
  const { label, testID, icon, badge, focused, onPress, onLongPress, onLayout } = props;
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      pressRetentionOffset={16}
      onLayout={onLayout}
      testID={testID}
      accessibilityRole="tab"
      accessibilityLabel={spoken(props)}
      accessibilityState={{ selected: focused }}
    >
      <Animated.View
        style={{
          transform: [{ scale: pressed ? 0.97 : 1 }],
          transitionProperty: 'transform',
          transitionDuration: '120ms',
          transitionTimingFunction: pressEasing,
        }}
        className={`min-h-[84px] w-24 items-center justify-center gap-1.5 rounded-[20px] px-1 ${pressed && !focused ? 'bg-background/10' : ''}`}
      >
        <View>
          <Icon
            name={focused ? icon.active : icon.inactive}
            size={28}
            color={focused ? colors['on-danger'] : `${colors.background}B3`}
          />
          <Badge value={badge} />
        </View>
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
          className={`text-base ${focused ? 'font-sans-bold text-on-danger' : 'font-sans-medium text-background/70'}`}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}
