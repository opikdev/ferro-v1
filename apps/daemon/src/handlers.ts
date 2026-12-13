import type { Health } from "@ferro/protocol/health";
import { METHODS } from "@ferro/protocol/methods";

import { route, type Router } from "./server/router.ts";

interface HandlerContext {
  health: () => Health;
}

export const createRouter = (context: HandlerContext): Router => ({
  "daemon.health": route(METHODS["daemon.health"], () => context.health()),
});
