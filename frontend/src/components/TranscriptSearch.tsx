import React, { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { api, time } from "../lib";

export function TranscriptSearch({
  open,
  report,
}: {
  open: (id: string) => void;
  report: (e: unknown) => void;
}) {
  const [q, setQ] = useState(""),
    [semantic, setSemantic] = useState(false),
    [searched, setSearched] = useState(false),
    [results, setResults] = useState<
      {
        meeting_id: string;
        meeting_title: string;
        segment_id: string;
        start: number;
        text: string;
      }[]
    >([]);
  return (
    <div className="panel padded">
      <h2>Find it in the conversation</h2>
      <form
        className="speaker-form"
        onSubmit={(e) => {
          e.preventDefault();
          api<typeof results>(
            "/search?q=" + encodeURIComponent(q) + "&semantic=" + semantic,
          )
            .then((r) => {
              setResults(r);
              setSearched(true);
            })
            .catch(report);
        }}
      >
        <input
          aria-label="Search all transcripts"
          required
          maxLength={500}
          placeholder="Search authorized meeting transcripts…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button className="primary">
          <Search size={18} />
          Search
        </button>
      </form>
      <label className="check-label">
        <input
          type="checkbox"
          checked={semantic}
          onChange={(e) => setSemantic(e.target.checked)}
        />
        Semantic search (requires enabled local embeddings)
      </label>
      {results.map((r) => (
        <div className="search-result" key={r.segment_id}>
          <button className="text-button" onClick={() => open(r.meeting_id)}>
            {r.meeting_title} · {time(r.start)}
          </button>
          <p>{r.text}</p>
        </div>
      ))}
      {searched && !results.length && (
        <p className="muted">No matching transcript segments.</p>
      )}
      <p className="muted footnote">
        Cross-meeting conversational chat is planned for Phase 2.
      </p>
    </div>
  );
}
