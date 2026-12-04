import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import type { BranchDetails } from '@/clients/branches-db';
import type { ClientDetails } from '@/clients/clients-db';
import { db } from '@/db/database';
import { demoAnswers } from '@/dev/demo-answers';
import { type DemoNote, withDemoQuestionObservations } from '@/dev/demo-observation-answers';
import { demoSignaturePng } from '@/dev/demo-signature';
import { getDefinition } from '@/forms/definitions';
import { visibleValues } from '@/forms/form-values';
import { saveSignaturePng } from '@/forms/signature-files';
import { photosFolder } from '@/lib/save-photo';
import { buildSnapshot } from '@/reports/report-rules';
import { notifyReports } from '@/reports/reports-db';

type BranchRow = {
  branch_id: string;
  client_id: string;
  name: string;
  address: string | null;
  city: string | null;
  state: BranchDetails['state'];
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  client_name: string;
  tax_id: string | null;
  client_contact_name: string | null;
  client_contact_email: string | null;
  client_contact_phone: string | null;
  notes: string | null;
};

type Photo = { uri: string; takenAt: string; source: 'library' };

type Classification = DemoNote['classification'];

type ReportNote = {
  system: string;
  component: string;
  location: string;
  classification: Classification;
  status: 'open' | 'closed';
  observation: string;
  impact: string;
  correctiveAction: string;
  photos: number;
};

const serviceForms = [
  'diesel_pump_monthly',
  'fire_alarm_monthly',
  'hydrant_test',
  'diesel_pump_annual',
  'clean_agent_monthly',
  'kitchen_suppression',
];

const questionNotes: {
  observation: string;
  classification: Classification;
  photos: number;
  details: Record<string, string>;
}[] = [
  {
    observation: 'Fuga en el empaque de la válvula de alivio de la bomba principal (prueba).',
    classification: 'critical_deficiency',
    photos: 2,
    details: {
      system: 'Bomba contra incendio',
      location: 'Cuarto de bombas',
      status: 'open',
      corrective_action: 'Cambiar el empaque de la válvula de alivio.',
    },
  },
  {
    observation: 'Corrosión leve en las terminales de la batería 2 (prueba).',
    classification: 'noncritical_deficiency',
    photos: 1,
    details: {
      system: 'Bomba contra incendio',
      component: 'Batería 2',
      location: 'Cuarto de bombas',
      status: 'closed',
      corrective_action: 'Se limpiaron las terminales y se aplicó protector.',
    },
  },
  {
    observation: 'Detector de humo de la sala de juntas sin respuesta en la prueba (prueba).',
    classification: 'critical_deficiency',
    photos: 0,
    details: {
      system: 'Alarma contra incendio',
      component: 'Detector de humo',
      location: 'Sala de juntas',
      status: 'open',
      corrective_action: 'Reemplazar el detector y volver a probar.',
    },
  },
  {
    observation: 'Válvula de control seccional cerrada y sin supervisión (prueba).',
    classification: 'impairment',
    photos: 1,
    details: {
      system: 'Red de rociadores',
      component: 'Válvula seccional',
      location: 'Nivel 2',
      status: 'open',
      corrective_action: 'Abrir la válvula y colocar un sello de supervisión.',
    },
  },
  {
    observation: 'Señalización del equipo despintada y difícil de leer (prueba).',
    classification: 'noncritical_deficiency',
    photos: 0,
    details: {
      location: 'Pasillo norte',
      status: 'closed',
      corrective_action: 'Se repintó la señalización.',
    },
  },
];

const reportNotes: ReportNote[] = [
  {
    system: 'Red de hidrantes',
    component: 'Gabinete 3',
    location: 'Pasillo norte',
    classification: 'noncritical_deficiency',
    status: 'closed',
    observation: 'Manguera mal plegada dentro del gabinete (prueba).',
    impact: 'Retrasa el despliegue en una emergencia.',
    correctiveAction: 'Se plegó la manguera de forma correcta.',
    photos: 1,
  },
  {
    system: 'Bomba contra incendio',
    component: 'Bomba jockey',
    location: 'Cuarto de bombas',
    classification: 'impairment',
    status: 'open',
    observation: 'Bomba jockey fuera de servicio por falla eléctrica (prueba).',
    impact: 'La red no mantiene la presión sin arrancar la bomba principal.',
    correctiveAction: 'Revisar el arrancador y cotizar el cambio del contactor.',
    photos: 2,
  },
  {
    system: 'Extintores',
    component: 'Extintor PQS 6 kg',
    location: 'Almacén',
    classification: 'critical_deficiency',
    status: 'open',
    observation: 'Extintor con la presión por debajo del rango verde (prueba).',
    impact: 'Puede no descargar completo al usarse.',
    correctiveAction: 'Recargar el extintor y reemplazar el sello.',
    photos: 0,
  },
  {
    system: 'Rociadores',
    component: 'Rociador colgante',
    location: 'Área de carga',
    classification: 'noncritical_deficiency',
    status: 'open',
    observation: 'Rociador con pintura sobre el bulbo (prueba).',
    impact: 'Puede retrasar su activación.',
    correctiveAction: 'Cambiar el rociador por uno nuevo del mismo modelo.',
    photos: 1,
  },
];

