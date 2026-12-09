import { formTitle, matchesSearch, type ReportStatus } from '@nimzo/shared';
import { useCallback, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { EmptyState } from '@/components/empty-state';
import { HeaderSearchButton, useHeaderSearch } from '@/components/header-search';
import { type Segment, SegmentedControl } from '@/components/segmented-control';
import { ServiceFormCard } from '@/components/service-forms/service-form-card';
import { Toast } from '@/components/toast';
import { createdLabel } from '@/service-packages/package-rules';
import { useSession } from '@/auth/session-provider';
import { StatusReportList } from '@/reports/report-list';
import { useReportCounts } from '@/reports/reports-db';
import { type LocalServiceForm, useServiceForms } from '@/service-forms/service-forms-db';

type Section = 'new' | 'active' | 'pending' | 'history';

const sections: Segment<Section>[] = [
  {
    value: 'new',
    label: 'Nuevo servicio',
    icon: 'add-circle',
  },
  {
    value: 'active',
    label: 'Activos',
    icon: 'play-circle-outline',
  },
  {
    value: 'pending',
    label: 'Pendientes',
    icon: 'hourglass-outline',
  },
  {
    value: 'history',
    label: 'Historial',
    icon: 'time-outline',
  },
];

const reportStatuses: Partial<Record<Section, ReportStatus>> = {
  active: 'draft',
  pending: 'pending',
  history: 'sent',
};

type ServiceFormGridProps = {
  catalog: LocalServiceForm[];
  search: string;
  columns: number;
  onPick: (form: LocalServiceForm) => void;
};

function ServiceFormGrid({ catalog, search, columns, onPick }: ServiceFormGridProps) {
  if (catalog.length === 0) {
    return (
      <EmptyState
        icon="cloud-download-outline"
        title="Aún no hay formatos en este dispositivo"
        description="Conéctate a internet para descargarlos. Después podrás usarlos sin conexión."
      />
    );
  }

  const forms = catalog.filter((form) => matchesSearch(formTitle(form), search));

  if (forms.length === 0) {
    return (
      <Text className="py-10 text-center font-sans text-base text-muted">
        No hay formatos que coincidan con «{search.trim()}». Revisa cómo lo escribiste.
      </Text>
    );
  }

  const rows = Array.from({ length: Math.ceil(forms.length / columns) }, (_, index) =>
    forms.slice(index * columns, index * columns + columns),
  );

  return (
    <View className="gap-3">
      {rows.map((row) => (
        <View key={row[0].code} className="flex-row gap-3">
          {row.map((form) => (
            <ServiceFormCard
              key={form.code}
              form={form}
              search={search}
              onPress={() => onPick(form)}
            />
          ))}
          {Array.from({ length: columns - row.length }, (_, index) => (
            <View key={index} className="flex-1" />
          ))}
        </View>
      ))}
    </View>
  );
}

export default function ServicesScreen() {
  const [chosen, setChosen] = useState<Section>('new');
  const params = useLocalSearchParams<{ section?: string; created?: string }>();
  const current: Section = params.section === 'active' ? 'active' : chosen;
  const hideCreated = useCallback(() => router.setParams({ created: undefined }), []);
  const headerSearch = useHeaderSearch();
  const catalog = useServiceForms();
  const { width } = useWindowDimensions();
  const columns = width >= 1000 ? 4 : 3;
  const session = useSession();
  const technicianId = session.status === 'signed-in' ? session.session.user.id : '';
  const counts = useReportCounts(technicianId);
  const reportStatus = reportStatuses[current];
  const hasReports = reportStatus !== undefined && counts[reportStatus] > 0;

  return (
    <>
      <HeaderSearchButton
        search={headerSearch}
        label={reportStatus ? 'Buscar reporte' : 'Buscar formato'}
        available={current === 'new' || hasReports}
      />
      <View className="px-6 pb-3 pt-6">
        <SegmentedControl
          segments={sections}
          value={current}
          onChange={(next) => {
            setChosen(next);
            router.setParams({ section: undefined });
            headerSearch.close();
          }}
        />
      </View>
      {reportStatus ? (
        <StatusReportList
          technicianId={technicianId}
          status={reportStatus}
          search={headerSearch.term}
        />
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="flex-grow gap-5 px-6 pb-6 pt-2"
        >
          <ServiceFormGrid
            catalog={catalog}
            search={headerSearch.term}
            columns={columns}
            onPick={(form) =>
              router.push({ pathname: '/forms/[code]', params: { code: form.code } })
            }
          />
        </ScrollView>
      )}
      {params.created ? (
        <Toast
          key={params.created}
          title={createdLabel(Number(params.created))}
          onHide={hideCreated}
        />
      ) : null}
    </>
  );
}
