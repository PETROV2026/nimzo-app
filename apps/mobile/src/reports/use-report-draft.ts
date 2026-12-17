import { type FormDefinition, type FormValues, sameAnswers } from '@nimzo/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Keyboard } from 'react-native';
import { useBranches, useClients, useSystems } from '@/clients/use-clients';
import { createSignatures, type SignaturesValue } from '@/forms/signatures-block';
import { isSealed, needsSave, type ReportTarget, resolveTarget } from '@/reports/report-rules';
import {
  changeTarget,
  createReport,
  type LocalReport,
  markEditedAfterSigning,
  saveAnswers,
  saveSignatures,
  saveSupervisorName,
} from '@/reports/reports-db';

const saveDelayMs = 600;

type ReportDraftOptions = {
  technicianId: string;
  definition: FormDefinition | null;
  target: ReportTarget | null;
  editingTarget: boolean;
  initial: LocalReport | null;
  profileSignaturePath: string | null;
};

function sameTarget(a: ReportTarget | null, b: ReportTarget) {
  return a?.clientId === b.clientId && a.branchId === b.branchId && a.systemId === b.systemId;
}

function copyOf(values: FormValues) {
  return JSON.parse(JSON.stringify(values)) as FormValues;
}

export function useReportDraft({
  technicianId,
  definition,
  target,
  editingTarget,
  initial,
  profileSignaturePath,
}: ReportDraftOptions) {
  const clients = useClients(technicianId);
  const branches = useBranches(technicianId);
  const systems = useSystems(technicianId);
  const [reportId, setReportId] = useState(initial?.id ?? null);
  const [signatures, setSignatures] = useState<SignaturesValue | null>(initial?.signatures ?? null);
  const [editedAfterSigning, setEditedAfterSigning] = useState(
    initial?.editedAfterSigning ?? false,
  );
  const editedRef = useRef(editedAfterSigning);
  const signaturesLocked = initial?.signaturesLocked ?? false;
  const signaturesRef = useRef(signatures);
  const currentValues = useRef<FormValues>(initial?.answers ?? {});
  const signedAnswers = useRef<FormValues>(initial?.answers ?? {});
  const reportRef = useRef(initial?.id ?? null);
  const savedTarget = useRef<ReportTarget | null>(
    initial
      ? { clientId: initial.clientId, branchId: initial.branchId, systemId: initial.systemId }
      : null,
  );
  const latest = useRef<FormValues | null>(null);
  const lastSaved = useRef<FormValues | null>(initial ? copyOf(initial.answers) : null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const id = reportRef.current;
    if (!id || !latest.current) return;
    if (needsSave(lastSaved.current, latest.current)) {
      saveAnswers(id, latest.current);
      lastSaved.current = copyOf(latest.current);
    }
    latest.current = null;
  }, []);

  const storeSignatures = useCallback((next: SignaturesValue) => {
    signaturesRef.current = next;
    setSignatures(next);
    if (reportRef.current) saveSignatures(reportRef.current, next);
  }, []);

  const setEdited = useCallback((edited: boolean) => {
    editedRef.current = edited;
    setEditedAfterSigning(edited);
  }, []);

  const markEdited = useCallback(() => {
    if (editedRef.current) return;
    setEdited(true);
    if (reportRef.current) markEditedAfterSigning(reportRef.current);
  }, [setEdited]);

  useEffect(() => {
    if (!definition || editingTarget || !target || !technicianId) return;
    if (reportRef.current && sameTarget(savedTarget.current, target)) return;
    const resolved = resolveTarget(target, clients, branches, systems);
    if (!resolved) return;
    if (reportRef.current) {
      changeTarget(reportRef.current, resolved);
      if (signaturesRef.current && isSealed(signaturesRef.current)) markEdited();
    } else {
      const id = createReport({
        technicianId,
        form: { code: definition.code, version: definition.version },
        ...resolved,
        packageId: null,
      });
      reportRef.current = id;
      setReportId(id);
      storeSignatures(createSignatures(profileSignaturePath));
      if (latest.current) flush();
    }
    savedTarget.current = target;
  }, [
    branches,
    clients,
    definition,
    editingTarget,
    flush,
    markEdited,
    profileSignaturePath,
    storeSignatures,
    systems,
    target,
    technicianId,
  ]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') flush();
    });
    return () => {
      subscription.remove();
      flush();
    };
  }, [flush]);

  const saveValues = useCallback(
    (values: FormValues) => {
      latest.current = values;
      currentValues.current = values;
      const signed = signaturesRef.current !== null && isSealed(signaturesRef.current);
      if (signed && !sameAnswers(signedAnswers.current, values)) markEdited();
      if (!reportRef.current) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, saveDelayMs);
    },
    [flush, markEdited],
  );

  const changeSignatures = useCallback(
    (next: SignaturesValue) => {
      const previous = signaturesRef.current;
      if (signaturesLocked) {
        if (!previous || !reportRef.current) return;
        const renamed = { ...previous, supervisorName: next.supervisorName };
        signaturesRef.current = renamed;
        setSignatures(renamed);
        saveSupervisorName(reportRef.current, renamed.supervisorName);
        return;
      }
      if (next.supervisorSignature !== previous?.supervisorSignature) {
        if (isSealed(next)) {
          Keyboard.dismiss();
          signedAnswers.current = copyOf(currentValues.current);
          flush();
        }
        setEdited(false);
      }
      storeSignatures(next);
    },
    [flush, setEdited, signaturesLocked, storeSignatures],
  );

  return {
    reportId,
    signatures,
    sealed: Boolean(signatures && isSealed(signatures)),
    signaturesLocked,
    editedAfterSigning,
    saveValues,
    changeSignatures,
    flush,
  };
}
