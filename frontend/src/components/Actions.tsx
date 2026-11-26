import React, { useEffect, useRef, useState } from "react";
import { api, mutate, time, type Action } from "../lib";
import { Empty } from "./Empty";

export function Actions({
  open,
  report,
}: {
  open: (id: string) => void;
  report: (e: unknown) => void;
}) {
  const [items, setItems] = useState<Action[]>([]);
  const load = () => api<Action[]>("/actions").then(setItems);
  useEffect(() => {
    load().catch(report);
  }, []);
  return (
    <div className="panel padded">
      <h2>Keep the next steps moving</h2>
      {!items.length && (
        <Empty
          title="Nothing pending yet"
          text="Action items with transcript evidence appear here after meetings are processed."
        />
      )}
      {items.map((a) => (
        <div className="action" key={a.id}>
          <input
            type="checkbox"
            aria-label={`Complete ${a.text}`}
            checked={a.completed}
            onChange={(e) =>
              mutate(
                "/actions/" + a.id,
                { completed: e.target.checked },
                "PATCH",
              )
                .then(load)
                .catch(report)
            }
          />
          <div>
            <strong className={a.completed ? "completed" : ""}>{a.text}</strong>
            <p className="muted">
              {a.owner} · {a.deadline}
              {a.summary_stale ? " · Transcript edited — review needed" : ""}
            </p>
            <button className="text-button" onClick={() => open(a.meeting_id!)}>
              {a.meeting_title} · {time(a.timestamp)}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
