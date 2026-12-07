"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { groups, href, pages, type View } from "./navigation";
import { Icon, Mark } from "./workspace-icon";

const primary: readonly View[] = ["terminal", "research", "markets", "desk", "simulation", "portfolio", "monitor", "intelligence", "agents", "history", "settings"];
const names: Partial<Record<View, string>> = { terminal: "Overview", monitor: "Monitoring", intelligence: "Intelligence", history: "Evidence" };

export function Shell({ view, children, network, onNetwork, networks }: {
  view: View; children: ReactNode; network?: string; onNetwork?: (value: string) => void; networks?: readonly string[];
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [query, setQuery] = useState("");
  const [profile, setProfile] = useState({ name: "Personal workspace", role: "Guest workspace", theme: "porcelain", density: "comfortable" });
  const palette = useRef<HTMLDialogElement>(null);
  const current = names[view] ?? pages.find(item => item[0] === view)?.[1];
  const isMore = !primary.includes(view);
  useEffect(() => {
    function readProfile() {
      try {
        const saved = JSON.parse(localStorage.getItem("arcadian:preferences") ?? "null");
        if (typeof saved?.name === "string" && typeof saved?.role === "string") {
          setProfile({ name: saved.name, role: saved.role,
            theme: saved.theme === "afterhours" || saved.theme === "system" ? saved.theme : "porcelain",
            density: saved.density === "compact" ? "compact" : "comfortable" });
        }
      } catch { /* Guests can continue with default settings. */ }
    }
    readProfile();
    addEventListener("arcadian:preferences", readProfile);
    addEventListener("storage", readProfile);
    return () => {
      removeEventListener("arcadian:preferences", readProfile);
      removeEventListener("storage", readProfile);
    };
  }, []);
  const avatar = profile.name.charAt(0).toUpperCase() || "P";
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (palette.current?.open) palette.current.close();
        else palette.current?.showModal();
      }
      if (event.key === "Escape") setMobile(false);
    }
    addEventListener("keydown", shortcut);
    return () => removeEventListener("keydown", shortcut);
  }, []);

  function navLink([key, label, icon]: typeof pages[number]) {
    const name = names[key] ?? label;
    return <Link key={key} href={href(key)} title={name} aria-label={name} aria-current={view === key ? "page" : undefined} onClick={() => setMobile(false)}>
      <Icon name={icon}/><span>{name}</span>
    </Link>;
  }

  const normalizedQuery = query.trim().toLowerCase();
  const results = pages.filter(([key, label]) => (label + " " + (names[key] ?? "")).toLowerCase().includes(normalizedQuery));
  return <div className="arc" data-view={view} data-collapsed={collapsed} data-mobile={mobile} data-theme={profile.theme} data-density={profile.density}>
    <a className="arc-skip" href="#workspace-content">Skip to content</a>
    <aside className="arc-sidebar" aria-label="Arcadian sidebar">
      <Link className="arc-brand" href="/" aria-label="Arcadian Terminal"><Mark/><span>Arcadian</span></Link>
      <nav aria-label="Workspace">
        <div className="arc-nav-group"><div className="arc-nav-label">Workspace</div>
          {primary.map(key => pages.find(item => item[0] === key)!).map(navLink)}
        </div>
        <details className="arc-more" key={view} open={isMore || undefined}>
          <summary title="More tools" aria-label="More tools"><Icon name="layers"/><span>More tools</span><Icon name="chevron" size={14}/></summary>
          <div className="arc-more-links">
            {groups.map(group => {
              const extras = group.pages.filter(([key]) => !primary.includes(key));
              return extras.length > 0 && <div className="arc-nav-group" key={group.label}><div className="arc-nav-label">{group.label}</div>{extras.map(navLink)}</div>;
            })}
          </div>
        </details>
      </nav>
      <Link className="arc-about" href="/about"><Icon name="external" size={16}/><span>About Arcadian</span></Link>
    </aside>
    {mobile && <button className="arc-scrim" aria-label="Close navigation" onClick={() => setMobile(false)} />}
    <div className="arc-frame">
      <header className="arc-top">
        <button className="arc-icon arc-desktop-menu" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setCollapsed(!collapsed)}><Icon name="menu" size={17}/></button>
        <button className="arc-icon arc-mobile-menu" aria-label="Open sidebar" aria-expanded={mobile} onClick={() => setMobile(!mobile)}><Icon name="menu" size={19}/></button>
        <div className="arc-breadcrumb">{current}</div>
        <button className="arc-search" aria-label="Search workspace" onClick={() => { setQuery(""); palette.current?.showModal(); }}>
          <Icon name="search" size={18}/><span>Search assets, protocols and intelligence</span><kbd>Ctrl K</kbd>
        </button>
        {network && onNetwork && networks && <label className="arc-network"><Icon name="globe" size={16}/><select aria-label="Market network" value={network} onChange={event => onNetwork(event.target.value)}>
          {networks.map(item => <option key={item}>{item}</option>)}</select></label>}
        <Link className="arc-icon arc-bell" href="/monitor" aria-label="Monitoring and alerts"><Icon name="bell" size={19}/></Link>
        <details className="arc-profile-menu">
          <summary className="arc-profile" aria-label="Workspace and account">
            <span className="arc-avatar">{avatar}</span><span className="arc-profile-name">{profile.name}<small>{profile.role}</small></span><Icon name="chevron" size={15}/>
          </summary>
          <div className="arc-profile-popover">
            <strong>{profile.name}</strong><small>{profile.role}</small><Link href="/teams"><Icon name="bank" size={17}/> Sign in and manage teams</Link>
            <Link href="/settings" onClick={event => { const menu = event.currentTarget.closest("details"); if (menu) menu.open = false; }}><Icon name="settings" size={17}/> Workspace settings</Link>
          </div>
        </details>
      </header>
      <main id="workspace-content" className="arc-content">{children}</main>
    </div>
    <dialog ref={palette} className="arc-dialog">
      <form method="dialog"><button className="arc-icon" aria-label="Close search"><Icon name="close"/></button></form>
      <label htmlFor="arc-command">Search workspace</label>
      <input id="arc-command" autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder="Search or ask a research question…" />
      <div className="arc-command-results">{results.map(([key, label, icon]) =>
        <Link key={key} href={href(key)} onClick={() => palette.current?.close()}><Icon name={icon}/>{names[key] ?? label}<Icon name="arrow" size={15}/></Link>
      )}<Link href={query.trim() ? "/research?" + new URLSearchParams({ query: query.trim().slice(0, 300) }) : "/research"} onClick={() => palette.current?.close()}>
        <Icon name="search"/>{query.trim() ? "Research “" + query.trim().slice(0, 90) + "”" : "Research an asset"}<Icon name="arrow" size={15}/></Link></div>
    </dialog>
  </div>;
}
