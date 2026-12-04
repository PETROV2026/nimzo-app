import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import { styled } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import {
  calcValue,
  fieldNumbers,
  type FormDefinition,
  type FormGroup,
  type FormNode,
  type FormObservations,
  type FormValues,
  formDefinitionFor,
  formSections,
  hiddenInNodes,
  isEmptyValue,
  isField,
  itemSections,
  type Json,
  questionWhere,
  rowsOf,
  serviceTypeText,
} from '@nimzo/shared';
import { createContext, useContext, useMemo } from 'react';

import { Notice } from '@/components/notice';
import { Postbox } from '@/components/postbox';

import { AnswerValue } from './answer-value';
import { ListAnswers, TableAnswers } from './answer-tables';
import { PhotoAnswers, PhotoFolder } from './photo-answers';
import { PumpChartAnswers } from './pump-chart-answers';

const Row = styled(Box)(({ theme }) => ({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: theme.spacing(2),
  padding: theme.spacing(1, 0),
  borderBottom: `1px solid ${theme.palette.divider}`,
}));

const NumbersContext = createContext<ReadonlyMap<string, string>>(new Map());

function AnswerRow({
  label,
  number,
  children,
}: {
  label: string;
  number?: string;
  children: React.ReactNode;
}) {
  return (
    <Row>
      <Typography>
        {number && (
          <Typography component="span" sx={{ fontWeight: 600, color: 'text.secondary', mr: 1 }}>
            {number}
          </Typography>
        )}
        {label}
      </Typography>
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
  const numbers = useContext(NumbersContext);
  if (isField(node)) {
    if (node.type === 'photos') return <PhotoAnswers label={node.label} value={values[node.id]} />;
    const value =
      node.type === 'calc' ? calcValue(node.expression, values, values) : values[node.id];
    return (
      <AnswerRow label={node.label} number={numbers.get(node.id)}>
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
    case 'chart':
      return <PumpChartAnswers title={node.label} values={values} />;
    default:
      return null;
  }
}

const alwaysShown = new Set(['observation', 'classification']);

type ObservationsAnswersProps = {
  node: FormObservations;
  values: FormValues;
  definition?: FormDefinition;
};

function ObservationsAnswers({ node, values, definition }: ObservationsAnswersProps) {
  const rows = rowsOf(values[node.id]);
  if (rows.length === 0) {
    return (
      <Typography color="text.secondary" sx={{ py: 1 }}>
        Sin observaciones
      </Typography>
    );
  }
  return rows.map((row, index) => {
    const where = definition ? questionWhere(definition, values, row.question) : null;
    return (
      <Box key={index} sx={{ mt: 2 }}>
        <Typography variant="subtitle2" component="h4">
          Observación {index + 1}
        </Typography>
        {where && (
          <Typography variant="body2" color="text.secondary">
            {where}
          </Typography>
        )}
        <NodeList
          nodes={node.children.filter(
            (field) => alwaysShown.has(field.id) || !isEmptyValue(row[field.id]),
          )}
          values={row}
        />
      </Box>
    );
  });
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
      {items.serviceType && (
        <AnswerRow label={items.serviceType.label}>
          {serviceTypeText(items.serviceType, items.sections, entry) ?? 'Sin respuesta'}
        </AnswerRow>
      )}
      {itemSections(definition, values, entry).map((section) => (
        <Box key={section.id} sx={{ mt: 2 }}>
          <Typography variant="subtitle1" component="h3">
            {items.sections.indexOf(section) + 1}. {section.title}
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

type ReportAnswersProps = { formCode: string; formVersion: number; answers: Json; folder: string };

export function ReportAnswers({ formCode, formVersion, answers, folder }: ReportAnswersProps) {
  const definition = formDefinitionFor(formCode);
  const values = answers as FormValues;
  const numbers = useMemo(() => (definition ? fieldNumbers(definition) : new Map()), [definition]);

  if (!definition) {
    return (
      <Notice severity="error" title="No se encontró el formato">
        Este reporte usa el formato «{formCode}», que no existe en esta versión del panel.
      </Notice>
    );
  }

  return (
    <PhotoFolder value={folder}>
      <NumbersContext value={numbers}>
        <Stack spacing={2.5}>
          {definition.version !== formVersion && (
            <Notice severity="warning" title="El formato cambió desde que se llenó este reporte">
              Se llenó con la versión {formVersion} y el panel tiene la versión {definition.version}
              . Algunas respuestas podrían no mostrarse.
            </Notice>
          )}
          <Postbox title="Datos del servicio">
            <NodeList
              nodes={[...definition.report, ...(definition.header ?? [])]}
              values={values}
            />
            {definition.serviceType && (
              <AnswerRow label={definition.serviceType.label}>
                {serviceTypeText(
                  definition.serviceType,
                  definition.items?.sections ?? definition.sections,
                  values,
                ) ?? 'Sin respuesta'}
              </AnswerRow>
            )}
          </Postbox>
          {formSections(definition, values).map((section) => (
            <Postbox
              key={section.id}
              title={`${definition.sections.indexOf(section) + 1}. ${section.title}`}
            >
              <NodeList nodes={section.children} values={values} />
            </Postbox>
          ))}
          <ItemAnswers definition={definition} values={values} />
          {definition.questionObservations && (
            <Postbox title="Observaciones">
              <ObservationsAnswers
                node={definition.questionObservations}
                values={values}
                definition={definition}
              />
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
      </NumbersContext>
    </PhotoFolder>
  );
}
