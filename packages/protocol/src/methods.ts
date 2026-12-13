import { z } from "zod";

import { Health } from "./health.ts";

interface MethodSchema {
  params: z.ZodType;
  result: z.ZodType;
}

/** Every request the client can make; both ends validate params and results against these. */
export const METHODS = {
  "daemon.health": { params: z.object({}).strict(), result: Health },
} as const satisfies Record<string, MethodSchema>;

export type MethodName = keyof typeof METHODS;
export type MethodParams<M extends MethodName> = z.infer<(typeof METHODS)[M]["params"]>;
export type MethodResult<M extends MethodName> = z.infer<(typeof METHODS)[M]["result"]>;

export const MethodName = z.custom<MethodName>(
  (value) => typeof value === "string" && Object.hasOwn(METHODS, value),
  "Unknown method",
);
