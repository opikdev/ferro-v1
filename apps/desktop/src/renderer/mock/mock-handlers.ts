import type { MethodName, MethodParams, MethodResult } from "@ferro/protocol/methods";
import type { ErrorCode } from "@ferro/protocol/wire";

export type MockHandlers = {
  [M in MethodName]: (params: MethodParams<M>) => MethodResult<M> | Promise<MethodResult<M>>;
};

/** The words of a refusal, as the daemon sends them. */
export class MockRefusal extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}
