"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AudioLines,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MapPin,
  Menu,
  SlidersHorizontal,
  Star,
  Ticket,
  X,
  UserRound,
} from "lucide-react";
import type { Artist, Party, Pass } from "@/lib/lineup";
import {
  artistsOf,
  canCustomerCancel,
  cancelCutoff,
  day,
  clock,
  formatCancelDeadline,
  groupTerms,
  cancellation,
  headlinersOf,
  orderedLineup,
} from "@/lib/lineup";
import { SampleNotice } from "./sample-notice";
import { Signup, Wallet } from "./guestlist";

type Panel =
  | { type: "detail" | "signup"; party: Party }
  | { type: "artist"; artist: Artist }
  | { type: "wallet"; pass?: Pass }
  | { type: "rules" | "privacy" };
export function Brand() {
  return (
    <a className="brand" href="#home" aria-label="Floor Pass home">
      <img src="/fp.svg" className="fp" alt="" />
      <img className="word" src="/brand.svg" alt="Floor Pass" />
    </a>
  );
}
function Overlay({ children, close, wide }: { children: ReactNode; close: () => void; wide: boolean }) {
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
      aria-labelledby="panel-title"
      ref={ref}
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
function SectionHeading({ title }: { title: string }) {
  return (
    <h2 className="section-heading">
      <span className="notches" aria-hidden>
        <i />
        <i />
        <i />
      </span>
      {title}
    </h2>
  );
}
export function PartyMeta({ party, full = false }: { party: Party; full?: boolean }) {
  return (
    <div className="meta">
      <span>
        <CalendarDays />
        {day(party, full)}
      </span>
      <span>
        <Clock3 />
        {clock(party.time)}
      </span>
      <span>
        <MapPin />
        {party.venue}
      </span>
    </div>
  );
}

function Avatar({ artist }: { artist: Artist }) {
  return artist.photo ? (
    <img className="avatar" alt="" src={artist.photo} />
  ) : (
    <span className="avatar initials">{artist.name[0]}</span>
  );
}
function EventCard({ party, show }: { party: Party; show: (p: Party) => void }) {
  const ordered = orderedLineup(party);
  return (
    <button className="party-card" onClick={() => show(party)}>
      <div className="poster">
        <img src={party.image} alt="" loading="lazy" />
        <div className="date-box">
          <b>{party.date.slice(-2)}</b>
          {day(party).slice(-3)}
        </div>
        <div className="genre">{party.genre}</div>
      </div>
      <div className="card-title">
        <h3>{party.title}</h3>
        <span>{party.age}+</span>
      </div>
      <p>
        {ordered.map((a, i) => (
          <span key={`${a.name}-${i}`}>
            {i > 0 && "  ·  "}
            {a.headliner ? (
              <span className="headliner-inline">
                <Star size={12} fill="currentColor" />
                {a.name}
              </span>
            ) : (
              a.name
            )}
          </span>
        ))}
      </p>
      <p className="small-line">
        <MapPin size={15} />
        {party.venue}
        <span>·</span>
        {clock(party.time)}
      </p>
    </button>
  );
}
function Detail({ p, show }: { p: Party; show: (panel: Panel) => void }) {
  return (
    <>
      <div className="detail-art">
        <img src={p.image} alt="" />
      </div>
      <div className="inset detail">
        <div className="eyebrow">
          {p.genre} <span> / </span>
          {p.age}+
        </div>
        <h2 id="panel-title">{p.title}</h2>
        <PartyMeta party={p} full />
        {p.sample && <SampleNotice />}
        {p.description && <p className="paragraph">{p.description}</p>}
        <h3 className="subhead">Lineup</h3>
        <div className="roster">
          {orderedLineup(p).map((a, i) => (
            <button
              className="small-party"
              key={`${a.name}-${i}`}
              onClick={() => show({ type: "artist", artist: a })}
            >
              <Avatar artist={a} />
              <strong>{a.name}</strong>
              {a.headliner && (
                <span className="headliner-badge">
                  <Star size={11} fill="currentColor" />
                  Headliner
                </span>
              )}
              <span>{a.genre}</span>
            </button>
          ))}
        </div>
        <h3 className="subhead">Entry</h3>
        <p className="paragraph">
          Guest list closes at {clock(p.until)} IST{p.until < p.time ? " the following day" : ""}. Bring
          a valid photo ID.{" "}
          {canCustomerCancel(p)
            ? `Self-cancellation is allowed until ${formatCancelDeadline(p)}.`
            : cancelCutoff(p) !== null
              ? `Self-cancellation closed on ${formatCancelDeadline(p)}.`
              : "Passes cannot be cancelled after registration."}{" "}
          {groupTerms} {cancellation}
        </p>
        <button className="primary block" onClick={() => show({ type: "signup", party: p })}>
          <Ticket />
          Join guest list
        </button>
      </div>
    </>
  );
}
function ArtistInfo({ a, list, go }: { a: Artist; list: Party[]; go: (p: Party) => void }) {
  const dates = list.filter((p) => p.lineup.some((n) => a.name.toLowerCase() === n.name.toLowerCase()));
  return (
    <div className="inset">
      <div className="artist-head">
        <Avatar artist={a} />
        <div>
          <div className="eyebrow">{a.genre}</div>
          <h2 id="panel-title">{a.name}</h2>
        </div>
      </div>
      {a.bio && <p className="paragraph">{a.bio}</p>}
      <h3 className="subhead">{dates[0]?.sample ? "Sample appearances" : "Upcoming parties"}</h3>
      {dates.map((p) => (
        <button className="small-party" key={p.id} onClick={() => go(p)}>
          <img src={p.image} alt="" />
          <strong>{p.title}</strong>
          <span>{day(p)}</span>
        </button>
      ))}
    </div>
  );
}
function InfoPanel({ privacy }: { privacy: boolean }) {
  return (
    <div className="inset legal">
      <div className="eyebrow">Floor Pass</div>
      <h2 id="panel-title">{privacy ? "Guest privacy" : "Entry rules"}</h2>
      {privacy ? (
        <>
          <h3>Registration details</h3>
          <p>
            We use each guest’s name, mobile, age and gender to manage the list, check eligibility and
            handle entry. Get each guest’s permission before adding them. The organizer can see the full
            registration.
          </p>
          <h3>Promotions</h3>
          <p>
            Only the lead guest can opt in for their number during registration. Leaving the box
            unticked won’t affect registration. Promotional consent cannot be changed or stopped
            from a pass once registered.
          </p>
          <h3>Your passes</h3>
          <p>
            Your passes are linked to this browser by a private cookie. Clearing it removes access to
            your passes. Other people using this browser may see the guest names.
          </p>
        </>
      ) : (
        <>
          <h3>Solo & group entry</h3>
          <p>
            Register solo or enter the details of each person in your group. {groupTerms} Two male
            guests cannot register as a pair.
          </p>
          <h3>At the door</h3>
          <p>
            Arrive together before your event’s guest-list cutoff. Each guest must meet the party’s age
            requirement and bring a matching photo ID. All event times are in Indore local time (IST).
          </p>
          <h3>Changes & cancellations</h3>
          <p>
            Passes can only be cancelled in My passes when cancellation is enabled by the organizer
            and before the event’s cancellation cutoff. Otherwise, passes are non-cancellable.{" "}
            {cancellation} The venue has final say on admission.
          </p>
        </>
      )}
    </div>
  );
}
export function FloorPass({ initial: list, owner }: { initial: Party[]; owner: boolean }) {
  const [panel, show] = useState<Panel | null>(null),
    [slide, setSlide] = useState(0),
    [menu, setMenu] = useState(false),
    [section, setSection] = useState("home");
  const [genre, chooseGenre] = useState(""),
    [date, chooseDate] = useState(""),
    [expanded, setExpanded] = useState(false);
  const first = list[slide],
    demo = !!list[0]?.sample;
  const allArtists = artistsOf(list);
  const showParty = (party: Party) => show({ type: "detail", party });
  const change = (dx: number) => setSlide((v) => (v + dx + list.length) % list.length);
  const swipe = useRef<[number, number] | null>(null);
  useEffect(() => {
    function scroll() {
      const top = (id: string) => document.getElementById(id)?.getBoundingClientRect().top ?? Infinity;
      const atBottom = document.documentElement.scrollHeight - window.scrollY - window.innerHeight < 10;
      setSection(
        top("artists") < 160 || atBottom ? "artists" : top("parties") < 160 ? "parties" : "home",
      );
    }
    scroll();
    window.addEventListener("scroll", scroll, { passive: true });
    return () => window.removeEventListener("scroll", scroll);
  }, []);
  const filtered = !!genre || !!date || expanded;
  const cards = filtered
    ? list.filter((p) => (!genre || genre === p.genre) && (!date || date === p.date))
    : list.filter((p) => p.id !== first?.id).slice(0, 3);
  const links = (
    <>
      <a className={section === "home" ? "active" : ""} href="#home" onClick={() => setMenu(false)}>
        Discover
      </a>
      <a
        className={section === "parties" ? "active" : ""}
        href="#parties"
        onClick={() => {
          setMenu(false);
          setExpanded(true);
        }}
      >
        Parties
      </a>
      <a
        className={section === "artists" ? "active" : ""}
        href="#artists"
        onClick={() => setMenu(false)}
      >
        Artists
      </a>
      <button
        onClick={() => {
          setMenu(false);
          show({ type: "rules" });
        }}
      >
        Entry rules
      </button>
    </>
  );
  return (
    <>
      <div id="home" />
      <header>
        <div className="wrap nav-row">
          <Brand />
          <nav className="desktop-nav">{links}</nav>
          <div className="actions">
            <span className="city">
              <MapPin size={17} />
              Indore
            </span>
            <button
              className="my-passes"
              onClick={() => {
                setMenu(false);
                show({ type: "wallet" });
              }}
            >
              <Ticket size={18} />
              My passes
            </button>
            <button
              className="burger"
              aria-label="Menu"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        {menu && <nav className="mobile-nav">{links}</nav>}
      </header>
      <main
        onClick={() => {
          if (menu) setMenu(false);
        }}
      >
        {first ? (
          <section
            className={"hero " + (first.image === coversHero ? "stage" : "portrait")}
            aria-label="Featured parties"
            onTouchStart={(e) => {
              const t = e.touches[0];
              swipe.current = [t.clientX, t.clientY];
            }}
            onTouchEnd={(e) => {
              const s = swipe.current,
                t = e.changedTouches[0];
              if (s && Math.abs(s[0] - t.clientX) > 60 && Math.abs(s[1] - t.clientY) < 45)
                change(t.clientX < s[0] ? 1 : -1);
              swipe.current = null;
            }}
          >
            <img
              className="main-photo"
              alt=""
              fetchPriority="high"
              key={first.image}
              src={first.image}
            />
            <div className="shade" />
            <div className="wrap feature">
              <div className="feature-body" key={first.id} aria-live="polite">
                <div className="eyebrow hero-kicker">
                  <AudioLines size={21} />
                  Featured party <em /> <span>{first.genre}</span>
                </div>
                <h1 className={first.title.length > 12 ? "long" : ""}>{first.title}</h1>
                <PartyMeta party={first} />
                {headlinersOf(first).length > 0 && (
                  <div className="hero-headliner">
                    <Star size={14} fill="currentColor" />
                    <span>
                      Headliner:{" "}
                      <strong>{headlinersOf(first).map((a) => a.name).join(" · ")}</strong>
                    </span>
                  </div>
                )}
                <div className="hero-ctas">
                  <button className="primary" onClick={() => show({ type: "signup", party: first })}>
                    <Ticket />
                    Join guest list
                  </button>
                  <button className="outline" onClick={() => showParty(first)}>
                    View details
                  </button>
                </div>
              </div>
              <div className="hero-foot">
                <div className="steps">
                  {list.length > 1 &&
                    list.map((p, i) => (
                      <button
                        aria-label={"Show " + p.title}
                        key={p.id}
                        onClick={() => setSlide(i)}
                        className={slide === i ? "on" : ""}
                      >
                        <span />
                      </button>
                    ))}
                </div>
                <div className="carousel">
                  {demo && <span className="example">Sample lineup</span>}
                  {list.length > 1 && (
                    <>
                      <button aria-label="Previous party" className="round" onClick={() => change(-1)}>
                        <ChevronLeft />
                      </button>
                      <button aria-label="Next party" className="round" onClick={() => change(1)}>
                        <ChevronRight />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section className="wrap empty-stage">
            <h1>Floor Pass</h1>
            <p>New Indore dates coming soon. Check back for the next guest list.</p>
          </section>
        )}
        {!!first && (
          <>
            <section className="wrap directory" id="parties">
              <div className="titles">
                <SectionHeading title="Upcoming parties" />
                <div className="filters">
                  <label>
                    <CalendarDays />
                    <select
                      aria-label="Filter by date"
                      value={date}
                      onChange={(e) => chooseDate(e.target.value)}
                    >
                      <option value="">All dates</option>
                      {[...new Set(list.map((p) => p.date))].map((d) => (
                        <option key={d} value={d}>
                          {day(list.find((p) => p.date === d)!)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown />
                  </label>
                  <label>
                    <SlidersHorizontal />
                    <select
                      aria-label="Filter by genre"
                      value={genre}
                      onChange={(e) => chooseGenre(e.target.value)}
                    >
                      <option value="">All genres</option>
                      {[...new Set(list.map((p) => p.genre))].map((g) => (
                        <option key={g}>{g}</option>
                      ))}
                    </select>
                    <ChevronDown />
                  </label>
                </div>
              </div>
              {cards.length ? (
                <div className="parties">
                  {cards.map((p) => (
                    <EventCard key={p.id} party={p} show={showParty} />
                  ))}
                </div>
              ) : (
                <div className="blank">
                  <CalendarDays />
                  {filtered ? "No parties match these filters." : "More dates coming soon."}
                </div>
              )}
              {(list.length > 1 || filtered) && (
                <button
                  className="textbtn center-link"
                  onClick={() => {
                    if (date || genre) {
                      chooseDate("");
                      chooseGenre("");
                      setExpanded(true);
                    } else setExpanded(!expanded);
                  }}
                >
                  {date || genre
                    ? "Clear filters"
                    : expanded
                      ? "Show fewer parties"
                      : "View all parties"}
                </button>
              )}
            </section>
            <section className="wrap talent" id="artists">
              <div className="titles">
                <SectionHeading title="Artists" />
                {demo && <span className="example">Sample artists</span>}
              </div>
              <div className="artists">
                {allArtists.map((a) => (
                  <button key={a.name} onClick={() => show({ type: "artist", artist: a })}>
                    <div className="artist-photo">
                      {a.photo ? <img src={a.photo} alt="" loading="lazy" /> : <UserRound />}
                    </div>
                    <h3>{a.name}</h3>
                    <p>{a.genre}</p>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
      <footer>
        <div className="wrap foot-row">
          <Brand />
          <div className="foot-links">
            <button onClick={() => show({ type: "rules" })}>Entry rules</button>
            <button onClick={() => show({ type: "privacy" })}>Privacy</button>
            {owner && <a href="/admin">Manage events</a>}
          </div>
          <div>Indore, India</div>
        </div>
        {demo && (
          <div className="wrap demo-foot">
            Preview only. Parties, artists and venues are examples. Sample passes are for testing.
          </div>
        )}
      </footer>
      {panel && (
        <Overlay key={panel.type} close={() => show(null)} wide={panel.type === "signup"}>
          {panel.type === "detail" && <Detail p={panel.party} show={show} />}
          {panel.type === "artist" && <ArtistInfo a={panel.artist} list={list} go={showParty} />}
          {panel.type === "signup" && (
            <Signup party={panel.party} done={(pass) => show({ type: "wallet", pass })} />
          )}
          {panel.type === "wallet" && (
            <Wallet
              recent={panel.pass}
              browse={() => {
                show(null);
                setExpanded(true);
                window.location.hash = "parties";
              }}
            />
          )}
          {(panel.type === "privacy" || panel.type === "rules") && (
            <InfoPanel privacy={panel.type === "privacy"} />
          )}
        </Overlay>
      )}
    </>
  );
}
const coversHero = "/photos/floor.webp";
