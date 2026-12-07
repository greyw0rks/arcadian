const icons: Record<string, string> = {
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  chart: "M3 3v18h18 M6 15l5-5 4 3 6-7", search: "M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  star: "m12 3 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z", file: "M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6",
  shield: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z M9 12l2 2 4-4",
  crosshair: "M12 2v6m0 8v6M2 12h6m8 0h6 M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  sliders: "M4 7h16M4 17h16 M8 4v6m8 4v6", list: "M8 6h12M8 12h12M8 18h12 M4 6h.01M4 12h.01M4 18h.01",
  wallet: "M4 6h14a2 2 0 0 1 2 2v11H4a2 2 0 0 1-2-2V6l14-3 M15 11h5v4h-5z",
  bank: "m3 9 9-6 9 6H3 M5 12v6m7-6v6m7-6v6 M3 21h18",
  pulse: "M2 12h5l3-7 4 14 3-7h5", radio: "M5 5a10 10 0 0 0 0 14m14 0a10 10 0 0 0 0-14M8 8a6 6 0 0 0 0 8m8 0a6 6 0 0 0 0-8 M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  box: "m12 3 9 5v8l-9 5-9-5V8z M3 8l9 5 9-5m-9 5v8", check: "m4 12 5 5L20 6",
  cpu: "M6 6h12v12H6z m3 3h6v6H9z M9 3v3m6-3v3m-6 12v3m6-3v3M3 9h3m-3 6h3m12-6h3m-3 6h3",
  workflow: "M3 3h6v6H3z M15 15h6v6h-6z M6 9v9h9", code: "m8 6-6 6 6 6m8-12 6 6-6 6m-2-14-4 16",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M12 7v5l3 2",
  badge: "m12 2 3 3 4 1 1 4 2 2-2 2-1 4-4 1-3 3-3-3-4-1-1-4-2-2 2-2 1-4 4-1z M8 12l3 3 5-5",
  settings: "M4 6h16M4 12h16M4 18h16 M8 3v6m8 0v6m-6 0v6", chevron: "m9 10 3 3 3-3",
  arrow: "M4 12h15m-6-6 6 6-6 6", external: "M7 17 17 7M7 7h10v10", globe: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M3 12h18 M12 3a14 14 0 0 0 0 18 14 14 0 0 0 0-18Z",
  menu: "M4 6h16M4 12h16M4 18h16", bell: "M6 9a6 6 0 0 1 12 0v5l2 3H4l2-3z M10 20h4",
  left: "m15 18-6-6 6-6", right: "m9 18 6-6-6-6", calendar: "M7 3v4m10-4v4M4 9h16M4 5h16v16H4z",
  layers: "m12 3 9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5", coin: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z M14 8h-3a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4h-3m2-10v2m0 8v2",
  trend: "m3 17 5-5 4 3 8-9m-5 0h5v5", refresh: "M20 7v5h-5 M4 17v-5h5 M5 9a8 8 0 0 1 13-4l2 2 M4 17l2 2a8 8 0 0 0 13-4",
  expand: "M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6", close: "m6 6 12 12M18 6 6 18", plus: "M12 5v14M5 12h14",
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name] ?? icons.box} /></svg>;
}

export function Mark({ size = 32 }: { size?: number }) {
  return <svg viewBox="0 0 40 40" width={size} height={size} fill="none" aria-hidden="true"><rect width="40" height="40" rx="12" fill="#FA6B70"/><path fill="#321618" d="M9 29 18.7 11H22l9 18h-5.6l-2.1-4.5h-6.7L14.2 29Zm9.2-8.3h3.4l-1.7-3.8Z"/></svg>;
}
