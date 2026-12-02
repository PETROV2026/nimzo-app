import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import { styled } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import {
  calcValue,
  type FormDefinition,
  type FormGroup,
  type FormNode,
  type FormObservations,
  type FormValues,
  formDefinitionFor,
  formSections,
  hiddenInNodes,
  isField,
  itemSections,
  type Json,
  rowsOf,
  serviceTypeKey,
} from '@nimzo/shared';

import { Notice } from '@/components/notice';
import { Postbox } from '@/components/postbox';

import { AnswerValue } from './answer-value';
import { ListAnswers, TableAnswers } from './answer-tables';
import { PhotoAnswers, PhotoFolder } from './photo-answers';

const Row = styled(Box)(({ theme }) => ({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: theme.spacing(2),
  padding: theme.spacing(1, 0),
  borderBottom: `1px solid ${theme.palette.divider}`,
}));

function AnswerRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Row>
      <Typography>{label}</Typography>
      <Typography
        component="div"
        sx={{ textAlign: 'right', maxWidth: '50%', whiteSpace: 'pre-wrap' }}
      >
        {children}
      </Typography>
    </Row>
  );
}

function GroupAnswers({ group, values }: { group: FormGroup; values: FormValues }) {
  return (
    <Box sx={{ mt: 2 }}>
      {group.label && (
        <Typography variant="subtitle2" component="h4">
          {group.label}
        </Typography>
      )}
      <NodeList nodes={group.children} values={values} />
    </Box>
  );
}

function AnswerNode({ node, values }: { node: FormNode; values: FormValues }) {
  if (isField(node)) {
    if (node.type === 'photos') return <PhotoAnswers label={node.label} value={values[node.id]} />;
    const value =
      node.type === 'calc' ? calcValue(node.expression, values, values) : values[node.id];
    return (
      <AnswerRow label={node.label}>
        <AnswerValue field={node} value={value} />
      </AnswerRow>
    );
  }
  switch (node.type) {
    case 'group':
      return <GroupAnswers group={node} values={values} />;
    case 'table':
      return <TableAnswers table={node} values={values} />;
    case 'list':
      return <ListAnswers list={node} values={values} />;
    case 'observations':
      return <ObservationsAnswers node={node} values={values} />;
    default:
      return null;
  }
}

function ObservationsAnswers({ node, values }: { node: FormObservations; values: FormValues }) {
  const rows = rowsOf(values[node.id]);
  if (rows.length === 0) {
    return (
      <Typography color="text.secondary" sx={{ py: 1 }}>
        Sin observaciones
      </Typography>
    );
  }
  return rows.map((row, index) => (
    <Box key={index} sx={{ mt: 2 }}>
      <Typography variant="subtitle2" component="h4">
        Observación {index + 1}
      </Typography>
      <NodeList nodes={node.children} values={row} />
    </Box>
  ));
}

function ItemAnswers({ definition, values }: { definition: FormDefinition; values: FormValues }) {
  const items = definition.items;
  if (!items) return null;
  const entries = rowsOf(values[items.id]);
  if (entries.length === 0) {
    return (
      <Postbox title={items.title}>
        <Typography color="text.secondary">Sin registros</Typography>
      </Postbox>
    );
  }
  return entries.map((entry, index) => (
    <Postbox key={index} title={`${items.title} ${String(entry.key ?? index + 1)}`}>
      {itemSections(definition, values, entry).map((section) => (
        <Box key={section.id} sx={{ mt: 2 }}>
          <Typography variant="subtitle1" component="h3">
            {section.title}
          </Typography>
          <NodeList nodes={section.children} values={entry} />
        </Box>
      ))}
    </Postbox>
  ));
}

function NodeList({ nodes, values }: { nodes: FormNode[]; values: FormValues }) {
  const hidden = hiddenInNodes(nodes, values);
  return nodes
    .filter((node) => !('id' in node && hidden.has(node.id)))
    .map((node, index) => (
      <AnswerNode key={'id' in node ? node.id : index} node={node} values={values} />
    ));
}

function serviceTypeLabel(definition: FormDefinition, values: FormValues) {
  const chosen = values[serviceTypeKey];
  const option = definition.serviceType?.options.find((item) => item.value === chosen);
  return option?.label ?? (chosen ? String(chosen) : 'Sin respuesta');
}
type ReportAnswersProps = { formCode: string; formVersion: number; answers: Json; folder: string };

export function ReportAnswers({ formCode, formVersion, answers, folder }: ReportAnswersProps) {
  const definition = formDefinitionFor(formCode);
  const values = answers as FormValues;

  if (!definition) {
    return (
      <Notice severity="error" title="No se encontró el formato">
        Este reporte usa el formato «{formCode}», que no existe en esta versión del panel.
      </Notice>
    );
  }

  return (
    <PhotoFolder value={folder}>
      <Stack spacing={2.5}>
        {definition.version !== formVersion && (
          <Notice severity="warning" title="El formato cambió desde que se llenó este reporte">
            Se llenó con la versión {formVersion} y el panel tiene la versión {definition.version}.
            Algunas respuestas podrían no mostrarse.
          </Notice>
        )}
        <Postbox title="Datos del servicio">
          <NodeList nodes={[...definition.report, ...(definition.header ?? [])]} values={values} />
          {definition.serviceType && (
            <AnswerRow label={definition.serviceType.label}>
              {serviceTypeLabel(definition, values)}
            </AnswerRow>
          )}
        </Postbox>
        {formSections(definition, values).map((section) => (
          <Postbox key={section.id} title={section.title}>
            <NodeList nodes={section.children} values={values} />
          </Postbox>
        ))}
        <ItemAnswers definition={definition} values={values} />
        {definition.serviceObservations && (
          <Postbox title="Observaciones">
            <ObservationsAnswers node={definition.serviceObservations} values={values} />
          </Postbox>
        )}
        <Postbox title={definition.commentsLabel}>
          <Typography
            sx={{ whiteSpace: 'pre-wrap' }}
            color={values.comments ? undefined : 'text.secondary'}
          >
            {typeof values.comments === 'string' && values.comments
              ? values.comments
              : 'Sin comentarios'}
          </Typography>
        </Postbox>
      </Stack>
    </PhotoFolder>
  );
}
