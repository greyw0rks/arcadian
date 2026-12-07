"use client";

import { useState } from "react";
import Link from "next/link";
import { Icon } from "./workspace-icon";

export interface CalendarEntry { date: string; title: string; href: string }

const utcDate = (date: Date) => date.toISOString().slice(0, 10);
const monthName = new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("en", { dateStyle: "full", timeZone: "UTC" });

export function MonitorCalendar({ today, entries }: { today: string; entries: CalendarEntry[] }) {
  const [selected, setSelected] = useState(today);
  const [cursor, setCursor] = useState(today.slice(0, 7));
  const [year, month] = cursor.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const leading = (first.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const items = entries.filter(entry => entry.date === selected);

  function move(change: number) {
    const next = new Date(Date.UTC(year, month - 1 + change, 1));
    const date = utcDate(next);
    setCursor(date.slice(0, 7));
    setSelected(today.startsWith(date.slice(0, 7)) ? today : date);
  }

  return <section className="arc-card arc-calendar" aria-label="Monitoring calendar">
    <div className="arc-card-heading"><div><h2>Monitoring calendar</h2><p aria-live="polite">{monthName.format(first)} · UTC</p></div>
      <div className="arc-calendar-nav">
        <button className="arc-icon" type="button" aria-label="Previous month" onClick={() => move(-1)}><Icon name="left" size={16}/></button>
        <button className="arc-icon" type="button" aria-label="Next month" onClick={() => move(1)}><Icon name="right" size={16}/></button>
      </div>
    </div>
    <div className="arc-calendar-grid">
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(day => <span key={day}>{day}</span>)}
      {Array.from({ length: leading }, (_, index) => <span aria-hidden="true" key={"pad" + index}/>)}
      {Array.from({ length }, (_, index) => {
        const date = new Date(Date.UTC(year, month - 1, index + 1));
        const key = utcDate(date);
        const hasActivity = entries.some(entry => entry.date === key);
        return <button key={key} type="button" data-activity={hasActivity} aria-current={key === today ? "date" : undefined}
          aria-label={fullDate.format(date) + (hasActivity ? ", activity recorded" : "")} aria-pressed={selected === key}
          onClick={() => setSelected(key)}>{index + 1}</button>;
      })}
    </div>
    <div className="arc-calendar-detail" aria-live="polite">
      <span>{fullDate.format(new Date(selected + "T00:00:00Z"))}</span>
      {items.length ? <ul>{items.slice(0, 3).map((item, index) => <li key={item.title + index}><Link href={item.href}>{item.title} <Icon name="arrow" size={13}/></Link></li>)}</ul>
        : <Link href="/monitor">No recorded events <Icon name="arrow" size={13}/></Link>}
    </div>
  </section>;
}
