import { type RefObject, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  TextInput,
  type ViewInstance,
} from 'react-native';
import { revealOffset, revealTarget } from '@/lib/keyboard-scroll';

const margin = 16;

type RevealLayout = { contentTop?: number; contentHeight?: number };

export function useKeyboardReveal(
  scrollRef: RefObject<ScrollViewInstance | null>,
  contentRef: RefObject<ViewInstance | null>,
  { contentTop = 0, contentHeight = 0 }: RevealLayout = {},
) {
  const [keyboard, setKeyboard] = useState(0);
  const scrollY = useRef(0);
  const viewport = useRef(0);
  const layout = useRef({ contentTop, contentHeight });

  useEffect(() => {
    layout.current = { contentTop, contentHeight };
  }, [contentTop, contentHeight]);

  useEffect(() => {
    function scrollToShow(fieldBottom: number | null, height: number) {
      const target = revealTarget({
        ...layout.current,
        fieldBottom,
        viewport: viewport.current,
        keyboard: height,
        margin,
      });
      if (target === null) return;
      const offset = revealOffset({
        contentBottom: target,
        viewport: viewport.current,
        keyboard: height,
        scrollY: scrollY.current,
        margin,
      });
      if (offset !== null) {
        requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: offset, animated: true }));
      }
    }

    const show = Keyboard.addListener('keyboardDidShow', (event) => {
      const height = event.endCoordinates.height;
      setKeyboard(height);
      const focused = TextInput.State.currentlyFocusedInput();
      const content = contentRef.current;
      if (!focused || !content) return scrollToShow(null, height);
      focused.measureLayout(
        content,
        (_x, y, _width, fieldHeight) =>
          scrollToShow(layout.current.contentTop + y + fieldHeight, height),
        () => scrollToShow(null, height),
      );
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [scrollRef, contentRef]);

  return {
    keyboard,
    scrollProps: {
      scrollEventThrottle: 16,
      onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        scrollY.current = event.nativeEvent.contentOffset.y;
      },
      onLayout: (event: LayoutChangeEvent) => {
        viewport.current = event.nativeEvent.layout.height;
      },
    },
  };
}
