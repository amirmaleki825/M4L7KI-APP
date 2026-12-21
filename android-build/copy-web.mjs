import { mkdir, cp, rm } from 'node:fs/promises';

const files = [
  'index.html', 'style.css', 'parse.js', 'app.js', 'manifest.webmanifest',
  'avatar.jpg', 'logo.png', 'icon-192.png', 'icon-512.png',
  'icon-maskable-512.png', 'apple-touch-icon.png'
];
await rm('www', { recursive: true, force: true });
await mkdir('www', { recursive: true });
for (const file of files) await cp(file, `www/${file}`);
console.log(`Copied ${files.length} app assets into www/`);
