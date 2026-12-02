import type { IconName } from '@/components/icon';

export type SectionName = 'services' | 'clients' | 'notes' | 'profile';

export type Section = {
  name: SectionName;
  title: string;
  description: string;
  icon: { active: IconName; inactive: IconName };
};

export const sections: readonly Section[] = [
  {
    name: 'services',
    title: 'Servicios',
    description: 'Llena formatos y revisa tus reportes',
    icon: { active: 'clipboard', inactive: 'clipboard-outline' },
  },
  {
    name: 'clients',
    title: 'Clientes',
    description: 'Tus clientes, sucursales y sistemas',
    icon: { active: 'people', inactive: 'people-outline' },
  },
  {
    name: 'notes',
    title: 'Notas',
    description: 'Tus notas y recordatorios',
    icon: { active: 'document-text', inactive: 'document-text-outline' },
  },
  {
    name: 'profile',
    title: 'Perfil',
    description: 'Tus datos, tu firma y ayuda',
    icon: { active: 'person-circle', inactive: 'person-circle-outline' },
  },
];

export function sectionFor(name: string) {
  return sections.find((section) => section.name === name);
}
