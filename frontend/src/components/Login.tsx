import React, { useEffect, useRef, useState } from "react";
import { AudioLines, ShieldCheck } from "lucide-react";
import { mutate, type User } from "../lib";

export function Login({ onLogin }: { onLogin: (u: User) => void }) {
  const [email, setEmail] = useState("admin@localhost"),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <div className="login">
      <div className="login-brand">
        <AudioLines size={35} />
        <h1>vakyasmriti.</h1>
        <p>
          A little more clarity.
          <br />
          After every conversation.
        </p>
        <span>
          <ShieldCheck size={18} />
          Your infrastructure. Your information.
        </span>
      </div>
      <form
        className="panel login-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            onLogin(await mutate<User>("/auth/login", { email, password }));
          } catch (err) {
            setError(String(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className="eyebrow">WELCOME TO YOUR WORKSPACE</p>
        <h2>Sign in to Vakyasmriti</h2>
        <p className="muted">Use the account created by your administrator.</p>
        {error && (
          <p role="alert" className="alert">
            {error}
          </p>
        )}
        <label>
          Email
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <button className="primary" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <small className="muted">
          First setup? Retrieve the generated administrator password using the
          command in the installation guide.
        </small>
      </form>
    </div>
  );
}
