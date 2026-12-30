export type Artist = {
  name: string;
  genre: string;
  photo: string;
  bio?: string;
  headliner?: boolean;
};
export type Party = {
  id: string;
  title: string;
  date: string;
  time: string;
  until: string;
  venue: string;
  age: number;
  genre: string;
  lineup: Artist[];
  image: string;
  description: string;
  sample: boolean;
  hidden?: boolean;
  allowCancel?: boolean;
  cancelDate?: string;
  cancelTime?: string;
};
export type Guest = { name: string; phone: string; age: string; gender: string };
export type Pass = {
  id: string;
  pass: string;
  party: Party;
  created: number;
  cancelled: number | null;
  promotions: boolean;
  guests: Guest[];
  canCancel?: boolean;
  cancelDeadlineLabel?: string;
};
export const genders = ["Female", "Male", "Other"];
export const covers = ["floor", "red", "blue", "amber"].map((name) => "/photos/" + name + ".webp");
const acts: Artist[] = [
  {
    name: "Ira K",
    genre: "Hard techno",
    photo: "/photos/ira.webp",
    bio: "Rolling percussion and sharp industrial breaks, with a soft spot for old-school Schranz.",
  },
  {
    name: "KØRE",
    genre: "Schranz",
    photo: "/photos/krx.webp",
    bio: "Fast, distorted kick drums cut through tightly looped percussion. Expect a set that keeps picking up speed.",
  },
  {
    name: "Maya V",
    genre: "Afro house",
    photo: "/photos/maya.webp",
    bio: "Vocal cuts, warm basslines and a steady Afro house groove made for the transition from sunset to night.",
  },
  {
    name: "Neel Arka",
    genre: "Melodic techno",
    photo: "/photos/neel.webp",
    bio: "Long, patient builds with layered synths and pulsing bass. Neel moves between progressive house and melodic techno.",
  },
];
export const samples: Party[] = [
  {
    id: "demo-nightshift",
    title: "Nightshift",
    date: "2027-01-08",
    time: "21:00",
    until: "22:00",
    venue: "District 78, Indore",
    genre: "Hard techno",
    age: 21,
    lineup: [acts[0], { ...acts[1], headliner: true }],
    image: covers[0],
    sample: true,
    description:
      "Ira K opens the night with driving industrial techno. KØRE takes over for a fast, percussion-heavy closing set.",
  },
  {
    id: "demo-redline",
    title: "Redline",
    date: "2027-01-09",
    time: "20:30",
    until: "21:30",
    venue: "Vault Club, Indore",
    genre: "Schranz",
    age: 21,
    lineup: [{ ...acts[1], headliner: true }],
    image: covers[1],
    sample: true,
    description:
      "A full night of Schranz with KØRE. Expect rough-edged drums, relentless loops and a stripped-back red light show.",
  },
  {
    id: "demo-phase",
    title: "Phase Shift",
    date: "2027-01-16",
    time: "21:00",
    until: "22:30",
    venue: "Orbit Room, Indore",
    genre: "Melodic techno",
    age: 21,
    lineup: [{ ...acts[3], headliner: true }, acts[0]],
    image: covers[2],
    sample: true,
    description:
      "Neel Arka brings sweeping synths and slow-building melodies to Orbit Room before Ira K takes the closing slot.",
  },
  {
    id: "demo-solar",
    title: "Solar State",
    date: "2027-01-23",
    time: "17:30",
    until: "19:00",
    venue: "Aero Terrace, Indore",
    genre: "Afro house",
    age: 21,
    lineup: [{ ...acts[2], headliner: true }],
    image: covers[3],
    sample: true,
    description:
      "Maya V plays the terrace from golden hour into the evening. A rooftop session built around Afro house rhythms and warm, soulful vocals.",
  },
];
export function artistsOf(list: Party[]) {
  const unique = new Map<string, Artist>();
  for (const party of list)
    for (const a of party.lineup)
      if (!unique.has(a.name.toLowerCase())) unique.set(a.name.toLowerCase(), a);
  return Array.from(unique.values());
}
export function headlinersOf(p: Party) {
  return p.lineup.filter((a) => a.headliner && a.name.trim());
}
export function orderedLineup(p: Party) {
  return [...p.lineup.filter((a) => a.headliner), ...p.lineup.filter((a) => !a.headliner)];
}
export function isValidCalendarDate(date: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) return false;
  const [y, m, d] = date.split("-").map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return parsed.getUTCFullYear() === y && parsed.getUTCMonth() === m - 1 && parsed.getUTCDate() === d;
}
export function when(p: Party) {
  return new Date(p.date + "T" + p.time + ":00+05:30").valueOf();
}
export function cutoff(p: Party) {
  return new Date(p.date + "T" + p.until + ":00+05:30").valueOf() + (p.until < p.time ? 86400000 : 0);
}
export function cancelCutoff(p: Party): number | null {
  if (!p.allowCancel || !p.cancelDate || !p.cancelTime) return null;
  if (!isValidCalendarDate(p.cancelDate) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(p.cancelTime))
    return null;
  const ts = new Date(`${p.cancelDate}T${p.cancelTime}:00+05:30`).valueOf();
  return Number.isFinite(ts) ? ts : null;
}
export function canCustomerCancel(p: Party, now = Date.now()): boolean {
  const deadline = cancelCutoff(p);
  return deadline !== null && now < deadline;
}
export function formatCancelDeadline(p: Party): string {
  const ts = cancelCutoff(p);
  if (ts === null) return "";
  return (
    new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(ts)) + " IST"
  );
}
// Keep the demo useful after the initial dates without moving active guest lists.
export function demoParties(now = Date.now()): Party[] {
  const cycle = 28 * 86400000;
  return samples
    .map((p) => {
      if (cutoff(p) > now) return p;
      const periods = 1 + Math.floor((now - cutoff(p)) / cycle);
      const date = new Date(Date.parse(p.date) + periods * cycle).toISOString().slice(0, 10);
      return { ...p, date, id: p.id + "-" + date };
    })
    .sort((a, b) => when(a) - when(b));
}
export function day(p: Party, full = false) {
  const d = new Date(when(p));
  return (
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      weekday: full ? "long" : "short",
    }).format(d) +
    ", " +
    Number(p.date.slice(-2)) +
    " " +
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      month: full ? "long" : "short",
    }).format(d) +
    (full ? " " + p.date.slice(0, 4) : "")
  );
}
export function clock(str: string) {
  const h = Number(str.split(":")[0]);
  return (h % 12 || 12) + ":" + str.slice(3, 5) + (h < 12 ? " AM" : " PM");
}
export function cleanPhone(phone: string) {
  const n = phone.replace(/[() .-]/g, "");
  if (/^(?:\+?91|0)?[6-9]\d{9}$/.test(n)) return "+91" + n.slice(-10);
  if (/^\+[1-9]\d{7,14}$/.test(n) && !n.startsWith("+91")) return n;
  return "";
}
export function emptyGuest(): Guest {
  return { name: "", phone: "", age: "", gender: "" };
}
export const groupTerms =
  "For two guests, Guest 2 must be female. Groups of three or more must include at least one female guest.";
