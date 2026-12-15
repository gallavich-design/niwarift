// Usage: npx tsx scripts/make-icons.ts — renders every logo and icon file from
// assets/brand/niwarift-logo.webp (the original logo, transparent background).
//  - public/logo.png: trimmed logo for the app header, login page and deck images
//  - public/icons/*.png: home-screen / PWA icons on the light page colour
//  - src/app/favicon.ico: browser tab icon (16, 32 and 48 px)
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const SRC = "assets/brand/niwarift-logo.webp";
const PAPER = "#fbfaf7"; // --paper in globals.css (light mode)

/** The logo trimmed to its artwork and fitted into a `size` square with `pad` (0–1) of margin. */
async function square(size: number, pad: number, background: string | null) {
  const trimmed = await sharp(SRC).trim().toBuffer();
  const inner = Math.round(size * (1 - 2 * pad));
  const art = await sharp(trimmed).resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  const bg = background ?? { r: 0, g: 0, b: 0, alpha: 0 };
  return sharp({ create: { width: size, height: size, channels: 4, background: bg } }).composite([{ input: art, gravity: "center" }]).png().toBuffer();
}

/** An .ico file holding PNG images (supported by every current browser). */
function ico(pngs: { size: number; data: Buffer }[]) {
  const header = Buffer.alloc(6 + 16 * pngs.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = header.length;
  pngs.forEach((p, i) => {
    const e = 6 + 16 * i;
    header.writeUInt8(p.size >= 256 ? 0 : p.size, e);
    header.writeUInt8(p.size >= 256 ? 0 : p.size, e + 1);
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(p.data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += p.data.length;
  });
  return Buffer.concat([header, ...pngs.map((p) => p.data)]);
}

(async () => {
  const out: [string, Buffer][] = [
    ["public/logo.png", await square(128, 0, null)],
    ["public/icons/icon-192.png", await square(192, 0.1, PAPER)],
    ["public/icons/icon-512.png", await square(512, 0.1, PAPER)],
    // Maskable: artwork inside the 80% safe zone of a full-bleed background.
    ["public/icons/maskable-512.png", await square(512, 0.2, PAPER)],
    ["public/icons/apple-touch-icon.png", await square(180, 0.12, PAPER)],
  ];
  for (const [file, data] of out) {
    writeFileSync(file, data);
    console.log(file, data.length);
  }
  const fav = await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await square(size, 0, null) })));
  writeFileSync("src/app/favicon.ico", ico(fav));
  console.log("src/app/favicon.ico");
})();
