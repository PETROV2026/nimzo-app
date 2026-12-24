import type { IconName } from '@/components/icon';

export type ServiceSection = 'new' | 'active' | 'pending' | 'history';

export type ServiceSectionInfo = {
  value: ServiceSection;
  label: string;
  icon: IconName;
  description: string;
};

export const serviceSections: readonly ServiceSectionInfo[] = [
  {
    value: 'new',
    label: 'Nuevo servicio',
    icon: 'add-circle',
    description:
      'El catálogo de formatos. Elige uno para empezar un reporte; para crear todos los de una visita, usa los paquetes de la sucursal en Clientes.',
  },
  {
    value: 'active',
    label: 'Activos',
    icon: 'play-circle-outline',
    description:
      'Los reportes a los que les faltan respuestas o el cliente y la sucursal. Se guardan solos en este dispositivo: ábrelos para seguir donde te quedaste.',
  },
  {
    value: 'pending',
    label: 'Pendientes',
    icon: 'hourglass-outline',
    description:
      'Los reportes con todas las respuestas: los que esperan firmas o terminarlos, y los terminados listos para enviar. Con Seleccionar puedes firmar y terminar varios de una misma sucursal a la vez, o enviar varios juntos.',
  },
  {
    value: 'history',
    label: 'Historial',
    icon: 'time-outline',
    description:
      'Los reportes enviados desde este dispositivo, con su folio y el estado del correo al cliente. Ya no se pueden cambiar, pero puedes compartir su PDF.',
  },
];
