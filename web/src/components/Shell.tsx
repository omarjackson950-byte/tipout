import { NavLink, Link } from "react-router-dom";
import type { ReactNode } from "react";

const links = [
  { to: "/", label: "Tonight", end: true },
  { to: "/shift/new", label: "New shift", end: false },
  { to: "/lookup", label: "Lookup", end: false },
  { to: "/guide", label: "Guide", end: false },
];

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="app">
      <header className="top">
        <Link to="/" className="brand">
          TipOut
        </Link>
        <span className="stamp">Testnet</span>
      </header>
      <p className="banner">Testnet USDC only. These tokens have no dollar value.</p>
      <div className="content">{children}</div>
      <nav className="nav">
        {links.map((link) => (
          <NavLink key={link.to} to={link.to} end={link.end}>
            {link.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
