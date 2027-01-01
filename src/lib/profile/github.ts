/** Minimal GitHub "contents" client. Kept free of app imports so it can be tested on its own. */
export interface ReadmeTarget {
  token: string;
  /** "owner/repo" */
  repo: string;
  fetchImpl?: typeof fetch;
}

const MAX_ATTEMPTS = 3;

export type CommitResult = "committed" | "unchanged";

/**
 * Commits the README only when its text differs. The current version is read
 * *before* `build` runs, so if two saves overlap the older one is rejected by
 * GitHub (409) and retried with fresh data instead of overwriting the newer one.
 */
export async function commitReadme(
  { token, repo, fetchImpl = fetch }: ReadmeTarget,
  build: () => Promise<string>,
): Promise<CommitResult> {
  const url = `https://api.github.com/repos/${repo}/contents/README.md`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "portfolio-readme-sync",
  };

  for (let attempt = 1; ; attempt++) {
    const current = await fetchImpl(url, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!current.ok && current.status !== 404) throw new GitHubError("read", current.status);
    const file = current.ok
      ? ((await current.json()) as { sha: string; content: string })
      : undefined;

    const next = await build();
    if (file && Buffer.from(file.content, "base64").toString("utf8") === next) return "unchanged";

    const saved = await fetchImpl(url, {
      method: "PUT",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "docs: sync profile from portfolio",
        content: Buffer.from(next, "utf8").toString("base64"),
        ...(file ? { sha: file.sha } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (saved.ok) return "committed";
    if (saved.status !== 409 || attempt === MAX_ATTEMPTS) throw new GitHubError("write", saved.status);
  }
}

export class GitHubError extends Error {
  constructor(
    action: "read" | "write",
    public readonly status: number,
  ) {
    super(`GitHub README ${action} failed (${status})`);
    this.name = "GitHubError";
  }

  /** Safe to show in the admin. */
  get hint(): string {
    if (this.status === 401) return "GitHub rejected the token. It may have expired.";
    if (this.status === 403 || this.status === 404)
      return "The token can't edit the README repository. It needs Contents: read and write.";
    return `GitHub returned an error (${this.status}). It will be retried automatically.`;
  }
}
