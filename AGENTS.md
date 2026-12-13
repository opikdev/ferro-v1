# Working on Ferro

Read README.md for the layout. Run `pnpm check` before handing work back; also run
`pnpm test:e2e` after changing main, preload, the protocol or packaging.

## Code

- Comments say why, never what. Rename a vague name instead of commenting it.
- No magic numbers: name constants, derive related ones.
- Split a file by concern once it passes about 300 lines. No barrel files; import from the file.
- Validate at every boundary with zod: the wire, IPC, files on disk. Types come from the schemas.
- A protocol change updates `packages/protocol`, the daemon, the client, the mock and their tests.
- The preload stays tiny: no zod, no imports but electron.

## UI

- Use shadcn components (`pnpm exec shadcn add <name>` in `apps/desktop`) before writing one.
  Leave `components/ui` as generated; wrap or compose instead.
- Icons come from Hugeicons. Colors come from theme tokens only, in both themes.
- Type: Inter, weights `font-normal` and `font-medium`, sizes `text-2xs` (11px) to `text-3xl`
  (24px), 13px base. The theme removes every other size and weight.
- Show what users act on or need; settings live in Settings. Never name a model or provider in
  the UI.
- Every new component gets a story; stories with `play` functions are tests, and accessibility
  violations fail them.

## Tests

- Unit tests sit next to the code as `*.test.ts`. Daemon tests fail if they leave a server,
  socket or child process open.
- Real-process tests use a throwaway `FERRO_HOME`; never touch `~/.ferro`.

## Commits

One line, `type(scope): description`, no body or trailers; the commit hook enforces it.

## Gotchas

- Node's `URL` gives `app://` a `"null"` origin; compare with `isSameOrigin`.
- `vp check` skips dot folders when it picks a tsconfig, so `.storybook` files reference their
  types themselves.
- node-pty ships its spawn helper without the execute bit; the daemon's postinstall fixes it.
- Storybook's docgen reads types with TypeScript 6 until TypeScript 7.1 ships an API for it.
