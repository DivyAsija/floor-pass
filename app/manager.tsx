"use client";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  Ban,
  CalendarDays,
  Check,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic2,
  Pencil,
  Phone,
  Plus,
  Search,
  Star,
  Ticket,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  type Artist,
  type Party,
  type Pass,
  clock,
  covers,
  cutoff,
  day,
  formatCancelDeadline,
  headlinersOf,
} from "@/lib/lineup";
import { preparePhoto } from "./prepare-image";
import { PassCard } from "./pass-card";
import { message, request } from "./request";

type View = "overview" | "events" | "guests" | "contacts" | "artists";

type ContactRecord = {
  phone: string;
  name: string;
  age: string;
  gender: string;
  passesCount: number;
  activeCount: number;
  promoOptIn: boolean;
  promoDemo: boolean;
  lastCreated: number;
  lastEvent: string;
  lastEventDate: string;
  passIds: string[];
};

type ArtistSummary = Artist & {
  eventCount: number;
  headlinerCount: number;
  events: { id: string; title: string; date: string; headliner: boolean }[];
};

function emptyArtist(): Artist {
  return { name: "", genre: "", photo: "", bio: "", headliner: false };
}
function newParty(): Party {
  return {
    title: "",
    id: "",
    venue: "",
    date: "",
    time: "21:00",
    until: "22:00",
    age: 21,
    genre: "",
    lineup: [{ ...emptyArtist(), headliner: true }],
    image: covers[0],
    description: "",
    sample: false,
    allowCancel: false,
    cancelDate: "",
    cancelTime: "",
  };
}
function eventStatus(p: Party): "live" | "hidden" | "closed" {
  if (p.hidden) return "hidden";
  if (cutoff(p) <= Date.now()) return "closed";
  return "live";
}
function formatTimestamp(ms: number) {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(ms));
}
function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
function downloadCsv(filename: string, rows: string[][]) {
  const content = rows
    .map((r) =>
      r
        .map((f) => '"' + (/^[\s]*[\-+=@]/.test(f) ? "'" : "") + f.replaceAll('"', '""') + '"')
        .join(","),
    )
    .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8" }),
  );
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

function AdminDialog({
  children,
  close,
  wide = false,
}: {
  children: ReactNode;
  close: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      el.close();
      document.body.style.overflow = before;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="admin-dialog-title"
      className={wide ? "wide" : ""}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="panel">
        <button type="button" onClick={close} className="round close" aria-label="Close">
          <X size={19} />
        </button>
        {children}
      </div>
    </dialog>
  );
}

