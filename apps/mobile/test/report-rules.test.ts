import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  awaitsSupervisor,
  buildSnapshot,
  canChangeStatus,
  canDeleteReport,
  canFinish,
  isFullySigned,
  isSealed,
  needsSave,
  parseAnswers,
  parseSnapshot,
  photoFiles,
  reportInsert,
  reportSection,
  resolveTarget,
  selectionProblem,
  sendOutcome,
  unusedSignatureFiles,
  unusedPhotoFiles,
  withBucketPaths,
} from '../src/reports/report-rules.ts';

const client = {
  name: 'Acme',
  tax_id: 'ACM010101AAA',
  contact_name: 'Ana',
  contact_email: 'ana@acme.mx',
  contact_phone: '6861234567',
  notes: 'nota interna',
};

const branch = {
  name: 'Centro',
  address: 'Av. Reforma 1',
  city: 'Mexicali',
  state: null,
  contact_name: null,
  contact_email: null,
  contact_phone: null,
};

const system = {
  system_type: 'fire_pump',
  name: 'Bomba 1',
  location: 'Cuarto de máquinas',
  notes: 'nota interna',
};

test('snapshot keeps client, branch and system data without notes', () => {
  const snapshot = buildSnapshot(client, branch, system);
  assert.deepEqual(snapshot.client, {
    name: 'Acme',
    tax_id: 'ACM010101AAA',
    contact_name: 'Ana',
    contact_email: 'ana@acme.mx',
    contact_phone: '6861234567',
  });
  assert.deepEqual(snapshot.branch, branch);
  assert.deepEqual(snapshot.system, {
    system_type: 'fire_pump',
    name: 'Bomba 1',
    location: 'Cuarto de máquinas',
  });
});

test('snapshot without system stores null', () => {
  assert.equal(buildSnapshot(client, branch, null).system, null);
});

test('draft goes to pending and back to draft', () => {
  assert.equal(canChangeStatus('draft', 'pending'), true);
  assert.equal(canChangeStatus('pending', 'draft'), true);
});

test('a status cannot change to itself', () => {
  assert.equal(canChangeStatus('draft', 'draft'), false);
  assert.equal(canChangeStatus('pending', 'pending'), false);
});

test('only drafts can be deleted', () => {
  assert.equal(canDeleteReport('draft'), true);
  assert.equal(canDeleteReport('pending'), false);
});

test('answers are read from saved JSON', () => {
  assert.deepEqual(parseAnswers('{"temp":25}'), { temp: 25 });
});

test('broken or non-object answers become empty', () => {
  assert.deepEqual(parseAnswers('no es json'), {});
  assert.deepEqual(parseAnswers('[1,2]'), {});
});

test('a report is signed only with the supervisor name and both signatures', () => {
  const signed = {
    supervisorName: 'Luis',
    supervisorSignature: 'file:///supervisor.png',
    technicianSignature: 'file:///tecnico.png',
  };
  assert.equal(isFullySigned(signed), true);
  assert.equal(isFullySigned({ ...signed, technicianSignature: null }), false);
  assert.equal(isFullySigned({ ...signed, supervisorSignature: null }), false);
  assert.equal(isFullySigned({ ...signed, supervisorName: '   ' }), false);
});

test('only a signed draft can be finished', () => {
  assert.equal(canFinish({ status: 'draft', signedAt: '2026-11-23T10:00:00Z' }), true);
  assert.equal(canFinish({ status: 'draft', signedAt: null }), false);
  assert.equal(canFinish({ status: 'pending', signedAt: '2026-11-23T10:00:00Z' }), false);
});

test('a broken snapshot reads as missing instead of failing', () => {
  const snapshot = buildSnapshot(client, branch, null);
  assert.deepEqual(parseSnapshot(JSON.stringify(snapshot)), snapshot);
  assert.equal(parseSnapshot('{"client":'), null);
  assert.equal(parseSnapshot('[]'), null);
});

test('the branch must belong to the client and the system to the branch', () => {
  const chosenClient = { id: 'c1' };
  const chosenBranch = { id: 'b1', clientId: 'c1' };
  assert.equal(selectionProblem(chosenClient, chosenBranch, null), undefined);
  assert.equal(
    selectionProblem(chosenClient, chosenBranch, { id: 's1', branchId: 'b1' }),
    undefined,
  );
  assert.ok(selectionProblem(chosenClient, { id: 'b2', clientId: 'c2' }, null));
  assert.ok(selectionProblem(chosenClient, chosenBranch, { id: 's2', branchId: 'b9' }));
});

