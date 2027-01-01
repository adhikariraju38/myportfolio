import {
  errorResponse,
  logServerError,
  parseBody,
  successResponse,
  withAdminAuth,
} from "@/lib/api-helpers";
import { buildCards, compareCards } from "@/lib/profile/linkedin";
import { loadProfile } from "@/lib/profile/load";
import {
  confirmLinkedIn,
  getSyncState,
  isReadmeSyncEnabled,
  syncReadme,
} from "@/lib/profile/sync";
import { profileSyncActionSchema } from "@/lib/validations";

async function readStatus() {
  const [profile, github, linkedin] = await Promise.all([
    loadProfile(),
    getSyncState("github"),
    getSyncState("linkedin"),
  ]);
  return {
    github: {
      enabled: isReadmeSyncEnabled(),
      status: github?.status ?? "",
      message: github?.message ?? "",
      syncedAt: github?.syncedAt?.toISOString() ?? null,
    },
    cards: compareCards(buildCards(profile), linkedin?.snapshot ?? {}),
  };
}

export const GET = withAdminAuth(async () => {
  try {
    return successResponse(await readStatus());
  } catch (err) {
    logServerError("profile-sync.get", err);
    return errorResponse("Failed to load", 500);
  }
});

export const POST = withAdminAuth(async (req) => {
  const parsed = await parseBody(req, profileSyncActionSchema);
  if (!parsed.success) return parsed.response;
  try {
    if (parsed.data.action === "sync-github") {
      const result = await syncReadme();
      if (result === "disabled") {
        return errorResponse("README sync only runs on the live site, once its token is set", 400);
      }
      return successResponse(await readStatus());
    }

    await confirmLinkedIn(parsed.data.keys);
    return successResponse(await readStatus());
  } catch (err) {
    logServerError("profile-sync.post", err);
    return errorResponse("Update failed", 500);
  }
});
