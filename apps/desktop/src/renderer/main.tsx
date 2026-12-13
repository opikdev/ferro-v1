import "./styles/globals.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { DaemonFailure } from "../shared/bridge.ts";
import { App } from "./app/app.tsx";
import { DaemonProvider } from "./app/daemon-context.tsx";
import { bridge } from "./lib/bridge.ts";
import { createDaemonClient, type DaemonClient } from "./lib/daemon-client.ts";
import { createDaemonStore } from "./lib/daemon-store.ts";
import { startTheme } from "./lib/theme.ts";
import { trackFullScreen } from "./lib/window-chrome.ts";

/** `pnpm dev:mock`: the renderer alone in a browser, served by an in-memory daemon. */
const MOCK_MODE = "mock";

async function connect(): Promise<DaemonClient> {
  // A constant in builds, so production drops the mock entirely.
  if (import.meta.env.MODE === MOCK_MODE) {
    const { createMockDaemon } = await import("./mock/mock-daemon.ts");
    const { mockSuggestion } = await import("./mock/fixtures.ts");
    // `?daemon=locked` opens the mock as a daemon that gave up, to review that screen.
    const failure = DaemonFailure.safeParse(new URLSearchParams(location.search).get("daemon"));
    const mock = createMockDaemon({
      failure: failure.success ? failure.data : undefined,
      suggestions: [
        mockSuggestion("ferro", 14),
        mockSuggestion("website", 5),
        mockSuggestion("notes", 1),
      ],
    });
    document.title = "Ferro (mock)";
    return createDaemonClient(mock.source, mock.open);
  }
  const ferro = bridge();
  if (!ferro) throw new Error("Ferro's preload bridge is missing");
  trackFullScreen(ferro.window);
  return createDaemonClient(ferro.daemon);
}

startTheme();
const client = await connect();
const store = createDaemonStore(client);

const root = document.getElementById("root");
if (!root) throw new Error("#root is missing from index.html");
createRoot(root).render(
  <StrictMode>
    <DaemonProvider client={client} store={store}>
      <App />
    </DaemonProvider>
  </StrictMode>,
);
