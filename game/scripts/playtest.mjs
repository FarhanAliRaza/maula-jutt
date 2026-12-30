// Plays a whole duel in the built game with a scripted player and photographs each phase.
//   node scripts/playtest.mjs [query] [skill]     skill: learner (default) | idle | masher
// Writes shots/play_<phase>.png and prints what happened. Run `npx vite build` first.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { resolve, extname, normalize } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = resolve(import.meta.dirname, '../../docs');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png' };
const server = createServer((req, res) => {
  let p = normalize(resolve(ROOT, '.' + decodeURIComponent(req.url.split('?')[0])));
  if (!p.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  if (existsSync(p) && statSync(p).isDirectory()) p = resolve(p, 'index.html');
  if (!existsSync(p)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' }); createReadStream(p).pipe(res);
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const query = process.argv[2] || '?seed=11', skill = process.argv[3] || 'learner', tag = process.argv[4] || 'play';
mkdirSync('shots', { recursive: true });
for (const f of readdirSync('shots')) if (f.startsWith(tag + '_') && f.endsWith('.png')) unlinkSync('shots/' + f);     // no pictures left over from an earlier run
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERR ' + e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/play/${query}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__lalkara && window.__lalkara.app.screen !== 'boot', null, { timeout: 15000 });
await page.evaluate(skill => {
  const L = window.__lalkara, B = { Light: 1, Heavy: 2, Guard: 4, Dodge: 8, Roar: 16 };
  let hold = 0, until = 0, seenTell = -1, tapOff = false;
  L.log = []; let lastPhase = '';
  L.setBot((s, app) => {
    if (s.phase !== lastPhase) { L.log.push([s.tick, s.phase]); lastPhase = s.phase; }
    const me = s.fighters[0], he = s.fighters[1], d = Math.abs(he.x - me.x), toward = he.x > me.x ? 1 : -1;
    if (skill === 'idle') return { move: 0, held: 0 };
    if (s.phase === 'walk') return { move: 1, held: 0 };
    if (s.phase === 'stare' || s.phase === 'roar') {
      if (s.opener.result) return { move: 0, held: 0 };
      const f = s.opener.flinchTick;
      return { move: 0, held: f >= 0 && s.tick >= f + 5 ? 0 : B.Roar };       // let go five ticks after he flinches
    }
    if (s.phase === 'tasveer' || s.phase === 'settle' || s.phase === 'over' || s.phase === 'clash') return { move: 0, held: 0 };
    if (skill === 'masher') return { move: toward, held: s.tick % 6 < 3 ? B.Light : 0 };
    // learner: guard what he telegraphs once it has been on screen for 14 ticks, hit him in his gaps, finish him when broken
    if (he.action === 'broken') return { move: d > 1.2 ? toward : 0, held: d < 1.6 ? B.Heavy : 0 };
    const threat = (he.stage === 'startup' || he.stage === 'active') && he.action !== 'heavyCharge' || he.action === 'heavyCharge';
    if (threat) { if (seenTell < 0) seenTell = s.tick; } else seenTell = -1;
    if (threat && d < 2.4 && s.tick - seenTell >= 14) return { move: 0, held: B.Guard };
    if (d > 1.25) return { move: toward, held: 0 };
    tapOff = !tapOff;
    const open = he.action === 'parried' || he.action === 'stagger' || he.stage === 'recovery' || he.action === 'idle' || he.action === 'walk' || he.action === 'hit';
    return { move: 0, held: open && tapOff ? B.Light : 0 };
  });
}, skill);
const shot = async name => { await page.screenshot({ path: `shots/${tag}_${name}.png` }); };
await shot('0_censor');
await page.keyboard.press('Enter'); await page.waitForTimeout(700); await shot('1_title');
await page.evaluate(() => window.__lalkara.actions.startDuel());
await page.waitForFunction(() => window.__lalkara.app.screen === 'duel', null, { timeout: 15000 });
const seen = new Set(); let n = 2; const t0 = Date.now(); let lastFight = 0;
while (Date.now() - t0 < 240000) {
  const st = await page.evaluate(() => { const L = window.__lalkara, s = L.sim.state; return { screen: L.app.screen, phase: s.phase, pt: s.phaseTick, beat: (() => { if (s.phase !== 'tasveer' || !s.tasveer) return null; let t = s.phaseTick; for (const k of ['black', 'stroke', 'hoarding', 'drip', 'flash']) { if (t < s.tasveer.beats[k]) return k + (k === 'hoarding' && t > 40 ? '2' : ''); t -= s.tasveer.beats[k]; } return 'flash'; })(), hs: s.hitstop, a: s.fighters.map(f => f.action) }; });
  const key = st.phase === 'tasveer' ? 'tasveer_' + (st.beat ?? '') : st.phase;
  const wait = { walk: 60, stare: 100, roar: 30, clash: 12, settle: 80, tasveer: 0 }[st.phase] ?? 8;
  if (!seen.has(key) && st.pt >= wait) { seen.add(key); await shot(`${n++}_${key}`); }
  if (st.phase === 'fight' && st.hs > 0 && !seen.has('hit' + st.a.join())) { seen.add('hit' + st.a.join()); if (n < 40) await shot(`${n++}_hit_${st.a.join('_')}`); }
  if (st.phase === 'fight' && Date.now() - lastFight > 6000) { lastFight = Date.now(); await shot(`${n++}_fight`); }
  if (st.screen === 'result') break;
  await page.waitForTimeout(40);
}
await page.waitForTimeout(1200); await shot(`${n++}_result`);
const info = await page.evaluate(() => { const L = window.__lalkara, s = L.sim.state; return { screen: L.app.screen, tick: s.tick, winner: s.winner, opener: s.opener.result, dum: s.fighters.map(f => Math.round(f.dum)), stats: s.stats, log: L.log }; });
await browser.close(); server.close();
console.log(JSON.stringify(info)); console.log('errors', JSON.stringify(errors));
process.exit(errors.length ? 1 : 0);