export function Manager({
  onSignOut,
  signingOut = false,
}: {
  onSignOut?: () => void;
  signingOut?: boolean;
}) {
  const [passes, setPasses] = useState<Pass[]>([]);
  const [events, setEvents] = useState<Party[]>([]);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [view, setView] = useState<View>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Filters
  const [globalSearch, setGlobalSearch] = useState("");
  const [eventFilterStatus, setEventFilterStatus] = useState<"all" | "live" | "hidden" | "closed">("all");
  const [chosenEvent, setChosenEvent] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "cancelled">("all");
  const [promoFilter, setPromoFilter] = useState<"all" | "yes" | "no">("all");
  const [contactGender, setContactGender] = useState<"all" | "Female" | "Male" | "Other">("all");
  const [contactPromo, setContactPromo] = useState<"all" | "yes" | "no">("all");

  // Modals / editor
  const [ed, setEd] = useState<Party | null>(null);
  const [viewedPass, setViewedPass] = useState<Pass | null>(null);
  const [viewedContact, setViewedContact] = useState<ContactRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Party | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Pass | null>(null);
  const [err, setErr] = useState("");
  const [notice, setNotice] = useState("");

  async function refresh() {
    const data = await request<{ events: Party[]; passes: Pass[] }>("manage");
    setPasses(data.passes);
    setEvents(data.events);
    setReady(true);
    setViewedPass((cur) => (cur ? data.passes.find((p) => p.id === cur.id) ?? null : null));
  }

  useEffect(() => {
    refresh().catch((e) => setErr(message(e)));
  }, []);

  function navigate(next: View) {
    setView(next);
    setEd(null);
    setSidebarOpen(false);
    setErr("");
  }

  async function cancelPass(id: string) {
    setPending(true);
    setErr("");
    setNotice("");
    try {
      await request("manage", "POST", { id, action: "cancel" });
      setCancelTarget(null);
      await refresh();
      setNotice("Pass cancelled. Guest mobile numbers are now released.");
    } catch (e) {
      setErr(message(e));
    } finally {
      setPending(false);
    }
  }

  async function toggleVisibility(party: Party) {
    setPending(true);
    setErr("");
    setNotice("");
    try {
      await request("manage", "POST", {
        action: "visibility",
        id: party.id,
        hidden: !party.hidden,
      });
      await refresh();
      setNotice(party.hidden ? `"${party.title}" is now live.` : `"${party.title}" is now hidden.`);
    } catch (e) {
      setErr(message(e));
    } finally {
      setPending(false);
    }
  }

  async function deleteEvent(party: Party) {
    setPending(true);
    setErr("");
    setNotice("");
    try {
      await request("manage", "DELETE", { id: party.id });
      setDeleteTarget(null);
      await refresh();
      setNotice(`"${party.title}" was deleted. Existing guest passes keep their saved snapshot.`);
    } catch (e) {
      setErr(message(e));
    } finally {
      setPending(false);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!ed) return;
    setPending(true);
    setErr("");
    setNotice("");
    try {
      const isEdit = !!ed.id;
      await request("manage", "POST", { event: ed });
      await refresh();
      setEd(null);
      setView("events");
      setNotice(isEdit ? `"${ed.title}" updated.` : `"${ed.title}" created.`);
    } catch (e) {
      setErr(message(e));
    } finally {
      setPending(false);
    }
  }

  async function upload(input: HTMLInputElement, done: (str: string) => void) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setPending(true);
    setErr("");
    try {
      const blob = await preparePhoto(file);
      const r = await fetch("/api/image", {
        method: "POST",
        body: blob,
        headers: { "X-Floor-Pass": "1" },
      });
      const data = (await r.json()) as { error?: string; path?: string };
      if (!r.ok || !data.path) throw new Error(data.error || "Upload failed.");
      done(data.path);
    } catch (e) {
      setErr(message(e));
    } finally {
      setPending(false);
    }
  }

  // Derived CRM records
  const contacts = useMemo<ContactRecord[]>(() => {
    const map = new Map<string, ContactRecord>();
    // Sort newest first so latest name/age/lastEvent wins
    const sorted = [...passes].sort((a, b) => b.created - a.created);
    for (const p of sorted) {
      p.guests.forEach((g, idx) => {
        const key = g.phone.trim();
        if (!key) return;
        const isLeadOptIn = idx === 0 && p.promotions && !p.cancelled;
        const existing = map.get(key);
        if (!existing) {
          map.set(key, {
            phone: key,
            name: g.name,
            age: g.age,
            gender: g.gender,
            passesCount: 1,
            activeCount: p.cancelled ? 0 : 1,
            promoOptIn: isLeadOptIn,
            promoDemo: isLeadOptIn && !!p.party.sample,
            lastCreated: p.created,
            lastEvent: p.party.title,
            lastEventDate: day(p.party),
            passIds: [p.id],
          });
        } else {
          if (!existing.passIds.includes(p.id)) {
            existing.passesCount += 1;
            if (!p.cancelled) existing.activeCount += 1;
            existing.passIds.push(p.id);
          }
          if (isLeadOptIn) {
            existing.promoOptIn = true;
            if (!p.party.sample) existing.promoDemo = false;
          }
        }
      });
    }
    return Array.from(map.values()).sort((a, b) => b.lastCreated - a.lastCreated);
  }, [passes]);

  const artistSummaries = useMemo<ArtistSummary[]>(() => {
    const map = new Map<string, ArtistSummary>();
    for (const ev of events) {
      for (const a of ev.lineup) {
        const key = a.name.trim().toLowerCase();
        if (!key) continue;
        const existing = map.get(key);
        if (!existing) {
          map.set(key, {
            ...a,
            eventCount: 1,
            headlinerCount: a.headliner ? 1 : 0,
            events: [{ id: ev.id, title: ev.title, date: day(ev), headliner: !!a.headliner }],
          });
        } else {
          existing.eventCount += 1;
          if (a.headliner) existing.headlinerCount += 1;
          if (!existing.photo && a.photo) existing.photo = a.photo;
          if (!existing.bio && a.bio) existing.bio = a.bio;
          existing.events.push({
            id: ev.id,
            title: ev.title,
            date: day(ev),
            headliner: !!a.headliner,
          });
        }
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.headlinerCount - a.headlinerCount || b.eventCount - a.eventCount,
    );
  }, [events]);

  const stats = useMemo(() => {
    const liveEvents = events.filter((p) => eventStatus(p) === "live").length;
    const hiddenEvents = events.filter((p) => p.hidden).length;
    const closedEvents = events.filter((p) => eventStatus(p) === "closed").length;
    const activePasses = passes.filter((p) => !p.cancelled);
    let totalGuests = 0;
    let female = 0;
    let male = 0;
    let other = 0;
    for (const p of activePasses) {
      totalGuests += p.guests.length;
      for (const g of p.guests) {
        if (g.gender === "Female") female++;
        else if (g.gender === "Male") male++;
        else other++;
      }
    }
    const promoOptIns = activePasses.filter((p) => p.promotions).length;
    return {
      liveEvents,
      hiddenEvents,
      closedEvents,
      activePasses: activePasses.length,
      totalGuests,
      promoOptIns,
      female,
      male,
      other,
    };
  }, [events, passes]);

  const eventCounts = useMemo(() => {
    const map = new Map<string, { passes: number; guests: number }>();
    for (const p of passes) {
      if (p.cancelled) continue;
      const cur = map.get(p.party.id) ?? { passes: 0, guests: 0 };
      map.set(p.party.id, { passes: cur.passes + 1, guests: cur.guests + p.guests.length });
    }
    return map;
  }, [passes]);

  const filterPartyOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const ev of events) map.set(ev.id, ev.title);
    for (const p of passes) if (!map.has(p.party.id)) map.set(p.party.id, p.party.title);
    return Array.from(map.entries());
  }, [events, passes]);

  const q = globalSearch.trim().toLowerCase();

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      const st = eventStatus(ev);
      if (eventFilterStatus !== "all" && st !== eventFilterStatus) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.venue.toLowerCase().includes(q) ||
        ev.genre.toLowerCase().includes(q) ||
        ev.lineup.some((a) => a.name.toLowerCase().includes(q))
      );
    });
  }, [events, eventFilterStatus, q]);

  const filteredPasses = useMemo(() => {
    return passes.filter((p) => {
      if (chosenEvent && p.party.id !== chosenEvent) return false;
      if (statusFilter === "active" && p.cancelled) return false;
      if (statusFilter === "cancelled" && !p.cancelled) return false;
      if (promoFilter === "yes" && (!p.promotions || p.cancelled)) return false;
      if (promoFilter === "no" && p.promotions && !p.cancelled) return false;
      if (!q) return true;
      return (
        p.pass.toLowerCase().includes(q) ||
        p.party.title.toLowerCase().includes(q) ||
        p.party.venue.toLowerCase().includes(q) ||
        p.guests.some(
          (g) => g.name.toLowerCase().includes(q) || g.phone.toLowerCase().includes(q),
        )
      );
    });
  }, [passes, chosenEvent, statusFilter, promoFilter, q]);

  const filteredContacts = useMemo(() => {
    return contacts.filter((c) => {
      if (contactGender !== "all" && c.gender !== contactGender) return false;
      if (contactPromo === "yes" && !c.promoOptIn) return false;
      if (contactPromo === "no" && c.promoOptIn) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.lastEvent.toLowerCase().includes(q)
      );
    });
  }, [contacts, contactGender, contactPromo, q]);

  const filteredArtists = useMemo(() => {
    if (!q) return artistSummaries;
    return artistSummaries.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.genre.toLowerCase().includes(q) ||
        a.events.some((ev) => ev.title.toLowerCase().includes(q)),
    );
  }, [artistSummaries, q]);

  function exportGuestsCsv() {
    const rows = [
      ["Pass", "Party", "Event date", "Sample", "Status", "Name", "Mobile", "Age", "Gender", "Promotions"],
    ];
    for (const p of filteredPasses)
      for (const [i, g] of p.guests.entries())
        rows.push([
          p.pass,
          p.party.title,
          p.party.date,
          p.party.sample ? "Yes" : "No",
          p.cancelled ? "Cancelled" : "Active",
          g.name,
          g.phone,
          g.age,
          g.gender,
          !i && p.promotions && !p.cancelled ? (p.party.sample ? "Test only" : "Yes") : "No",
        ]);
    downloadCsv("floor-pass-guest-list.csv", rows);
  }

  function exportContactsCsv() {
    const rows = [
      ["Name", "Mobile", "Age", "Gender", "Total Passes", "Active Passes", "Promo Opt-in", "Last Event"],
    ];
    for (const c of filteredContacts)
      rows.push([
        c.name,
        c.phone,
        c.age,
        c.gender,
        String(c.passesCount),
        String(c.activeCount),
        c.promoOptIn ? (c.promoDemo ? "Demo" : "Yes") : "No",
        c.lastEvent,
      ]);
    downloadCsv("floor-pass-contacts-crm.csv", rows);
  }

  function setField(values: Partial<Party>) {
    if (ed) setEd({ ...ed, ...values });
  }
  function setArtist(i: number, values: Partial<Artist>) {
    if (ed) setField({ lineup: ed.lineup.map((a, j) => (i === j ? { ...a, ...values } : a)) });
  }

  const viewTitle: Record<View, string> = {
    overview: "Overview",
    events: "Events",
    guests: "Guest lists",
    contacts: "Contacts",
    artists: "Artists",
  };

  const navItems: { id: View; label: string; icon: ReactNode; count?: number }[] = [
    { id: "overview", label: "Overview", icon: <LayoutDashboard size={18} /> },
    { id: "events", label: "Events", icon: <CalendarDays size={18} />, count: events.length },
    { id: "guests", label: "Guest lists", icon: <Ticket size={18} />, count: passes.length },
    { id: "contacts", label: "Contacts", icon: <Users size={18} />, count: contacts.length },
    { id: "artists", label: "Artists", icon: <Mic2 size={18} />, count: artistSummaries.length },
  ];

  const totalGender = Math.max(1, stats.female + stats.male + stats.other);

  return (
    <div className="crm-shell">
      {sidebarOpen && (
        <div
          className="crm-sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside className={"crm-sidebar " + (sidebarOpen ? "open" : "")}>
        <div className="crm-sidebar-brand">
          <a href="/" className="brand" aria-label="Floor Pass home">
            <img src="/fp.svg" alt="" className="fp" />
            <img src="/brand.svg" alt="Floor Pass" className="word" />
          </a>
          <span className="crm-tag">CRM</span>
        </div>

        <nav className="crm-nav" aria-label="CRM navigation">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={"crm-nav-item " + (!ed && view === item.id ? "active" : "")}
              onClick={() => navigate(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.count !== undefined && <em className="crm-nav-count">{item.count}</em>}
            </button>
          ))}
        </nav>

        <div className="crm-sidebar-footer">
          <a href="/" className="crm-nav-item subtle">
            <ExternalLink size={17} />
            <span>View live site</span>
          </a>
          {onSignOut && (
            <button
              type="button"
              className="crm-nav-item subtle"
              disabled={signingOut}
              onClick={onSignOut}
            >
              <LogOut size={17} />
              <span>{signingOut ? "Signing out…" : "Sign out"}</span>
            </button>
          )}
        </div>
      </aside>

      <div className="crm-body">
        <header className="crm-topbar">
          <div className="crm-topbar-left">
            <button
              type="button"
              className="icon-btn crm-menu-btn"
              aria-label="Open navigation"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={18} />
            </button>
            <div className="crm-breadcrumb">
              <span className="muted">CRM</span>
              <span className="crm-slash">/</span>
              <strong>{ed ? (ed.id ? "Edit event" : "New event") : viewTitle[view]}</strong>
            </div>
          </div>

          <div className="crm-topbar-right">
            {!ed && (
              <label className="crm-search">
                <Search size={15} />
                <input
                  type="search"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder="Search events, guests, phone, pass code…"
                  aria-label="Search CRM"
                />
                {globalSearch && (
                  <button
                    type="button"
                    className="crm-search-clear"
                    aria-label="Clear search"
                    onClick={() => setGlobalSearch("")}
                  >
                    <X size={14} />
                  </button>
                )}
              </label>
            )}
            {ed ? (
              <button
                type="button"
                className="outline crm-top-btn"
                disabled={pending}
                onClick={() => {
                  setEd(null);
                  setErr("");
                }}
              >
                <ArrowLeft size={16} />
                Back
              </button>
            ) : (
              <button
                type="button"
                className="primary crm-top-btn"
                disabled={pending}
                onClick={() => {
                  setErr("");
                  setNotice("");
                  setEd(newParty());
                }}
              >
                <Plus size={16} />
                New event
              </button>
            )}
          </div>
        </header>

        <div className="crm-main">
          {err && (
            <div className="issue crm-banner" role="alert">
              <span>{err}</span>
              <button type="button" onClick={() => setErr("")} aria-label="Dismiss error">
                <X size={15} />
              </button>
            </div>
          )}
          {notice && (
            <div className="notice crm-banner" role="status">
              <Check size={16} />
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice("")} aria-label="Dismiss notice">
                <X size={15} />
              </button>
            </div>
          )}

          {ed ? (
            <section className="crm-section">
              <div className="crm-page-head">
                <div>
                  <h1>{ed.id ? `Edit ${ed.title || "event"}` : "Create new event"}</h1>
                  <p className="crm-sub">
                    Configure event details, headliners, artwork, and guest cancellation rules.
                  </p>
                </div>
              </div>

              <form onSubmit={save} className="crm-editor-grid">
                <fieldset disabled={pending} className="crm-editor-col">
                  <div className="crm-card">
                    <div className="crm-card-head">
                      <h3>Event details</h3>
                    </div>
                    <div className="edit-fields">
                      <label className="field span-2">
                        Event name
                        <input
                          value={ed.title}
                          required
                          maxLength={55}
                          placeholder="e.g. Nightshift"
                          onChange={(e) => setField({ title: e.target.value })}
                        />
                      </label>
                      <label className="field">
                        Venue and city
                        <input
                          value={ed.venue}
                          required
                          maxLength={100}
                          placeholder="e.g. District 78, Indore"
                          onChange={(e) => setField({ venue: e.target.value })}
                        />
                      </label>
                      <label className="field">
                        Genre
                        <input
                          value={ed.genre}
                          required
                          maxLength={60}
                          placeholder="e.g. Hard techno"
                          onChange={(e) => setField({ genre: e.target.value })}
                        />
                      </label>
                      <label className="field">
                        Event date
                        <input
                          type="date"
                          required
                          value={ed.date}
                          onChange={(e) => setField({ date: e.target.value })}
                        />
                      </label>
                      <label className="field">
                        Minimum age
                        <input
                          type="number"
                          min={1}
                          max={120}
                          required
                          value={ed.age || ""}
                          onChange={(e) => setField({ age: Number(e.target.value) })}
                        />
                      </label>
                      <label className="field">
                        Doors open (IST)
                        <input
                          type="time"
                          value={ed.time}
                          required
                          onChange={(e) => setField({ time: e.target.value })}
                        />
                      </label>
                      <label className="field">
                        Guest list closes (IST)
                        <input
                          type="time"
                          value={ed.until}
                          required
                          onChange={(e) => setField({ until: e.target.value })}
                        />
                      </label>
                      <label className="field span-2">
                        About the event
                        <textarea
                          value={ed.description}
                          maxLength={1200}
                          rows={3}
                          placeholder="Vibe, set progression, door info…"
                          onChange={(e) => setField({ description: e.target.value })}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="crm-card">
                    <div className="crm-card-head">
                      <div>
                        <h3>Lineup & headliners</h3>
                        <p className="cell-sub">
                          Star an artist to highlight them as the headliner on cards, hero, and passes.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="outline crm-sm-btn"
                        onClick={() => setField({ lineup: [...ed.lineup, emptyArtist()] })}
                      >
                        <Plus size={15} />
                        Add artist
                      </button>
                    </div>

                    <div className="crm-artist-stack">
                      {ed.lineup.map((a, i) => (
                        <div
                          className={"artist-editor " + (a.headliner ? "is-headliner" : "")}
                          key={i}
                        >
                          <div className="row-between artist-editor-top">
                            <div className="artist-editor-label">
                              <h3>Artist {i + 1}</h3>
                              {a.headliner && (
                                <span className="headliner-badge">
                                  <Star size={11} fill="currentColor" />
                                  Headliner
                                </span>
                              )}
                            </div>
                            <div className="artist-editor-actions">
                              <button
                                type="button"
                                className={"headliner-toggle " + (a.headliner ? "on" : "")}
                                aria-pressed={!!a.headliner}
                                onClick={() => setArtist(i, { headliner: !a.headliner })}
                              >
                                <Star size={14} fill={a.headliner ? "currentColor" : "none"} />
                                {a.headliner ? "Headliner" : "Mark headliner"}
                              </button>
                              {ed.lineup.length > 1 && (
                                <button
                                  className="remove"
                                  type="button"
                                  onClick={() =>
                                    setField({ lineup: ed.lineup.filter((_, j) => j !== i) })
                                  }
                                >
                                  <Trash2 size={14} />
                                  Remove
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="edit-fields">
                            <label className="field">
                              Artist name
                              <input
                                required
                                value={a.name}
                                maxLength={60}
                                placeholder="e.g. KØRE"
                                onChange={(e) => setArtist(i, { name: e.target.value })}
                              />
                            </label>
                            <label className="field">
                              Genre
                              <input
                                value={a.genre}
                                placeholder={ed.genre || "Matches event genre"}
                                maxLength={60}
                                onChange={(e) => setArtist(i, { genre: e.target.value })}
                              />
                            </label>
                            <label className="field span-2">
                              Bio
                              <input
                                value={a.bio || ""}
                                maxLength={450}
                                placeholder="Short artist or set description"
                                onChange={(e) => setArtist(i, { bio: e.target.value })}
                              />
                            </label>
                            <label className="field span-2">
                              {a.photo ? "Change artist photo" : "Artist photo"}
                              <div className="artist-photo-input">
                                {a.photo && (
                                  <img src={a.photo} alt="" className="mini-thumb round-thumb" />
                                )}
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  onChange={(e) =>
                                    upload(e.currentTarget, (photo) => setArtist(i, { photo }))
                                  }
                                />
                              </div>
                            </label>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </fieldset>

                <fieldset disabled={pending} className="crm-editor-col">
                  <div className="crm-card">
                    <div className="crm-card-head">
                      <h3>Cover artwork</h3>
                    </div>
                    <div className="crm-cover-preview">
                      <img src={ed.image} alt="" />
                    </div>
                    <label className="field">
                      Upload custom cover (under 6 MB)
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => upload(e.currentTarget, (image) => setField({ image }))}
                      />
                    </label>
                    <div className="cover-choices">
                      {[...covers, ...(covers.includes(ed.image) ? [] : [ed.image])].map((c, i) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={"Cover " + (i + 1)}
                          aria-pressed={ed.image === c}
                          onClick={() => setField({ image: c })}
                        >
                          <img alt="" src={c} />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="crm-card">
                    <div className="crm-card-head">
                      <h3>Visibility & pass rules</h3>
                    </div>
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={!!ed.hidden}
                        onChange={(e) => setField({ hidden: e.target.checked })}
                      />
                      <span>Hide this listing and stop new registrations</span>
                    </label>

                    <div className="cancel-policy-box">
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={!!ed.allowCancel}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setField({
                              allowCancel: checked,
                              cancelDate: checked ? ed.cancelDate || ed.date : "",
                              cancelTime: checked ? ed.cancelTime || ed.time || "18:00" : "",
                            });
                          }}
                        />
                        <span>Allow guests to cancel their own pass before a cutoff time</span>
                      </label>
                      {ed.allowCancel ? (
                        <div className="edit-fields cancel-policy-fields">
                          <label className="field">
                            Cancellation cutoff date
                            <input
                              type="date"
                              required
                              value={ed.cancelDate || ""}
                              onChange={(e) => setField({ cancelDate: e.target.value })}
                            />
                          </label>
                          <label className="field">
                            Cutoff time (IST)
                            <input
                              type="time"
                              required
                              value={ed.cancelTime || ""}
                              onChange={(e) => setField({ cancelTime: e.target.value })}
                            />
                          </label>
                        </div>
                      ) : (
                        <p className="rules bottom-note">
                          Passes are non-cancellable by guests unless enabled here. Organizers can
                          always cancel passes.
                        </p>
                      )}
                    </div>

                    <p className="rules bottom-note">
                      Saving your first event replaces the sample listings on the public site.
                      Existing passes retain the details captured at registration.
                    </p>

                    <div className="crm-editor-submit">
                      <button className="primary block" type="submit">
                        <Check size={17} />
                        {pending ? "Saving…" : ed.id ? "Save changes" : "Create event"}
                      </button>
                      <button
                        type="button"
                        className="outline block"
                        onClick={() => {
                          setEd(null);
                          setErr("");
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </fieldset>
              </form>
            </section>
          ) : !ready && !err ? (
            <div className="crm-loading">Loading Floor Pass CRM…</div>
          ) : (
            <>
              {view === "overview" && (
                <section className="crm-section">
                  <div className="crm-page-head">
                    <div>
                      <h1>Overview</h1>
                      <p className="crm-sub">Live snapshot across events, guest lists, and CRM contacts.</p>
                    </div>
                  </div>

                  <div className="kpi-grid five">
                    <div className="kpi-card">
                      <span className="kpi-label">Live events</span>
                      <strong className="kpi-value">{stats.liveEvents}</strong>
                      <span className="kpi-sub">
                        {events.length} total
                        {stats.hiddenEvents ? ` · ${stats.hiddenEvents} hidden` : ""}
                      </span>
                    </div>
                    <div className="kpi-card">
                      <span className="kpi-label">Active passes</span>
                      <strong className="kpi-value">{stats.activePasses}</strong>
                      <span className="kpi-sub">{passes.length} total records</span>
                    </div>
                    <div className="kpi-card">
                      <span className="kpi-label">Total guests</span>
                      <strong className="kpi-value">{stats.totalGuests}</strong>
                      <span className="kpi-sub">On active guest lists</span>
                    </div>
                    <div className="kpi-card">
                      <span className="kpi-label">CRM contacts</span>
                      <strong className="kpi-value">{contacts.length}</strong>
                      <span className="kpi-sub">Unique mobile numbers</span>
                    </div>
                    <div className="kpi-card accent">
                      <span className="kpi-label">Promo opt-ins</span>
                      <strong className="kpi-value">{stats.promoOptIns}</strong>
                      <span className="kpi-sub">Active SMS / WhatsApp</span>
                    </div>
                  </div>

                  <div className="crm-overview-grid">
                    <div className="crm-card">
                      <div className="crm-card-head">
                        <div>
                          <h3>Recent registrations</h3>
                          <p className="cell-sub">Latest guest list passes across all events</p>
                        </div>
                        <button
                          type="button"
                          className="textbtn"
                          onClick={() => navigate("guests")}
                        >
                          View all →
                        </button>
                      </div>
                      {!passes.length ? (
                        <div className="crm-empty-inline">No registrations yet.</div>
                      ) : (
                        <div className="table-wrap flat">
                          <table className="admin-table compact">
                            <thead>
                              <tr>
                                <th>Pass</th>
                                <th>Lead guest</th>
                                <th>Event</th>
                                <th>Status</th>
                                <th className="actions-col">View</th>
                              </tr>
                            </thead>
                            <tbody>
                              {passes.slice(0, 6).map((p) => (
                                <tr key={p.id} className={p.cancelled ? "row-cancelled" : ""}>
                                  <td className="mono-cell">
                                    <strong>{p.pass}</strong>
                                  </td>
                                  <td>
                                    <div>{p.guests[0]?.name || "—"}</div>
                                    <span className="cell-sub mono-cell">
                                      {p.guests[0]?.phone || "—"}
                                    </span>
                                  </td>
                                  <td>
                                    <div>{p.party.title}</div>
                                    <span className="cell-sub">
                                      {p.guests.length} {p.guests.length === 1 ? "guest" : "guests"}
                                      {p.party.sample ? " · Sample" : ""}
                                    </span>
                                  </td>
                                  <td>
                                    <span
                                      className={`status-pill ${p.cancelled ? "cancelled" : "live"}`}
                                    >
                                      {p.cancelled ? "Cancelled" : "Active"}
                                    </span>
                                  </td>
                                  <td className="actions-col">
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      title="View pass & QR"
                                      aria-label={`View pass ${p.pass}`}
                                      onClick={() => setViewedPass(p)}
                                    >
                                      <Eye size={15} />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    <div className="crm-overview-side">
                      <div className="crm-card">
                        <div className="crm-card-head">
                          <div>
                            <h3>Events</h3>
                            <p className="cell-sub">Quick access to live & draft parties</p>
                          </div>
                          <button
                            type="button"
                            className="textbtn"
                            onClick={() => navigate("events")}
                          >
                            Manage →
                          </button>
                        </div>
                        {!events.length ? (
                          <div className="crm-empty-inline">
                            <p>No saved events yet. Sample parties show on the site.</p>
                            <button
                              type="button"
                              className="primary crm-sm-btn"
                              onClick={() => setEd(newParty())}
                            >
                              <Plus size={15} />
                              Create first event
                            </button>
                          </div>
                        ) : (
                          <div className="crm-mini-list">
                            {events.slice(0, 5).map((ev) => {
                              const st = eventStatus(ev);
                              const counts = eventCounts.get(ev.id) ?? { passes: 0, guests: 0 };
                              return (
                                <div key={ev.id} className="crm-mini-row">
                                  <img src={ev.image} alt="" className="mini-thumb" />
                                  <div className="crm-mini-info">
                                    <strong>{ev.title}</strong>
                                    <span className="cell-sub">
                                      {day(ev)} · {counts.guests} guests
                                    </span>
                                  </div>
                                  <span className={`status-pill ${st}`}>
                                    {st === "live" ? "Live" : st === "hidden" ? "Hidden" : "Closed"}
                                  </span>
                                  <button
                                    type="button"
                                    className="icon-btn"
                                    aria-label={`Edit ${ev.title}`}
                                    onClick={() => setEd(ev)}
                                  >
                                    <Pencil size={14} />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="crm-card">
                        <div className="crm-card-head">
                          <h3>Guest mix</h3>
                          <span className="cell-sub">{stats.totalGuests} active guests</span>
                        </div>
                        <div className="crm-mix-bars">
                          {[
                            { label: "Female", value: stats.female, cls: "volt" },
                            { label: "Male", value: stats.male, cls: "neutral" },
                            { label: "Other", value: stats.other, cls: "dim" },
                          ].map((row) => (
                            <div key={row.label} className="crm-mix-row">
                              <div className="row-between">
                                <span>{row.label}</span>
                                <span className="mono-cell">
                                  {row.value} ({Math.round((row.value / totalGender) * 100)}%)
                                </span>
                              </div>
                              <div className="crm-bar-track">
                                <div
                                  className={`crm-bar-fill ${row.cls}`}
                                  style={{
                                    width: `${stats.totalGuests ? (row.value / totalGender) * 100 : 0}%`,
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {view === "events" && (
                <section className="crm-section">
                  <div className="crm-page-head">
                    <div>
                      <h1>Events</h1>
                      <p className="crm-sub">
                        Create, edit, hide, or delete events and manage headliners and cancellation windows.
                      </p>
                    </div>
                    <div className="crm-head-actions">
                      <select
                        aria-label="Filter events by status"
                        className="crm-select"
                        value={eventFilterStatus}
                        onChange={(e) =>
                          setEventFilterStatus(
                            e.target.value as "all" | "live" | "hidden" | "closed",
                          )
                        }
                      >
                        <option value="all">All statuses</option>
                        <option value="live">Live</option>
                        <option value="hidden">Hidden</option>
                        <option value="closed">Closed</option>
                      </select>
                      <button
                        type="button"
                        className="primary crm-top-btn"
                        onClick={() => {
                          setErr("");
                          setNotice("");
                          setEd(newParty());
                        }}
                      >
                        <Plus size={16} />
                        New event
                      </button>
                    </div>
                  </div>

                  {!filteredEvents.length ? (
                    <div className="crm-card crm-empty-state">
                      <CalendarDays size={32} />
                      <h3>{events.length ? "No matching events" : "No events created yet"}</h3>
                      <p>
                        {events.length
                          ? "Try clearing your search or status filter."
                          : "Sample parties appear on the public site until you create your first event."}
                      </p>
                      {!events.length && (
                        <button type="button" className="primary" onClick={() => setEd(newParty())}>
                          <Plus size={16} />
                          Create first event
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="table-wrap">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Event</th>
                            <th>Date & time</th>
                            <th>Venue</th>
                            <th>Headliner</th>
                            <th>Guests</th>
                            <th>Status & cancel rule</th>
                            <th className="actions-col">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredEvents.map((ev) => {
                            const status = eventStatus(ev);
                            const headliners = headlinersOf(ev);
                            const counts = eventCounts.get(ev.id) ?? { passes: 0, guests: 0 };
                            return (
                              <tr key={ev.id}>
                                <td>
                                  <div className="event-cell">
                                    <img src={ev.image} alt="" className="mini-thumb" />
                                    <div>
                                      <strong>{ev.title}</strong>
                                      <span className="cell-sub">
                                        {ev.genre} · {ev.age}+
                                      </span>
                                    </div>
                                  </div>
                                </td>
                                <td>
                                  <div>{day(ev)}</div>
                                  <span className="cell-sub">
                                    {clock(ev.time)} – {clock(ev.until)} IST
                                  </span>
                                </td>
                                <td>{ev.venue}</td>
                                <td>
                                  {headliners.length ? (
                                    <div className="headliner-list">
                                      {headliners.map((a, idx) => (
                                        <span className="headliner-badge" key={`${a.name}-${idx}`}>
                                          <Star size={11} fill="currentColor" />
                                          {a.name}
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className="muted">—</span>
                                  )}
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className="link-stat"
                                    onClick={() => {
                                      setChosenEvent(ev.id);
                                      navigate("guests");
                                    }}
                                  >
                                    {counts.guests} {counts.guests === 1 ? "guest" : "guests"}
                                    <span className="cell-sub">
                                      {counts.passes} {counts.passes === 1 ? "pass" : "passes"}
                                    </span>
                                  </button>
                                </td>
                                <td>
                                  <span className={`status-pill ${status}`}>
                                    {status === "live"
                                      ? "Live"
                                      : status === "hidden"
                                        ? "Hidden"
                                        : "Closed"}
                                  </span>
                                  <span className="cell-sub">
                                    {ev.allowCancel && formatCancelDeadline(ev)
                                      ? `Cancel until ${formatCancelDeadline(ev)}`
                                      : "No self-cancel"}
                                  </span>
                                </td>
                                <td className="actions-col">
                                  <div className="icon-actions">
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      title="Edit event"
                                      aria-label={`Edit ${ev.title}`}
                                      disabled={pending}
                                      onClick={() => {
                                        setErr("");
                                        setNotice("");
                                        setEd(ev);
                                      }}
                                    >
                                      <Pencil size={15} />
                                    </button>
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      title={ev.hidden ? "Show event" : "Hide event"}
                                      aria-label={`${ev.hidden ? "Show" : "Hide"} ${ev.title}`}
                                      disabled={pending}
                                      onClick={() => toggleVisibility(ev)}
                                    >
                                      {ev.hidden ? <Eye size={15} /> : <EyeOff size={15} />}
                                    </button>
                                    <button
                                      type="button"
                                      className="icon-btn danger"
                                      title="Delete event"
                                      aria-label={`Delete ${ev.title}`}
                                      disabled={pending}
                                      onClick={() => setDeleteTarget(ev)}
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}

              {view === "guests" && (
                <section className="crm-section">
                  <div className="crm-page-head">
                    <div>
                      <h1>Guest lists</h1>
                      <p className="crm-sub">
                        Inspect registrations, scan or view pass QR codes, download PDFs, and export CSVs.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!filteredPasses.length}
                      className="outline crm-top-btn"
                      onClick={exportGuestsCsv}
                    >
                      <Download size={16} />
                      Export CSV
                    </button>
                  </div>

                  <div className="crm-filter-bar">
                    <select
                      aria-label="Filter by event"
                      className="crm-select"
                      value={chosenEvent}
                      onChange={(e) => setChosenEvent(e.target.value)}
                    >
                      <option value="">All events</option>
                      {filterPartyOptions.map(([k, n]) => (
                        <option key={k} value={k}>
                          {n}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter by status"
                      className="crm-select"
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(e.target.value as "all" | "active" | "cancelled")
                      }
                    >
                      <option value="all">All statuses</option>
                      <option value="active">Active</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                    <select
                      aria-label="Filter by promo opt-in"
                      className="crm-select"
                      value={promoFilter}
                      onChange={(e) => setPromoFilter(e.target.value as "all" | "yes" | "no")}
                    >
                      <option value="all">All promo states</option>
                      <option value="yes">Opted in</option>
                      <option value="no">Not opted in</option>
                    </select>
                    {(chosenEvent || statusFilter !== "all" || promoFilter !== "all" || globalSearch) && (
                      <button
                        type="button"
                        className="textbtn"
                        onClick={() => {
                          setChosenEvent("");
                          setStatusFilter("all");
                          setPromoFilter("all");
                          setGlobalSearch("");
                        }}
                      >
                        Reset filters
                      </button>
                    )}
                    <span className="crm-result-count">
                      {filteredPasses.length} {filteredPasses.length === 1 ? "pass" : "passes"}
                    </span>
                  </div>

                  {!filteredPasses.length ? (
                    <div className="crm-card crm-empty-state">
                      <Ticket size={32} />
                      <h3>{passes.length ? "No matching passes" : "No registrations yet"}</h3>
                      <p>
                        {passes.length
                          ? "Try adjusting your search query or filters."
                          : "Guest list passes will appear here as guests register."}
                      </p>
                    </div>
                  ) : (
                    <div className="table-wrap">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Pass</th>
                            <th>Event</th>
                            <th>Lead guest</th>
                            <th>Group</th>
                            <th>Promo</th>
                            <th>Status</th>
                            <th className="actions-col">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredPasses.map((p) => {
                            const lead = p.guests[0];
                            const extra = p.guests.length - 1;
                            return (
                              <tr key={p.id} className={p.cancelled ? "row-cancelled" : ""}>
                                <td className="mono-cell">
                                  <strong>{p.pass}</strong>
                                  <span className="cell-sub">{formatTimestamp(p.created)}</span>
                                </td>
                                <td>
                                  <strong>{p.party.title}</strong>
                                  <span className="cell-sub">
                                    {day(p.party)}
                                    {p.party.sample ? " · Sample" : ""}
                                  </span>
                                </td>
                                <td>
                                  <div>{lead?.name || "—"}</div>
                                  <span className="cell-sub mono-cell">{lead?.phone || "—"}</span>
                                </td>
                                <td>
                                  <div>
                                    {p.guests.length} {p.guests.length === 1 ? "guest" : "guests"}
                                  </div>
                                  {extra > 0 && <span className="cell-sub">+{extra} more</span>}
                                </td>
                                <td>
                                  {p.promotions && !p.cancelled ? (
                                    <span className="status-pill promo">
                                      {p.party.sample ? "Demo" : "Yes"}
                                    </span>
                                  ) : (
                                    <span className="muted">—</span>
                                  )}
                                </td>
                                <td>
                                  <span
                                    className={`status-pill ${p.cancelled ? "cancelled" : "live"}`}
                                  >
                                    {p.cancelled ? "Cancelled" : "Active"}
                                  </span>
                                </td>
                                <td className="actions-col">
                                  <div className="icon-actions">
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      title="View pass & QR"
                                      aria-label={`View pass ${p.pass}`}
                                      onClick={() => setViewedPass(p)}
                                    >
                                      <Eye size={15} />
                                    </button>
                                    {!p.cancelled && (
                                      <button
                                        type="button"
                                        className="icon-btn danger"
                                        title="Cancel pass"
                                        aria-label={`Cancel pass ${p.pass}`}
                                        disabled={pending}
                                        onClick={() => setCancelTarget(p)}
                                      >
                                        <Ban size={15} />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}

              {view === "contacts" && (
                <section className="crm-section">
                  <div className="crm-page-head">
                    <div>
                      <h1>Contacts</h1>
                      <p className="crm-sub">
                        Deduplicated customer directory built from every registered guest mobile number.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!filteredContacts.length}
                      className="outline crm-top-btn"
                      onClick={exportContactsCsv}
                    >
                      <Download size={16} />
                      Export CRM CSV
                    </button>
                  </div>

                  <div className="crm-filter-bar">
                    <select
                      aria-label="Filter contacts by gender"
                      className="crm-select"
                      value={contactGender}
                      onChange={(e) =>
                        setContactGender(e.target.value as "all" | "Female" | "Male" | "Other")
                      }
                    >
                      <option value="all">All genders</option>
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Other">Other</option>
                    </select>
                    <select
                      aria-label="Filter contacts by promo consent"
                      className="crm-select"
                      value={contactPromo}
                      onChange={(e) => setContactPromo(e.target.value as "all" | "yes" | "no")}
                    >
                      <option value="all">All promo states</option>
                      <option value="yes">Opted in</option>
                      <option value="no">Not opted in</option>
                    </select>
                    <span className="crm-result-count">
                      {filteredContacts.length}{" "}
                      {filteredContacts.length === 1 ? "contact" : "contacts"}
                    </span>
                  </div>

                  {!filteredContacts.length ? (
                    <div className="crm-card crm-empty-state">
                      <Users size={32} />
                      <h3>{contacts.length ? "No matching contacts" : "No contacts yet"}</h3>
                      <p>Customer profiles appear automatically as guests register.</p>
                    </div>
                  ) : (
                    <div className="table-wrap">
                      <table className="admin-table">
                        <thead>
                          <tr>
                            <th>Customer</th>
                            <th>Mobile</th>
                            <th>Demographics</th>
                            <th>Passes</th>
                            <th>Last event</th>
                            <th>Promo consent</th>
                            <th className="actions-col">View</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredContacts.map((c) => (
                            <tr key={c.phone}>
                              <td>
                                <div className="event-cell">
                                  <span className="crm-avatar">{initials(c.name)}</span>
                                  <strong>{c.name}</strong>
                                </div>
                              </td>
                              <td className="mono-cell">{c.phone}</td>
                              <td>
                                {c.gender} · {c.age} yrs
                              </td>
                              <td>
                                <strong>{c.activeCount}</strong>{" "}
                                <span className="muted">active</span>
                                <span className="cell-sub">{c.passesCount} total</span>
                              </td>
                              <td>
                                <div>{c.lastEvent}</div>
                                <span className="cell-sub">{c.lastEventDate}</span>
                              </td>
                              <td>
                                {c.promoOptIn ? (
                                  <span className="status-pill promo">
                                    {c.promoDemo ? "Demo opt-in" : "Opted in"}
                                  </span>
                                ) : (
                                  <span className="muted">—</span>
                                )}
                              </td>
                              <td className="actions-col">
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="View customer history"
                                  aria-label={`View ${c.name}`}
                                  onClick={() => setViewedContact(c)}
                                >
                                  <Eye size={15} />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}

              {view === "artists" && (
                <section className="crm-section">
                  <div className="crm-page-head">
                    <div>
                      <h1>Artists</h1>
                      <p className="crm-sub">
                        Roster compiled automatically from your saved events and headliner slots.
                      </p>
                    </div>
                  </div>

                  {!filteredArtists.length ? (
                    <div className="crm-card crm-empty-state">
                      <Mic2 size={32} />
                      <h3>{artistSummaries.length ? "No matching artists" : "No artists yet"}</h3>
                      <p>Add artists and headliners when creating an event to populate this roster.</p>
                    </div>
                  ) : (
                    <div className="crm-artist-grid">
                      {filteredArtists.map((a) => (
                        <div key={a.name.toLowerCase()} className="crm-card crm-artist-card">
                          <div className="crm-artist-card-top">
                            {a.photo ? (
                              <img src={a.photo} alt="" className="crm-artist-avatar" />
                            ) : (
                              <span className="crm-artist-avatar fallback">{initials(a.name)}</span>
                            )}
                            <div>
                              <h3>{a.name}</h3>
                              <span className="cell-sub">{a.genre || "Artist"}</span>
                              {a.headlinerCount > 0 && (
                                <span className="headliner-badge crm-mt-6">
                                  <Star size={11} fill="currentColor" />
                                  {a.headlinerCount}× Headliner
                                </span>
                              )}
                            </div>
                          </div>
                          {a.bio && <p className="crm-artist-bio">{a.bio}</p>}
                          <div className="crm-artist-events">
                            {a.events.map((ev) => (
                              <button
                                key={`${ev.id}-${ev.date}`}
                                type="button"
                                className="crm-event-chip"
                                onClick={() => {
                                  const full = events.find((x) => x.id === ev.id);
                                  if (full) setEd(full);
                                }}
                              >
                                {ev.headliner && <Star size={11} fill="currentColor" />}
                                <span>{ev.title}</span>
                                <em>{ev.date}</em>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </div>

      {viewedPass && (
        <AdminDialog close={() => setViewedPass(null)} wide>
          <div className="inset wallet">
            <div className="eyebrow">
              {viewedPass.party.sample ? "Sample registration" : "Pass details"}
            </div>
            <h2 id="admin-dialog-title">{viewedPass.party.title} Pass</h2>
            <p className="subtitle">
              Registered {formatTimestamp(viewedPass.created)} IST · Promo opt-in:{" "}
              {viewedPass.promotions && !viewedPass.cancelled
                ? viewedPass.party.sample
                  ? "Demo opt-in"
                  : "Yes"
                : "No"}
            </p>
            <PassCard pass={viewedPass} showFullGuestDetails />
            {!viewedPass.cancelled && (
              <div className="manage-pass">
                <button
                  type="button"
                  className="remove"
                  disabled={pending}
                  onClick={() => setCancelTarget(viewedPass)}
                >
                  <Ban size={14} />
                  Cancel pass
                </button>
              </div>
            )}
          </div>
        </AdminDialog>
      )}

      {viewedContact && (
        <AdminDialog close={() => setViewedContact(null)} wide>
          <div className="inset">
            <div className="eyebrow">CRM contact</div>
            <h2 id="admin-dialog-title">{viewedContact.name}</h2>
            <div className="crm-contact-meta">
              <span>
                <Phone size={14} />
                {viewedContact.phone}
              </span>
              <span>
                {viewedContact.gender} · {viewedContact.age} yrs
              </span>
              {viewedContact.promoOptIn && (
                <span className="status-pill promo">
                  {viewedContact.promoDemo ? "Demo opt-in" : "Promo opted in"}
                </span>
              )}
            </div>
            <h3 className="subhead">Pass history ({viewedContact.passIds.length})</h3>
            <div className="crm-mini-list">
              {viewedContact.passIds.map((pid) => {
                const p = passes.find((x) => x.id === pid);
                if (!p) return null;
                return (
                  <button
                    key={pid}
                    type="button"
                    className="small-party"
                    onClick={() => {
                      setViewedContact(null);
                      setViewedPass(p);
                    }}
                  >
                    <strong>
                      {p.party.title} · <span className="mono-cell">{p.pass}</span>
                    </strong>
                    <span>
                      {day(p.party)} · {p.cancelled ? "Cancelled" : "Active"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </AdminDialog>
      )}

      {deleteTarget && (
        <AdminDialog close={() => setDeleteTarget(null)}>
          <div className="inset">
            <div className="eyebrow">Confirm delete</div>
            <h2 id="admin-dialog-title">Delete {deleteTarget.title}?</h2>
            <p className="paragraph">
              This removes <strong>{deleteTarget.title}</strong> ({day(deleteTarget)}) from the
              events list immediately. Existing guest passes keep the snapshot saved at registration.
            </p>
            <div className="hero-ctas">
              <button
                type="button"
                className="danger-btn"
                disabled={pending}
                onClick={() => deleteEvent(deleteTarget)}
              >
                <Trash2 size={16} />
                {pending ? "Deleting…" : "Delete event"}
              </button>
              <button
                type="button"
                className="outline"
                disabled={pending}
                onClick={() => setDeleteTarget(null)}
              >
                Keep event
              </button>
            </div>
          </div>
        </AdminDialog>
      )}

      {cancelTarget && (
        <AdminDialog close={() => setCancelTarget(null)}>
          <div className="inset">
            <div className="eyebrow">Confirm cancellation</div>
            <h2 id="admin-dialog-title">Cancel {cancelTarget.pass}?</h2>
            <p className="paragraph">
              This cancels the entire booking for{" "}
              <strong>{cancelTarget.party.title}</strong> ({cancelTarget.guests.length}{" "}
              {cancelTarget.guests.length === 1 ? "guest" : "guests"}) and releases those mobile
              numbers for re-registration.
            </p>
            <div className="hero-ctas">
              <button
                type="button"
                className="danger-btn"
                disabled={pending}
                onClick={() => cancelPass(cancelTarget.id)}
              >
                <Ban size={16} />
                {pending ? "Cancelling…" : "Yes, cancel pass"}
              </button>
              <button
                type="button"
                className="outline"
                disabled={pending}
                onClick={() => setCancelTarget(null)}
              >
                Keep pass
              </button>
            </div>
          </div>
        </AdminDialog>
      )}
    </div>
  );
}