export const cancellation =
  "Floor Pass may cancel entry if your group or guest details do not match at the door.";
export const promoText =
  "I agree to receive Floor Pass party promotions by SMS or WhatsApp on my number.";
export function groupError(guests: Guest[]) {
  if (guests.length < 2) return "";
  const male = guests.filter((g) => g.gender === "Male").length;
  if (guests.length === 2 && male === 2)
    return "Two male guests cannot register as a pair. Guest 2 must be female.";
  if (guests.length === 2 && guests[1].gender && guests[1].gender !== "Female")
    return "For two-person bookings, Guest 2 must be female.";
  if (guests.every((g) => g.gender) && !guests.some((g) => g.gender === "Female"))
    return "Your group needs at least one female guest.";
  return "";
}
export function validate(guests: Guest[], minAge: number) {
  const errors: Record<string, string> = {};
  if (!guests.length) errors.group = "Please add a guest.";
  const phones = new Set<string>();
  guests.forEach((g, i) => {
    if (
      !g.name.trim() ||
      !/[\p{L}]/u.test(g.name) ||
      g.name.trim().length > 90 ||
      /[\u0000-\u001F\u007F]/.test(g.name)
    )
      errors[i + "-name"] = "Enter the name on your ID.";
    const n = cleanPhone(g.phone);
    if (!n) errors[i + "-phone"] = "Enter a 10-digit Indian mobile or include your country code.";
    else if (phones.has(n)) errors[i + "-phone"] = "Use a different mobile number for each guest.";
    phones.add(n);
    if (!/^\d{1,3}$/.test(g.age) || Number(g.age) < 1 || Number(g.age) > 120)
      errors[i + "-age"] = "Enter a valid age in years.";
    else if (Number(g.age) < minAge)
      errors[i + "-age"] = "This party is for ages " + minAge + " and up.";
    if (!genders.includes(g.gender)) errors[i + "-gender"] = "Choose a gender.";
  });
  const policy = groupError(guests);
  if (policy) errors.group = policy;
  return errors;
}
export function submissionError(data: unknown, party: Party, now = Date.now()) {
  if (party.hidden || cutoff(party) <= now) return "This guest list has closed.";
  if (!data || typeof data !== "object") return "Check your booking details.";
  const v = data as { guests: Guest[]; mode: string; agreed: boolean; promotions: boolean };
  if (
    !Array.isArray(v.guests) ||
    !v.guests.length ||
    v.guests.some(
      (g) =>
        !g ||
        typeof g !== "object" ||
        ["name", "phone", "age", "gender"].some((k) => typeof g[k as keyof Guest] !== "string"),
    )
  )
    return "Enter each guest’s name, phone, age and gender.";
  if (!((v.mode === "solo" && v.guests.length === 1) || (v.mode === "group" && v.guests.length >= 2)))
    return "Choose solo for one guest or add at least two people for a group.";
  const errors = validate(v.guests, party.age);
  if (Object.keys(errors).length) return errors.group || Object.values(errors)[0];
  if (v.agreed !== true) return "Please confirm the guest details and entry rules.";
  if (typeof v.promotions !== "boolean") return "Please check your promotional preference.";
  return "";
}
