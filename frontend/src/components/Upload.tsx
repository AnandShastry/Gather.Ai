import React, { useEffect, useRef, useState } from "react";
import { UploadCloud, ShieldCheck } from "lucide-react";
import { api, type Template, type Meeting } from "../lib";

export function Upload({
  complete,
  report,
}: {
  complete: (id: string) => void;
  report: (e: unknown) => void;
}) {
  const [title, setTitle] = useState(""),
    [file, setFile] = useState<File | null>(null),
    [consent, setConsent] = useState(false),
    [templates, setTemplates] = useState<Template[]>([]),
    [template, setTemplate] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    api<Template[]>("/templates").then(setTemplates).catch(report);
  }, []);
  return (
    <form
      className="panel padded form-width"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!file) return;
        setBusy(true);
        const data = new FormData();
        data.set("title", title);
        data.set("consent", String(consent));
        data.set("template_id", template);
        data.set("file", file);
        try {
          const meeting = await api<Meeting>("/meetings", {
            method: "POST",
            body: data,
          });
          complete(meeting.id);
        } catch (err) {
          report(err);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Meeting title
        <input
          required
          maxLength={240}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Product planning · November"
        />
      </label>
      <label className="upload-zone">
        <UploadCloud size={40} />
        <strong>{file ? file.name : "Choose a recording"}</strong>
        <span>MP3, WAV, M4A, MP4, WebM · Up to 1 GB by default</span>
        <input
          type="file"
          accept=".mp3,.wav,.m4a,.mp4,.webm"
          required
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
      </label>
      <label>
        Summary template
        <select value={template} onChange={(e) => setTemplate(e.target.value)}>
          <option value="">General business meeting</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      <label className="check-label">
        <input
          type="checkbox"
          required
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        <span>
          I confirm that all required participant recording consents have been
          obtained. This attestation will be stored with the meeting.
        </span>
      </label>
      <div className="notice">
        <ShieldCheck size={20} />
        <span>
          Processing uses the models configured on this server. First-time model
          downloads may take several minutes.
        </span>
      </div>
      <button className="primary" disabled={busy || !consent || !file}>
        {busy ? "Uploading…" : "Upload and process"}
      </button>
    </form>
  );
}
