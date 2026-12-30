"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Plus, Check, Download } from "lucide-react";
import { type Pass, type Artist, type Party, covers, day } from "@/lib/lineup";
import { preparePhoto } from "./prepare-image";
import { request, message } from "./request";

function emptyArtist(): Artist {
  return { name: "", genre: "", photo: "", bio: "" };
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
    lineup: [emptyArtist()],
    image: covers[0],
    description: "",
    sample: false,
  };
}

export function Manager() {
  const [passes, setPasses] = useState<Pass[]>([]),
    [events, setEvents] = useState<Party[]>([]);
  const [ready, loaded] = useState(false),
    [pending, busy] = useState(false),
    [chosen, select] = useState("");
  const [ed, edit] = useState<Party | null>(null),
    [err, error] = useState(""),
    [confirm, ask] = useState("");
  async function refresh() {
    try {
      const data = await request<{ events: Party[]; passes: Pass[] }>("manage");
      setPasses(data.passes);
      setEvents(data.events);
      loaded(true);
    } catch (e) {
      error(message(e));
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  async function cancel(id: string) {
    busy(true);
    error("");
    try {
      await request("manage", "POST", { id, action: "cancel" });
      ask("");
      await refresh();
    } catch (e) {
      error(message(e));
    } finally {
      busy(false);
    }
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    busy(true);
    error("");
    try {
      await request("manage", "POST", { event: ed });
      window.location.reload();
    } catch (e) {
      error(message(e));
      busy(false);
    }
  }
  async function upload(file: File | undefined, done: (str: string) => void) {
    if (!file) return;
    busy(true);
    error("");
    try {
      const upload = await preparePhoto(file);
      const r = await fetch("/api/image", {
        method: "POST",
        body: upload,
        headers: { "X-Floor-Pass": "1" },
      });
      const data = (await r.json()) as { error: string; path: string };
      if (!r.ok) throw new Error(data.error);
      done(data.path);
    } catch (e) {
      error(message(e));
    } finally {
      busy(false);
    }
  }
  const displayed = passes.filter((p) => !chosen || p.party.id === chosen);
  const partyNames = Array.from(new Map(passes.map((p) => [p.party.id, p.party.title])).entries());
  function csv() {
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
    link.href = URL.createObjectURL(new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8" }));
    link.download = "floor-pass-guest-list.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  }
  function set(values: Partial<Party>) {
    if (ed) edit({ ...ed, ...values });
  }
  function artist(i: number, values: Partial<Artist>) {
    if (ed) set({ lineup: ed.lineup.map((a, j) => (i === j ? { ...a, ...values } : a)) });
  }
  return (
    <div className="inset manager">
      <div className="eyebrow">Organizer only</div>
      <h2 id="panel-title">{ed ? (ed.id ? "Edit party" : "New party") : "Manage events"}</h2>
      {err && (
        <div className="issue" role="alert">
          {err}
        </div>
      )}
      {ed ? (
        <form onSubmit={save}>
          <fieldset disabled={pending}>
            <div className="edit-fields">
              <label className="field">
                Party name
                <input
                  value={ed.title}
                  required
                  maxLength={55}
                  onChange={(e) => set({ title: e.target.value })}
                />
              </label>
              <label className="field">
                Venue and city
                <input
                  value={ed.venue}
                  required
                  maxLength={100}
                  onChange={(e) => set({ venue: e.target.value })}
                />
              </label>
              <label className="field">
                Genre
                <input
                  value={ed.genre}
                  required
                  maxLength={60}
                  onChange={(e) => set({ genre: e.target.value })}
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
                  onChange={(e) => set({ age: Number(e.target.value) })}
                />
              </label>
              <label className="field">
                Date
                <input
                  type="date"
                  required
                  value={ed.date}
                  onChange={(e) => set({ date: e.target.value })}
                />
              </label>
              <label className="field">
                Doors (IST)
                <input
                  type="time"
                  value={ed.time}
                  required
                  onChange={(e) => set({ time: e.target.value })}
                />
              </label>
              <label className="field">
                Guest list closes (IST)
                <input
                  type="time"
                  value={ed.until}
                  required
                  onChange={(e) => set({ until: e.target.value })}
                />
              </label>
              <label className="field">
                Upload cover (under 6 MB)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => upload(e.target.files?.[0], (image) => set({ image }))}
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
                  onClick={() => set({ image: c })}
                >
                  <img alt="" src={c} />
                </button>
              ))}
            </div>
            <label className="field">
              About the party
              <textarea
                value={ed.description}
                maxLength={1200}
                rows={3}
                onChange={(e) => set({ description: e.target.value })}
              />
            </label>
            {ed.lineup.map((a, i) => (
              <section className="guest" key={i}>
                <div className="row-between">
                  <h3>Artist {i + 1}</h3>
                  {i > 0 && (
                    <button
                      className="remove"
                      type="button"
                      onClick={() => set({ lineup: ed.lineup.filter((_, j) => j !== i) })}
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="edit-fields">
                  <label className="field">
                    Artist name
                    <input
                      required
                      value={a.name}
                      maxLength={60}
                      onChange={(e) => artist(i, { name: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    Artist genre
                    <input
                      value={a.genre}
                      placeholder={ed.genre}
                      maxLength={60}
                      onChange={(e) => artist(i, { genre: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    Artist bio
                    <input
                      value={a.bio}
                      maxLength={450}
                      onChange={(e) => artist(i, { bio: e.target.value })}
                    />
                  </label>
                  <label className="field">
                    {a.photo ? "Change photo" : "Artist photo"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => upload(e.target.files?.[0], (photo) => artist(i, { photo }))}
                    />
                  </label>
                </div>
              </section>
            ))}
            <button
              type="button"
              className="add"
              onClick={() => set({ lineup: [...ed.lineup, emptyArtist()] })}
            >
              <Plus />
              Add artist
            </button>
            <label className="check">
              <input
                type="checkbox"
                checked={!!ed.hidden}
                onChange={(e) => set({ hidden: e.target.checked })}
              />
              Hide this listing and stop new registrations
            </label>
            <p className="rules">
              Saving your first party replaces all sample listings. Existing passes keep their original
              details. Check age and entry times with the venue.
            </p>
            {err && <div className="issue">{err}</div>}
            <div className="hero-ctas">
              <button className="primary">
                <Check />
                Save party
              </button>
              <button
                type="button"
                className="outline"
                onClick={() => {
                  edit(null);
                  error("");
                }}
              >
                Cancel
              </button>
            </div>
          </fieldset>
        </form>
      ) : (
        <>
          {ready && (
            <>
              <button className="primary" onClick={() => edit(newParty())}>
                <Plus />
                New party
              </button>
              {!events.length && (
                <p className="paragraph">
                  The preview shows sample parties until you save your first event.
                </p>
              )}
              {events.map((p) => (
                <button key={p.id} onClick={() => edit(p)} className="small-party">
                  <strong>{p.title}</strong>
                  <span>
                    {day(p)} {p.hidden ? "· Hidden" : ""} · Edit
                  </span>
                </button>
              ))}
              <h3 className="subhead">Guest lists</h3>
              <div className="row-between admin-filter">
                <select
                  aria-label="Choose guest list"
                  value={chosen}
                  onChange={(e) => select(e.target.value)}
                >
                  <option value="">All parties</option>
                  {partyNames.map(([k, n]) => (
                    <option key={k} value={k}>
                      {n}
                    </option>
                  ))}
                </select>
                <button disabled={!displayed.length} className="outline" onClick={csv}>
                  <Download />
                  CSV
                </button>
              </div>
              {!displayed.length && <p className="paragraph">No registrations yet.</p>}
              {displayed.map((p) => (
                <div className="guest" key={p.id}>
                  <h3>
                    {p.party.title} · {p.pass}
                  </h3>
                  <div className="small-line">
                    {p.party.sample ? "Sample · " : ""}
                    {p.cancelled ? "Cancelled" : "Registered"}
                  </div>
                  {p.guests.map((g, i) => (
                    <div key={i} className="admin-guest">
                      <b>{g.name}</b> · {g.gender} · {g.age} · {g.phone}
                      {i === 0 && p.promotions && !p.cancelled && (
                        <span className="eyebrow">
                          {p.party.sample ? "Demo opt-in" : "Promotions opt-in"}
                        </span>
                      )}
                    </div>
                  ))}
                  {!p.cancelled &&
                    (confirm === p.id ? (
                      <div className="confirm">
                        Cancel the entire registration?
                        <div>
                          <button disabled={pending} className="remove" onClick={() => cancel(p.id)}>
                            Yes, cancel
                          </button>
                          <button className="textbtn" onClick={() => ask("")}>
                            Keep pass
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button className="remove" onClick={() => ask(p.id)}>
                        Cancel pass
                      </button>
                    ))}
                </div>
              ))}
            </>
          )}
          {!ready && !err && <p>Loading…</p>}
        </>
      )}
    </div>
  );
}
