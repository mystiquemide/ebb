import { Logo } from "./Logo";
import { WalletButton } from "./WalletButton";
import { useRoute } from "../lib/hooks";

export function Header() {
  const route = useRoute();
  const link = (name: "new" | "orders", label: string) => (
    <a href={`#/${name}`} className="nav-link" aria-current={route.name === name ? "page" : undefined}>
      {label}
    </a>
  );
  return (
    <header className="site-header">
      <div className="container header-row">
        <Logo />
        <nav className="nav" aria-label="Main">
          {link("new", "New order")}
          {link("orders", "My orders")}
        </nav>
        <WalletButton />
      </div>
    </header>
  );
}
