import { useEffect, useState, type FormEvent } from "react";
import { LayoutDashboard, RefreshCw } from "lucide-react";
import type { AppModel } from "../hooks/useNeleGo";
import Modal from "./Modal";
import { Reports } from "./ReportLog";
import { t, tr } from "../i18n";

type Summary = { total: number; received: number; active: number; photos: number; guides: number };
export default function EditorDesk({ model }: { model: AppModel }) {
  const [allowed, setAllowed] = useState(false),
    [open, setOpen] = useState(false),
    [version, setVersion] = useState(0);
  useEffect(() => {
    const changed = () => {
      setOpen(false);
      setAllowed(false);
      setVersion((n) => n + 1);
    };
    const c = new AbortController();
    window.addEventListener("nelego-account-changed", changed);
    fetch("/api/auth/session", { signal: c.signal, cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!c.signal.aborted) setAllowed(!!d.editor);
      })
      .catch(() => {});
    return () => {
      c.abort();
      window.removeEventListener("nelego-account-changed", changed);
    };
  }, [version]);
  if (!allowed) return null;
  return (
    <>
      <button className="button dark desk-launch" onClick={() => setOpen(true)}>
        <LayoutDashboard size={17} />
        {t("Admin dashboard", "ಆಡಳಿತ ಫಲಕ")}
      </button>
      {open && (
        <Modal wide title={t("Admin dashboard", "ಆಡಳಿತ ಫಲಕ")} onClose={() => setOpen(false)}>
          <Desk model={model} close={() => setOpen(false)} />
        </Modal>
      )}
    </>
  );
}
function Desk({ model, close }: { model: AppModel; close: () => void }) {
  const [summary, setSummary] = useState<Summary | null>(null),
    [page, setPage] = useState("reports"),
    [error, setError] = useState(""),
    [tick, reload] = useState(0),
    [version, reset] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setError("");
    fetch("/api/admin/summary", { cache: "no-store", signal: c.signal })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw Error(data.error);
        if (!c.signal.aborted) setSummary(data);
      })
      .catch((e) => {
        if (!c.signal.aborted) {
          setSummary(null);
          setError(e.message);
        }
      });
    return () => c.abort();
  }, [tick]);
  return (
    <div className="editor-desk">
      <span className="eyebrow">{t("NELEGO · EDITORS", "ನೆಲೆಗೋ · ಸಂಪಾದಕರು")}</span>
      <h2>{t("Admin dashboard", "ಆಡಳಿತ ಫಲಕ")}</h2>
      <p>
        {t(
          "Review private reports or update the visiting advice in a public guide.",
          "ಖಾಸಗಿ ವರದಿಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ಅಥವಾ ಸಾರ್ವಜನಿಕ ಮಾರ್ಗದರ್ಶಿಯಲ್ಲಿ ಭೇಟಿ ಸಲಹೆಯನ್ನು ಬದಲಿಸಿ.",
        )}
      </p>
      {error && <p role="alert">{tr(error)}</p>}
      {!summary && !error && <p role="status">{t("Opening dashboard…", "ಫಲಕ ತೆರೆಯುತ್ತಿದೆ…")}</p>}
      {summary && (
        <dl className="desk-metrics">
          {[
            [t("New reports", "ಹೊಸ ವರದಿಗಳು"), summary.received],
            [t("In progress", "ಪ್ರಗತಿಯಲ್ಲಿವೆ"), summary.active],
            [t("With photos", "ಚಿತ್ರ ಸಹಿತ"), summary.photos],
            [t("All reports", "ಎಲ್ಲಾ ವರದಿಗಳು"), summary.total],
          ].map(([label, count]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{count}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="museum-switch">
        <button aria-pressed={page === "reports"} onClick={() => setPage("reports")}>
          {t("Reports", "ವರದಿಗಳು")}
        </button>
        <button aria-pressed={page === "guides"} onClick={() => setPage("guides")}>
          {t("Guides", "ಮಾರ್ಗದರ್ಶಿಗಳು")} {summary?.guides}
        </button>
        <button
          className="desk-refresh"
          onClick={() => {
            reload((n) => n + 1);
            reset((n) => n + 1);
          }}
        >
          <RefreshCw size={15} />
          {tr("Refresh")}
        </button>
      </div>
      {summary &&
        (page === "reports" ? (
          <Reports key={version} dashboard close={close} onReview={() => reload((n) => n + 1)} />
        ) : (
          <GuideEdit model={model} />
        ))}
    </div>
  );
}
function GuideEdit({ model }: { model: AppModel }) {
  const [id, select] = useState(model.selected.id),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState("");
  const p = model.all.find((p) => p.id === id)!;
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    const note = new FormData(e.currentTarget).get("note");
    try {
      const r = await fetch("/api/admin/guides/" + encodeURIComponent(id) + "/visit", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note, previous: p.statusNote }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error);
      model.updateVisit(id, d.note, d.reviewedAt);
      setMsg(
        t(
          "Published. The guide now shows your new visiting note.",
          "ಪ್ರಕಟಿಸಲಾಗಿದೆ. ಹೊಸ ಸಲಹೆ ಈಗ ಮಾರ್ಗದರ್ಶಿಯಲ್ಲಿ ಕಾಣುತ್ತದೆ.",
        ),
      );
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="observation-form visit-edit" onSubmit={save}>
      <label>
        {tr("Which place?")}
        <select
          disabled={busy}
          value={id}
          onChange={(e) => {
            select(e.target.value);
            setMsg("");
          }}
        >
          {model.all.map((p) => (
            <option key={p.id} value={p.id}>
              {tr(p.name)}
            </option>
          ))}
        </select>
      </label>
      <a href={p.source} target="_blank" rel="noreferrer">
        {t("Check the source", "ಮೂಲ ಪರಿಶೀಲಿಸಿ")} ↗
      </a>
      <label>
        {t("Public visiting note", "ಸಾರ್ವಜನಿಕ ಭೇಟಿ ಸಲಹೆ")}
        <textarea
          rows={5}
          key={id + p.statusNote}
          disabled={busy}
          name="note"
          maxLength={900}
          required
          defaultValue={p.statusNote}
        />
      </label>
      <small>
        {t(
          "Visitors will see this immediately. Check the facts and leave out private report details.",
          "ಈ ಮಾಹಿತಿ ತಕ್ಷಣ ಪ್ರಕಟವಾಗುತ್ತದೆ. ಮಾಹಿತಿಯನ್ನು ಪರಿಶೀಲಿಸಿ. ಖಾಸಗಿ ವರದಿಯ ವಿವರಗಳನ್ನು ಹಂಚಬೇಡಿ.",
        )}
      </small>
      <button className="button dark" disabled={busy}>
        {t("Publish visiting note", "ಸಲಹೆ ಪ್ರಕಟಿಸಿ")}
      </button>
      <p role="status">{msg}</p>
    </form>
  );
}
