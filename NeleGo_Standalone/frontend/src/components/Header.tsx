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
        <nav className={mobileMenu ? "navigation open" : "navigation"} aria-label="Main navigation">
          <a href="#explore" onClick={() => setMobileMenu(false)}>
            Explore <ChevronDown size={12} />
          </a>
          <a href="#map" onClick={() => setMobileMenu(false)}>
            Map
          </a>
          <a href="#stays" onClick={() => setMobileMenu(false)}>
            Nearby stays
          </a>
          <a href="#heritage" onClick={() => setMobileMenu(false)}>
            Living heritage
          </a>
          <a href="#culture" onClick={() => setMobileMenu(false)}>
            Culture & cuisine
          </a>
          <a href="#care" onClick={() => setMobileMenu(false)}>
            Conservation <Leaf size={13} />
          </a>
        </nav>
        <button
          className="saved-nav"
          aria-label={`My journey${saved.length ? `, ${saved.length} saved places` : ""}`}
          onClick={() => setModal("saved")}
        >
          <Bookmark size={17} />
          <span>My journey</span>
          {saved.length > 0 && <b>{saved.length}</b>}
        </button>
        <button
          className="mobile-menu"
          aria-label="Toggle navigation"
          aria-expanded={mobileMenu}
          onClick={() => setMobileMenu((v) => !v)}
        >
          {mobileMenu ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
