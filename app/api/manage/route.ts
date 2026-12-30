import { getDb } from "@/db";
import { isOwner } from "@/lib/auth";
import { catalog, jsonBody, error, offline, reply } from "@/lib/catalog";
import { modify, roster } from "@/lib/roster";
import {
  cancelCutoff,
  covers,
  cutoff,
  isValidCalendarDate,
  when,
  type Party,
  type Artist,
} from "@/lib/lineup";
export const dynamic = "force-dynamic";
const denied = () => error("Only the Floor Pass owner can manage guest lists.", 403);
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
function isUuid(s: unknown): s is string {
  return typeof s === "string" && uuidPattern.test(s);
}
export async function GET() {
  if (!(await isOwner())) return denied();
  try {
    const [events, passes] = await Promise.all([catalog(true), roster("", true)]);
    return reply({ events, passes });
  } catch (e) {
    console.error("Failed to load organizer dashboard:", e);
    return offline();
  }
}
function photo(p: unknown) {
  return typeof p === "string" &&
    (covers.includes(p) ||
      /^\/api\/image\?id=[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(p))
    ? p
    : "";
}
function trim(s: unknown, max = 100) {
  return typeof s === "string" ? s.trim().slice(0, max) : "";
}
export async function POST(req: Request) {
  if (!(await isOwner())) return denied();
  const data = await jsonBody(req);
  if (!data) return error("Invalid request.");
  try {
    if (data.action === "cancel" && typeof data.id === "string") {
      if (!(await modify(data.id, "", "cancel", true))) return error("Pass not found.", 404);
      return reply({ success: true });
    }
    if (data.action === "visibility" && isUuid(data.id) && typeof data.hidden === "boolean") {
      const db = await getDb();
      const { rows } = await db.query<{ details: Party }>(
        "SELECT details FROM fp_parties WHERE id=$1",
        [data.id],
      );
      if (!rows.length) return error("Party not found.", 404);
      const updated: Party = { ...rows[0].details, hidden: data.hidden };
      if (!updated.hidden && cutoff(updated) <= Date.now())
        return error("This guest list has already closed. Update the event date/times before showing it.");
      await db.query("UPDATE fp_parties SET details=$1,updated_at=now() WHERE id=$2", [
        JSON.stringify(updated),
        data.id,
      ]);
      return reply({ success: true, event: updated });
    }
    const p = data.event;
    if (!p || !Array.isArray(p.lineup)) return error("Check the party details.");
    const lineup: Artist[] = p.lineup
      .slice(0, 50)
      .map((a: Artist) => ({
        name: trim(a?.name, 60),
        genre: trim(a?.genre, 60) || trim(p.genre, 60),
        photo: photo(a?.photo),
        bio: trim(a?.bio, 450),
        headliner: !!a?.headliner,
      }))
      .filter((a: Artist) => a.name);
    const hasExistingId = p.id !== "" && p.id !== undefined && p.id !== null;
    if (hasExistingId && !isUuid(p.id)) return error("Party not found.", 404);
    const event: Party = {
      id: hasExistingId ? p.id : crypto.randomUUID(),
      title: trim(p.title, 55),
      venue: trim(p.venue),
      genre: trim(p.genre, 60),
      age: p.age,
      date: trim(p.date, 10),
      time: trim(p.time, 5),
      until: trim(p.until, 5),
      description: trim(p.description, 1200),
      lineup,
      image: photo(p.image) || covers[0],
      hidden: !!p.hidden,
      sample: false,
      allowCancel: !!p.allowCancel,
      ...(p.allowCancel
        ? { cancelDate: trim(p.cancelDate, 10), cancelTime: trim(p.cancelTime, 5) }
        : {}),
    };
    const validTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    if (
      !event.title ||
      !event.venue ||
      !event.genre ||
      !lineup.length ||
      !Number.isInteger(event.age) ||
      event.age < 1 ||
      event.age > 120 ||
      !validTime.test(event.time) ||
      !validTime.test(event.until) ||
      !isValidCalendarDate(event.date) ||
      !Number.isFinite(when(event))
    )
      return error("Enter a name, venue, genre, age, valid date, times and at least one artist.");
    if (event.allowCancel) {
      const deadline = cancelCutoff(event);
      if (deadline === null)
        return error("Enter a valid cancellation cutoff date and time (IST).");
      if (deadline > cutoff(event))
        return error("Cancellation cutoff must be on or before the guest-list cutoff.");
    }
    if (!event.hidden && cutoff(event) <= Date.now())
      return error("The guest list must close in the future.");
    const db = await getDb();
    if (hasExistingId) {
      const result = await db.query(
        "UPDATE fp_parties SET details=$1,updated_at=now() WHERE id=$2",
        [JSON.stringify(event), event.id],
      );
      if (!result.rowCount) return error("Party not found.", 404);
    } else {
      await db.query("INSERT INTO fp_parties(id,details) VALUES($1,$2)", [
        event.id,
        JSON.stringify(event),
      ]);
    }
    return reply({ success: true, event });
  } catch (e) {
    console.error("Failed to manage events/passes:", e);
    return offline();
  }
}
export async function DELETE(req: Request) {
  if (!(await isOwner())) return denied();
  const data = await jsonBody(req);
  if (!isUuid(data?.id)) return error("Party not found.", 404);
  try {
    const db = await getDb();
    const result = await db.query("DELETE FROM fp_parties WHERE id=$1", [data.id]);
    if (!result.rowCount) return error("Party not found.", 404);
    return reply({ success: true });
  } catch (e) {
    console.error("Failed to delete party:", e);
    return offline();
  }
}
