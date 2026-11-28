import React, { useEffect, useRef, useState } from "react";
import {
  RefreshCw,
  Mic,
  LayoutDashboard,
  UploadCloud,
  AudioLines,
  FileText,
  CheckSquare,
  Search,
  SlidersHorizontal,
  BookOpen,
  Moon,
  Sun,
  LogOut,
  ShieldCheck,
  Clock,
  Menu,
  X,
  BarChart3,
} from "lucide-react";
import { RecordMeeting } from "./components/RecordMeeting";
import { api, date, time, type User, type Meeting, type Detail } from "./lib";
import { Login } from "./components/Login";
import { Stat } from "./components/Stat";
import { Empty } from "./components/Empty";
import { Upload } from "./components/Upload";
import { MeetingDetail } from "./components/MeetingDetail";
import { Actions } from "./components/Actions";
import { TranscriptSearch } from "./components/TranscriptSearch";
import { Templates } from "./components/Templates";
import { SettingsPanel } from "./components/SettingsPanel";
const labels: Record<string, string> = {
  dashboard: "Dashboard",
  record: "Record meeting",
  meetings: "Meetings",
  upload: "Upload recording",
  transcripts: "Transcripts",
  actions: "Action items",
  analytics: "Analytics",
  templates: "Templates",
  settings: "Settings",
};
const icons = {
  dashboard: LayoutDashboard,
  record: Mic,
  meetings: AudioLines,
  upload: UploadCloud,
  transcripts: FileText,
  actions: CheckSquare,
  analytics: BarChart3,
  templates: BookOpen,
  settings: SlidersHorizontal,
};

