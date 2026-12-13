import type { MethodName } from "@ferro/protocol/methods";
import type { ErrorCode, RpcError } from "@ferro/protocol/wire";
import { z } from "zod";

type Outcome = { ok: true; result: unknown } | { ok: false; error: RpcError };

type Route = (params: unknown) => Promise<Outcome>;

/** One route per method; the type makes a missing handler a compile error. */
export type Router = Record<MethodName, Route>;

interface MethodSchema<P, R> {
  params: z.ZodType<P>;
  result: z.ZodType<R>;
}

/** A request the daemon declines, with words the window can show as they are. */
export class Refused extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** Validates params before the handler runs and its result before it leaves the daemon. */
export const route =
  <P, R>(schema: MethodSchema<P, R>, handler: (params: P) => R | Promise<R>): Route =>
  async (params) => {
    const parsed = schema.params.safeParse(params);
    if (!parsed.success) {
      const message = z.prettifyError(parsed.error);
      return { ok: false, error: { code: "invalid_params", message } };
    }
    let value: R;
    try {
      value = await handler(parsed.data);
    } catch (error) {
      if (error instanceof Refused)
        return { ok: false, error: { code: error.code, message: error.message } };
      throw error;
    }
    const result = schema.result.safeParse(value);
    if (!result.success) {
      throw new Error(`invalid result: ${z.prettifyError(result.error)}`);
    }
    return { ok: true, result: result.data };
  };
