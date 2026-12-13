import "./styles/globals.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app/app.tsx";
import { DaemonProvider } from "./app/daemon-context.tsx";
import { bridge } from "./lib/bridge.ts";
import { createDaemonClient } from "./lib/daemon-client.ts";
import { startTheme } from "./lib/theme.ts";
import { trackFullScreen } from "./lib/window-chrome.ts";

startTheme();
const ferro = bridge();
if (!ferro) throw new Error("Ferro's preload bridge is missing");
trackFullScreen(ferro.window);
const client = createDaemonClient(ferro.daemon);

const root = document.getElementById("root");
if (!root) throw new Error("#root is missing from index.html");
createRoot(root).render(
  <StrictMode>
    <DaemonProvider client={client}>
      <App />
    </DaemonProvider>
  </StrictMode>,
);
