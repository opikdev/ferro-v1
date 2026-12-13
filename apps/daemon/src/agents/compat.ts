import { AgentId } from "@ferro/protocol/agents";
import { z } from "zod";

import minimums from "./compat.json" with { type: "json" };

/**
 * The oldest version of each agent Ferro works with; raising a floor is a one-line change here.
 * Claude Code 2.1.268 adds `auth status` fields Ferro reads; Antigravity CLI 1.5.16 fixes ACP
 * stalls on cancel and subagent approvals; Codex 0.146.0 answers `account/read`.
 */
export const MINIMUM_VERSIONS = z.record(AgentId, z.string()).parse(minimums);
