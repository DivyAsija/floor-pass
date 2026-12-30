import { visitor } from "@/lib/auth";
import { configured } from "@/db";
import { catalog, reply, error, jsonBody, offline } from "@/lib/catalog";
import { modify, register, roster } from "@/lib/roster";
import { submissionError } from "@/lib/lineup";
export const dynamic = "force-dynamic";
export async function GET() {
  const session = await visitor();
  try {
    return reply({ passes: session && configured() ? await roster(session) : [] });
  } catch {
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
    return offline();
  }
}
export async function PATCH(req: Request) {
  const v = await jsonBody(req),
    session = await visitor();
  if (!session || typeof v?.id !== "string" || !["cancel", "optout"].includes(v.action))
    return error("Pass not found.", 404);
  try {
    if (!(await modify(v.id, session, v.action))) return error("Pass not found.", 404);
    return reply({ passes: await roster(session) });
  } catch {
    return offline();
  }
}
