export type User = { id: string; email: string; role: string };
export type Meeting = {
  id: string;
  title: string;
  created_at: string;
  status: string;
  progress: number;
  error: string | null;
  duration: number;
  language: string | null;
  summary_stale: boolean;
};
export type Segment = {
  id: string;
  start: number;
  end: number;
  text: string;
  speaker: string;
};
export type Evidence = {
  text: string;
  quote: string;
  timestamp: number;
  segment_id: string;
};
export type Action = Evidence & {
  id: string;
  owner: string;
  deadline: string;
  completed: boolean;
  meeting_id?: string;
  meeting_title?: string;
  summary_stale?: boolean;
};
export type Detail = Meeting & {
  segments: Segment[];
  speakers: Record<string, string>;
  actions: Action[];
  summary: Record<string, unknown>;
  analytics: {
    speech_seconds: number;
    silence_seconds: number;
    speakers: { speaker: string; seconds: number; percentage: number }[];
    method: string;
  };
};
export type Template = { id: string; name: string; prompt: string };
export type Settings = {
  whisper_model: string;
  llm_model: string;
  embedding_model: string;
  embeddings_enabled: boolean;
  diarization: string;
  retention_days: number;
};

export async function api<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch("/api" + url, {
    ...options,
    headers:
      options.body instanceof FormData
        ? options.headers
        : { "Content-Type": "application/json", ...options.headers },
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      message =
        typeof body.detail === "string"
          ? body.detail
          : JSON.stringify(body.detail);
    } catch {}
    throw new Error(message);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}
export const mutate = <T>(url: string, body: unknown, method = "POST") =>
  api<T>(url, { method, body: JSON.stringify(body) });
export const time = (n: number) =>
  `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
export const date = (s: string) =>
  new Date(s).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
