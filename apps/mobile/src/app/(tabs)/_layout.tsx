import { Tabs } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSession } from '@/auth/session-provider';
import { useClientsSync } from '@/clients/clients-sync';
import { AppHeader } from '@/components/app-header';
import { HeaderIconButton } from '@/components/header-icon-button';
import { NavigationBar } from '@/components/navigation-bar';
import { type Anchor, SectionHint, SectionMenu } from '@/components/section-menu';
import { AnnouncementToast } from '@/components/announcement-toast';
import { ReportSentDialog } from '@/components/report-sent-dialog';
import { SyncToast } from '@/components/sync-toast';
import { useToast } from '@/components/toast';
import { FeedbackDialog } from '@/feedback/feedback-dialog';
import { useFeedbackSync } from '@/feedback/feedback-sync';
import { useReportEmailSync } from '@/reports/report-email-sync';
import { closeFeedback, openFeedback, useFeedbackScreen } from '@/feedback/open-feedback';
import { useOnline } from '@/lib/use-online';
import { markSectionHintSeen, readSectionHintSeen } from '@/navigation/section-hint';
import { type SectionName, sections } from '@/navigation/sections';
import { useOpenNoteFromNotification } from '@/notes/reminders';
import { colors } from '@/theme';
import { useServiceFormsSync } from '@/service-forms/service-forms-sync';

const railMinWidth = 900;

type OpenMenu = { current: string; navigate: (name: SectionName) => void };

function sameAnchor(a: Anchor | null, b: Anchor) {
  return a?.x === b.x && a?.y === b.y && a?.width === b.width && a?.height === b.height;
}

export default function TabsLayout() {
  const { width, height } = useWindowDimensions();
  const variant = width > height && width >= railMinWidth ? 'rail' : 'dock';
  const dock = variant === 'dock';
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const [hintSeen, setHintSeen] = useState(readSectionHintSeen);
  const updateAnchor = useCallback(
    (next: Anchor) => setAnchor((current) => (sameAnchor(current, next) ? current : next)),
    [],
  );
  const closeMenu = useCallback(() => setMenu(null), []);
  const dismissHint = useCallback(() => {
    markSectionHintSeen();
    setHintSeen(true);
  }, []);
  const openMenu = dock ? menu : null;

  const session = useSession();
  const technicianId = session.status === 'signed-in' ? session.session.user.id : '';
  useClientsSync(technicianId);
  useServiceFormsSync(technicianId);
  useOpenNoteFromNotification();
  useFeedbackSync(technicianId);
  useReportEmailSync(technicianId);
  const feedbackScreen = useFeedbackScreen();
  const online = useOnline();
  const { toast, showToast } = useToast();
  return (
    <>
      <StatusBar style="light" />
      <Tabs
        tabBar={(props) => (dock ? null : <NavigationBar {...props} />)}
        screenLayout={({ children }) => (
          <View className="flex-1 overflow-hidden rounded-t-[28px] bg-canvas">{children}</View>
        )}
        screenOptions={{
          tabBarPosition: dock ? 'bottom' : 'left',
          header: ({ options, route, navigation }) => {
            const title = typeof options.title === 'string' ? options.title : route.name;
            const search =
              typeof options.headerTitle === 'function'
                ? options.headerTitle({ children: title })
                : undefined;
            return (
              <AppHeader
                title={title}
                variant={variant}
                actions={
                  <>
                    {options.headerRight?.({ canGoBack: false })}
                    {search ? null : (
                      <HeaderIconButton
                        icon="chatbubble-ellipses-outline"
                        label="Enviar comentarios"
                        onPress={() => openFeedback(route.name)}
                      />
                    )}
                  </>
                }
                search={search}
                switcher={
                  dock && !search
                    ? {
                        open: openMenu !== null,
                        onAnchor: updateAnchor,
                        onPress: () => {
                          dismissHint();
                          setMenu({
                            current: route.name,
                            navigate: (name) => navigation.navigate(name),
                          });
                        },
                      }
                    : undefined
                }
              />
            );
          },
          sceneStyle: { backgroundColor: colors.muted },
        }}
      >
        {sections.map((section) => (
          <Tabs.Screen key={section.name} name={section.name} options={{ title: section.title }} />
        ))}
        <Tabs.Screen name="index" options={{ href: null }} />
      </Tabs>
      <SyncToast />
      <AnnouncementToast />
      <ReportSentDialog />
      {feedbackScreen && technicianId ? (
        <FeedbackDialog
          technicianId={technicianId}
          screen={feedbackScreen}
          onSent={() => {
            closeFeedback();
            showToast(
              'Gracias por tu comentario',
              online ? 'Lo recibirá el equipo de Nimzo.' : 'Se enviará cuando haya conexión.',
            );
          }}
          onClose={closeFeedback}
        />
      ) : null}
      {toast}
      {openMenu && anchor ? (
        <SectionMenu
          anchor={anchor}
          current={openMenu.current}
          onClose={closeMenu}
          onSelect={(name) => {
            setMenu(null);
            if (name !== openMenu.current) openMenu.navigate(name);
          }}
        />
      ) : null}
      {dock && !hintSeen && !openMenu && anchor ? (
        <SectionHint anchor={anchor} onDismiss={dismissHint} />
      ) : null}
    </>
  );
}
