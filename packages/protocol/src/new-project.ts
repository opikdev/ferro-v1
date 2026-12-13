/** `owner/repo`, which means GitHub, as `gh` and most READMEs use it. */
const SHORTHAND = /^[\w.-]+\/[\w.-]+$/;
/** `git@github.com:owner/repo.git`, the SSH form hosts offer to copy. */
const SCP_LIKE = /^[\w.-]+@([\w.-]+):(.+)$/;
/** `github.com/owner/repo`, an address pasted without its scheme. */
const BARE_HOST = /^[\w-]+(?:\.[\w-]+)+\//;
/** An address git clones over a network or from this Mac, split into scheme, host and path. */
const URL_FORM = /^(https?|ssh|git|file):\/\/([^/?#]*)(.*)$/;
/** GitHub pages below a repository, such as `/tree/main`, still name it in their first two parts. */
const GITHUB_REPO_PARTS = 2;

export interface CloneSource {
  url: string;
  name: string;
}

const repoName = (path: string) =>
  path
    .split("/")
    .findLast(Boolean)
    ?.replace(/\.git$/, "");

/**
 * The address git clones from and the folder it makes, or undefined if it isn't one. Shared, so
 * the window shows the folder the daemon will make before it does.
 */
export function parseCloneSource(input: string): CloneSource | undefined {
  const source = input.trim().replace(/\/+$/, "");
  if (SHORTHAND.test(source)) return parseCloneSource(`https://github.com/${source}`);
  if (BARE_HOST.test(source)) return parseCloneSource(`https://${source}`);
  const scp = SCP_LIKE.exec(source);
  if (scp) {
    const name = repoName(scp[2] ?? "");
    return name && !folderNameProblem(name) ? { url: source, name } : undefined;
  }
  const parts = URL_FORM.exec(source);
  if (!parts) return undefined;
  const [, scheme = "", host = "", path = ""] = parts;
  if (!host && scheme !== "file") return undefined;
  const repoPath =
    host.toLowerCase() === "github.com" ? githubRepoPath(path) : path.split(/[?#]/)[0];
  const name = repoPath && repoName(repoPath);
  return repoPath && name && !folderNameProblem(name)
    ? { url: `${scheme}://${host}${repoPath}`, name }
    : undefined;
}

/** `/owner/repo` from any page of a GitHub repository, or undefined above one. */
function githubRepoPath(path: string): string | undefined {
  const parts = path.split(/[?#]/)[0]?.split("/").filter(Boolean).slice(0, GITHUB_REPO_PARTS) ?? [];
  return parts.length === GITHUB_REPO_PARTS ? `/${parts.join("/")}` : undefined;
}

/** Names Finder or git would trip on; hidden folders count, since Finder wouldn't show them. */
export const folderNameProblem = (name: string): boolean =>
  name !== name.trim() || name.startsWith(".") || /[/:\0]/.test(name);
