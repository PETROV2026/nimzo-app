import { Modal, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { useReducedMotion } from 'react-native-reanimated';
import { Icon } from '@/components/icon';
import { colors } from '@/theme';

type PhotoViewerProps = {
  uri: string;
  label: string;
  onClose: () => void;
};

export function PhotoViewer({ uri, label, onClose }: PhotoViewerProps) {
  const reduced = useReducedMotion();
  return (
    <Modal transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onClose}>
      <View className="flex-1 bg-foreground">
        <Image
          source={uri}
          contentFit="contain"
          style={{ flex: 1 }}
          accessibilityLabel={label}
          transition={reduced ? 0 : 150}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar foto"
          onPress={onClose}
          hitSlop={8}
          className="absolute right-6 top-6 size-16 items-center justify-center rounded-full bg-foreground/60 active:bg-muted"
        >
          <Icon name="close" size={32} color={colors.background} />
        </Pressable>
      </View>
    </Modal>
  );
}
