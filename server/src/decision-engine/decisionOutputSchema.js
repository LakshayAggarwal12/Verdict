import { z } from 'zod';
import { DECISIONS } from '../constants/enums.js';

export const decisionOutputSchema = z.object({
  case_id: z.string().min(1),
  decision: z.enum(DECISIONS),
  reason_code: z.string().min(1),
  evidence_ids: z.array(z.string()),
  missing_fields: z.array(z.string()),
  explanation: z.string().min(1)
});
