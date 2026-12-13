import { useState } from "react";

import { ReconnectingNotice } from "@/features/launch/reconnecting-notice.tsx";
import { StartingScreen } from "@/features/launch/starting-screen.tsx";
import { UnavailableScreen } from "@/features/launch/unavailable-screen.tsx";
import { StatusScreen } from "@/features/status/status-screen.tsx";
import { bridge } from "@/lib/bridge.ts";

import { useDaemon, useDaemonStatus } from "./daemon-context.tsx";
import { TitleBar } from "./title-bar.tsx";

const showLogs = () => void bridge()?.app.showLogs();

export function App() {
  const client = useDaemon();
  const status = useDaemonStatus();
  // After the first connection, a lost one keeps the screen and only adds a notice.
  const [connectedOnce, setConnectedOnce] = useState(false);
  if (status.state === "connected" && !connectedOnce) setConnectedOnce(true);

  const content =
    status.state === "unavailable" ? (
      <UnavailableScreen
        reason={status.reason}
        onRetry={() => void client.restart()}
        onShowLogs={bridge() ? showLogs : undefined}
      />
    ) : connectedOnce ? (
      <div className="flex flex-1 items-center justify-center p-6">
        <StatusScreen status={status} />
      </div>
    ) : (
      <StartingScreen />
    );

  return (
    <div className="flex h-screen flex-col">
      <TitleBar>
        {connectedOnce && status.state !== "connected" && status.state !== "unavailable" && (
          <ReconnectingNotice />
        )}
      </TitleBar>
      <main className="flex flex-1 flex-col">{content}</main>
    </div>
  );
}
