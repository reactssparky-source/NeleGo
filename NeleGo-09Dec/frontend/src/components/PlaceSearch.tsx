import { tr, kn } from "../i18n";
import { useState, useRef, useMemo, useEffect } from "react";
import { Search, ArrowUpRight, MapPin } from "lucide-react";
import { searchIndex, suggest, type Suggestion } from "../data/suggestions";
import type { AppModel } from "../hooks/useNeleGo";

export default function PlaceSearch({ model }: { model: AppModel }) {
  const { query, setQuery, region, all, search } = model;
  const [open, setOpen] = useState(false),
    [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const [above, setAbove] = useState(false);
  const index = useMemo(() => searchIndex(all, region), [all, region]);
  const matches = useMemo(() => suggest(index, query), [index, query]);
  const visible = open && matches.length > 0;
  const selected = matches[active];
  const top = selected || matches[0];
  const suffix =
    visible && top && tr(top.label).toLowerCase().startsWith(query.toLowerCase())
      ? tr(top.label).slice(query.length)
      : "";
  useEffect(() => {
    if (!visible) return;
    function position() {
      const rect = input.current?.getBoundingClientRect();
      if (!rect) return;
      const viewport = window.visualViewport;
      const below =
        (viewport?.height || window.innerHeight) + (viewport?.offsetTop || 0) - rect.bottom;
      const above = rect.top - (viewport?.offsetTop || 0) - 105;
      setAbove(below < 245 && above > below);
    }
    position();
    window.addEventListener("scroll", position, { passive: true });
    window.visualViewport?.addEventListener("resize", position);
    return () => {
      window.removeEventListener("scroll", position);
      window.visualViewport?.removeEventListener("resize", position);
    };
  }, [visible]);
  function close() {
    setOpen(false);
    setActive(-1);
  }
  function choose(s: Suggestion) {
    close();
    input.current?.blur();
    setQuery(tr(s.label));
    void search(undefined, "all", s.query, region, s.district, false);
  }
  useEffect(() => {
    if (active >= 0 && visible)
      document.getElementById("place-option-" + active)?.scrollIntoView({ block: "nearest" });
  }, [active, visible]);
  return (
    <div className="search-place">
      <Search size={21} aria-hidden="true" />
      <span>
        <label className="field-label" htmlFor="place-search">
          {" "}
          {tr("WHERE DOES YOUR HEART GO?")}{" "}
        </label>
        <span className="place-entry">
          {suffix && (
            <span className="completion" aria-hidden="true">
              <span>{query}</span>
              {suffix}
            </span>
          )}
          <input
            ref={input}
            id="place-search"
            type="search"
            role="combobox"
            autoComplete="off"
            spellCheck={false}
            aria-label={tr("Search a destination")}
            aria-expanded={visible}
            aria-autocomplete="both"
            aria-controls={visible ? "place-options" : undefined}
            aria-activedescendant={visible && selected ? "place-option-" + active : undefined}
            placeholder={tr("A place, a feeling, a little escape…")}
            value={query}
            maxLength={120}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onBlur={close}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Escape" && open) {
                e.preventDefault();
                close();
                return;
              }
              if (!matches.length) return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setOpen(true);
                setActive((i) =>
                  e.key === "ArrowDown"
                    ? (i + 1) % matches.length
                    : i <= 0
                      ? matches.length - 1
                      : i - 1,
                );
              } else if (
                visible &&
                e.key === "ArrowRight" &&
                suffix &&
                e.currentTarget.selectionStart === query.length
              ) {
                e.preventDefault();
                setQuery(tr(top.label));
                setActive(-1);
              } else if (e.key === "Enter" && visible && (selected || matches[0].correction)) {
                e.preventDefault();
                choose(top);
              } else if (e.key === "Enter") {
                close();
                input.current?.blur();
              }
            }}
          />
        </span>
      </span>
      {visible && (
        <div className={above ? "place-menu place-menu-above" : "place-menu"}>
          <div className="place-menu-title">
            {matches[0].correction ? tr("Did you mean…") : tr("Places in Karnataka")}
          </div>
          <ul id="place-options" role="listbox" aria-label={tr("Suggested places")}>
            {matches.map((s, i) => (
              <li
                key={s.district + s.label}
                id={"place-option-" + i}
                role="option"
                aria-selected={active === i}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(s)}
              >
                <MapPin size={16} aria-hidden="true" />
                <span>
                  <strong>{tr(s.label)}</strong>
                  <small>
                    {s.detail
                      .split(" · ")
                      .map(tr)
                      .join(" · ")
                      .replace(/ guides?$/, kn ? " ತಾಣಗಳು" : "$&")}
                  </small>
                </span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
