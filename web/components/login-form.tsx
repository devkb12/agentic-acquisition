"use client";

import { CircleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { getProfile } from "@/lib/api";

export function LoginForm({ next }: { next: string }) {
  const [name, setName] = useState("");
  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    const saved = getProfile()?.name;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) setName(saved);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, passcode }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setErr((body && body.error) || `Sign-in failed (${res.status}).`);
        setBusy(false);
        return;
      }
      window.location.assign(next);
    } catch {
      setErr("Could not reach the server. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ display: "grid", gap: 16, marginTop: 24 }}>
      <div className="field">
        <label htmlFor="login-name">Your name</label>
        <input id="login-name" className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
      </div>
      <div className="field">
        <label htmlFor="login-pass">Team passcode</label>
        <input
          id="login-pass"
          className="input"
          type="password"
          value={passcode}
          onChange={(e) => setPasscode(e.target.value)}
          autoComplete="current-password"
          required
        />
      </div>
      {err && (
        <div className="alert" role="alert">
          <CircleAlert size={15} strokeWidth={1.5} /> <span>{err}</span>
        </div>
      )}
      <button type="submit" className="button" disabled={busy || !name.trim() || !passcode}>
        {busy ? (
          <>
            <span className="spinner small" aria-hidden /> Signing in…
          </>
        ) : (
          <>
            Sign in <span aria-hidden>→</span>
          </>
        )}
      </button>
    </form>
  );
}