function demoBranches(technicianId: string): BranchRow[] {
  const rows = db.getAllSync<BranchRow>(
    `select b.id as branch_id, b.client_id, b.name, b.address, b.city, b.state, b.contact_name,
       b.contact_email, b.contact_phone, c.name as client_name, c.tax_id,
       c.contact_name as client_contact_name, c.contact_email as client_contact_email,
       c.contact_phone as client_contact_phone, c.notes
     from branches b join clients c on c.id = b.client_id
     where b.technician_id = ? and b.is_active = 1 and c.is_active = 1
     order by c.name collate nocase, b.name collate nocase`,
    technicianId,
  );
  const firstOfClient = rows.filter(
    (row, index) => rows.findIndex((other) => other.client_id === row.client_id) === index,
  );
  const rest = rows.filter((row) => !firstOfClient.includes(row));
  return [...firstOfClient, ...rest].slice(0, 3);
}

function snapshotOf(row: BranchRow) {
  const client: ClientDetails = {
    name: row.client_name,
    tax_id: row.tax_id,
    contact_name: row.client_contact_name,
    contact_email: row.client_contact_email,
    contact_phone: row.client_contact_phone,
    notes: row.notes,
  };
  const branch: BranchDetails = {
    name: row.name,
    address: row.address,
    city: row.city,
    state: row.state,
    contact_name: row.contact_name,
    contact_email: row.contact_email,
    contact_phone: row.contact_phone,
  };
  return JSON.stringify(buildSnapshot(client, branch, null));
}

function daysAgo(days: number) {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

function demoPhotos(count: number, takenAt: string, png: Uint8Array, missing = false): Photo[] {
  const folder = new Directory(Paths.document, photosFolder);
  folder.create({ idempotent: true });
  return Array.from({ length: count }, (_, index) => {
    const file = new File(folder, `demo-${randomUUID()}.png`);
    if (!(missing && index === count - 1)) file.write(png);
    return { uri: file.uri, takenAt, source: 'library' as const };
  });
}

function insertReport(
  technicianId: string,
  row: BranchRow,
  code: string,
  answers: Record<string, unknown>,
  time: string,
  png: Uint8Array,
) {
  const definition = getDefinition(code);
  if (!definition) return false;
  db.runSync(
    `insert into reports (id, technician_id, client_id, branch_id, form_code, form_version, status,
       answers, snapshot, supervisor_name, supervisor_signature_uri, technician_signature_uri,
       started_at, updated_at, signed_at)
     values (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?)`,
    `demo-${randomUUID()}`,
    technicianId,
    row.client_id,
    row.branch_id,
    code,
    definition.version,
    JSON.stringify(visibleValues(definition, answers)),
    snapshotOf(row),
    'Supervisor de prueba',
    saveSignaturePng(png),
    saveSignaturePng(png),
    time,
    time,
    time,
  );
  return true;
}

function observationReport(notes: ReportNote[], time: string, png: Uint8Array, missing: boolean) {
  const definition = getDefinition('observations_report');
  if (!definition) return undefined;
  return {
    ...demoAnswers(definition),
    client_observations: notes.map((note, index) => ({
      system: note.system,
      component: note.component,
      location: note.location,
      classification: note.classification,
      status: note.status,
      ...(note.status === 'closed' ? { closed_on: time.slice(0, 10) } : {}),
      quote_required: note.status === 'open' ? 'yes' : 'no',
      observation: note.observation,
      impact: note.impact,
      corrective_action: note.correctiveAction,
      photos: demoPhotos(note.photos, time, png, missing && index === 0),
    })),
  };
}

function serviceReport(code: string, offset: number, time: string, png: Uint8Array) {
  const definition = getDefinition(code);
  if (!definition) return undefined;
  const notes: DemoNote[] = [0, 1].map((step) => {
    const note = questionNotes[(offset + step) % questionNotes.length];
    return {
      observation: note.observation,
      classification: note.classification,
      photos: demoPhotos(note.photos, time, png),
      details: note.details,
    };
  });
  return withDemoQuestionObservations(definition, demoAnswers(definition), notes);
}

export function createDemoObservations(technicianId: string) {
  const branches = demoBranches(technicianId);
  const png = demoSignaturePng();
  let reports = 0;
  branches.forEach((row, branchIndex) => {
    const visits: { code: string; answers: Record<string, unknown> | undefined; time: string }[] =
      [];
    const early = daysAgo(80 - branchIndex * 4);
    visits.push({
      code: 'observations_report',
      answers: observationReport(reportNotes.slice(0, 2), early, png, branchIndex === 0),
      time: early,
    });
    [0, 1].forEach((step) => {
      const code = serviceForms[(branchIndex * 2 + step) % serviceForms.length];
      const time = daysAgo(50 - step * 25 - branchIndex * 3);
      visits.push({ code, answers: serviceReport(code, branchIndex + step, time, png), time });
    });
    const late = daysAgo(6 + branchIndex);
    visits.push({
      code: 'observations_report',
      answers: observationReport(reportNotes.slice(2), late, png, false),
      time: late,
    });
    for (const visit of visits) {
      if (
        visit.answers &&
        insertReport(technicianId, row, visit.code, visit.answers, visit.time, png)
      )
        reports += 1;
    }
  });
  notifyReports();
  return { branches: branches.length, reports };
}
