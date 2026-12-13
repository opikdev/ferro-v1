# Ferro

A macOS app for running coding agents side by side.

## Setup

Needs macOS 13 or later, Node 24.24 (see `.node-version`; `mise install` picks it up) and pnpm 12.

```sh
pnpm install
pnpm dev        # the app, with hot reload; state in ~/.ferro-dev
pnpm dev:mock   # the renderer alone in a browser, served by an in-memory daemon
```

| Command                                  | Does                                                        |
| ---------------------------------------- | ----------------------------------------------------------- |
| `pnpm check`                             | format, lint, types, unused code, unit and Storybook tests  |
| `pnpm test:e2e`                          | builds the app and runs the Electron smoke tests            |
| `pnpm package`                           | builds `apps/desktop/release/Ferro-<version>-universal.dmg` |
| `pnpm --filter @ferro/desktop storybook` | Storybook on port 6006                                      |

`FERRO_HOME` moves the state folder (default `~/.ferro`), which isolates a second copy or a test.

## How it fits together

```
packages/protocol   zod schemas both ends validate: methods, events, handshake
apps/daemon         owns state and child processes; serves the protocol on 127.0.0.1
apps/desktop
  src/main          window, app:// protocol, security, supervises the daemon
  src/preload       hands the renderer the daemon's address and token, nothing more
  src/renderer      React UI; talks to the daemon directly over WebSocket
    app/            shell and providers
    features/       one folder per screen or feature
    components/ui/  shadcn components, kept as generated
    lib/            daemon client, theme, bridge
    mock/           in-memory daemon for dev:mock, stories and tests
```

The daemon runs in Electron's utility process, so it needs no Node fuse and dies with the app.
Main restarts it with backoff if it crashes; the renderer reconnects and resumes from the last
event it saw.

## Releases

`pnpm package` builds an unsigned DMG. To sign, set `CSC_LINK` and `CSC_KEY_PASSWORD` (or
`CSC_NAME`); to notarize, also set `APPLE_API_KEY`, `APPLE_API_KEY_ID` and `APPLE_API_ISSUER`.
