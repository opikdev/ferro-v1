export const APP_SCHEME = "app";
export const APP_HOST = "ferro";
const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;

/** Set by the dev script; packaged builds always load from the app protocol. */
export const devServerUrl = (isPackaged: boolean) =>
  isPackaged ? undefined : process.env["FERRO_DEV_SERVER_URL"];

export const rendererOrigin = (isPackaged: boolean) => {
  const dev = devServerUrl(isPackaged);
  return dev ? new URL(dev).origin : APP_ORIGIN;
};

export const rendererEntry = (isPackaged: boolean) =>
  devServerUrl(isPackaged) ?? `${APP_ORIGIN}/index.html`;

/**
 * Node's URL only knows the web's special schemes; for `app:` its `origin` is "null", though
 * Chromium treats the scheme as standard. Scheme and host are what make our origin.
 */
export const isSameOrigin = (url: string | undefined, origin: string): boolean => {
  if (!url) return false;
  try {
    const { protocol, host } = new URL(url);
    return `${protocol}//${host}` === origin;
  } catch {
    return false;
  }
};
