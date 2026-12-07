import { formTitle } from '@nimzo/shared';
import { Pressable, View } from 'react-native';
import { HighlightedText } from '@/components/highlighted-text';
import { FormIcon } from '@/components/service-forms/form-icon';
import type { LocalServiceForm } from '@/service-forms/service-forms-db';

type ServiceFormCardProps = {
  form: LocalServiceForm;
  search?: string;
  onPress?: () => void;
};

export function ServiceFormCard({ form, search, onPress }: ServiceFormCardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={formTitle(form)}
      onPress={onPress}
      className="flex-1 items-center gap-2 rounded-2xl border border-border bg-background px-3 pb-4 pt-4 active:border-primary active:bg-canvas"
    >
      <View className="size-32 items-center justify-center">
        <FormIcon form={form} size={124} />
      </View>
      <View className="items-center gap-1">
        <HighlightedText
          text={form.name}
          term={search}
          numberOfLines={2}
          className="text-center font-sans-bold text-lg leading-6 text-foreground"
        />
        {form.subtitle ? (
          <HighlightedText
            text={form.subtitle}
            term={search}
            numberOfLines={1}
            className="text-center font-sans-semibold text-base text-primary-strong"
          />
        ) : null}
      </View>
    </Pressable>
  );
}
