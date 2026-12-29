// Makes the logo, the icons and the share image from the finished artwork.
//   npm run assets -- <avatar> <banner> <logo>   square avatar, wide banner, logo on a transparent ground
// The results go to public/img and public/favicon.ico. Raise V in src/config/assets.ts after a change, because browsers keep old files.
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = fileURLToPath(new URL("..", import.meta.url));
const [avatar, banner, logo] = process.argv.slice(2);
if (!avatar || !banner || !logo) throw new Error("Usage: npm run assets -- <avatar> <banner> <logo>");
await mkdir(`${root}public/img`, { recursive: true });
const { width } = await sharp(avatar).metadata();
/** The avatar has a wide margin. Icons keep its middle, small ones less of it, so that the letter stays readable in a browser tab. */
const icon = (n) => {
  const side = Math.round(width * (n > 100 ? 0.86 : 0.7)), edge = Math.round((width - side) / 2);
  return sharp(avatar).extract({ left: edge, top: edge, width: side, height: side }).resize(n, n).png({ compressionLevel: 9 }).toBuffer();
};
await writeFile(`${root}public/img/icon-512.png`, await icon(512));
await writeFile(`${root}public/img/icon-192.png`, await icon(192));
await writeFile(`${root}public/img/apple-icon.png`, await icon(180));
// An .ico file is a small header followed by PNG images.
const sizes = [16, 32, 48];
const parts = await Promise.all(sizes.map((n) => icon(n)));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
parts.forEach((p, i) => {
  const o = 6 + i * 16;
  head.writeUInt8(sizes[i], o);
  head.writeUInt8(sizes[i], o + 1);
  head.writeUInt16LE(1, o + 4);
  head.writeUInt16LE(32, o + 6);
  head.writeUInt32LE(p.length, o + 8);
  head.writeUInt32LE(offset, o + 12);
  offset += p.length;
});
await writeFile(`${root}public/favicon.ico`, Buffer.concat([head, ...parts]));

// The logo is wider than high; a square canvas keeps its proportions wherever it stands.
await sharp(logo).resize(256, 256, { fit: "contain", background: "#0000" }).webp({ lossless: true }).toFile(`${root}public/img/logo.webp`);
await sharp(banner).resize(1200, 630, { fit: "cover" }).webp({ quality: 90 }).toFile(`${root}public/img/share.webp`);
console.log("logo, icons and share image written");
