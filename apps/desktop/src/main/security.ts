import type { Logger } from "@ferro/daemon/log";
import { app, session, shell, type WebContents } from "electron";

import { isSameOrigin } from "./renderer-origin.ts";

/** Copy buttons, such as a sign-in's device code, write to the clipboard; nothing else is granted. */
const GRANTED = new Set(["clipboard-sanitized-write"]);

const EXTERNAL_PROTOCOLS = new Set(["https:", "http:", "mailto:"]);

const openExternally = (url: string, log: Logger) => {
  try {
    if (EXTERNAL_PROTOCOLS.has(new URL(url).protocol)) void shell.openExternal(url);
    else log.warn("blocked external url", { url });
  } catch {
    log.warn("blocked malformed url", { url });
  }
};

/**
 * Applies Electron's security checklist to every web contents, including ones created later:
 * no new windows, no navigation away from the app, no permissions unless granted on purpose.
 */
export function hardenWebContents(appOrigin: string, log: Logger) {
  const allowed = (permission: string, origin: string | undefined) =>
    GRANTED.has(permission) && origin !== undefined && isSameOrigin(origin, appOrigin);
  session.defaultSession.setPermissionRequestHandler((contents, permission, callback, details) => {
    const origin = details.requestingUrl || contents.getURL();
    if (allowed(permission, origin)) return callback(true);
    log.warn("denied permission", { permission });
    callback(false);
  });
  session.defaultSession.setPermissionCheckHandler((_contents, permission, requestingOrigin) =>
    allowed(permission, requestingOrigin),
  );

  app.on("web-contents-created", (_event, contents: WebContents) => {
    contents.setWindowOpenHandler(({ url }) => {
      openExternally(url, log);
      return { action: "deny" };
    });
    contents.on("will-navigate", (event, url) => {
      if (isSameOrigin(url, appOrigin)) return;
      event.preventDefault();
      openExternally(url, log);
    });
    contents.on("will-attach-webview", (event) => event.preventDefault());
  });
}

/** IPC is only answered for our own renderer, never for a frame that navigated elsewhere. */
export const isTrustedSender = (frameUrl: string | undefined, appOrigin: string) =>
  isSameOrigin(frameUrl, appOrigin);
