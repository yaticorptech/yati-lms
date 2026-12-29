// Makes the small globe photos (public/gallery/w/*.webp) from the full photos in public/gallery/*.jpg.
// Run after adding or changing a gallery photo:  node scripts/gallery-photos.mjs
// The light lift the globe used to apply with a CSS filter on every frame is baked into the files here instead.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const dir = path.resolve(import.meta.dirname, '../public/gallery');
const out = path.join(dir, 'w');
fs.mkdirSync(out, { recursive: true });
let bytes = 0;
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.jpg'))) {
  const to = path.join(out, file.replace(/\.jpg$/, '.webp'));
  await sharp(path.join(dir, file))
    .rotate()
    .resize({ width: 420, withoutEnlargement: true })
    .modulate({ brightness: 1.06, saturation: 1.1 })
    .linear(1.04, -(128 * 0.04))
    .webp({ quality: 74, effort: 6 })
    .toFile(to);
  bytes += fs.statSync(to).size;
}
console.log(`✓ ${fs.readdirSync(out).length} globe photos, ${(bytes / 1024).toFixed(0)} KB in all`);
