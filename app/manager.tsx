"use client";
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  Ban,
  Check,
  Download,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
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

export function Manager() {
  const [passes, setPasses] = useState<Pass[]>([]);
  const [events, setEvents] = useState<Party[]>([]);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [tab, setTab] = useState<"events" | "guests">("events");
  const [chosenEvent, setChosenEvent] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "cancelled">("all");
  const [query, setQuery] = useState("");
  const [ed, setEd] = useState<Party | null>(null);
  const [viewedPass, setViewedPass] = useState<Pass | null>(null);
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
      setNotice(party.hidden ? `"${party.title}" is now visible.` : `"${party.title}" is now hidden.`);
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
      setNotice(`"${party.title}" was deleted. Existing passes remain preserved.`);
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
      setTab("events");
      setNotice(isEdit ? `"${ed.title}" updated.` : `"${ed.title}" created.`);
    } catch (e) {
      setErr(message(e));
    } finally {
      setPending(false);
    }
  }

  async function upload(
    input: HTMLInputElement,
    done: (str: string) => void,
  ) {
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

  const stats = useMemo(() => {
    const liveEvents = events.filter((p) => eventStatus(p) === "live").length;
    const hiddenEvents = events.filter((p) => p.hidden).length;
    const activePasses = passes.filter((p) => !p.cancelled);
    const totalGuests = activePasses.reduce((sum, p) => sum + p.guests.length, 0);
    const promoOptIns = activePasses.filter((p) => p.promotions).length;
    return { liveEvents, hiddenEvents, activePasses: activePasses.length, totalGuests, promoOptIns };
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

  const displayed = useMemo(() => {
    const q = query.trim().toLowerCase();
    return passes.filter((p) => {
      if (chosenEvent && p.party.id !== chosenEvent) return false;
      if (statusFilter === "active" && p.cancelled) return false;
      if (statusFilter === "cancelled" && !p.cancelled) return false;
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
  }, [passes, chosenEvent, statusFilter, query]);

  function exportCsv() {
    const rows = [
      [
        "Pass",
        "Party",
        "Event date",
        "Sample",
        "Status",
        "Name",
        "Mobile",
        "Age",
        "Gender",
        "Promotions",
      ],
    ];
    for (const p of displayed)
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
    link.download = "floor-pass-guest-list.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  }

  function setField(values: Partial<Party>) {
    if (ed) setEd({ ...ed, ...values });
  }
  function setArtist(i: number, values: Partial<Artist>) {
    if (ed) setField({ lineup: ed.lineup.map((a, j) => (i === j ? { ...a, ...values } : a)) });
  }

  return (
    <div className="inset manager">
      <div className="manager-header">
        <div>
          <div className="eyebrow">Organizer dashboard</div>
          <h2 id="panel-title">
            {ed ? (ed.id ? "Edit event" : "New event") : "Manage Floor Pass"}
          </h2>
        </div>
        {ed ? (
          <button
            type="button"
            className="outline"
            disabled={pending}
            onClick={() => {
              setEd(null);
              setErr("");
            }}
          >
            <ArrowLeft size={17} />
            Back to dashboard
          </button>
        ) : (
          ready && (
            <button
              type="button"
              className="primary"
              disabled={pending}
              onClick={() => {
                setErr("");
                setNotice("");
                setEd(newParty());
              }}
            >
              <Plus size={18} />
              New event
            </button>
          )
        )}
      </div>

      {err && (
        <div className="issue" role="alert">
          {err}
        </div>
      )}
      {notice && !ed && (
        <div className="notice" role="status">
          <Check size={16} />
          {notice}
        </div>
      )}

      {ed ? (
        <form onSubmit={save} className="event-editor">
          <fieldset disabled={pending}>
            <div className="edit-fields">
              <label className="field">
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
                Date
                <input
                  type="date"
                  required
                  value={ed.date}
                  onChange={(e) => setField({ date: e.target.value })}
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
              <label className="field">
                Upload cover (under 6 MB)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => upload(e.currentTarget, (image) => setField({ image }))}
                />
              </label>
            </div>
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
            <label className="field">
              About the event
              <textarea
                value={ed.description}
                maxLength={1200}
                rows={3}
                placeholder="Vibe, set progression, door info…"
                onChange={(e) => setField({ description: e.target.value })}
              />
            </label>

            <div className="lineup-editor-head">
              <h3>Lineup & headliners</h3>
              <span className="muted">Star one or more artists to feature them as headliners.</span>
            </div>

            {ed.lineup.map((a, i) => (
              <section className={"artist-editor " + (a.headliner ? "is-headliner" : "")} key={i}>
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
                    Artist genre
                    <input
                      value={a.genre}
                      placeholder={ed.genre || "Matches event genre"}
                      maxLength={60}
                      onChange={(e) => setArtist(i, { genre: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    Artist bio
                    <input
                      value={a.bio || ""}
                      maxLength={450}
                      placeholder="Short set description"
                      onChange={(e) => setArtist(i, { bio: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    {a.photo ? "Change artist photo" : "Artist photo"}
                    <div className="artist-photo-input">
                      {a.photo && <img src={a.photo} alt="" className="mini-thumb round-thumb" />}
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
              </section>
            ))}

            <button
              type="button"
              className="add"
              onClick={() => setField({ lineup: [...ed.lineup, emptyArtist()] })}
            >
              <Plus size={18} />
              Add artist
            </button>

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
                <span>
                  Allow guests to cancel their own pass before a cutoff time
                </span>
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
                    Cancellation cutoff time (IST)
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
                  Guests cannot cancel passes unless you enable this. Organizers can always cancel
                  passes from the dashboard.
                </p>
              )}
            </div>

            <label className="check">
              <input
                type="checkbox"
                checked={!!ed.hidden}
                onChange={(e) => setField({ hidden: e.target.checked })}
              />
              Hide this listing and stop new registrations
            </label>
            <p className="rules">
              Saving your first event replaces the sample listings on the public site. Existing
              passes keep the event details captured at registration.
            </p>
            <div className="hero-ctas">
              <button className="primary" type="submit">
                <Check size={18} />
                {pending ? "Saving…" : ed.id ? "Save changes" : "Create event"}
              </button>
              <button
                type="button"
                className="outline"
                onClick={() => {
                  setEd(null);
                  setErr("");
                }}
              >
                Cancel
              </button>
            </div>
          </fieldset>
        </form>
      ) : (
        <>
          {!ready && !err && <p className="paragraph">Loading organizer dashboard…</p>}
          {ready && (
            <>
              <div className="kpi-grid">
                <div className="kpi-card">
                  <span className="kpi-label">Events</span>
                  <strong className="kpi-value">{events.length}</strong>
                  <span className="kpi-sub">
                    {stats.liveEvents} live
                    {stats.hiddenEvents ? ` · ${stats.hiddenEvents} hidden` : ""}
                  </span>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Active passes</span>
                  <strong className="kpi-value">{stats.activePasses}</strong>
                  <span className="kpi-sub">{passes.length} total records</span>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Guests on list</span>
                  <strong className="kpi-value">{stats.totalGuests}</strong>
                  <span className="kpi-sub">Across active bookings</span>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Promo opt-ins</span>
                  <strong className="kpi-value">{stats.promoOptIns}</strong>
                  <span className="kpi-sub">Active SMS / WhatsApp</span>
                </div>
              </div>

              <div className="admin-tabs" role="tablist" aria-label="Dashboard sections">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "events"}
                  className={tab === "events" ? "active" : ""}
                  onClick={() => setTab("events")}
                >
                  Events <span className="tab-count">{events.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "guests"}
                  className={tab === "guests" ? "active" : ""}
                  onClick={() => setTab("guests")}
                >
                  Guest lists <span className="tab-count">{passes.length}</span>
                </button>
              </div>

              {tab === "events" && (
                <section aria-label="Events">
                  {!events.length ? (
                    <div className="blank admin-empty">
                      <p>
                        No real events saved yet. Sample parties appear on the public site until you
                        create your first event.
                      </p>
                      <button
                        type="button"
                        className="primary"
                        onClick={() => {
                          setErr("");
                          setNotice("");
                          setEd(newParty());
                        }}
                      >
                        <Plus size={18} />
                        Create first event
                      </button>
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
                            <th>Status</th>
                            <th className="actions-col">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {events.map((ev) => {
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
                                      setTab("guests");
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
                                      <Pencil size={16} />
                                    </button>
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      title={ev.hidden ? "Show event" : "Hide event"}
                                      aria-label={`${ev.hidden ? "Show" : "Hide"} ${ev.title}`}
                                      disabled={pending}
                                      onClick={() => toggleVisibility(ev)}
                                    >
                                      {ev.hidden ? <Eye size={16} /> : <EyeOff size={16} />}
                                    </button>
                                    <button
                                      type="button"
                                      className="icon-btn danger"
                                      title="Delete event"
                                      aria-label={`Delete ${ev.title}`}
                                      disabled={pending}
                                      onClick={() => setDeleteTarget(ev)}
                                    >
                                      <Trash2 size={16} />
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

              {tab === "guests" && (
                <section aria-label="Guest lists">
                  <div className="admin-toolbar">
                    <label className="search-box">
                      <Search size={16} />
                      <input
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Search pass code, name, phone, or event…"
                        aria-label="Search registrations"
                      />
                    </label>
                    <select
                      aria-label="Filter by event"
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
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(e.target.value as "all" | "active" | "cancelled")
                      }
                    >
                      <option value="all">All statuses</option>
                      <option value="active">Active</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                    <button
                      type="button"
                      disabled={!displayed.length}
                      className="outline"
                      onClick={exportCsv}
                    >
                      <Download size={16} />
                      CSV
                    </button>
                  </div>

                  {!displayed.length ? (
                    <div className="blank admin-empty">
                      {passes.length
                        ? "No registrations match your current search or filters."
                        : "No registrations yet."}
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
                          {displayed.map((p) => {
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
                                  {extra > 0 && (
                                    <span className="cell-sub">
                                      +{extra} more
                                    </span>
                                  )}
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
                                      <Eye size={16} />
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
                                        <Ban size={16} />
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
            </>
          )}
        </>
      )}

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
