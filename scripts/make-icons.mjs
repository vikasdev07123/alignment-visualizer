import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const svgPath = path.resolve('public/favicon.svg');
const outDir = path.resolve('public');
const svg = fs.readFileSync(svgPath);

async function makeIcon(filename, size, paddingRatio = 0, bg = null) {
  const inner = Math.round(size * (1 - paddingRatio * 2));
  const resized = await sharp(svg)
    .resize(inner, inner, { fit: 'contain', background: { r: 234, g: 242, b: 255, alpha: 0 } })
    .png()
    .toBuffer();

  const canvas = sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: bg || { r: 234, g: 242, b: 255, alpha: 1 },
    },
  });

  await canvas
    .composite([{ input: resized, gravity: 'center' }])
    .png()
    .toFile(path.join(outDir, filename));
}

await makeIcon('icon-192.png', 192, 0.08, '#eaf2ff');
await makeIcon('icon-512.png', 512, 0.08, '#eaf2ff');
await makeIcon('icon-512-maskable.png', 512, 0.2, '#eaf2ff');
await makeIcon('apple-touch-icon.png', 180, 0.1, '#eaf2ff');

console.log('Generated PWA icons in public/.');
