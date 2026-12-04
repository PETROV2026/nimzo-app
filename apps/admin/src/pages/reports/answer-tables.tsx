import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import {
  cellValue,
  fieldsOf,
  fieldUnit,
  type FormField,
  type FormList,
  type FormTable,
  type FormValues,
  hiddenInNodes,
  rowsOf,
} from '@nimzo/shared';
import type { ReactNode } from 'react';

import { AnswerValue } from './answer-value';

function HeaderCell({ field }: { field: FormField }) {
  const unit = fieldUnit(field);
  return (
    <TableCell>
      {field.label}
      {unit && (
        <Typography variant="body2" color="text.secondary">
          {unit}
        </Typography>
      )}
    </TableCell>
  );
}

export function AnswerTable({
  label,
  head,
  children,
}: {
  label?: string;
  head: ReactNode;
  children: ReactNode;
}) {
  return (
    <Box sx={{ mt: 2 }}>
      {label && (
        <Typography variant="subtitle2" component="h4" sx={{ mb: 1 }}>
          {label}
        </Typography>
      )}
      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>{head}</TableRow>
          </TableHead>
          <TableBody>{children}</TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
}

export function TableAnswers({ table, values }: { table: FormTable; values: FormValues }) {
  const rows = (values[table.id] ?? {}) as Record<string, FormValues | undefined>;
  return (
    <AnswerTable
      label={table.label}
      head={
        <>
          <TableCell>{table.rowHeader}</TableCell>
          {table.columns.map((column) => (
            <HeaderCell key={column.id} field={column} />
          ))}
        </>
      }
    >
      {table.rows.map((row) => (
        <TableRow key={row.id}>
          <TableCell component="th" scope="row">
            {row.label}
          </TableCell>
          {table.columns.map((column) => (
            <TableCell key={column.id}>
              <AnswerValue
                field={column}
                value={cellValue(column, rows[row.id] ?? {}, values)}
                showUnit={false}
              />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </AnswerTable>
  );
}

export function ListAnswers({ list, values }: { list: FormList; values: FormValues }) {
  const columns = fieldsOf(list.children);
  const rows = rowsOf(values[list.id]);
  return (
    <AnswerTable
      label={list.label}
      head={
        <>
          <TableCell>#</TableCell>
          {columns.map((column) => (
            <HeaderCell key={column.id} field={column} />
          ))}
        </>
      }
    >
      {rows.length === 0 ? (
        <TableRow>
          <TableCell colSpan={columns.length + 1} sx={{ color: 'text.secondary' }}>
            Sin registros
          </TableCell>
        </TableRow>
      ) : (
        rows.map((row, index) => {
          const hidden = hiddenInNodes(list.children, row);
          return (
            <TableRow key={index}>
              <TableCell>{index + 1}</TableCell>
              {columns.map((column) => (
                <TableCell key={column.id}>
                  {hidden.has(column.id) ? (
                    '—'
                  ) : (
                    <AnswerValue
                      field={column}
                      value={cellValue(column, row, values)}
                      showUnit={false}
                    />
                  )}
                </TableCell>
              ))}
            </TableRow>
          );
        })
      )}
    </AnswerTable>
  );
}
