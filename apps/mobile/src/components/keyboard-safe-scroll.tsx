import { type ReactNode, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  View,
  type ViewInstance,
} from 'react-native';
import { centeredTop } from '@/lib/keyboard-scroll';
import { useKeyboardReveal } from '@/lib/use-keyboard-reveal';

type KeyboardSafeScrollProps = {
  children: ReactNode;
  className?: string;
  edge?: number;
  onBackdropPress?: () => void;
};

export function KeyboardSafeScroll({
  children,
  className,
  edge = 48,
  onBackdropPress,
}: KeyboardSafeScrollProps) {
  const scroll = useRef<ScrollViewInstance>(null);
  const contentRef = useRef<ViewInstance>(null);
  const [viewport, setViewport] = useState(0);
  const [content, setContent] = useState(0);
  const measured = viewport > 0 && content > 0;
  const top = centeredTop(viewport, content, edge);
  const { keyboard, scrollProps } = useKeyboardReveal(scroll, contentRef, {
    contentTop: top,
    contentHeight: content,
  });

  return (
    <ScrollView
      ref={scroll}
      className="flex-1"
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={scrollProps.scrollEventThrottle}
      onScroll={scrollProps.onScroll}
      onLayout={(event) => {
        scrollProps.onLayout(event);
        setViewport(event.nativeEvent.layout.height);
      }}
      contentContainerStyle={{
        paddingTop: top,
        paddingBottom: edge + keyboard,
        minHeight: viewport + keyboard,
      }}
    >
      {onBackdropPress ? (
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={onBackdropPress}
          className="absolute inset-0"
        />
      ) : null}
      <View
        ref={contentRef}
        collapsable={false}
        onLayout={(event) => setContent(event.nativeEvent.layout.height)}
        style={{ opacity: measured ? 1 : 0 }}
        className={className}
      >
        {children}
      </View>
    </ScrollView>
  );
}
