import { tr, kn, changeLanguage } from "../i18n";
/** Sticky navigation, mobile menu and saved-journey button. */
import type { AppModel } from "../hooks/useNeleGo";
import { Bookmark, ChevronDown, Leaf, X, Menu } from "lucide-react";
import Brand from "../components/Brand";

export default function Header({ model }: { model: AppModel }) {
  const { saved, setModal, mobileMenu, setMobileMenu, scrolled } = model;
  return (
    <header className={`site-header ${scrolled ? "scrolled" : ""}`}>
      <div className="header-inner">
        <Brand />
        <nav
          className={mobileMenu ? "navigation open" : "navigation"}
          aria-label={tr("Main navigation")}
        >
          <a href="#explore" onClick={() => setMobileMenu(false)}>
            {" "}
            {tr("Explore")} <ChevronDown size={12} />
          </a>
          <a href="#map" onClick={() => setMobileMenu(false)}>
            {" "}
            {tr("Map")}{" "}
          </a>
          <a href="#stays" onClick={() => setMobileMenu(false)}>
            {" "}
            {tr("Nearby stays")}{" "}
          </a>
          <a href="#timewalk" onClick={() => setMobileMenu(false)}>
            {" "}
            {tr("History & photos")}{" "}
          </a>
          <a href="#culture" onClick={() => setMobileMenu(false)}>
            {" "}
            {tr("Culture & cuisine")}{" "}
          </a>
          <a href="#care" onClick={() => setMobileMenu(false)}>
            {" "}
            {tr("Conservation")} <Leaf size={13} />
          </a>
        </nav>
        <button className="choose-lang" lang={kn ? "en" : "kn"} onClick={changeLanguage}>
          {kn ? "English" : "ಕನ್ನಡ"}
        </button>
        <button
          className="saved-nav"
          aria-label={`${tr("My journey")}${saved.length ? `, ${saved.length} saved places` : ""}`}
          onClick={() => setModal("saved")}
        >
          <Bookmark size={17} />
          <span>{tr("My journey")}</span>
          {saved.length > 0 && <b>{saved.length}</b>}
        </button>
        <button
          className="mobile-menu"
          aria-label={tr("Toggle navigation")}
          aria-expanded={mobileMenu}
          onClick={() => setMobileMenu((v) => !v)}
        >
          {mobileMenu ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
