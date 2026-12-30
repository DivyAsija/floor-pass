"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Check, ChevronDown, CircleAlert, Plus, Ticket, UserRound, UsersRound, X } from "lucide-react";
import {
  cancellation,
  clock,
  day,
  emptyGuest,
  genders,
  groupError,
  groupTerms,
  promoText,
  validate,
  type Guest,
  type Party,
  type Pass,
} from "@/lib/lineup";
import { message, request } from "./request";
import { SampleNotice } from "./sample-notice";
import { PassCard } from "./pass-card";

export function Signup({ party: p, done }: { party: Party; done: (pass: Pass) => void }) {
  const [guests, setGuests] = useState<Guest[]>([emptyGuest()]),
    [group, setGroup] = useState(false);
  const [agreed, agree] = useState(false),
    [promotions, setPromo] = useState(false);
  const [tried, setTried] = useState(false),
    [pending, setPending] = useState(false),
    [failure, setFailure] = useState("");
  const active = group ? guests : guests.slice(0, 1);
  const errors = validate(active, p.age),
    reason = groupError(active);
  function update(i: number, key: keyof Guest, value: string) {
    if (i === 0 && key === "phone") setPromo(false);
    setGuests((rows) => rows.map((row, j) => (j === i ? { ...row, [key]: value } : row)));
    setFailure("");
    agree(false);
  }
  function mode(v: boolean) {
    if (group === v) return;
    if (v && guests.length < 2) setGuests([...guests, emptyGuest()]);
    setGroup(v);
    setTried(false);
    agree(false);
    setFailure("");
  }
  function add() {
    setGuests([...guests, emptyGuest()]);
    agree(false);
    setFailure("");
    setTimeout(() => document.getElementById(guests.length + "-name")?.focus(), 30);
  }
  function remove(i: number) {
    if (i === 0) setPromo(false);
    setGuests(guests.filter((g, j) => j !== i));
    agree(false);
    setFailure("");
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;
    setTried(true);
    setFailure("");
    if (Object.keys(errors).length || !agreed) {
      const target = Object.keys(errors)[0] || "confirm";
      setTimeout(() => {
        const el = document.getElementById(target);
        el?.focus();
        el?.scrollIntoView({ block: "center", behavior: "smooth" });
      }, 20);
      return;
    }
    setPending(true);
    try {
      const res = await request<{ pass: Pass }>("passes", "POST", {
        partyId: p.id,
        guests: active,
        mode: group ? "group" : "solo",
        agreed,
        promotions,
      });
      done(res.pass);
    } catch (e) {
      setFailure(message(e));
      setPending(false);
    }
  }
  return (
    <form className="inset signup" onSubmit={submit} noValidate>
      <div className="eyebrow">
        <Ticket size={17} />
        Guest list
      </div>
      <h2 id="panel-title">{p.title}</h2>
      <p className="subtitle">
        {day(p)} · {clock(p.time)} · {p.venue} · {p.age}+
      </p>
      {p.sample && <SampleNotice />}
      <fieldset disabled={pending}>
        <div className="switch" role="group" aria-label="Registration type">
          <button type="button" aria-pressed={!group} onClick={() => mode(false)}>
            <UserRound />
            Solo
          </button>
          <button type="button" aria-pressed={group} onClick={() => mode(true)}>
            <UsersRound />
            Group
          </button>
        </div>
        {group && <p className="rules">{groupTerms}</p>}
        {active.map((g, i) => (
          <section key={i} className="guest">
            <div className="row-between">
              <h3>{i === 0 ? (group ? "Guest 1 · You" : "Your details") : "Guest " + (i + 1)}</h3>
              {i > 0 && active.length > 2 && (
                <button
                  type="button"
                  onClick={() => remove(i)}
                  className="remove"
                  aria-label={"Remove guest " + (i + 1)}
                >
                  <X size={14} />
                  Remove
                </button>
              )}
            </div>
            <div className="fields">
              {(["name", "phone", "age", "gender"] as const).map((key) => {
                const id = i + "-" + key;
                const problem = tried && errors[id];
                const label =
                  key === "name"
                    ? "Full name"
                    : key === "phone"
                      ? "Mobile number"
                      : key === "age"
                        ? "Age"
                        : "Gender";
                const props = {
                  id,
                  required: true,
                  value: g[key],
                  name: id,
                  "aria-invalid": !!problem,
                  "aria-describedby": problem ? id + "-err" : undefined,
                };
                return (
                  <label key={id} className={"field " + key}>
                    {label}
                    {key === "gender" ? (
                      <span className="select-box">
                        <select {...props} onChange={(e) => update(i, key, e.target.value)}>
                          <option value="" disabled>
                            Select
                          </option>
                          {genders.map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                        </select>
                        <ChevronDown size={15} />
                      </span>
                    ) : (
                      <input
                        {...props}
                        onChange={(e) => update(i, key, e.target.value)}
                        type={key === "phone" ? "tel" : "text"}
                        inputMode={key === "age" ? "numeric" : key === "phone" ? "tel" : "text"}
                        maxLength={key === "age" ? 3 : key === "phone" ? 22 : 90}
                        autoComplete={
                          i === 0 && key !== "age" ? (key === "name" ? "name" : "tel") : "off"
                        }
                        placeholder={
                          key === "name"
                            ? "As on ID"
                            : key === "phone"
                              ? "10 digits or +country code"
                              : p.age + "+"
                        }
                      />
                    )}
                    {problem && (
                      <small className="error" id={id + "-err"}>
                        {problem}
                      </small>
                    )}
                  </label>
                );
              })}
            </div>
          </section>
        ))}
        {reason && (
          <div role="alert" tabIndex={-1} id="group" className="issue">
            <CircleAlert />
            {reason}
          </div>
        )}
        {group && (
          <button type="button" className="add" onClick={add}>
            <Plus size={18} />
            Add guest
          </button>
        )}
        <div className="consents">
          <label className="check">
            <input
              id="confirm"
              required
              type="checkbox"
              aria-invalid={tried && !agreed}
              checked={agreed}
              onChange={(e) => agree(e.target.checked)}
            />
            <span>
              {group
                ? "I have permission to register everyone and confirm the guest details and group rules."
                : "I confirm my details are accurate and I meet the entry age."}{" "}
              <span className="required">*</span>
            </span>
          </label>
          {tried && !agreed && <div className="error">Confirm the entry conditions to continue.</div>}
          <label className="check">
            <input type="checkbox" checked={promotions} onChange={(e) => setPromo(e.target.checked)} />
            <span>
              {promoText} <span className="muted">(Optional)</span>
            </span>
          </label>
        </div>
        <p className="rules bottom-note">
          {cancellation} Bring photo ID. The organizer uses guest details to manage entry.
          Promotional consent is optional at registration.
        </p>
        {failure && (
          <div role="alert" className="issue">
            {failure}
          </div>
        )}
        <button type="submit" className="primary block">
          <Ticket />
          {pending
            ? "Registering…"
            : group
              ? "Register group (" + active.length + ")"
              : "Register solo"}
        </button>
      </fieldset>
    </form>
  );
}

export function Wallet({ recent, browse }: { recent?: Pass; browse: () => void }) {
  const [passes, setPasses] = useState<Pass[] | null>(recent ? [recent] : null),
    [confirm, ask] = useState(""),
    [busy, working] = useState(false),
    [problem, setProblem] = useState("");
  async function reload() {
    try {
      const r = await request<{ passes: Pass[] }>("passes");
      setPasses(r.passes);
    } catch (e) {
      setProblem(message(e));
    }
  }
  useEffect(() => {
    if (!recent) void reload();
  }, [recent]);
  async function change(id: string) {
    working(true);
    setProblem("");
    try {
      const data = await request<{ passes: Pass[] }>("passes", "PATCH", { action: "cancel", id });
      setPasses(recent ? data.passes.filter((x) => x.id === id) : data.passes);
      ask("");
    } catch (e) {
      setProblem(message(e));
    } finally {
      working(false);
    }
  }
  const successful = recent && passes?.some((t) => t.id === recent.id && !t.cancelled);
  return (
    <div className="inset wallet">
      <div className="eyebrow">
        {successful ? (
          <>
            <Check />
            Registration saved
          </>
        ) : (
          <>
            <Ticket />
            Floor Pass
          </>
        )}
      </div>
      <h2 id="panel-title">
        {successful ? `${recent.party.title} Pass` : "My passes"}
      </h2>
      {successful && (
        <p className="paragraph">
          {recent.party.sample
            ? "Your test registration is saved. This sample pass is not valid for entry."
            : "Show your pass with photo ID at the door. Admission is subject to venue checks."}
        </p>
      )}
      {!passes && !problem && <p role="status">Loading your passes…</p>}
      {problem && (
        <div className="issue" role="alert">
          {problem}
        </div>
      )}
      {passes?.length === 0 && (
        <div className="blank">
          <Ticket size={36} />
          Your next guest-list pass will appear here.
        </div>
      )}
      {passes?.map((item) => (
        <div key={item.id} className="ticket-wrap">
          <PassCard pass={item} />
          {!item.cancelled && (
            <div className="manage-pass">
              {item.canCancel ? (
                confirm === item.id ? (
                  <div className="confirm">
                    Cancel this entire booking?
                    <div>
                      <button
                        disabled={busy}
                        className="remove"
                        onClick={() => change(item.id)}
                      >
                        Yes, cancel
                      </button>
                      <button disabled={busy} className="textbtn" onClick={() => ask("")}>
                        Keep pass
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {item.cancelDeadlineLabel && (
                      <span className="cancel-note">
                        Cancellation open until {item.cancelDeadlineLabel}
                      </span>
                    )}
                    <button className="muted-btn" onClick={() => ask(item.id)}>
                      Cancel pass
                    </button>
                  </>
                )
              ) : (
                <span className="cancel-note">
                  {item.cancelDeadlineLabel
                    ? `Cancellation closed (${item.cancelDeadlineLabel})`
                    : "Non-cancellable pass"}
                </span>
              )}
            </div>
          )}
        </div>
      ))}
      <button className="outline block" onClick={browse}>
        {recent ? "Browse more parties" : "Browse parties"}
      </button>
    </div>
  );
}
