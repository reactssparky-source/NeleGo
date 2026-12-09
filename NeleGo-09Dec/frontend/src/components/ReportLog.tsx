import { tr, kn } from "../i18n";
import { useEffect, useState, type FormEvent } from "react";
import Modal from "./Modal";
const labels: Record<string, string> = {
  received: "Received",
  reviewing: "Under review",
  follow_up: "Follow-up needed",
  closed: "Closed",
  duplicate: "Duplicate",
};
type Report = {
  id: string;
  place: string;
  hasPhoto: boolean;
  kind: string;
  message: string;
  location?: string;
  observedOn?: string;
  createdAt: string;
  status: string;
  revision: number;
  history: { status: string; note: string; time: number }[];
};
type Log = { editor: boolean; reports: Report[]; hasMore: boolean };
const date = (n: number) =>
  new Date(n).toLocaleDateString(kn ? "kn-IN" : "en-IN", { dateStyle: "medium" });
export default function ReportLog() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="report-link" onClick={() => setOpen(true)}>
        {" "}
        {tr("My reports →")}{" "}
      </button>
      {open && (
        <Modal title={tr("Conservation reports")} onClose={() => setOpen(false)}>
          <Reports close={() => setOpen(false)} />
        </Modal>
      )}
    </>
  );
}
export function Reports({
  close,
  dashboard = false,
  onReview,
}: {
  close: () => void;
  dashboard?: boolean;
  onReview?: () => void;
}) {
  const [queue, setQueue] = useState(dashboard),
    [state, setState] = useState("all"),
    [offset, setOffset] = useState(0);
  const [log, setLog] = useState<Log | null>(null),
    [error, setError] = useState(""),
    [refresh, setRefresh] = useState(0),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    window.addEventListener("nelego-account-changed", close);
    return () => window.removeEventListener("nelego-account-changed", close);
  }, [close]);
  useEffect(() => {
    const c = new AbortController();
    setError("");
    setLog(null);
    const params = new URLSearchParams({
      scope: queue ? "queue" : "mine",
      status: state,
      offset: String(offset),
    });
    fetch("/api/observations/log?" + params, { signal: c.signal, cache: "no-store" })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw Error(data.error);
        if (!c.signal.aborted) setLog(data);
      })
      .catch((e) => {
        if (!c.signal.aborted) setError(e.message);
      });
    return () => c.abort();
  }, [queue, state, offset, refresh]);
  async function review(e: FormEvent<HTMLFormElement>, report: Report) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const payload = {
      ...Object.fromEntries(new FormData(e.currentTarget)),
      revision: report.revision,
    };
    try {
      const r = await fetch("/api/observations/" + report.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!r.ok) throw Error((await r.json()).error);
      onReview?.();
      setRefresh((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="heritage-log">
      <span className="eyebrow">{tr("HERITAGE CONSERVATION")}</span>
      <h2>{queue ? tr("Review queue") : tr("My reports")}</h2>
      <p>
        {queue
          ? tr("Updates are visible to the reporter. Leave out private details.")
          : tr(
              "Guest reports stay with this browser. Reports submitted while signed in are linked to your account.",
            )}
      </p>
      <div className="log-controls">
        {!dashboard && log?.editor && (
          <button
            onClick={() => {
              setQueue(!queue);
              setOffset(0);
              setState("all");
            }}
          >
            {queue ? tr("My reports") : tr("Review queue")}
          </button>
        )}
        <select
          aria-label={tr("Filter report status")}
          value={state}
          onChange={(e) => {
            setState(e.target.value);
            setOffset(0);
          }}
        >
          <option value="all">{tr("All statuses")}</option>
          {Object.entries(labels).map(([v, s]) => (
            <option key={v} value={v}>
              {tr(s)}
            </option>
          ))}
        </select>
        {!dashboard && <button onClick={() => setRefresh((n) => n + 1)}>{tr("Refresh")}</button>}
      </div>
      {error && <p role="alert">{tr(error)}</p>}
      {!log && !error && <p role="status">{tr("Loading reports…")}</p>}
      {log && !log.reports.length && <p>{tr("No reports to show here.")}</p>}
      {log?.reports.map((r) => (
        <article key={r.id}>
          <small>
            {r.id.slice(0, 8).toUpperCase()} · {date(Number(r.createdAt))} · {tr(labels[r.status])}
          </small>
          <h3>{tr(r.place)}</h3>
          <strong>{tr(r.kind)}</strong>
          <p>{[r.observedOn, r.location].filter(Boolean).join(" · ")}</p>
          <p>{r.message}</p>
          {r.hasPhoto && (
            <details className="report-photo">
              <summary>{tr("View attached photo")}</summary>
              <a href={"/api/observations/" + r.id + "/photo"} target="_blank" rel="noreferrer">
                <img
                  loading="lazy"
                  src={"/api/observations/" + r.id + "/photo"}
                  alt={tr("Photo attached to this report")}
                />
                {tr("Open full photo")} ↗
              </a>
            </details>
          )}
          {r.history.map((h) => (
            <div className="review-note" key={h.time}>
              <strong>
                {date(h.time)} · {tr(labels[h.status])}
              </strong>
              <p>{h.note}</p>
            </div>
          ))}
          {queue && log.editor && (
            <form className="observation-form" onSubmit={(e) => review(e, r)}>
              <label>
                {" "}
                {tr("Review status")}{" "}
                <select
                  name="status"
                  defaultValue={r.status === "received" ? "reviewing" : r.status}
                >
                  {Object.entries(labels)
                    .slice(1)
                    .map(([v, s]) => (
                      <option value={v} key={v}>
                        {tr(s)}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                {" "}
                {tr("Update for the reporter")}{" "}
                <textarea name="note" minLength={4} required maxLength={500} />
              </label>
              <button className="button dark" disabled={busy}>
                {" "}
                {tr("Save update")}{" "}
              </button>
            </form>
          )}
        </article>
      ))}
      <div className="log-controls">
        {offset > 0 && <button onClick={() => setOffset(offset - 20)}>{tr("Previous")}</button>}
        {log?.hasMore && <button onClick={() => setOffset(offset + 20)}>{tr("Next")}</button>}
      </div>
    </div>
  );
}
