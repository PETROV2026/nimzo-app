import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import { checkStatusLabels, describeAnswer, type FormField } from '@nimzo/shared';

const checkColors = { ok: 'success', na: 'default', x: 'error' } as const;

type AnswerValueProps = { field: FormField; value: unknown; showUnit?: boolean };

export function AnswerValue({ field, value, showUnit = true }: AnswerValueProps) {
  const answer = describeAnswer(field, value, showUnit);
  switch (answer.kind) {
    case 'empty':
      return <Typography color="text.secondary">Sin respuesta</Typography>;
    case 'text':
      return answer.text;
    case 'yes_no':
      return <Chip size="small" variant="outlined" label={answer.text} />;
    case 'status':
      return (
        <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
          {answer.measured}
          <Chip
            size="small"
            label={checkStatusLabels[answer.status]}
            color={checkColors[answer.status]}
          />
        </Box>
      );
  }
}
