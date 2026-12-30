import { getDb, transaction } from "@/db";
import { randomUUID, randomBytes } from "node:crypto";
import {
  canCustomerCancel,
  cancelCutoff,
  cleanPhone,
  formatCancelDeadline,
  type Guest,
  type Party,
  type Pass,
} from "./lineup";

function cancelFields(effectiveParty: Party, cancelled: boolean) {
  const hasDeadline = cancelCutoff(effectiveParty) !== null;
  return {
    canCancel: !cancelled && canCustomerCancel(effectiveParty),
    cancelDeadlineLabel: hasDeadline ? formatCancelDeadline(effectiveParty) : "",
  };
}

export async function roster(session: string, manager = false): Promise<Pass[]> {
  const db = await getDb();
  const query = `SELECT b.id,b.pass,b.party_id,b.party_snapshot AS party,b.created_at,b.cancelled_at,
 b.promo_opt_in_at IS NOT NULL AND b.promo_opt_out_at IS NULL AND b.cancelled_at IS NULL AS promotions,
 json_agg(json_build_object('name',g.full_name,'phone',g.mobile,'age',g.age::text,'gender',g.gender) ORDER BY g.position) AS guests
 FROM fp_bookings b JOIN fp_guests g ON b.id=g.booking_id
 ${manager ? "" : "WHERE b.visitor=$1"} GROUP BY b.id ORDER BY b.created_at DESC`;
  const { rows } = await db.query(query, manager ? [] : [session]);
  const liveParties = new Map<string, Party>();
  if (!manager && rows.length) {
    const ids = [...new Set(rows.map((r) => String(r.party_id)))];
    const { rows: partyRows } = await db.query<{ id: string; details: Party }>(
      "SELECT id, details FROM fp_parties WHERE id = ANY($1::text[])",
      [ids],
    );
    for (const pr of partyRows) liveParties.set(pr.id, pr.details);
  }
  return rows.map((r) => {
    const cancelled = r.cancelled_at?.getTime() ?? null;
    const effectiveParty = liveParties.get(String(r.party_id)) ?? (r.party as Party);
    return {
      id: r.id,
      pass: r.pass,
      party: r.party,
      created: r.created_at.getTime(),
      cancelled,
      promotions: r.promotions,
      guests: manager ? r.guests : r.guests.map(mask),
      ...cancelFields(effectiveParty, cancelled !== null),
    };
  });
}
function mask(g: Guest) {
  return { name: g.name.trim(), phone: "•••• " + cleanPhone(g.phone).slice(-4), age: "", gender: "" };
}
export async function register(
  session: string,
  p: Party,
  people: Guest[],
  promotions: boolean,
): Promise<Pass> {
  const id = randomUUID();
  const pass = "FP-" + randomBytes(6).toString("hex").toUpperCase();
  const members = people.map((g, i) => ({
    position: i,
    name: g.name.trim(),
    phone: cleanPhone(g.phone),
    age: Number(g.age),
    gender: g.gender,
  }));
  const created = await transaction(async (tx) => {
    const { rows } = await tx.query(
      `INSERT INTO fp_bookings(id,pass,visitor,party_id,party_snapshot,promo_opt_in_at)
   VALUES($1,$2,$3,$4,$5,CASE WHEN $6::boolean THEN now() ELSE NULL END) RETURNING created_at`,
      [id, pass, session, p.id, JSON.stringify(p), promotions],
    );
    // The partial group rolls back automatically if any phone is already registered.
    await tx.query(
      `INSERT INTO fp_guests(booking_id,position,full_name,mobile,age,gender,active_party_id)
    SELECT $1,x.position,x.name,x.phone,x.age,x.gender,$2 FROM jsonb_to_recordset($3::jsonb)
    AS x(position int,name text,phone text,age int,gender text) ORDER BY x.phone`,
      [id, p.id, JSON.stringify(members)],
    );
    return rows[0].created_at.getTime();
  });
  return {
    id,
    pass,
    party: p,
    created,
    promotions,
    cancelled: null,
    guests: people.map(mask),
    ...cancelFields(p, false),
  };
}
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

export async function cancelCustomerPass(
  id: string,
  session: string,
): Promise<"ok" | "not_found" | "not_allowed" | "expired"> {
  if (typeof id !== "string" || !uuidPattern.test(id)) return "not_found";
  return transaction(async (tx) => {
    const { rows } = await tx.query<{
      party_id: string;
      party_snapshot: Party;
      cancelled_at: Date | null;
    }>(
      "SELECT party_id, party_snapshot, cancelled_at FROM fp_bookings WHERE id=$1 AND visitor=$2 FOR UPDATE",
      [id, session],
    );
    if (!rows.length) return "not_found";
    if (rows[0].cancelled_at) return "ok";
    const { rows: partyRows } = await tx.query<{ details: Party }>(
      "SELECT details FROM fp_parties WHERE id=$1",
      [rows[0].party_id],
    );
    const effectiveParty = partyRows[0]?.details ?? rows[0].party_snapshot;
    const deadline = cancelCutoff(effectiveParty);
    if (deadline === null) return "not_allowed";
    if (Date.now() >= deadline) return "expired";
    // Do not withdraw promotional consent on end-user cancellation (Rule 1).
    await tx.query("UPDATE fp_bookings SET cancelled_at=now() WHERE id=$1", [id]);
    await tx.query("UPDATE fp_guests SET active_party_id=NULL WHERE booking_id=$1", [id]);
    return "ok";
  });
}

export async function modify(
  id: string,
  session: string,
  action: "cancel" | "optout",
  manager = false,
) {
  if (typeof id !== "string" || !uuidPattern.test(id)) return false;
  return transaction(async (tx) => {
    const cancelled = action === "cancel";
    const { rowCount } = await tx.query(
      `UPDATE fp_bookings SET
    cancelled_at=CASE WHEN $3::boolean THEN COALESCE(cancelled_at,now()) ELSE cancelled_at END,
    promo_opt_out_at=CASE WHEN promo_opt_in_at IS NOT NULL THEN COALESCE(promo_opt_out_at,now()) ELSE NULL END
    WHERE id=$1 AND (visitor=$2 OR $4::boolean)`,
      [id, session, cancelled, manager],
    );
    if (!rowCount) return false;
    if (cancelled)
      await tx.query("UPDATE fp_guests SET active_party_id=NULL WHERE booking_id=$1", [id]);
    return true;
  });
}
