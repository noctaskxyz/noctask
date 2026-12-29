/* Every picture of the brand. They come from `npm run assets -- <avatar> <banner> <logo>`; raise V afterwards, because browsers keep old files. */
const V = "?v=2";
export const ASSETS = {
  /** Square canvas, transparent ground. */
  mark: `/img/logo.webp${V}`,
  share: `/img/share.webp${V}`,
  favicon: `/favicon.ico${V}`,
  icon: `/img/icon-192.png${V}`,
  iconBig: `/img/icon-512.png${V}`,
  apple: `/img/apple-icon.png${V}`,
} as const;
