import { defineConfig, type Plugin } from 'vite';
import { createReadStream, existsSync, readdirSync } from 'node:fs';
import { resolve, extname, normalize } from 'node:path';

/* The rendered backdrops live in docs/art and are shared with the plan page. In development they are served from
   there at /art/. The build goes to docs/play, where ../art/ is the same folder. */
const ART = resolve(__dirname, '../docs/art');
const TYPES: Record<string, string> = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const art = (): Plugin => ({
  name: 'lalkara-art',
  configureServer(server) {
    server.middlewares.use('/art', (req, res, next) => {
      const file = normalize(resolve(ART, '.' + decodeURIComponent((req.url || '/').split('?')[0])));
      if (!file.startsWith(ART) || !existsSync(file)) return next();
      res.setHeader('Content-Type', TYPES[extname(file)] || 'application/octet-stream');
      createReadStream(file).pipe(res);
    });
  },
});

/* Every dev/*.html is a test page for one module, reachable at /dev/<name>.html while developing. They are not built. */
export default defineConfig({
  base: './',
  plugins: [art()],
  build: { outDir: '../docs/play', emptyOutDir: true, target: 'es2022', assetsInlineLimit: 0 },
  server: { host: '127.0.0.1' },
  test: { include: ['src/**/*.test.ts'], environment: 'node' },
} as any);
