import { z } from "zod";

export const SetupState = z.object({
  /** Set when the user pressed Start; First run never opens by itself again. */
  firstRunFinished: z.boolean(),
});
export type SetupState = z.infer<typeof SetupState>;
