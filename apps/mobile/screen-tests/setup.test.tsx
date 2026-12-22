import { render, screen, userEvent } from '@testing-library/react-native';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import 'react-native-gesture-handler';
import 'react-native-reanimated';

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <Pressable className="p-4" accessibilityRole="button" onPress={() => setCount(count + 1)}>
      <Text>Toques: {count}</Text>
    </Pressable>
  );
}

test('responds to a tap', async () => {
  await render(<Counter />);
  await userEvent.press(screen.getByRole('button'));
  expect(screen.getByText('Toques: 1')).toBeOnTheScreen();
});
