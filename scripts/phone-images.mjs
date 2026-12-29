// Smaller copies of the large home page pictures, for phones only.
//   node scripts/phone-images.mjs
// Writes client/public/images/phone/ and client/src/data/phone-hero.json.
// Run it again after changing the hero slides; a slide without a copy simply
// uses its full picture on phones too.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const images = path.join(root, 'client/public/images');
const out = path.join(images, 'phone');
fs.mkdirSync(out, { recursive: true });
const report = (from, to) => console.log(`${path.basename(to)}: ${Math.round(fs.statSync(from).size / 1024)} -> ${Math.round(fs.statSync(to).size / 1024)} KB`);

// Hero: a phone shows only a tall slice of these wide photos. Cut at the
// slide's own horizontal position (left = position * what is cut away), CSS
// object-position then shows exactly the same part as with the full photo.
const RATIO = 0.9; // widest slice a phone shows (width / height)
const slides = JSON.parse(fs.readFileSync(path.join(root, 'client/src/data/hero-slides.json'), 'utf8'));
const map = {};
for (const { image, position = '50% 50%' } of slides) {
  const from = image && path.join(images, path.basename(image));
  if (!from || !fs.existsSync(from)) continue;
  const { width, height } = await sharp(from).metadata();
  const cut = Math.round(height * RATIO);
  if (cut >= width) continue;
  const name = path.basename(image);
  await sharp(from)
    .extract({ left: Math.round((parseFloat(position) / 100) * (width - cut)), top: 0, width: cut, height })
    .webp({ quality: 84, effort: 6 })
    .toFile(path.join(out, name));
  // Keyed by position as well: another position needs another cut.
  map[`${image} ${position}`] = `/images/phone/${name}`;
  report(from, path.join(out, name));
}
fs.writeFileSync(path.join(root, 'client/src/data/phone-hero.json'), `${JSON.stringify(map, null, 2)}\n`);

// The rest: the same picture at the size a phone shows it.
for (const [name, width] of [
  ['video-plant-dna.jpg', 1092],
  ['video-ctab-dna.jpg', 1092],
  ['video-alkaline-phosphatase.jpg', 1092],
  ['home-why-oprl.webp', 800],
]) {
  const from = path.join(images, name);
  const to = path.join(out, `${path.parse(name).name}.webp`);
  await sharp(from).resize({ width }).webp({ quality: 82, effort: 6 }).toFile(to);
  report(from, to);
}
