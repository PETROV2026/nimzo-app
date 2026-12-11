import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

export function useSinglePress() {
  const pressed = useRef(false);

  useFocusEffect(
    useCallback(() => {
      pressed.current = false;
    }, []),
  );

  return useCallback((action: () => void) => {
    if (pressed.current) return;
    pressed.current = true;
    action();
  }, []);
}
