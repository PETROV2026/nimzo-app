import { Image } from 'expo-image';
import { View } from 'react-native';
import { Icon } from '@/components/icon';
import { formIconUrl } from '@/service-forms/form-icon-url';
import type { LocalServiceForm } from '@/service-forms/service-forms-db';
import { colors } from '@/theme';

export function FormIcon({ form, size }: { form: LocalServiceForm | undefined; size: number }) {
  const iconUrl = form ? formIconUrl(form) : null;
  return (
    <View style={{ width: size, height: size }} className="items-center justify-center">
      {iconUrl ? (
        <Image
          source={iconUrl}
          style={{ width: size, height: size }}
          contentFit="contain"
          cachePolicy="disk"
          accessible={false}
        />
      ) : (
        <Icon name="document-text-outline" size={Math.round(size * 0.74)} color={colors.muted} />
      )}
    </View>
  );
}