export function App() {
  const [recordingDirty, setRecordingDirty] = useState(false);
  const [user, setUser] = useState<User | null>(null),
    [checking, setChecking] = useState(true),
    [page, setPage] = useState("dashboard"),
    [meetings, setMeetings] = useState<Meeting[]>([]),
    [selected, setSelected] = useState<string | null>(null),
    [detail, setDetail] = useState<Detail | null>(null),
    [error, setError] = useState(""),
    [dark, setDark] = useState(localStorage.getItem("theme") === "dark"),
    [mobile, setMobile] = useState(false),
    [query, setQuery] = useState("");
  const report = (err: unknown) =>
    setError(err instanceof Error ? err.message : String(err));
  const refresh = async () => setMeetings(await api<Meeting[]>("/meetings"));
  useEffect(() => {
    api<User>("/auth/me")
      .then(setUser)
      .catch(() => {})
      .finally(() => setChecking(false));
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    if (user) refresh().catch(report);
  }, [user]);
  useEffect(() => {
    if (!user) return;
    const timer = setInterval(() => refresh().catch(report), 10000);
    return () => clearInterval(timer);
  }, [user]);
  useEffect(() => {
    if (!selected) {
      setDetail(null);
      return;
    }
    let active = true;
    setDetail(null);
    api<Detail>("/meetings/" + selected)
      .then((d) => active && setDetail(d))
      .catch(report);
    return () => {
      active = false;
    };
  }, [selected]);
  useEffect(() => {
    if (!selected || !detail || ["ready", "failed"].includes(detail.status))
      return;
    const source = new EventSource(`/api/meetings/${selected}/events`);
    source.onmessage = (event) => {
      const data = JSON.parse(event.data);
      setDetail((old) => (old ? { ...old, ...data } : old));
      if (["ready", "failed"].includes(data.status)) {
        source.close();
        api<Detail>("/meetings/" + selected)
          .then(setDetail)
          .catch(report);
        refresh().catch(report);
      }
    };
    source.addEventListener("removed", () => {
      source.close();
      setSelected(null);
      refresh().catch(report);
    });
    return () => source.close();
  }, [selected, detail?.status]);
  const open = (id: string) => {
    setSelected(id);
    setPage("meetings");
  };
  const navigate = (p: string) => {
    if (
      recordingDirty &&
      !window.confirm(
        "Leave and discard the recording held in this tab? Stop and download or upload it first to keep it.",
      )
    )
      return;
    setRecordingDirty(false);
    setPage(p);
    setSelected(null);
    setMobile(false);
    setError("");
  };
  if (checking) return <div className="center">Opening your workspace…</div>;
  if (!user) return <Login onLogin={setUser} />;
  const filtered = meetings.filter((m) =>
    m.title.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="app">
      <aside className={mobile ? "sidebar show" : "sidebar"}>
        <div className="brand">
          <div className="brandmark">
            <AudioLines size={25} />
          </div>
          <span>
            vakyasmriti<span className="brand-dot">.</span>
          </span>
          <button
            className="mobile-only icon"
            onClick={() => setMobile(false)}
            aria-label="Close navigation"
          >
            <X />
          </button>
        </div>
        <div className="workspace">
          <span className="avatar">W</span>
          <div>
            <strong>Your workspace</strong>
            <small>Self-hosted · Private</small>
          </div>
        </div>
        <p className="nav-label">WORKSPACE</p>
        <nav>
          {Object.entries(labels).map(([key, label]) => {
            const Icon = icons[key as keyof typeof icons];
            return (
              <button
                key={key}
                className={page === key ? "nav active" : "nav"}
                onClick={() => navigate(key)}
              >
                <Icon size={19} />
                {label}
                {key === "meetings" && (
                  <span className="count">{meetings.length}</span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy">
            <ShieldCheck size={21} />
            <div>
              <strong>Your meetings stay yours</strong>
              <small>Local models. Local storage.</small>
            </div>
          </div>
          <button className="nav" onClick={() => setDark(!dark)}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}{" "}
            {dark ? "Light" : "Dark"} appearance
          </button>
          <button
            className="nav"
            onClick={() => {
              if (
                recordingDirty &&
                !window.confirm(
                  "Sign out and discard the recording in this tab?",
                )
              )
                return;
              api("/auth/logout", { method: "POST" })
                .then(() => {
                  setRecordingDirty(false);
                  setUser(null);
                })
                .catch(report);
            }}
          >
            <LogOut size={18} />
            Sign out
          </button>
          <small className="email">{user.email}</small>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <button
            className="mobile-only icon"
            onClick={() => setMobile(true)}
            aria-label="Open navigation"
          >
            <Menu />
          </button>
          <span>
            Workspace <span className="slash">/</span>{" "}
            {selected ? "Meeting details" : labels[page]}
          </span>
          <span className="local-badge">
            <ShieldCheck size={15} /> Local-first
          </span>
        </header>
        <div className="content">
          {error && (
            <div role="alert" className="alert">
              {error}
              <button
                className="icon"
                onClick={() => setError("")}
                aria-label="Dismiss error"
              >
                <X size={18} />
              </button>
            </div>
          )}
          {selected ? (
            detail ? (
              <MeetingDetail
                detail={detail}
                user={user}
                back={() => setSelected(null)}
                reload={() =>
                  api<Detail>("/meetings/" + selected).then(setDetail)
                }
                deleted={() => {
                  setSelected(null);
                  refresh().catch(report);
                }}
                report={report}
              />
            ) : (
              <p>Loading meeting…</p>
            )
          ) : (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">YOUR PRIVATE MEETING WORKSPACE</p>
                  <h1>
                    {page === "dashboard"
                      ? "Make every conversation count."
                      : labels[page]}
                  </h1>
                  <p className="muted">
                    {page === "dashboard"
                      ? "Turn conversations into clear notes, decisions, and next steps."
                      : page === "meetings"
                        ? "A searchable home for your team’s conversations."
                        : page === "upload"
                          ? "Add a recording. Let your local models take it from here."
                          : ""}
                  </p>
                </div>
                {page !== "upload" && (
                  <button
                    className="primary"
                    onClick={() => navigate("upload")}
                  >
                    <UploadCloud size={18} />
                    Upload recording
                  </button>
                )}
              </div>
              {(page === "dashboard" || page === "meetings") && (
                <>
                  {page === "dashboard" && (
                    <>
                      <div className="stats">
                        <Stat
                          label="Meetings"
                          value={String(meetings.length)}
                          note="In your workspace"
                          icon={<AudioLines />}
                        />
                        <Stat
                          label="Recorded time"
                          value={`${Math.round(meetings.reduce((a, m) => a + m.duration, 0) / 60)} min`}
                          note="Time captured, knowledge kept"
                          icon={<Clock />}
                        />
                        <Stat
                          label="Ready to review"
                          value={String(
                            meetings.filter((m) => m.status === "ready").length,
                          )}
                          note="Transcribed and summarized"
                          icon={<FileText />}
                        />
                      </div>
                      <div className="intro">
                        <div>
                          <span className="pill">LOCAL INTELLIGENCE</span>
                          <h2>
                            Less note-taking.
                            <br />
                            More being present.
                          </h2>
                          <p>
                            Upload your meeting and find the details that
                            matter,
                            <br className="desktop-only" /> with every decision
                            linked back to the conversation.
                          </p>
                          <button
                            className="primary"
                            onClick={() => navigate("upload")}
                          >
                            {meetings.length
                              ? "Add a recording"
                              : "Add your first recording"}{" "}
                            <UploadCloud size={17} />
                          </button>
                        </div>
                        <div className="wave-art" aria-hidden="true">
                          {Array.from({ length: 31 }, (_, i) => (
                            <span
                              key={i}
                              style={{
                                height: `${24 + Math.abs(Math.sin(i * 1.7)) * 90 + (i > 8 && i < 23 ? 55 : 0)}px`,
                              }}
                            />
                          ))}
                          <div className="wave-caption">
                            <ShieldCheck size={16} />
                            Processed on your infrastructure
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                  <div className="section-heading">
                    <h2>
                      {page === "dashboard"
                        ? "Recent meetings"
                        : "All meetings"}
                    </h2>
                    <div className="search">
                      <Search size={17} />
                      <input
                        aria-label="Filter meetings by title"
                        placeholder="Filter by title…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="panel">
                    {filtered.length ? (
                      <div className="meeting-table">
                        <div className="table-heading">
                          <span>MEETING</span>
                          <span>DATE</span>
                          <span>DURATION</span>
                          <span>STATUS</span>
                        </div>
                        {filtered
                          .slice(0, page === "dashboard" ? 6 : 100)
                          .map((m) => (
                            <button
                              className="meeting-row"
                              key={m.id}
                              onClick={() => open(m.id)}
                            >
                              <span className="meeting-name">
                                <span className="file-icon">
                                  <AudioLines size={21} />
                                </span>
                                <span>
                                  <strong>{m.title}</strong>
                                  <small>
                                    {m.language?.toUpperCase() ||
                                      "Language auto-detection"}{" "}
                                    · Recording
                                  </small>
                                </span>
                              </span>
                              <span className="row-date">
                                {date(m.created_at)}
                              </span>
                              <span>{m.duration ? time(m.duration) : "—"}</span>
                              <span className={"status " + m.status}>
                                {m.status === "processing"
                                  ? `${m.progress}% processing`
                                  : m.status}
                              </span>
                            </button>
                          ))}
                      </div>
                    ) : (
                      <Empty
                        title={
                          query
                            ? "No matching meetings"
                            : "Your next great idea starts here"
                        }
                        text={
                          query
                            ? "Try another title."
                            : "Upload an MP3, WAV, M4A, MP4, or WebM recording to build your meeting library."
                        }
                        action={() => navigate("upload")}
                      />
                    )}
                  </div>
                  <p className="muted footnote">
                    Showing up to 100 most recent meetings. Record meeting
                    captures audio locally. Automatic attendance bots are
                    planned for a later phase.
                  </p>
                </>
              )}
              {page === "record" && (
                <RecordMeeting
                  dirty={setRecordingDirty}
                  complete={(id) => {
                    refresh().catch(report);
                    open(id);
                  }}
                  report={report}
                />
              )}
              {page === "upload" && (
                <Upload
                  complete={(id) => {
                    refresh().catch(report);
                    open(id);
                  }}
                  report={report}
                />
              )}
              {page === "actions" && <Actions open={open} report={report} />}
              {page === "transcripts" && (
                <TranscriptSearch open={open} report={report} />
              )}
              {page === "analytics" && (
                <div className="panel padded">
                  <h2>Recording overview</h2>
                  <p className="muted">
                    Open a completed meeting for speaker participation, speech
                    and silence estimates.
                  </p>
                  <div className="stats">
                    <Stat
                      label="Completed"
                      value={String(
                        meetings.filter((m) => m.status === "ready").length,
                      )}
                      note="Meetings processed"
                      icon={<CheckSquare />}
                    />
                    <Stat
                      label="Processing"
                      value={String(
                        meetings.filter((m) =>
                          ["queued", "processing", "retrying"].includes(
                            m.status,
                          ),
                        ).length,
                      )}
                      note="In the local queue"
                      icon={<RefreshCw />}
                    />
                    <Stat
                      label="Needs attention"
                      value={String(
                        meetings.filter((m) => m.status === "failed").length,
                      )}
                      note="Open a meeting to retry"
                      icon={<AudioLines />}
                    />
                  </div>
                </div>
              )}
              {page === "templates" && (
                <Templates user={user} report={report} />
              )}
              {page === "settings" && (
                <SettingsPanel
                  user={user}
                  report={report}
                  signout={() => setUser(null)}
                />
              )}
            </>
          )}
        </div>
        <footer>
          Vakyasmriti · Self-hosted meeting intelligence{" "}
          <span>Developed by Anand Shastry</span>
        </footer>
      </main>
    </div>
  );
}
