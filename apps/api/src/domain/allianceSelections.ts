import { z } from "zod";

const number = z.number().int().positive().max(2147483647);
export const selectionSchema = z
  .array(
    z.object({
      teams: z.array(number).max(8),
      backup: z.object({ in: number, out: number }).nullable(),
    }),
  )
  .max(32);
