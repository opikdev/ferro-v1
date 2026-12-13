const VERSION_PATTERN = /\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?/;

/** The first semantic version in a CLI's output: `2.1.346 (Claude Code)`, `codex-cli 0.177.4`. */
export const parseVersion = (output: string): string | undefined =>
  VERSION_PATTERN.exec(output)?.[0];

const parts = (version: string) => {
  const [core = "", prerelease] = version.split("-", 2);
  return { numbers: core.split(".").map(Number), prerelease };
};

/** Negative when `a` is older; a prerelease sorts before its release. */
export function compareVersions(a: string, b: string): number {
  const left = parts(a);
  const right = parts(b);
  for (let index = 0; index < 3; index += 1) {
    const difference = (left.numbers[index] ?? 0) - (right.numbers[index] ?? 0);
    if (difference !== 0) return difference;
  }
  if (left.prerelease === right.prerelease) return 0;
  if (left.prerelease === undefined) return 1;
  if (right.prerelease === undefined) return -1;
  return left.prerelease.localeCompare(right.prerelease, "en", { numeric: true });
}
