import { errorResponse, logServerError } from "@/lib/api-helpers";
import { renderCv } from "@/lib/profile/cv";
import { loadProfile } from "@/lib/profile/load";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const profile = await loadProfile();
    const pdf = await renderCv(profile);
    const filename = `${profile.name.replace(/[^A-Za-z0-9]+/g, "_")}_CV.pdf`;
    return new Response(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
      },
    });
  } catch (err) {
    logServerError("cv", err);
    return errorResponse("The CV is unavailable right now. Please try again shortly.", 503);
  }
}
