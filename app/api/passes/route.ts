import { visitor } from "@/lib/auth";
import { configured } from "@/db";
import { catalog, reply, error, jsonBody, offline } from "@/lib/catalog";
import { cancelCustomerPass, register, roster } from "@/lib/roster";
import { submissionError } from "@/lib/lineup";
export const dynamic = "force-dynamic";
export async function GET() {
  const session = await visitor();
  try {
    return reply({ passes: session && configured() ? await roster(session) : [] });
  } catch (e) {
    console.error("Failed to fetch passes:", e);
    return offline();
  }
}
export async function POST(req: Request) {
  const v = await jsonBody(req);
  if (typeof v?.partyId !== "string") return error("Please select an event.");
  if (!configured())
    return error("This preview is read-only until the organizer connects a database.", 503);
  try {
    const party = (await catalog()).find((p) => p.id === v.partyId);
    if (!party) return error("This party is no longer taking registrations.", 409);
    const reason = submissionError(v, party);
    if (reason) return error(reason);
    const pass = await register(await visitor(true), party, v.guests, v.promotions);
    return reply({ pass }, 201);
  } catch (e) {
    if ((e as { code?: string }).code === "23505")
      return error("Check the mobile numbers. A guest may already be registered for this party.", 409);
    console.error("Failed to register pass:", e);
    return offline();
  }
}
export async function PATCH(req: Request) {
  const v = await jsonBody(req),
    session = await visitor();
  if (!session || typeof v?.id !== "string") return error("Pass not found.", 404);
  if (v.action === "optout")
    return error("Promotional preferences cannot be changed from a pass.", 403);
  if (v.action !== "cancel") return error("This action is not allowed.", 403);
  try {
    const outcome = await cancelCustomerPass(v.id, session);
    if (outcome === "not_found") return error("Pass not found.", 404);
    if (outcome === "not_allowed")
      return error("Cancellation is not enabled for this event.", 403);
    if (outcome === "expired")
      return error("The cancellation window for this pass has closed.", 403);
    return reply({ passes: await roster(session) });
  } catch (e) {
    console.error("Failed to cancel pass:", e);
    return offline();
  }
}
