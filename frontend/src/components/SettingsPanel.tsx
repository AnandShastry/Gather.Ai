import React, { useEffect, useRef, useState } from "react";
import { api, mutate, type User, type Settings } from "../lib";

export function SettingsPanel({
  user,
  report,
  signout,
}: {
  user: User;
  report: (e: unknown) => void;
  signout: () => void;
}) {
  const [cfg, setCfg] = useState<Settings | null>(null),
    [saved, setSaved] = useState(false),
    [models, setModels] = useState<string[]>([]),
    [modelAvailable, setModelAvailable] = useState(false),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [role, setRole] = useState("member"),
    [current, setCurrent] = useState(""),
    [next, setNext] = useState(""),
    [created, setCreated] = useState(false);
  useEffect(() => {
    api<Settings>("/settings").then(setCfg).catch(report);
    if (user.role === "admin")
      api<{ available: boolean; models: string[] }>("/models")
        .then((r) => {
          setModels(r.models);
          setModelAvailable(r.available);
        })
        .catch(report);
  }, []);
  if (!cfg) return <p>Loading settings…</p>;
  return (
    <div className="settings-grid">
      <form
        className="panel padded"
        onSubmit={(e) => {
          e.preventDefault();
          mutate("/settings", cfg, "PUT")
            .then(() => setSaved(true))
            .catch(report);
        }}
      >
        <h2>Local intelligence</h2>
        <p className="muted">Applies to new uploads and retried jobs.</p>
        {user.role === "admin" && (
          <p className="notice">
            {modelAvailable
              ? `Ollama available · ${models.join(", ") || "No models installed"}`
              : "Ollama unavailable. Check the service and installed models."}
          </p>
        )}
        <fieldset disabled={user.role !== "admin"}>
          <label>
            Whisper model
            <input
              required
              value={cfg.whisper_model}
              onChange={(e) => {
                setSaved(false);
                setCfg({ ...cfg, whisper_model: e.target.value });
              }}
            />
          </label>
          <label>
            Ollama summary model
            <input
              required
              value={cfg.llm_model}
              onChange={(e) => {
                setSaved(false);
                setCfg({ ...cfg, llm_model: e.target.value });
              }}
            />
          </label>
          <label>
            Speaker attribution
            <select
              value={cfg.diarization}
              onChange={(e) => setCfg({ ...cfg, diarization: e.target.value })}
            >
              <option value="manual">Manual labels</option>
              <option value="pyannote">Automatic · pyannote local model</option>
            </select>
          </label>
          <p className="muted">
            Automatic mode needs the optional worker image and accepted model
            access terms. See installation instructions.
          </p>
          <label className="check-label">
            <input
              type="checkbox"
              checked={cfg.embeddings_enabled}
              onChange={(e) =>
                setCfg({ ...cfg, embeddings_enabled: e.target.checked })
              }
            />
            Generate semantic search embeddings
          </label>
          <label>
            Embedding model
            <input
              required
              value={cfg.embedding_model}
              onChange={(e) =>
                setCfg({ ...cfg, embedding_model: e.target.value })
              }
            />
          </label>
          <label>
            Retention days
            <input
              type="number"
              min={0}
              max={36500}
              value={cfg.retention_days}
              onChange={(e) =>
                setCfg({ ...cfg, retention_days: Number(e.target.value) })
              }
            />
          </label>
          <p className="muted">
            0 keeps meetings until deleted. Changing this can delete older
            meetings at the next cleanup run.
          </p>
          <button className="primary">Save settings</button>
          {saved && (
            <span role="status" className="saved">
              Settings saved
            </span>
          )}
        </fieldset>
      </form>
      <div>
        <form
          className="panel padded"
          onSubmit={(e) => {
            e.preventDefault();
            mutate("/auth/password", {
              current_password: current,
              new_password: next,
            })
              .then(signout)
              .catch(report);
          }}
        >
          <h2>Change password</h2>
          <label>
            Current password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </label>
          <label>
            New password
            <input
              type="password"
              autoComplete="new-password"
              minLength={12}
              required
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
          </label>
          <button className="secondary">Change and sign out</button>
        </form>
        {user.role === "admin" && (
          <form
            className="panel padded"
            onSubmit={(e) => {
              e.preventDefault();
              mutate("/users", { email, password, role })
                .then(() => {
                  setCreated(true);
                  setEmail("");
                  setPassword("");
                })
                .catch(report);
            }}
          >
            <h2>Create account</h2>
            <label>
              Email
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              Initial password
              <input
                type="password"
                autoComplete="new-password"
                minLength={12}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <label>
              Role
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="member">Member · Own meetings</option>
                <option value="admin">Administrator · All meetings</option>
              </select>
            </label>
            <button className="secondary">Create user</button>
            {created && <p role="status">Account created.</p>}
          </form>
        )}
      </div>
    </div>
  );
}
