import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { syncState } from "@/lib/db/schema";
import { logServerError } from "@/lib/api-helpers";
import { commitReadme, GitHubError } from "./github";
import { buildCards, compareCards, confirmCards } from "./linkedin";
import { loadProfile } from "./load";
import { buildReadme } from "./readme";

function target(): { token: string; repo: string } | null {
  // Previews and local development share the live database, so only the
  // production deployment may write to the public README.
  if (process.env.VERCEL_ENV !== "production") return null;
  const token = process.env.VERCEL_GITHUB_FINE_GRAINED_TOKEN;
  const repo = process.env.GITHUB_README_REPO;
  return token && repo ? { token, repo } : null;
}

export function isReadmeSyncEnabled(): boolean {
  return target() !== null;
}

export async function getSyncState(key: "github" | "linkedin") {
  const [row] = await db.select().from(syncState).where(eq(syncState.key, key)).limit(1);
  return row ?? null;
}

/** Records what LinkedIn now shows, so only later changes are listed again. */
export async function confirmLinkedIn(keys: string[] | "all"): Promise<void> {
  const cards = buildCards(await loadProfile());
  // Locked so confirming two cards quickly can't lose one of them.
  await db.transaction(async (tx) => {
    await tx.insert(syncState).values({ key: "linkedin" }).onConflictDoNothing();
    const [row] = await tx
      .select()
      .from(syncState)
      .where(eq(syncState.key, "linkedin"))
      .for("update");
    const snapshot = row?.snapshot ?? {};
    const all = compareCards(cards, snapshot).map((c) => c.key);
    await tx
      .update(syncState)
      .set({
        status: "ok",
        snapshot: confirmCards(cards, snapshot, keys === "all" ? all : keys),
        syncedAt: new Date(),
      })
      .where(eq(syncState.key, "linkedin"));
  });
}

async function recordGithub(status: "ok" | "failed", message: string): Promise<void> {
  const values = { status, message, ...(status === "ok" ? { syncedAt: new Date() } : {}) };
  await db
    .insert(syncState)
    .values({ key: "github", ...values })
    .onConflictDoUpdate({ target: syncState.key, set: { ...values, updatedAt: new Date() } });
}

/** Never throws: a GitHub problem must not break saving in the admin. */
export async function syncReadme(): Promise<"ok" | "failed" | "disabled"> {
  const to = target();
  if (!to) return "disabled";
  try {
    const result = await commitReadme(to, async () => buildReadme(await loadProfile()));
    await recordGithub("ok", result === "committed" ? "README updated" : "README already up to date");
    return "ok";
  } catch (err) {
    logServerError("readme-sync", err);
    const message =
      err instanceof GitHubError ? err.hint : "The README could not be updated. It will be retried.";
    await recordGithub("failed", message).catch((e) => logServerError("readme-sync.record", e));
    return "failed";
  }
}
