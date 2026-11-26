import React, { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  Trash2,
  RefreshCw,
  Play,
  Search,
  Clock,
  AudioLines,
} from "lucide-react";
import {
  api,
  mutate,
  date,
  time,
  type Detail,
  type User,
  type Segment,
  type Evidence,
} from "../lib";
import { Stat } from "./Stat";

export function MeetingDetail({
  detail: d,
  back,
  reload,
  deleted,
  report,
}: {
  detail: Detail;
  user: User;
  back: () => void;
  reload: () => Promise<void>;
  deleted: () => void;
  report: (e: unknown) => void;
}) {
  const [tab, setTab] = useState("summary"),
    [search, setSearch] = useState(""),
    [position, setPosition] = useState(0),
    [edit, setEdit] = useState<Segment | null>(null),
    [speaker, setSpeaker] = useState(""),
    [speakerName, setSpeakerName] = useState(""),
    [confirmDelete, setConfirmDelete] = useState(false);
  const media = useRef<HTMLVideoElement>(null);
  const seek = (n: number) => {
    if (media.current) {
      media.current.currentTime = n;
      media.current.play().catch(report);
    }
  };
  return (
    <>
      <button className="text-button" onClick={back}>
        <ChevronLeft size={17} />
        All meetings
      </button>
      <div className="page-heading detail-heading">
        <div>
          <p className="eyebrow">
            {date(d.created_at)} ·{" "}
            {d.language?.toUpperCase() || "AUTO LANGUAGE"}
          </p>
          <h1>{d.title}</h1>
          <p className="muted">
            {time(d.duration)} ·{" "}
            <span className={"status " + d.status}>{d.status}</span>
          </p>
        </div>
        <div className="button-row">
          <select
            aria-label="Export meeting"
            value=""
            onChange={(e) => {
              if (e.target.value)
                window.location.href = `/api/meetings/${d.id}/export/${e.target.value}`;
            }}
          >
            <option value="">Export meeting</option>
            {["pdf", "docx", "csv", "txt", "srt", "vtt", "json", "md"].map(
              (f) => (
                <option key={f} value={f}>
                  {f.toUpperCase()}
                </option>
              ),
            )}
          </select>
          <button
            className="icon danger"
            aria-label="Delete meeting"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={20} />
          </button>
        </div>
      </div>
      {confirmDelete && (
        <div role="alert" className="alert">
          <span>
            Delete this meeting and its transcript? Stored media is removed by
            the cleanup job.
          </span>
          <button
            className="danger secondary"
            onClick={() =>
              api("/meetings/" + d.id, { method: "DELETE" })
                .then(deleted)
                .catch(report)
            }
          >
            Delete meeting
          </button>
          <button className="secondary" onClick={() => setConfirmDelete(false)}>
            Cancel
          </button>
        </div>
      )}
      <video
        ref={media}
        className="player"
        controls
        preload="metadata"
        src={`/api/meetings/${d.id}/media`}
        onTimeUpdate={() => setPosition(media.current?.currentTime || 0)}
      />
      {!["ready", "failed"].includes(d.status) && (
        <div className="panel padded">
          <h3>Processing on your server</h3>
          <progress value={d.progress} max={100} />
          <p>
            {d.progress}% · {d.status}
          </p>
          <p className="muted">
            Preprocessing, transcription, speaker attribution, and meeting
            notes. You can leave this page.
          </p>
        </div>
      )}
      {d.status === "failed" && (
        <div className="alert">
          <span>{d.error}</span>
          <button
            className="secondary"
            onClick={() =>
              mutate("/meetings/" + d.id + "/retry", {})
                .then(reload)
                .catch(report)
            }
          >
            <RefreshCw size={16} />
            Retry with current settings
          </button>
        </div>
      )}
      {d.summary_stale && (
        <div className="alert">
          The transcript has been edited. Generated notes, citations and action
          items may no longer match. Review against the current transcript.
        </div>
      )}
      <div className="tabs">
        {["summary", "transcript", "actions", "analytics"].map((t) => (
          <button
            key={t}
            className={tab === t ? "selected" : ""}
            onClick={() => setTab(t)}
          >
            {t === "actions" ? `Action items (${d.actions.length})` : t}
          </button>
        ))}
      </div>
      {tab === "summary" && (
        <div className="panel padded">
          <div className="section-heading">
            <h2>Meeting notes</h2>
            <span className="pill">AI DRAFT · REVIEW REQUIRED</span>
          </div>
          {d.status !== "ready" ? (
            <p className="muted">
              Notes will appear after processing completes.
            </p>
          ) : (
            <>
              <p className="summary-text">
                {String(d.summary.executive_summary || "No summary generated.")}
              </p>
              {[
                "detailed_notes",
                "key_points",
                "decisions",
                "open_questions",
                "risks_dependencies",
                "requirements",
                "follow_ups",
              ].map((key) => (
                <section className="notes-section" key={key}>
                  <h3>{key.replaceAll("_", " ")}</h3>
                  {((d.summary[key] as Evidence[]) || []).length ? (
                    (d.summary[key] as Evidence[]).map((item, i) => (
                      <div className="evidence" key={i}>
                        <p>{item.text}</p>
                        <button
                          className="timestamp"
                          onClick={() => seek(item.timestamp)}
                        >
                          <Play size={12} />
                          {time(item.timestamp)}
                        </button>
                        <blockquote>{item.quote}</blockquote>
                      </div>
                    ))
                  ) : (
                    <p className="muted">None explicitly identified.</p>
                  )}
                </section>
              ))}
              {Number(d.summary.rejected_evidence_count) > 0 && (
                <p className="notice">
                  {String(d.summary.rejected_evidence_count)} generated items
                  were omitted because their evidence could not be validated.
                </p>
              )}
            </>
          )}
        </div>
      )}
      {tab === "transcript" && (
        <div className="panel padded">
          <div className="section-heading">
            <h2>Transcript</h2>
            <div className="search">
              <Search size={16} />
              <input
                aria-label="Search transcript"
                placeholder="Search this conversation…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <form
            className="speaker-form"
            onSubmit={(e) => {
              e.preventDefault();
              mutate(
                `/meetings/${d.id}/speakers`,
                { key: speaker, name: speakerName },
                "PATCH",
              )
                .then(reload)
                .catch(report);
            }}
          >
            <select
              aria-label="Speaker to rename"
              required
              value={speaker}
              onChange={(e) => setSpeaker(e.target.value)}
            >
              <option value="">Choose speaker</option>
              {Array.from(new Set(d.segments.map((s) => s.speaker))).map(
                (s) => (
                  <option key={s}>{s}</option>
                ),
              )}
            </select>
            <input
              aria-label="Speaker display name"
              placeholder="Display name"
              required
              value={speakerName}
              maxLength={120}
              onChange={(e) => setSpeakerName(e.target.value)}
            />
            <button className="secondary">Rename</button>
          </form>
          {d.segments
            .filter((s) => s.text.toLowerCase().includes(search.toLowerCase()))
            .map((s) => (
              <div
                key={s.id}
                className={`transcript-line ${position >= s.start && position < s.end ? "playing" : ""}`}
              >
                <button className="timestamp" onClick={() => seek(s.start)}>
                  {time(s.start)}
                </button>
                <div>
                  <strong>{d.speakers[s.speaker] || s.speaker}</strong>
                  <p>{s.text}</p>
                </div>
                <button
                  className="text-button"
                  onClick={() => setEdit({ ...s })}
                >
                  Edit
                </button>
              </div>
            ))}
          {!d.segments.length && (
            <p className="muted">
              Transcript appears after successful processing.
            </p>
          )}
        </div>
      )}
      {edit && (
        <div className="modal-backdrop">
          <form
            className="panel modal"
            onSubmit={(e) => {
              e.preventDefault();
              mutate(
                `/meetings/${d.id}/segments/${edit.id}`,
                { text: edit.text, speaker: edit.speaker },
                "PATCH",
              )
                .then(() => {
                  setEdit(null);
                  return reload();
                })
                .catch(report);
            }}
          >
            <h2>Edit transcript segment</h2>
            <label>
              Speaker ID
              <input
                required
                maxLength={80}
                value={edit.speaker}
                onChange={(e) => setEdit({ ...edit, speaker: e.target.value })}
              />
            </label>
            <label>
              Transcript
              <textarea
                required
                maxLength={10000}
                rows={6}
                value={edit.text}
                onChange={(e) => setEdit({ ...edit, text: e.target.value })}
              />
            </label>
            <p className="muted">
              Editing marks generated notes stale and removes this segment’s
              search embedding.
            </p>
            <div className="button-row">
              <button className="primary">Save changes</button>
              <button
                type="button"
                className="secondary"
                onClick={() => setEdit(null)}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
      {tab === "actions" && (
        <div className="panel padded">
          <h2>Next steps</h2>
          {d.actions.map((a) => (
            <div className="action" key={a.id}>
              <input
                aria-label={`Mark ${a.text} complete`}
                type="checkbox"
                checked={a.completed}
                onChange={(e) =>
                  mutate(
                    "/actions/" + a.id,
                    { completed: e.target.checked },
                    "PATCH",
                  )
                    .then(reload)
                    .catch(report)
                }
              />
              <div>
                <strong className={a.completed ? "completed" : ""}>
                  {a.text}
                </strong>
                <p className="muted">
                  Owner: {a.owner} · Deadline: {a.deadline}
                </p>
                <blockquote>{a.quote}</blockquote>
              </div>
              <button className="timestamp" onClick={() => seek(a.timestamp)}>
                {time(a.timestamp)}
              </button>
            </div>
          ))}
          {!d.actions.length && (
            <p className="muted">No evidenced action items extracted.</p>
          )}
        </div>
      )}
      {tab === "analytics" && (
        <div className="panel padded">
          <h2>Participation</h2>
          <div className="stats">
            <Stat
              label="Meeting duration"
              value={time(d.duration)}
              note="Original recording"
              icon={<Clock />}
            />
            <Stat
              label="Speech estimate"
              value={time(d.analytics.speech_seconds)}
              note="From transcript intervals"
              icon={<AudioLines />}
            />
            <Stat
              label="Silence estimate"
              value={time(d.analytics.silence_seconds)}
              note="Outside transcript intervals"
              icon={<Clock />}
            />
          </div>
          {d.analytics.speakers.map((s) => (
            <div className="participation" key={s.speaker}>
              <span>{d.speakers[s.speaker] || s.speaker}</span>
              <progress max={100} value={s.percentage} />
              <strong>{s.percentage}%</strong>
              <span>{time(s.seconds)}</span>
            </div>
          ))}
          <p className="muted">{d.analytics.method}</p>
          <h3>Discussed topics</h3>
          <div className="button-row">
            {((d.summary.topics as string[]) || []).map((t) => (
              <span className="pill" key={t}>
                {t}
              </span>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
