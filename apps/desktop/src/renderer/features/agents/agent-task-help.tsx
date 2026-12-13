import type { Agent, AgentTask } from "@ferro/protocol/agents";
import { cn } from "cn";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button.tsx";
import { Input } from "@/components/ui/input.tsx";
import { copyText } from "@/lib/clipboard.ts";
import { CARD_FIELD, ON_CARD } from "@/lib/surfaces.ts";

import { failureDetails, failureReason } from "../terminal/failure-reason.ts";
import { taskHints } from "../terminal/task-hints.ts";
import { TerminalView } from "../terminal/terminal-view.tsx";
import { useTerminalSession } from "../terminal/use-terminal-session.ts";
import { AGENT_NAMES, PASTES_CODE, TASK_TITLES } from "./agent-view.ts";

const LINK = "h-auto p-0 text-xs font-normal text-foreground";
/** Installs usually finish in about a minute; past this, the row says so and offers the output. */
const SLOW_AFTER_MS = 2 * 60 * 1000;

/** True once a running task has gone on longer than it usually does. */
function useTakingLong(running: boolean) {
  const [long, setLong] = useState(false);
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setLong(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [running]);
  return running && long;
}

/**
 * What a task needs from the user, under its row: the sign-in page if the browser didn't open,
 * the code to type there or paste back, and the output only when something went wrong.
 */
export function AgentTaskHelp({ agent, task }: { agent: Agent; task: AgentTask }) {
  const [session, terminal] = useTerminalSession(task.terminalId);
  const [showOutput, setShowOutput] = useState(false);
  const hints = taskHints(terminal.output);
  const running = task.state === "running";
  const signingIn = running && task.action === "signIn";
  const failed = task.state === "failed";
  const takingLong = useTakingLong(running && !signingIn);
  const askCode = signingIn && (hints.wantsCode || PASTES_CODE.has(agent.id));
  const links = signingIn && (hints.url !== undefined || hints.code !== undefined);
  const question = running ? hints.question : undefined;
  const outputOffered = failed || takingLong;
  if (!links && !askCode && !outputOffered && !question) return null;
  const reason = failed ? failureReason(terminal.output) : undefined;

  return (
    <div className="flex flex-col gap-2.5 pt-2.5 pl-9.5">
      {reason && <p className="text-xs text-destructive">{reason}</p>}
      {takingLong && (
        <p className="text-xs text-muted-foreground">
          Taking longer than usual. It may be waiting on a slow download.
        </p>
      )}
      {(links || outputOffered) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          {signingIn && hints.url && (
            <Button variant="link" className={LINK} onClick={() => window.open(hints.url)}>
              Open the page
            </Button>
          )}
          {signingIn && hints.code && <CopyCode code={hints.code} />}
          {outputOffered && (
            <Button variant="link" className={LINK} onClick={() => setShowOutput(!showOutput)}>
              {showOutput ? "Hide output" : "Show output"}
            </Button>
          )}
          {failed && <CopyDetails text={failureDetails(task.command, terminal.output)} />}
        </div>
      )}
      {question && (
        <Question text={question} onAnswer={(yes) => session.input(yes ? "y\r" : "n\r")} />
      )}
      {askCode && <PasteCode onSend={(code) => session.input(`${code}\r`)} />}
      {outputOffered && showOutput && (
        <TerminalView
          session={session}
          label={`${TASK_TITLES[task.action](AGENT_NAMES[agent.id])} output`}
          className="h-40 overflow-hidden rounded-lg border"
        />
      )}
    </div>
  );
}

/** An installer's yes/no question, which would otherwise hold the task open unseen. */
function Question({ text, onAnswer }: { text: string; onAnswer: (yes: boolean) => void }) {
  return (
    <div className="flex items-center gap-3">
      <span className="min-w-0 flex-1 text-xs">{text}</span>
      <Button variant="ghost" size="sm" onClick={() => onAnswer(false)}>
        No
      </Button>
      <Button variant="secondary" size="sm" className={ON_CARD} onClick={() => onAnswer(true)}>
        Yes
      </Button>
    </div>
  );
}

/** The command and its output, for whoever helps when the reason isn't enough. */
function CopyDetails({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button variant="link" className={LINK} onClick={() => void copyText(text).then(setCopied)}>
      {copied ? "Copied" : "Copy details"}
    </Button>
  );
}

function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="flex items-center gap-2">
      <span className="font-mono tracking-wide text-foreground">{code}</span>
      <Button variant="link" className={LINK} onClick={() => void copyText(code).then(setCopied)}>
        {copied ? "Copied" : "Copy code"}
      </Button>
    </span>
  );
}

function PasteCode({ onSend }: { onSend: (code: string) => void }) {
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  return (
    <form
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!code.trim() || sent) return;
        onSend(code.trim());
        setSent(true);
      }}
    >
      <Input
        value={code}
        onChange={(event) => setCode(event.target.value)}
        placeholder="Paste the code from the page"
        aria-label="Code from the sign-in page"
        className={cn(CARD_FIELD, "flex-1 font-mono placeholder:font-sans")}
        autoComplete="off"
        spellCheck={false}
        disabled={sent}
      />
      <Button type="submit" variant="secondary" className={ON_CARD} disabled={!code.trim() || sent}>
        {sent ? "Checking…" : "Continue"}
      </Button>
    </form>
  );
}
