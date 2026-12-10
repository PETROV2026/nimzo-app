import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { DialogHeader } from '@/components/dialog-header';
import { Icon } from '@/components/icon';
import { type ServiceSection, serviceSections } from '@/service-forms/service-sections';
import { colors } from '@/theme';

function ServiceSectionsDialog({
  current,
  onClose,
}: {
  current: ServiceSection;
  onClose: () => void;
}) {
  return (
    <Modal transparent statusBarTranslucent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 items-center justify-center bg-foreground/40 p-8">
        <View
          accessibilityViewIsModal
          className="max-h-full w-full max-w-[640px] rounded-3xl bg-background p-8"
        >
          <DialogHeader
            title="Secciones de Servicios"
            description="Cada reporte pasa por estas secciones, de izquierda a derecha."
            onClose={onClose}
          />
          <ScrollView className="mt-6 shrink" contentContainerClassName="gap-3">
            {serviceSections.map((section) => {
              const here = section.value === current;
              return (
                <View
                  key={section.value}
                  className={`flex-row gap-4 rounded-2xl border p-4 ${here ? 'border-primary bg-canvas' : 'border-border'}`}
                >
                  <View className="size-12 items-center justify-center rounded-full bg-surface">
                    <Icon name={section.icon} size={26} color={colors['primary-strong']} />
                  </View>
                  <View className="flex-1 gap-1">
                    <View className="flex-row flex-wrap items-center gap-2">
                      <Text className="font-sans-semibold text-lg text-foreground">
                        {section.label}
                      </Text>
                      {here ? (
                        <Text className="font-sans-medium text-sm text-primary-strong">
                          Estás aquí
                        </Text>
                      ) : null}
                    </View>
                    <Text className="font-sans text-base text-muted">{section.description}</Text>
                  </View>
                </View>
              );
            })}
          </ScrollView>
          <View className="mt-6">
            <Button label="Entendido" onPress={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function ServiceSectionsHelp({ current }: { current: ServiceSection }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Qué significa cada sección"
        onPress={() => setOpen(true)}
        hitSlop={4}
        className="size-14 items-center justify-center rounded-full border border-border bg-background active:bg-surface"
      >
        <Icon name="information-circle-outline" size={28} color={colors.muted} />
      </Pressable>
      {open ? <ServiceSectionsDialog current={current} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