test('signature files no longer used are listed for deletion', () => {
  const before = {
    supervisorName: 'Luis',
    supervisorSignature: 'file:///a.png',
    technicianSignature: 'file:///b.png',
  };
  assert.deepEqual(
    unusedSignatureFiles(before, { ...before, supervisorSignature: 'file:///c.png' }),
    ['file:///a.png'],
  );
  assert.deepEqual(unusedSignatureFiles(before, before), []);
  assert.deepEqual(unusedSignatureFiles(before, null), ['file:///a.png', 'file:///b.png']);
});

test('the chosen client, branch and system are found in the catalog', () => {
  const clients = [{ id: 'c1' }, { id: 'c2' }];
  const branches = [{ id: 'b1', clientId: 'c1' }];
  const systems = [{ id: 's1', branchId: 'b1' }];
  assert.deepEqual(
    resolveTarget({ clientId: 'c1', branchId: 'b1', systemId: 's1' }, clients, branches, systems),
    { client: clients[0], branch: branches[0], system: systems[0] },
  );
  assert.deepEqual(
    resolveTarget({ clientId: 'c1', branchId: 'b1', systemId: null }, clients, branches, systems),
    { client: clients[0], branch: branches[0], system: null },
  );
});

test('a target that is not in the catalog is not resolved', () => {
  const clients = [{ id: 'c1' }];
  const branches = [{ id: 'b1', clientId: 'c1' }];
  assert.equal(
    resolveTarget({ clientId: 'c9', branchId: 'b1', systemId: null }, clients, branches, []),
    null,
  );
  assert.equal(
    resolveTarget({ clientId: 'c1', branchId: 'b9', systemId: null }, clients, branches, []),
    null,
  );
  assert.equal(
    resolveTarget({ clientId: 'c1', branchId: 'b1', systemId: 's9' }, clients, branches, []),
    null,
  );
});

test('a report is sealed once the supervisor signs, not with the technician signature alone', () => {
  const unsigned = {
    supervisorName: 'Luis',
    supervisorSignature: null,
    technicianSignature: 'file:///tecnico.png',
  };
  assert.equal(isSealed(unsigned), false);
  assert.equal(isSealed({ ...unsigned, supervisorSignature: 'file:///supervisor.png' }), true);
});

test('a report waits for the supervisor only when everything else is done', () => {
  const report = {
    status: 'draft' as const,
    snapshot: buildSnapshot(client, branch, null),
    signatures: {
      supervisorName: '',
      supervisorSignature: null,
      technicianSignature: 'file:///tecnico.png',
    },
  };
  assert.equal(awaitsSupervisor(report, 0), true);
  assert.equal(awaitsSupervisor(report, 2), false);
  assert.equal(awaitsSupervisor(report, null), false);
  assert.equal(awaitsSupervisor({ ...report, status: 'pending' }, 0), false);
  assert.equal(
    awaitsSupervisor(
      { ...report, signatures: { ...report.signatures, technicianSignature: null } },
      0,
    ),
    false,
  );
  assert.equal(
    awaitsSupervisor(
      { ...report, signatures: { ...report.signatures, supervisorSignature: 'file:///s.png' } },
      0,
    ),
    false,
  );
});

test('photo files are found in fields, rows and equipment', () => {
  const photo = (name: string) => ({
    uri: `file:///photos/${name}.jpg`,
    takenAt: '2026-11-24T10:00:00Z',
    source: 'camera',
  });
  assert.deepEqual(
    photoFiles({
      evidence: [photo('a'), photo('b')],
      observations: [{ text: 'Fuga', photos: [photo('c')] }],
      items: [{ key: 'P-1', evidence: [photo('d')] }],
      notes: 'file:///photos/notes.jpg',
    }),
    ['a', 'b', 'c', 'd'].map((name) => `file:///photos/${name}.jpg`),
  );
  assert.deepEqual(photoFiles({ a: 'x', b: null, c: { uri: 'https://example.com/a.jpg' } }), []);
});

test('photo files no report uses are listed for deletion', () => {
  const folder = ['a', 'b', 'c'].map((name) => `file:///data/photos/${name}.jpg`);
  const answers = [
    { evidence: [{ uri: 'file:///data/photos/a.jpg' }] },
    { items: [{ key: 'P-1', evidence: [{ uri: 'file://data/photos/c.jpg' }] }] },
  ];
  assert.deepEqual(unusedPhotoFiles(folder, answers), ['file:///data/photos/b.jpg']);
  assert.deepEqual(unusedPhotoFiles(folder, []), folder);
  assert.deepEqual(unusedPhotoFiles([], answers), []);
});

