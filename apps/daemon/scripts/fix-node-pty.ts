// node-pty 1.1.0 publishes its macOS spawn-helper without the execute bit, so every pty spawn
// fails with "posix_spawnp failed". Fixing it at install time means packaged builds carry an
// executable helper; changing it at runtime would break the app's code signature.
import { chmod, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const EXECUTABLE = 0o755;
const require = createRequire(join(import.meta.dirname, "../package.json"));
const prebuilds = join(dirname(require.resolve("node-pty/package.json")), "prebuilds");

const targets = (await readdir(prebuilds)).filter((target) => target.startsWith("darwin-"));
await Promise.all(
  targets.map((target) => chmod(join(prebuilds, target, "spawn-helper"), EXECUTABLE)),
);
