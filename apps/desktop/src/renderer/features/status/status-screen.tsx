import type { Health } from "@ferro/protocol/health";
import { AlertCircleIcon, CheckmarkCircle02Icon, Loading03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card.tsx";
import type { ClientStatus } from "@/lib/daemon-client.ts";

import { formatStarted, statusLabel, terminalsLabel } from "./status-copy.ts";

const ICON_SIZE = 12;

function StatusBadge({ status }: { status: ClientStatus }) {
  const icon =
    status.state === "connected"
      ? CheckmarkCircle02Icon
      : status.state === "unavailable"
        ? AlertCircleIcon
        : Loading03Icon;
  return (
    <Badge
      variant={status.state === "unavailable" ? "destructive" : "secondary"}
      className="text-2xs"
    >
      <HugeiconsIcon
        icon={icon}
        size={ICON_SIZE}
        className={status.state === "connected" ? "text-progress" : undefined}
        data-icon="inline-start"
      />
      {statusLabel(status)}
    </Badge>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-1.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </div>
  );
}

function HealthRows({ health }: { health: Health }) {
  return (
    <>
      <Row label="Version">{health.daemonVersion}</Row>
      <Row label="Process">{health.pid}</Row>
      <Row label="Started">{formatStarted(health.startedAt)}</Row>
      <Row label="Terminals">{terminalsLabel[health.terminals]}</Row>
    </>
  );
}

/** Phase 0's only screen: proof that the window, preload and daemon are wired end to end. */
export function StatusScreen({ status }: { status: ClientStatus }) {
  return (
    <Card className="w-80">
      <CardHeader>
        <CardTitle className="text-base">Ferro</CardTitle>
        <CardDescription>
          {status.state === "unavailable" ? status.reason : "Daemon connection"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="divide-y divide-border">
          <Row label="Daemon">
            <StatusBadge status={status} />
          </Row>
          {status.state === "connected" && <HealthRows health={status.health} />}
        </dl>
      </CardContent>
    </Card>
  );
}
