import { tr, kn } from "../../i18n";
import { TravelDetails, type TravelDetail } from "./TravelDetails";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  BedDouble,
  BookOpen,
  Check,
  Compass,
  ExternalLink,
  MapPin,
  MessageCircle,
  RotateCcw,
  Send,
  X,
} from "lucide-react";
import type { Destination } from "../../types/destination";
import { deviceAvailability, startDevice, writeOnDevice, type DeviceSession } from "./device-ai";

type Mode = "guide" | "device" | "openai" | "groq";
type Answer = TravelDetail & {
  text: string;
  mode: Mode;
  topic: string | null;
  destinationId: string | null;
  places: { id: string; name: string; source: string; heritageSource?: string }[];
  suggestions: string[];
  revision?: number | null;
  notice?: string;
  fixedFacts?: boolean;
  links?: { name: string; url: string }[];
};
type Turn = { question: string; mapId: string; answer?: Answer; error?: string };
type Props = {
  onMap: (id: string) => void;
  selected: Destination;
  places: Destination[];
  onGuide: (id: string) => void;
  onStays: (id: string) => void;
};
const modeNames = { guide: "NeleGo guide", device: "On-device AI", openai: "OpenAI", groq: "Groq" };
const firstPrompts = ["Plan a day here", "What should I eat?", "What’s nearby?"];

