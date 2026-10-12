import { useEffect, useRef, useState } from "react";
import { Logo } from "./Logo";
import { WalletButton } from "./WalletButton";
import { ButtonLink } from "./Button";
import { useRoute, type Route } from "../lib/hooks";

type Tone = "light" | "dark";

/** Flips to dark while a dark band sits behind the header's middle line. */
function useHeaderTone(routeKey: string): Tone {
  const [tone, setTone] = useState<Tone>("light");
  useEffect(() => {
    const headerEl = document.querySelector<HTMLElement>(".site-header");
    const update = () => {
      if (!headerEl) return;
      const y = headerEl.getBoundingClientRect().height / 2;
      const bands = document.querySelectorAll<HTMLElement>("[data-tone='dark']:not(.site-header)");
      let dark = false;
      bands.forEach((b) => {
        const r = b.getBoundingClientRect();
        if (r.top <= y && r.bottom >= y) dark = true;
      });
      setTone(dark ? "dark" : "light");
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const id = window.setTimeout(update, 60);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      window.clearTimeout(id);
    };
  }, [routeKey]);
  return tone;
}

function current(route: Route, name: "new" | "orders" | "how"): "page" | undefined {
  return route.name === name ? "page" : undefined;
}

export function Header() {
  const route = useRoute();
  const tone = useHeaderTone(route.name === "order" ? `order:${route.id}` : route.name);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  // Close the menu on navigation.
  useEffect(() => {
    setMenuOpen(false);
  }, [route]);

  // Escape closes the menu and returns focus to its toggle.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const links: Array<{ href: string; label: string; name: "how" | "orders" }> = [
    { href: "#/how-it-works", label: "How it works", name: "how" },
    { href: "#/orders", label: "My orders", name: "orders" },
  ];

  return (
    <header className="site-header" data-tone={tone}>
      <div className="container header-row" style={{ position: "relative" }}>
        <Logo />
        <nav className="header-nav" aria-label="Main">
          {links.map((l) => (
            <a key={l.href} href={l.href} className="header-link" aria-current={current(route, l.name)}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="header-actions">
          <div className="header-cta">
            <ButtonLink href="#/new" variant={tone === "dark" ? "light" : "dark"} size="md">
              New order
            </ButtonLink>
          </div>
          <WalletButton tone={tone} />
          <button
            ref={toggleRef}
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="main-menu"
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
        </div>
        {menuOpen && (
          <div className="menu-sheet" id="main-menu" ref={menuRef}>
            {links.map((l) => (
              <a key={l.href} href={l.href} aria-current={current(route, l.name)}>
                {l.label}
              </a>
            ))}
            <a href="#/new" aria-current={current(route, "new")}>
              New order
            </a>
          </div>
        )}
      </div>
    </header>
  );
}
