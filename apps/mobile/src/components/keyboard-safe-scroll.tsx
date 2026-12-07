import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Keyboard, ScrollView, type ScrollViewInstance, View } from 'react-native';
import { centeredTop, revealOffset } from '@/lib/keyboard-scroll';

const edge = 48;
const margin = 16;

type KeyboardSafeScrollProps = { children: ReactNode; className?: string };

export function KeyboardSafeScroll({ children, className }: KeyboardSafeScrollProps) {
  const scroll = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  const [viewport, setViewport] = useState(0);
  const [content, setContent] = useState(0);
  const [keyboard, setKeyboard] = useState(0);
  const measured = viewport > 0 && content > 0;
  const top = centeredTop(viewport, content, edge);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) =>
      setKeyboard(event.endCoordinates.height),
    );
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (keyboard === 0 || !measured) return;
    const offset = revealOffset({
      contentBottom: top + content,
      viewport,
      keyboard,
      scrollY: scrollY.current,
      margin,
    });
    if (offset !== null) scroll.current?.scrollTo({ y: offset, animated: true });
  }, [keyboard, measured, top, content, viewport]);

  return (
    <ScrollView
      ref={scroll}
      className="flex-1"
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={16}
      onScroll={(event) => {
        scrollY.current = event.nativeEvent.contentOffset.y;
      }}
      onLayout={(event) => setViewport(event.nativeEvent.layout.height)}
      contentContainerStyle={{ paddingTop: top, paddingBottom: edge + keyboard }}
    >
      <View
        onLayout={(event) => setContent(event.nativeEvent.layout.height)}
        style={{ opacity: measured ? 1 : 0 }}
        className={className}
      >
        {children}
      </View>
    </ScrollView>
  );
}
