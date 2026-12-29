/* Square line icons on a 16 grid, drawn for this site. */
const PATHS = {
  arrow: "M3 8h9M8.5 4.5 12 8l-3.5 3.5",
  out: "M5 11l6-6M6 5h5v5",
  up: "M8 13V3.5M4.5 7 8 3.5 11.5 7",
  caret: "M4.5 6.5 8 10l3.5-3.5",
  close: "M4 4l8 8M12 4l-8 8",
  menu: "M2.5 5h11M2.5 11h11",
  plus: "M8 3v10M3 8h10",
  minus: "M3 8h10",
  check: "M3 8.5l3.2 3L13 4.5",
  copy: "M5.5 5.5h8v8h-8zM10.5 3h-8v8",
  wallet: "M2 4.5h12v8.5H2zM2 7h12M10.5 10.3h1",
  token: "M8 2l5.2 3v6L8 14l-5.2-3V5zM8 6v4M6 8h4",
  clock: "M2.5 2.5h11v11h-11zM8 5v3.3h2.6",
  page: "M3.5 2h6.2L12.5 5v9h-9zM6 7h4M6 10h4",
  list: "M2.5 4h2M7 4h6.5M2.5 8h2M7 8h6.5M2.5 12h2M7 12h6.5",
  same: "M3 6h10M3 10h10",
  change: "M2.5 5.5h9M9 3l2.5 2.5L9 8M13.5 10.5h-9M7 8l-2.5 2.5L7 13",
  meter: "M2.5 12.5V8M6.2 12.5V4.5M9.8 12.5V6.5M13.5 12.5V3M1.5 14.5h13",
  bell: "M4 11V7a4 4 0 0 1 8 0v4l1.3 1.5H2.7zM6.8 14.3h2.4",
  shield: "M8 2l5 2v4c0 3-2 5-5 6-3-1-5-3-5-6V4z",
  search: "M7 2.8a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4zM10.2 10.2 13.5 13.5",
  trash: "M3 4.5h10M6 4.5V2.8h4v1.7M4.3 4.5l.6 9h6.2l.6-9M6.8 7v4M9.2 7v4",
  save: "M8 2.5v7M5 6.8 8 9.8l3-3M2.8 11v2.5h10.4V11",
  play: "M5 3.5l7 4.5-7 4.5z",
  pause: "M5.5 3.5v9M10.5 3.5v9",
  link: "M6.5 9.5l3-3M7 4.5 8.5 3a3 3 0 0 1 4.3 4.3L11.3 8.8M9 11.5 7.5 13a3 3 0 0 1-4.3-4.3l1.5-1.5",
  eye: "M1.8 8S4 4 8 4s6.2 4 6.2 4-2.2 4-6.2 4-6.2-4-6.2-4zM8 6.5v3M6.5 8h3",
  flag: "M3.5 14V2.5M3.5 3h8.5l-2 3 2 3H3.5",
  book: "M8 4C6.5 3 4.5 2.8 2.5 3v9.5c2-.2 4 0 5.5 1 1.5-1 3.5-1.2 5.5-1V3C11.5 2.8 9.5 3 8 4zM8 4v9.5",
  chart: "M2.5 2.5v11h11M5 10l2.5-3 2 1.5L13 5",
} as const;
export type IconName = keyof typeof PATHS;
export const Icon = ({ name, size = 16 }: { name: IconName; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="square" strokeLinejoin="miter" aria-hidden="true">
    <path d={PATHS[name]} />
  </svg>
);
export const XGlyph = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.2 2.3h3.3l-7.2 8.2 8.5 11.2h-6.7l-5.2-6.8-6 6.8H1.6l7.7-8.8L1.2 2.3H8l4.7 6.2zm-1.2 17.4h1.8L7.1 4.2H5.1z" /></svg>
);
