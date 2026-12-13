import { useState } from "react";

import { FirstRunScreen } from "@/features/first-run/first-run-screen.tsx";
import { ReconnectingNotice } from "@/features/launch/reconnecting-notice.tsx";
import { StartingScreen } from "@/features/launch/starting-screen.tsx";
import { UnavailableScreen } from "@/features/launch/unavailable-screen.tsx";
import { SettingsScreen, type SettingsPage } from "@/features/settings/settings-screen.tsx";
import { bridge } from "@/lib/bridge.ts";

import { useDaemon, useDaemonState, useDaemonStatus } from "./daemon-context.tsx";
import { TitleBar } from "./title-bar.tsx";
import { useOpenSettings } from "./use-open-settings.ts";
import { SETUP_RECHECK_AFTER_MS, useRecheckOnFocus } from "./use-recheck-on-focus.ts";

const showLogs = () => void bridge()?.app.showLogs();

type Screen = "starting" | "unavailable" | "settings" | "setup" | "home";

export function App() {
  const client = useDaemon();
  const status = useDaemonStatus();
  const state = useDaemonState();
  // After the first connection, a lost one keeps the screen and only adds a notice.
  const [connectedOnce, setConnectedOnce] = useState(false);
  if (status.state === "connected" && !connectedOnce) setConnectedOnce(true);
  // Decided once, on the first load: adding a project during First run mustn't end it.
  const [firstRun, setFirstRun] = useState<boolean | undefined>();
  if (firstRun === undefined && state.setup && state.projects) {
    setFirstRun(!state.setup.firstRunFinished && state.projects.length === 0);
  }
  const [settings, setSettings] = useState<SettingsPage | undefined>();
  useOpenSettings(() => setSettings((open) => open ?? "accounts"));
  useRecheckOnFocus(firstRun ? SETUP_RECHECK_AFTER_MS : undefined);

  // Named on the page, so tests and logs can tell which screen is up without reading its words.
  const screen: Screen =
    status.state === "unavailable"
      ? "unavailable"
      : !connectedOnce || firstRun === undefined
        ? "starting"
        : settings
          ? "settings"
          : firstRun
            ? "setup"
            : "home";

  return (
    <div className="flex h-screen flex-col">
      <TitleBar>
        {connectedOnce && status.state !== "connected" && status.state !== "unavailable" && (
          <ReconnectingNotice />
        )}
      </TitleBar>
      <main data-screen={screen} className="flex min-h-0 flex-1 flex-col">
        {screen === "unavailable" && status.state === "unavailable" && (
          <UnavailableScreen
            reason={status.reason}
            onRetry={() => void client.restart()}
            onShowLogs={bridge() ? showLogs : undefined}
          />
        )}
        {screen === "starting" && <StartingScreen />}
        {screen === "settings" && settings && (
          <SettingsScreen
            page={settings}
            onPageChange={setSettings}
            onClose={() => setSettings(undefined)}
          />
        )}
        {screen === "setup" && <FirstRunScreen onStarted={() => setFirstRun(false)} />}
        {/* "home": the main window comes next; until then, setup leads to an empty one. */}
      </main>
    </div>
  );
}
