import type { NextRequest } from "next/server";
import {
  errorResponse,
  hasBearerSecret,
  logServerError,
  parseBody,
  successResponse,
} from "@/lib/api-helpers";
import {
  AgentRequestError,
  applyOperations,
  pendingLinkedIn,
  readEditableProfile,
} from "@/lib/profile/agent";
import { confirmLinkedIn } from "@/lib/profile/sync";
import { agentRequestSchema } from "@/lib/validations";

export const dynamic = "force-dynamic";

const isAllowed = (req: NextRequest) => hasBearerSecret(req, process.env.AGENT_API_TOKEN);

/** All editable content, plus what still has to be pasted into LinkedIn. */
export async function GET(req: NextRequest): Promise<Response> {
  if (!isAllowed(req)) return errorResponse("Unauthorized", 401);
  try {
    const [content, linkedin] = await Promise.all([readEditableProfile(), pendingLinkedIn()]);
    return successResponse({ content, linkedin });
  } catch (err) {
    logServerError("agent.get", err);
    return errorResponse("Failed to load", 500);
  }
}

/** Applies a batch of changes in one transaction. See scripts/profile.ts for usage. */
export async function POST(req: NextRequest): Promise<Response> {
  if (!isAllowed(req)) return errorResponse("Unauthorized", 401);
  const parsed = await parseBody(req, agentRequestSchema);
  if (!parsed.success) return parsed.response;
  const { dryRun, operations, confirmLinkedIn: confirmed } = parsed.data;
  if (operations.length === 0 && !confirmed) return errorResponse("Nothing to do", 400);

  try {
    const outcome = operations.length ? await applyOperations(operations, dryRun) : null;
    if (confirmed && !dryRun) await confirmLinkedIn(confirmed);
    return successResponse({
      dryRun,
      results: outcome?.results ?? [],
      readme: outcome?.readme ?? null,
      linkedin: dryRun ? [] : await pendingLinkedIn(),
    });
  } catch (err) {
    if (err instanceof AgentRequestError) return errorResponse(err.message, 400);
    logServerError("agent.post", err);
    return errorResponse("The changes could not be saved. Nothing was changed.", 500);
  }
}