export default function TravelChat({ selected, places, onGuide, onStays, onMap }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const scrollBox = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const ongoing = useRef<AbortController | null>(null);
  const boot = useRef<AbortController | null>(null);
  const device = useRef<DeviceSession | null>(null);
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [hasSavedTrip, setHasSavedTrip] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>("guide");
  const [groqReady, setGroqReady] = useState(false);
  const [cloudReady, setCloudReady] = useState(false);
  const [localStatus, setLocalStatus] =
    useState<Awaited<ReturnType<typeof deviceAvailability>>>("unavailable");
  const [preparing, setPreparing] = useState(false);
  const [deviceNotice, setDeviceNotice] = useState("");
  const modeMenu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetch("/api/chat", { signal: controller.signal })
      .then(async (r) => (r.ok ? ((await r.json()) as { openAI?: boolean; groq?: boolean }) : null))
      .then((data) => {
        if (!controller.signal.aborted) {
          setCloudReady(data?.openAI === true);
          setGroqReady(data?.groq === true);
        }
      })
      .catch(() => {});
    fetch("/api/chat/context", { signal: controller.signal })
      .then((r) => r.json())
      .then((c) => {
        if (!controller.signal.aborted) setHasSavedTrip(Boolean(c.itinerary));
      })
      .catch(() => {});
    deviceAvailability().then((status) => {
      if (!controller.signal.aborted) setLocalStatus(status);
    });
    return () => controller.abort();
  }, [open]);
  useEffect(
    () => () => {
      ongoing.current?.abort();
      boot.current?.abort();
      device.current?.destroy();
    },
    [],
  );
  useEffect(() => {
    if (open && scrollBox.current) scrollBox.current.scrollTop = scrollBox.current.scrollHeight;
  }, [turns, open, busy]);

  useEffect(() => {
    function identityChanged() {
      clearLocalChat();
      setHasSavedTrip(false);
      dialog.current?.close();
    }
    window.addEventListener("nelego-account-changed", identityChanged);
    return () => window.removeEventListener("nelego-account-changed", identityChanged);
  }, []);
  function show() {
    dialog.current?.showModal();
    setOpen(true);
  }
  function close() {
    dialog.current?.close();
  }
  function closeModes() {
    if (modeMenu.current) modeMenu.current.open = false;
  }
  async function reset(forget = false) {
    if (forget && !window.confirm("Delete your current itinerary, preferences and recent places?"))
      return;
    try {
      const r = await fetch("/api/chat/context" + (forget ? "" : "?scope=conversation"), {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!r.ok) throw Error();
    } catch {
      setDeviceNotice("Couldn’t clear your travel memory. Please try again.");
      return;
    }
    if (forget) setHasSavedTrip(false);
    clearLocalChat();
  }
  function clearLocalChat() {
    ongoing.current?.abort();
    ongoing.current = null;
    boot.current?.abort();
    boot.current = null;
    device.current?.destroy();
    device.current = null;
    setMode("guide");
    setPreparing(false);
    setDeviceNotice("");
    setBusy(false);
    setTurns([]);
    setDraft("");
    closeModes();
    input.current?.focus();
  }
  async function chooseMode(next: Mode) {
    if (ongoing.current || boot.current) return;
    setDeviceNotice("");
    if (next !== "device" || device.current) {
      setMode(next);
      closeModes();
      return;
    }
    const controller = new AbortController();
    boot.current = controller;
    setPreparing(true);
    setDeviceNotice("Preparing the browser’s AI model…");
    try {
      const session = await startDevice(controller.signal, (percent) => {
        if (!controller.signal.aborted)
          setDeviceNotice("Preparing the browser’s AI model · " + percent + "%");
      });
      if (controller.signal.aborted) {
        session.destroy();
        return;
      }
      device.current = session;
      setLocalStatus("available");
      setMode("device");
      setDeviceNotice("");
      closeModes();
    } catch {
      if (!controller.signal.aborted)
        setDeviceNotice("The browser could not start its AI model. The NeleGo guide is ready.");
    } finally {
      if (boot.current === controller) {
        boot.current = null;
        setPreparing(false);
      }
    }
  }

  async function ask(value: string, retry = false) {
    const question = value.trim();
    if (!question || question.length > 600 || ongoing.current || boot.current) return;
    const controller = new AbortController();
    ongoing.current = controller;
    const earlier = retry ? turns.slice(0, -1) : turns;
    const recent = earlier.filter((turn) => turn.answer).slice(-3);
    const last = recent.at(-1);
    const sameMap = last?.mapId === selected.id;
    const destinationId =
      sameMap && last?.answer?.destinationId ? last.answer.destinationId : selected.id;
    const previousTopic = sameMap ? last?.answer?.topic : null;
    const history = recent.map((turn) => ({
      question: turn.question,
      answer: turn.answer!.text.slice(0, 1600),
    }));
    const pending = { question, mapId: selected.id };
    const prior = earlier.slice(-29);
    setTurns([...prior, pending]);
    setDraft("");
    setBusy(true);
    closeModes();
    // A suggested question disappears after submission. Keep keyboard focus in the dialog.
    const focusNext =
      window.matchMedia("(pointer: fine)").matches || document.activeElement === input.current
        ? input.current
        : scrollBox.current;
    focusNext?.focus({ preventScroll: true });
    const timeout = window.setTimeout(() => controller.abort(), mode === "device" ? 60000 : 65000);
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: question,
          tripRevision: earlier.filter((t) => t.answer?.revision).at(-1)?.answer?.revision,
          mapChanged: Boolean(last && !sameMap),
          destinationId,
          previousTopic,
          history: ["openai", "groq"].includes(mode) ? history : [],
          provider: mode === "device" ? "guide" : mode,
          useAI: mode === "openai" || mode === "groq",
        }),
      });
      if (!response.ok) {
        const reason = await response.json().catch(() => ({}));
        throw Error(reason.error || "Could not load a reply.");
      }
      let answer: Answer = await response.json();
      if (answer.itinerary) setHasSavedTrip(true);
      if (mode === "device" && device.current && !answer.fixedFacts) {
        const ids = new Set(
          answer.places.length ? answer.places.map((place) => place.id) : [destinationId],
        );
        const notes = places
          .filter((place) => ids.has(place.id))
          .map(
            ({
              name,
              intro,
              history,
              status,
              statusNote,
              season,
              access,
              tip,
              care,
              food,
              culture,
              nearby,
              duration,
            }) => ({
              name,
              intro,
              history,
              status,
              statusNote,
              season,
              access,
              tip,
              care,
              food,
              culture,
              duration,
              nearby: nearby.map(({ name, note }) => ({ name, note })),
            }),
          );
        try {
          const text = await writeOnDevice(
            device.current,
            { notes, history, question },
            controller.signal,
          );
          answer = { ...answer, text, mode: "device" };
        } catch {
          answer = {
            ...answer,
            notice: "The browser AI could not finish. Here is the guide’s answer.",
          };
        }
      }
      if (ongoing.current === controller) setTurns([...prior, { ...pending, answer }]);
    } catch (e) {
      if (ongoing.current === controller)
        setTurns([
          ...prior,
          {
            ...pending,
            error:
              e instanceof Error && e.name !== "AbortError"
                ? e.message
                : tr("The travel desk took too long. Please retry."),
          },
        ]);
    } finally {
      window.clearTimeout(timeout);
      if (ongoing.current === controller) {
        ongoing.current = null;
        setBusy(false);
      }
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void ask(draft);
  }
  const lastAnswer = turns.at(-1)?.answer;
  const hasModes = groqReady || cloudReady || localStatus !== "unavailable" || mode !== "guide";

  return (
    <>
      <button
        aria-label="NeleGo AI"
        className="travel-chat-launch"
        onClick={show}
        aria-haspopup="dialog"
        aria-controls="nelego-travel-chat"
        aria-expanded={open}
      >
        <MessageCircle size={19} aria-hidden="true" />
        <span>NeleGo AI</span>
      </button>
      <dialog
        ref={dialog}
        id="nelego-travel-chat"
        className="travel-chat"
        aria-labelledby="travel-chat-title"
        onClose={() => {
          setOpen(false);
          closeModes();
          if (boot.current) {
            boot.current.abort();
            boot.current = null;
            setPreparing(false);
            setDeviceNotice("");
          }
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        <div className="travel-chat-shell">
          <header className="travel-chat-header">
            <span className="travel-chat-stamp" aria-hidden="true">
              <Compass size={24} strokeWidth={1.5} />
            </span>
            <div>
              <h2 id="travel-chat-title">NeleGo AI</h2>
              <p>{tr("Karnataka travel desk")}</p>
            </div>
            <div className="travel-chat-tools">
              {turns.length > 0 && (
                <button
                  type="button"
                  aria-label={tr("Start a new chat")}
                  disabled={busy || preparing}
                  title={tr("Start a new chat")}
                  onClick={() => reset()}
                >
                  <RotateCcw size={17} />
                </button>
              )}
              <button type="button" autoFocus aria-label={tr("Close travel chat")} onClick={close}>
                <X size={21} />
              </button>
            </div>
          </header>
          {hasModes && (
            <details className="travel-chat-modes" ref={modeMenu}>
              <summary>
                {tr("Reply mode ·")} {modeNames[mode]}
              </summary>
              <div>
                <button disabled={busy || preparing} onClick={() => chooseMode("guide")}>
                  {mode === "guide" && <Check size={15} />}
                  {tr("NeleGo guide")}{" "}
                </button>
                {localStatus !== "unavailable" && (
                  <button disabled={busy || preparing} onClick={() => chooseMode("device")}>
                    {mode === "device" && <Check size={15} />}
                    {tr("On-device AI")}{" "}
                  </button>
                )}
                {groqReady && (
                  <button disabled={busy || preparing} onClick={() => chooseMode("groq")}>
                    {mode === "groq" && <Check size={15} />}Groq
                  </button>
                )}
                {cloudReady && (
                  <button disabled={busy || preparing} onClick={() => chooseMode("openai")}>
                    {mode === "openai" && <Check size={15} />}OpenAI
                  </button>
                )}
              </div>
              {localStatus !== "unavailable" && (
                <p>
                  {" "}
                  {tr("On-device AI writes replies in this browser.")}{" "}
                  {localStatus !== "available" &&
                    " Enabling it may download a model of several GB."}
                </p>
              )}
              {cloudReady && (
                <p>
                  {" "}
                  {tr(
                    "Choosing OpenAI sends your question and up to three earlier exchanges to OpenAI.",
                  )}{" "}
                </p>
              )}
              {groqReady && (
                <p>
                  {" "}
                  {tr(
                    "Choosing Groq sends your question, recent exchanges and public guide excerpts to Groq.",
                  )}{" "}
                </p>
              )}
              {preparing && (
                <button
                  className="travel-chat-text-action"
                  onClick={() => {
                    boot.current?.abort();
                    boot.current = null;
                    setPreparing(false);
                    setDeviceNotice("");
                  }}
                >
                  {" "}
                  {tr("Cancel setup")}{" "}
                </button>
              )}
            </details>
          )}
          {hasSavedTrip && !turns.length && (
            <button
              className="travel-chat-text-action"
              disabled={busy}
              onClick={() => ask("Show my itinerary")}
            >
              {" "}
              {tr("Open my saved itinerary")}{" "}
            </button>
          )}
          {deviceNotice && (
            <p className="travel-chat-note" role="status">
              {deviceNotice}
            </p>
          )}
          <div
            className="travel-chat-log"
            ref={scrollBox}
            role="log"
            aria-label={tr("Conversation")}
            aria-live="polite"
            aria-relevant="additions text"
            tabIndex={0}
          >
            {turns.length === 0 && (
              <div className="travel-chat-welcome">
                <div className="travel-chat-photo">
                  <img src={selected.image} alt="" loading="lazy" />
                  <span>
                    <MapPin size={14} />
                    {tr(selected.name)}
                  </span>
                </div>
                <h3>{tr("Namaskara!")}</h3>
                {kn && <p>ಪ್ರವಾಸ ಸಹಾಯಕನ ಕೆಲವು ಉತ್ತರಗಳು ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಬರಬಹುದು.</p>}
                <p>
                  {" "}
                  {tr("We can start in")} {tr(selected.name)}{" "}
                  {tr(
                    "or somewhere else in Karnataka. Ask about a route, compare two places, or tell me your budget and travel dates.",
                  )}{" "}
                </p>
              </div>
            )}
            {turns.map((turn, index) => (
              <article className="travel-chat-turn" key={index}>
                <p className="travel-chat-question">
                  <span className="travel-chat-sr">{tr("You asked.")} </span>
                  {turn.question}
                </p>
                {turn.answer && (
                  <div className="travel-chat-answer">
                    <span className="travel-chat-byline">
                      <Compass size={15} />
                      {modeNames[turn.answer.mode]}
                    </span>
                    {turn.answer.notice && <p className="travel-chat-note">{turn.answer.notice}</p>}
                    <p className="travel-chat-copy">{turn.answer.text}</p>
                    <TravelDetails
                      answer={turn.answer}
                      onMap={(id) => {
                        close();
                        onMap(id);
                      }}
                    />
                    {turn.answer.links && (
                      <div className="chat-source-list">
                        {turn.answer.links.map((l) => (
                          <a key={l.url} href={l.url} target="_blank" rel="noreferrer">
                            {l.name} ↗
                          </a>
                        ))}
                      </div>
                    )}
                    {turn.answer.places.map((place) => (
                      <div className="travel-chat-links" key={place.id}>
                        <button
                          onClick={() => {
                            close();
                            onGuide(place.id);
                          }}
                        >
                          <BookOpen size={14} />
                          {place.name} {tr("guide")}{" "}
                        </button>
                        {(turn.answer!.topic === "stays" || turn.answer!.lodging) && (
                          <button
                            onClick={() => {
                              close();
                              onStays(place.id);
                            }}
                          >
                            <BedDouble size={15} /> {tr("Nearby stays")}{" "}
                          </button>
                        )}
                        {turn.answer!.places.length <= 2 && (
                          <a
                            href={place.heritageSource || place.source}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {place.heritageSource ? "UNESCO" : tr("Official source")}{" "}
                            <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {turn.error && (
                  <div className="travel-chat-answer">
                    <p>{turn.error}</p>
                    {index === turns.length - 1 && (
                      <button
                        className="travel-chat-text-action"
                        onClick={() => ask(turn.question, true)}
                      >
                        {" "}
                        {tr("Retry question")}{" "}
                      </button>
                    )}
                  </div>
                )}
              </article>
            ))}
            {busy && (
              <p className="travel-chat-wait" role="status">
                {" "}
                {tr("Looking into your question…")}{" "}
              </p>
            )}
          </div>
          <div className="travel-chat-bottom">
            {!busy && (!turns.length || lastAnswer) && (
              <div className="travel-chat-prompts" aria-label={tr("Suggested questions")}>
                {(lastAnswer?.suggestions || firstPrompts).map((label) => (
                  <button key={label} disabled={preparing} onClick={() => ask(label)}>
                    {tr(label)}
                  </button>
                ))}
              </div>
            )}
            {(hasSavedTrip || turns.length > 0) && (
              <details className="chat-memory">
                <summary>{tr("Trip memory")}</summary>
                <button
                  className="travel-chat-text-action"
                  disabled={busy}
                  onClick={() => reset(true)}
                >
                  {" "}
                  {tr("Forget trip and preferences")}{" "}
                </button>
              </details>
            )}
            <form onSubmit={submit} className="travel-chat-composer">
              <label className="travel-chat-sr" htmlFor="travel-chat-input">
                {" "}
                {tr("Your Karnataka travel question")}{" "}
              </label>
              <textarea
                id="travel-chat-input"
                ref={input}
                rows={1}
                maxLength={600}
                value={draft}
                placeholder={tr("Ask a travel question…")}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    void ask(draft);
                  }
                }}
              />
              <button
                type="submit"
                aria-label={tr("Send question")}
                disabled={!draft.trim() || busy || preparing}
              >
                <Send size={18} />
              </button>
            </form>
            <p className="travel-chat-footnote">
              {mode === "guide"
                ? tr("Replies from NeleGo’s destination guides.")
                : mode === "device"
                  ? tr("NeleGo finds the notes. Your browser writes the reply.")
                  : mode === "groq"
                    ? tr("Groq selects passages from NeleGo’s guide.")
                    : tr("OpenAI uses your recent chat and NeleGo’s guides.")}
            </p>
          </div>
        </div>
      </dialog>
    </>
  );
}
