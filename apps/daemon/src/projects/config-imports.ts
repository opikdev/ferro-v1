import { parse as parseToml } from "smol-toml";
import { parse as parseYaml } from "yaml";
import { z } from "zod";

/** A setup and dev command read from another app's file, as that app runs them. */
export interface Imported {
  file: string;
  setup?: string | undefined;
  dev?: string | undefined;
}

type Read = (file: string) => Promise<string | undefined>;

const Command = z.union([z.string(), z.array(z.string())]);
type Command = z.infer<typeof Command>;

/** Arrays are run one after another; blank commands mean "none". */
const joined = (command: Command | undefined) => {
  const lines = (Array.isArray(command) ? command : [command ?? ""])
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.length > 0 ? lines.join(" && ") : undefined;
};

const Scripts = z.looseObject({
  scripts: z.looseObject({ setup: Command.optional(), run: Command.optional() }).optional(),
});

const T3 = z.looseObject({
  scripts: z
    .array(
      z.looseObject({
        name: z.string().optional(),
        command: z.string(),
        icon: z.string().optional(),
        runOnWorktreeCreate: z.boolean().optional(),
      }),
    )
    .optional(),
});

const Paseo = z.looseObject({
  worktree: z.looseObject({ setup: Command.optional() }).optional(),
  scripts: z.record(z.string(), z.looseObject({ command: z.string().optional() })).optional(),
});

const Superset = z.looseObject({
  setup: z.array(z.string()).optional(),
  run: z.array(z.string()).optional(),
});

const CodexEnvironment = z.looseObject({
  setup: z.looseObject({ script: z.string().optional() }).optional(),
  actions: z
    .array(z.looseObject({ name: z.string().optional(), command: z.string().optional() }))
    .optional(),
});

const DEV_NAME = /\bdev\b|\bstart\b|\bserve\b/i;

const json = (text: string): unknown => JSON.parse(text);

type Reader = { file: string; parse: (text: string) => Omit<Imported, "file"> };

/** Apps whose project files carry setup commands, in the order they win when several exist. */
const READERS: readonly Reader[] = [
  {
    file: "conductor.json",
    parse: (text) => {
      const { scripts } = Scripts.parse(json(text));
      return { setup: joined(scripts?.setup), dev: joined(scripts?.run) };
    },
  },
  {
    file: "t3.json",
    parse: (text) => {
      const scripts = T3.parse(json(text)).scripts ?? [];
      const setup = scripts.find((script) => script.runOnWorktreeCreate);
      const dev = scripts.find(
        (script) =>
          script !== setup && (script.icon === "play" || DEV_NAME.test(script.name ?? "")),
      );
      return { setup: joined(setup?.command), dev: joined(dev?.command) };
    },
  },
  {
    file: ".emdash.json",
    parse: (text) => {
      const { scripts } = Scripts.parse(json(text));
      return { setup: joined(scripts?.setup), dev: joined(scripts?.run) };
    },
  },
  {
    file: "paseo.json",
    parse: (text) => {
      const config = Paseo.parse(json(text));
      const dev = Object.entries(config.scripts ?? {}).find(([name]) => DEV_NAME.test(name));
      return { setup: joined(config.worktree?.setup), dev: joined(dev?.[1].command) };
    },
  },
  {
    file: "orca.yaml",
    parse: (text) => {
      const { scripts } = Scripts.parse(parseYaml(text));
      return { setup: joined(scripts?.setup), dev: joined(scripts?.run) };
    },
  },
  {
    file: "jean.json",
    parse: (text) => {
      const { scripts } = Scripts.parse(json(text));
      return { setup: joined(scripts?.setup), dev: joined(scripts?.run) };
    },
  },
  {
    file: ".superset/config.json",
    parse: (text) => {
      const config = Superset.parse(json(text));
      return { setup: joined(config.setup), dev: joined(config.run) };
    },
  },
  {
    file: ".codex/environments/environment.toml",
    parse: (text) => {
      const config = CodexEnvironment.parse(parseToml(text));
      const dev = config.actions?.find((action) => DEV_NAME.test(action.name ?? ""));
      return { setup: joined(config.setup?.script), dev: joined(dev?.command) };
    },
  },
];

/** Lockfiles and the install each implies, most specific first. */
const LOCKFILES: readonly [file: string, setup: string][] = [
  ["pnpm-lock.yaml", "pnpm install"],
  ["bun.lock", "bun install"],
  ["bun.lockb", "bun install"],
  ["yarn.lock", "yarn install"],
  ["package-lock.json", "npm install"],
  ["uv.lock", "uv sync"],
  ["Gemfile.lock", "bundle install"],
];

/** The first other app's file that names a command; a broken file is skipped, not an error. */
export async function importFromOtherApps(read: Read): Promise<Imported | undefined> {
  const found = await Promise.all(
    READERS.map(async ({ file, parse }) => {
      const text = await read(file);
      if (text === undefined) return undefined;
      try {
        const { setup, dev } = parse(text);
        return setup || dev ? { file, setup, dev } : undefined;
      } catch {
        return undefined;
      }
    }),
  );
  return found.find((entry) => entry !== undefined);
}

export async function guessSetup(read: Read): Promise<Imported | undefined> {
  const found = await Promise.all(
    LOCKFILES.map(async ([file, setup]) =>
      (await read(file)) === undefined ? undefined : { file, setup },
    ),
  );
  return found.find((entry) => entry !== undefined);
}
