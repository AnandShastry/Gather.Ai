import React, { useEffect, useRef, useState } from "react";
import { BookOpen } from "lucide-react";
import { api, mutate, type User, type Template } from "../lib";

export function Templates({
  user,
  report,
}: {
  user: User;
  report: (e: unknown) => void;
}) {
  const [items, setItems] = useState<Template[]>([]),
    [edit, setEdit] = useState<Template | null>(null);
  const load = () => api<Template[]>("/templates").then(setItems);
  useEffect(() => {
    load().catch(report);
  }, []);
  return (
    <>
      <div className="section-heading">
        <p className="muted">
          Choose the focus for your meeting notes. Evidence rules always apply.
        </p>
        {user.role === "admin" && (
          <button
            className="secondary"
            onClick={() => setEdit({ id: "", name: "", prompt: "" })}
          >
            New template
          </button>
        )}
      </div>
      <div className="template-grid">
        {items.map((t) => (
          <div className="panel padded" key={t.id}>
            <BookOpen size={23} />
            <h3>{t.name}</h3>
            <p className="muted">{t.prompt}</p>
            {user.role === "admin" && (
              <button className="text-button" onClick={() => setEdit({ ...t })}>
                Edit template
              </button>
            )}
          </div>
        ))}
      </div>
      {edit && (
        <form
          className="panel padded"
          onSubmit={(e) => {
            e.preventDefault();
            mutate(
              "/templates" + (edit.id ? "/" + edit.id : ""),
              { name: edit.name, prompt: edit.prompt },
              edit.id ? "PUT" : "POST",
            )
              .then(() => {
                setEdit(null);
                return load();
              })
              .catch(report);
          }}
        >
          <h2>{edit.id ? "Edit" : "New"} template</h2>
          <label>
            Name
            <input
              required
              maxLength={160}
              value={edit.name}
              onChange={(e) => setEdit({ ...edit, name: e.target.value })}
            />
          </label>
          <label>
            Focus instructions
            <textarea
              required
              maxLength={4000}
              value={edit.prompt}
              onChange={(e) => setEdit({ ...edit, prompt: e.target.value })}
            />
          </label>
          <div className="button-row">
            <button className="primary">Save template</button>
            <button
              type="button"
              className="secondary"
              onClick={() => setEdit(null)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </>
  );
}
