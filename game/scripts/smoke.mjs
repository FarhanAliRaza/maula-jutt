// Build is assumed done. Serves docs/ and plays the built game in a headless browser:
//   node scripts/smoke.mjs [query] [seconds]      e.g. node scripts/smoke.mjs "?skip&seed=7" 6
// Writes shots/smoke_*.png and fails on any console or page error.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync, mkdirSync } from 'node:fs';
import { resolve, extname, normalize } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');      // the machine's own Playwright, so its browser is found
const ROOT = resolve(import.meta.dirname, '../../docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  let p = normalize(resolve(ROOT, '.' + decodeURIComponent(req.url.split('?')[0])));
  if (!p.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  if (existsSync(p) && statSync(p).isDirectory()) p = resolve(p, 'index.html');
  if (!existsSync(p)) { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' }); createReadStream(p).pipe(res);
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const port = server.address().port, query = process.argv[2] || '', secs = Number(process.argv[3]) || 4;
mkdirSync('shots', { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERR ' + e.message));
await page.goto(`http://127.0.0.1:${port}/play/${query}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__lalkara && window.__lalkara.app.screen !== 'boot', null, { timeout: 15000 });
await page.screenshot({ path: 'shots/smoke_0.png' });
await page.keyboard.press('Enter'); await page.waitForTimeout(600); await page.keyboard.press('Enter');
await page.evaluate(() => { if (window.__lalkara.app.screen !== 'duel') window.__lalkara.actions.startDuel(); });
await page.waitForFunction(() => window.__lalkara.app.screen === 'duel', null, { timeout: 15000 });
for (let i = 1; i <= 3; i++) { await page.waitForTimeout(secs * 1000 / 3); await page.screenshot({ path: `shots/smoke_${i}.png` }); }
const info = await page.evaluate(() => { const L = window.__lalkara, s = L.sim.state; return { screen: L.app.screen, tick: s.tick, phase: s.phase, x: s.fighters.map(f => +f.x.toFixed(2)), dum: s.fighters.map(f => Math.round(f.dum)) }; });
await browser.close(); server.close();
console.log(JSON.stringify(info), 'errors', JSON.stringify(errors));
process.exit(errors.length ? 1 : 0);
