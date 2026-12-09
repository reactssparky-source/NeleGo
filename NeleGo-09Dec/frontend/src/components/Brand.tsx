import { tr } from "../i18n";
/** Shared brand component. */

export default function Brand({ light = false }: { light?: boolean }) {
  return (
    <a
      href="#home"
      className={`brand ${light ? "brand-light" : ""}`}
      aria-label={tr("NeleGo home")}
    >
      <span className="brand-symbol">
        <svg viewBox="0 0 40 44" fill="none" aria-hidden="true">
          <path
            d="M7 36V13l13 20V12h13v23H20L7 16"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M22 7c1-5 8-3 12-7 1 7-4 12-12 7Z" fill="currentColor" />
        </svg>
      </span>
      <span>
        Nele<span className="brand-go">Go</span>
        <small>{tr("ROOTED IN KARNATAKA")}</small>
      </span>
    </a>
  );
}
