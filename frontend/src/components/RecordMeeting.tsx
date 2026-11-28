import { useEffect, useRef, useState } from "react";
import {
  Mic,
  Circle,
  Pause,
  Play,
  Square,
  ShieldCheck,
  Download,
  UploadCloud,
} from "lucide-react";
import { api, time, type Meeting, type Template } from "../lib";
import {
  LocalRecorder,
  MAX_RECORDING_SECONDS,
  type CaptureMode,
  type CaptureState,
  type CaptureResult,
} from "../recorder";

export function RecordMeeting({
  complete,
  report,
  dirty,
}: {
  complete: (id: string) => void;
  report: (error: unknown) => void;
  dirty: (value: boolean) => void;
}) {
  const [title, setTitle] = useState(""),
    [consent, setConsent] = useState(false),
    [mode, setMode] = useState<CaptureMode>(window.vakyasmritiDesktop?.systemAudio ? "silent_system_audio" : "microphone_and_shared_audio"),
    [state, setState] = useState<CaptureState>("idle"),
    [seconds, setSeconds] = useState(0),
    [systemAudioDetected, setSystemAudioDetected] = useState(false),
    [result, setResult] = useState<CaptureResult | null>(null),
    [url, setUrl] = useState(""),
    [busy, setBusy] = useState(false),
    [templates, setTemplates] = useState<Template[]>([]),
    [template, setTemplate] = useState(""),
    [levels, setLevels] = useState<{ name: string; value: number }[]>([]);
  const recorder = useRef<LocalRecorder | null>(null),
    mounted = useRef(true);
  const supported =
    typeof MediaRecorder !== "undefined" &&
    typeof AudioContext !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    window.isSecureContext;
  const silent = mode === "silent_system_audio";
  const desktopAvailable = window.vakyasmritiDesktop?.systemAudio === true;
  const active =
    state === "recording" || state === "paused" || state === "acquiring";
  useEffect(() => {
    mounted.current = true;
    api<Template[]>("/templates").then(setTemplates).catch(report);
    return () => {
      mounted.current = false;
      recorder.current?.dispose();
      window.vakyasmritiDesktop?.captureState("idle");
    };
  }, []);
  useEffect(() => {
    if (!result) return;
    const next = URL.createObjectURL(result.blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [result]);
  useEffect(() => {
    if (!active && !result) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active, result]);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      const current = recorder.current;
      if (!current) return;
      setSeconds(current.seconds);
      const measured = current.levels;
      setLevels(measured);
      if (measured.some(m => m.name === "Meeting / system audio" && m.value > 0)) setSystemAudioDetected(true);
      if (current.seconds >= MAX_RECORDING_SECONDS)
        current.stop("Four-hour recording limit reached; recording saved");
    }, 250);
    return () => clearInterval(timer);
  }, [active]);
  async function start() {
    if (!consent || !title.trim()) return;
    setResult(null);
    setUrl("");
    setSeconds(0);
    setSystemAudioDetected(false);
    dirty(true);
    recorder.current?.dispose();
    const next = new LocalRecorder({
      state: (s) => {
        if (mounted.current) setState(s);
        window.vakyasmritiDesktop?.captureState(s);
      },
      complete: (r) => {
        if (mounted.current) {
          setResult(r);
          setSeconds(r.seconds);
        }
      },
      error: (message) => {
        if (mounted.current) report(message);
      },
    });
    recorder.current = next;
    try {
      await next.start(mode);
    } catch (error) {
      if (mounted.current) {
        dirty(false);
        report(
          error instanceof DOMException && error.name === "NotAllowedError"
            ? "Recording permission was denied or sharing was cancelled. Nothing was uploaded."
            : error,
        );
      }
    }
  }
  async function upload() {
    if (!result) return;
    if (result.mode === "silent_system_audio" && !systemAudioDetected && !window.confirm("No system-audio signal was detected. This recording may contain only your microphone. Save it anyway?")) return;
    setBusy(true);
    const data = new FormData();
    data.set("title", title);
    data.set("consent", "true");
    data.set("template_id", template);
    data.set("capture_source", result.mode);
    data.set("recording_started_at", result.startedAt);
    data.set("recorded_duration", String(result.seconds));
    data.set(
      "file",
      new File([result.blob], `recording.${result.extension}`, {
        type: result.blob.type,
      }),
    );
    try {
      const meeting = await api<Meeting>("/meetings", {
        method: "POST",
        body: data,
      });
      dirty(false);
      setResult(null);
      complete(meeting.id);
    } catch (error) {
      report(error);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="record-grid">
      <div className="panel padded">
        <div className="section-heading">
          <h2>Record a meeting</h2>
          <span className="pill">NO BOT ATTENDEE</span>
        </div>
        <p className="muted">
          {silent ? "Capture your microphone and meeting audio directly with Vakyasmriti Desktop. Keep the meeting’s own audio enabled; laptop speakers can remain muted. No meeting window selection is needed. Only audio is saved." : "Open Teams or Google Meet in another browser tab. Select that tab and enable its audio when the browser asks what to share. Only audio is saved."}
        </p>
        {!supported && (
          <div role="alert" className="alert">
            Recording requires a browser with MediaRecorder and microphone
            access, on localhost or HTTPS. Open Vakyasmriti in a current Chrome or
            Edge browser.
          </div>
        )}
        <label>
          Meeting title
          <input
            required
            maxLength={240}
            placeholder="e.g. Customer requirements discussion"
            value={title}
            disabled={active}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          Audio to capture
          <select
            value={mode}
            disabled={active || !!result}
            onChange={(e) => setMode(e.target.value as CaptureMode)}
          >
            <option value="silent_system_audio" disabled={!desktopAvailable}>
              Silent recording — microphone + system audio{desktopAvailable ? "" : " (Vakyasmriti Desktop required)"}
            </option>
            <option value="microphone_and_shared_audio">
              My microphone + meeting tab / shared audio
            </option>
            <option value="microphone">My microphone only</option>
            <option value="shared_audio">
              Meeting tab / shared audio only
            </option>
          </select>
        </label>
        {!desktopAvailable && <p className="notice">New: Silent recording captures both sides without speaker playback or a window picker. Open the optional Vakyasmriti Desktop companion to use it; browser recording remains available.</p>}
        {silent && seconds >= 15 && !systemAudioDetected && <div role="alert" className="alert">No system-audio signal detected yet. If another participant is speaking, stop and check permissions and the meeting audio output. Do not assume their voice is being recorded.</div>}
        {silent && <p className="notice">System capture can include other apps and notification sounds. Do not mute the meeting tab or leave its audio session. Keep the microphone enabled for recording. Verify both meters before relying on a muted-speaker recording; device support varies.</p>}
        <p className="muted">
          Microphone-only does not reliably capture other participants.
          Shared-audio-only may omit your own voice. For both sides, choose
          microphone + meeting audio and use headphones to reduce echo.
        </p>
        <label className="check-label">
          <input
            type="checkbox"
            checked={consent}
            disabled={active || !!result}
            onChange={(e) => setConsent(e.target.checked)}
          />
          <span>
            I have informed participants and obtained the required consent to
            record this meeting.
          </span>
        </label>
        <div
          className={`recording-status ${state === "recording" ? "is-recording" : ""}`}
          role="status"
          aria-live="polite"
        >
          <div>
            <Circle
              size={16}
              fill={state === "recording" ? "currentColor" : "none"}
            />
            <strong>
              {state === "acquiring"
                ? "Choose audio sources"
                : state === "recording"
                  ? "Recording in progress"
                  : state === "paused"
                    ? "Recording paused"
                    : result
                      ? "Recording ready"
                      : "Ready to record"}
            </strong>
          </div>
          <span className="recording-clock" aria-label="Recorded duration">
            {time(seconds)}
          </span>
        </div>
        {active && (
          <p className="muted">
            {state === "paused"
              ? "Capture is paused. Audio will not be added until you resume."
              : "Recording notice: this computer is capturing the selected audio. Participants are not automatically notified by Vakyasmriti."}
          </p>
        )}
        {active &&
          levels.map((level) => (
            <div className="audio-level" key={level.name}>
              <span>{level.name}</span>
              <meter
                min={0}
                max={100}
                value={state === "paused" ? 0 : level.value}
              />
            </div>
          ))}
        <div className="button-row">
          {state === "idle" && !result && (
            <button
              className="primary"
              onClick={start}
              disabled={!supported || !consent || !title.trim()}
            >
              <Mic size={18} />
              Start recording
            </button>
          )}
          {state === "recording" && (
            <button
              className="secondary"
              onClick={() => recorder.current?.pause()}
            >
              <Pause size={18} />
              Pause
            </button>
          )}
          {state === "paused" && (
            <button
              className="primary"
              onClick={() => recorder.current?.resume()}
            >
              <Play size={18} />
              Resume
            </button>
          )}
          {(state === "recording" || state === "paused") && (
            <button
              className="secondary danger"
              onClick={() => recorder.current?.stop()}
            >
              <Square size={17} />
              Stop recording
            </button>
          )}
        </div>
        {result && (
          <div className="recording-review">
            <h3>Listen before processing</h3>
            <audio controls src={url} className="recording-preview" />
            <p className="muted">
              {result.stopReason} ·{" "}
              {(result.blob.size / 1024 / 1024).toFixed(1)} MB
            </p>
            <label>
              Summary template
              <select
                value={template}
                onChange={(e) => setTemplate(e.target.value)}
              >
                <option value="">General business meeting</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="button-row">
              <button
                className="primary"
                disabled={busy || !title.trim()}
                onClick={upload}
              >
                <UploadCloud size={17} />
                {busy ? "Uploading…" : "Save and transcribe"}
              </button>
              <a
                className="secondary"
                href={url}
                download={`meeting-recording.${result.extension}`}
              >
                <Download size={17} />
                Download audio
              </a>
              <button
                className="text-button danger"
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm(
                      "Discard this unsaved recording? Download it first if you need a copy.",
                    )
                  ) {
                    recorder.current?.dispose();
                    setResult(null);
                    setUrl("");
                    setState("idle");
                    setSeconds(0);
                    dirty(false);
                  }
                }}
              >
                Discard
              </button>
            </div>
          </div>
        )}
      </div>
      <aside className="panel padded recording-help">
        <ShieldCheck size={26} />
        <h3>Local capture. Local intelligence.</h3>
        <ol>
          <li>Tell participants and obtain consent.</li>
          <li>Join your Teams or Meet call normally.</li>
          <li>{silent ? "Start recording and confirm system-audio capture. No meeting window picker is needed." : "Start recording here and share the meeting tab with audio."}</li>
          <li>Check both audio meters while people speak.</li>
          <li>Stop, listen, then save and transcribe.</li>
        </ol>
        <p className="muted">
          This is audio capture during a live meeting; transcription begins
          after you stop and upload. No attendee is added and no calendar access
          is needed.
        </p>
        <p className="muted">
          Keep this tab open and your computer awake. Audio stays in browser
          memory until uploaded or downloaded; a browser crash can lose it.
          Recording is limited to four hours or 256 MB.
        </p>
        <p className="muted">
          Desktop-app/system-audio capture depends on your OS and browser. If no
          audio is supplied, Vakyasmriti stops setup with an explanation. Use the
          meeting’s browser tab when possible.
        </p>
      </aside>
    </div>
  );
}
