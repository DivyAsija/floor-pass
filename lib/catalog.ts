import { configured, getDb } from "@/db";
import { type Party, cutoff, demoParties, when } from "./lineup";
export async function catalog(admin = false): Promise<Party[]> {
  if (!configured()) return admin ? [] : demoParties();
  const { rows } = await (await getDb()).query<{ details: Party }>("SELECT details FROM fp_parties");
  const all = rows.map((row) => row.details).sort((a, b) => when(a) - when(b));
  if (admin) return all;
  if (!all.length) return demoParties();
  return all.filter((p) => !p.hidden && cutoff(p) > Date.now());
}
export function reply(result: unknown, status = 200) {
  return Response.json(result, {
    status,
    headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
export function error(message: string, status = 400) {
  return reply({ error: message }, status);
}
export function offline() {
  return error("Registration storage is unavailable. Please try again later.", 503);
}
export function sameSite(req: Request) {
  return req.headers.get("x-floor-pass") === "1" && req.headers.get("sec-fetch-site") !== "cross-site";
}
export async function jsonBody(req: Request) {
  if (!sameSite(req) || req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return null;
  if (Number(req.headers.get("content-length")) > 65536) return null;
  const s = await req.text();
  if (s.length > 65536) return null;
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