test('opening a draft does not save it again when only empty fields and row ids were added', () => {
  const saved = { place: 'Planta', rows: [{ name: 'Bomba' }] };
  const opened = {
    place: 'Planta',
    rows: [{ name: 'Bomba', row_id: 'r1', notes: null, photos: [] }],
    question_observations: [],
  };
  assert.equal(needsSave(saved, opened), false);
});

test('a changed answer is saved', () => {
  assert.equal(needsSave({ place: 'Planta' }, { place: 'Almacén' }), true);
});

test('a report without saved answers is saved', () => {
  assert.equal(needsSave(null, {}), true);
});

const toSend = {
  id: 'r1',
  technicianId: 't1',
  clientId: 'c1',
  branchId: 'b1',
  systemId: null,
  servicePackageId: null,
  formCode: 'diesel_pump_annual',
  formVersion: 2,
  answers: { evidence: [{ uri: 'file:///data/photos/a.jpg', source: 'camera' }] },
  snapshot: buildSnapshot(client, branch, null),
  signatures: {
    supervisorName: ' Luis ',
    supervisorSignature: 'file:///data/signatures/s.png',
    technicianSignature: 'file:///data/signatures/t.png',
  },
  startedAt: '2026-12-01T10:00:00Z',
  signedAt: '2026-12-01T11:00:00Z',
};

const uploaded = {
  serviceFormId: 14,
  supervisorSignaturePath: 't1/r1/s.png',
  technicianSignaturePath: 't1/r1/t.png',
};

test('photos change their device path for their path in the bucket', () => {
  assert.deepEqual(
    withBucketPaths(
      {
        evidence: [{ uri: 'file:///data/photos/a.jpg', source: 'camera' }],
        items: [{ key: 'P-1', evidence: [{ uri: 'file:///data/photos/b.jpg' }] }],
        question_observations: [
          { question: 'pump_ok', photos: [{ uri: 'file:///data/photos/c.jpg' }] },
        ],
        place: 'Planta',
      },
      't1/r1',
    ),
    {
      evidence: [{ source: 'camera', path: 't1/r1/a.jpg' }],
      items: [{ key: 'P-1', evidence: [{ path: 't1/r1/b.jpg' }] }],
      question_observations: [{ question: 'pump_ok', photos: [{ path: 't1/r1/c.jpg' }] }],
      place: 'Planta',
    },
  );
});

test('the row for the cloud has the bucket paths and no folio', () => {
  assert.deepEqual(reportInsert(toSend, uploaded), {
    id: 'r1',
    technician_id: 't1',
    client_id: 'c1',
    branch_id: 'b1',
    system_id: null,
    service_package_id: null,
    service_form_id: 14,
    form_code: 'diesel_pump_annual',
    form_version: 2,
    answers: { evidence: [{ source: 'camera', path: 't1/r1/a.jpg' }] },
    snapshot: buildSnapshot(client, branch, null),
    supervisor_name: 'Luis',
    supervisor_signature_path: 't1/r1/s.png',
    technician_signature_path: 't1/r1/t.png',
    started_at: '2026-12-01T10:00:00Z',
    signed_at: '2026-12-01T11:00:00Z',
  });
});

test('a report without signature date is not sent', () => {
  assert.equal(reportInsert({ ...toSend, signedAt: null }, uploaded), null);
});

test('a duplicate id means the report already arrived', () => {
  assert.equal(sendOutcome({ code: '23505', message: 'duplicate key' }), 'sent');
});

test('a server rejection is kept, a network failure is retried', () => {
  assert.equal(sendOutcome({ code: '23514', message: 'check failed' }), 'rejected');
  assert.equal(sendOutcome({ code: '', message: 'Network request failed' }), 'retry');
  assert.equal(sendOutcome(new Error('timeout')), 'retry');
});

test('activos holds only drafts missing answers or the client and branch; complete drafts wait in pendientes', () => {
  const target = { client: { name: 'C' }, branch: { name: 'S' }, system: null } as never;
  assert.equal(reportSection({ status: 'draft', snapshot: null }, 0), 'active');
  assert.equal(reportSection({ status: 'draft', snapshot: target }, 3), 'active');
  assert.equal(reportSection({ status: 'draft', snapshot: target }, null), 'active');
  assert.equal(reportSection({ status: 'draft', snapshot: target }, 0), 'pending');
  assert.equal(reportSection({ status: 'pending', snapshot: target }, 0), 'pending');
  assert.equal(reportSection({ status: 'sent', snapshot: target }, 0), 'history');
});
