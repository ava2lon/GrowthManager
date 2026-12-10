import { z } from "zod";
import type { InputJsonValue } from "@prisma/client/runtime/library";

// Zod schema for Prisma-compatible JSON values
export const jsonValueSchema: z.ZodType<InputJsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ])
);

export function validateJsonValue(value: unknown): InputJsonValue {
  return jsonValueSchema.parse(value);
}

export const jsonObjectSchema = z.record(z.string(), jsonValueSchema);
export type JsonObject = z.infer<typeof jsonObjectSchema>;

export const jsonArraySchema = z.array(jsonValueSchema);
export type JsonArray = z.infer<typeof jsonArraySchema>;
