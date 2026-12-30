"use client";
import { useState, type FormEvent } from "react";
import { Manager } from "../manager";
import { request, message } from "../request";
import { LockKeyhole, LogOut } from "lucide-react";
export function Console({ signedIn, configured }: { signedIn: boolean; configured: boolean }) {
  const [problem, error] = useState(""),
    [busy, wait] = useState(false);
  async function submit(e?: FormEvent<HTMLFormElement>) {
    e?.preventDefault();
    wait(true);
    error("");
    try {
      const form = e ? new FormData(e.currentTarget) : null;
      const data = form
        ? {
            username: String(form.get("username") ?? ""),
            password: String(form.get("password") ?? ""),
          }
        : undefined;
      await request("admin", e ? "POST" : "DELETE", data);
      window.location.replace("/admin");
    } catch (err) {
      error(message(err));
      wait(false);
    }
  }
  return (
    <main className="admin-screen">
      <div className="wrap admin-nav">
        <a className="brand" href="/" aria-label="Floor Pass home">
          <img src="/fp.svg" alt="" className="fp" />
          <img src="/brand.svg" alt="Floor Pass" className="word" />
        </a>
        <div className="actions">
          <a href="/">View site</a>
          {signedIn && (
            <button className="my-passes" disabled={busy} onClick={() => submit()}>
              <LogOut size={16} />
              Sign out
            </button>
          )}
        </div>
      </div>
      {signedIn ? (
        <div className="panel admin-content">
          {problem && (
            <div role="alert" className="issue">
              {problem}
            </div>
          )}
          <Manager />
        </div>
      ) : (
        <form className="panel admin-content login" onSubmit={submit}>
          <div className="inset">
            <div className="eyebrow">
              <LockKeyhole size={18} />
              Floor Pass
            </div>
            <h2>Organizer login</h2>
            {!configured ? (
              <p className="notice">
                Setup is incomplete. Set DATABASE_URL, FLOORPASS_ADMIN_USER and
                FLOORPASS_ADMIN_PASSWORD (at least 8 characters), then restart or redeploy. See the
                included README for details.
              </p>
            ) : (
              <>
                <label className="field">
                  Username
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    name="username"
                    placeholder="Enter your username"
                  />
                </label>
                <label className="field">
                  Password
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    name="password"
                    placeholder="Enter your password"
                  />
                </label>
                {problem && (
                  <div role="alert" className="issue">
                    {problem}
                  </div>
                )}
                <button className="primary block" disabled={busy}>
                  {busy ? "Signing in…" : "Sign in"}
                </button>
              </>
            )}
          </div>
        </form>
      )}
    </main>
  );
}
