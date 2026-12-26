import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';

await mkdir('dist', { recursive: true });
await build({
  entryPoints: ['web/main.tsx'],
  outfile: 'dist/game.js',
  bundle: true,
  minify: true,
  target: ['es2022', 'safari16'],
  jsx: 'automatic',
  legalComments: 'inline',
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'info',
});
await copyFile('web/index.html', 'dist/index.html');
await copyFile('third-party/DeskPark.LICENSE', 'dist/DeskPark.LICENSE');
await copyFile('LICENSE', 'dist/LICENSE');
