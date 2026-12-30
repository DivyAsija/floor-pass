import { getDb } from "@/db";
import { isOwner } from "@/lib/auth";
import { catalog, jsonBody, error, reply } from "@/lib/catalog";
import { modify, roster } from "@/lib/roster";
import { covers, cutoff, when, type Party, type Artist } from "@/lib/lineup";
export const dynamic = "force-dynamic";
const denied = () => error("Only the Floor Pass owner can manage guest lists.", 403);
export async function GET() {
  if (!(await isOwner())) return denied();
  const [events, passes] = await Promise.all([catalog(true), roster("", true)]);
  return reply({ events, passes });
}
function photo(p: unknown) {
  return typeof p === "string" && (covers.includes(p) || /^\/api\/image\?id=[a-f0-9-]{36}$/.test(p))
    ? p
    : "";
}
function trim(s: unknown, max = 100) {
  return typeof s === "string" ? s.trim().slice(0, max) : "";
}
export async function POST(req: Request) {
  if (!(await isOwner())) return denied();
  const data = await jsonBody(req);
  if (data?.action === "cancel" && typeof data.id === "string") {
    if (!(await modify(data.id, "", "cancel", true))) return error("Pass not found.", 404);
    return reply({ success: true });
  }
  const p = data?.event;
  if (!p || !Array.isArray(p.lineup)) return error("Check the party details.");
  const lineup: Artist[] = p.lineup
    .map((a: Artist) => ({
      name: trim(a?.name, 60),
      genre: trim(a?.genre, 60) || trim(p.genre, 60),
      photo: photo(a?.photo),
      bio: trim(a?.bio, 450),
    }))
    .filter((a: Artist) => a.name);
  const event: Party = {
    id: p.id || crypto.randomUUID(),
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
    !/^\d{4}-\d\d-\d\d$/.test(event.date) ||
    !Number.isFinite(when(event))
  )
    return error("Enter a name, venue, genre, age, date, times and at least one artist.");
  if (!event.hidden && cutoff(event) <= Date.now())
    return error("The guest list must close in the future.");
  const db = await getDb();
  if (p.id) {
    if (typeof p.id !== "string" || !/^[0-9a-f-]{36}$/.test(p.id))
      return error("Party not found.", 404);
    const result = await db.query("UPDATE fp_parties SET details=$1,updated_at=now() WHERE id=$2", [
      JSON.stringify(event),
      event.id,
    ]);
    if (!result.rowCount) return error("Party not found.", 404);
  } else {
    await db.query("INSERT INTO fp_parties(id,details) VALUES($1,$2)", [
      event.id,
      JSON.stringify(event),
    ]);
  }
  return reply({ success: true });
}
