import type { Difficulty, FrameInfo, Stage } from '../core/contracts';
import { resetTuning, tuningDefaults, tuningGroups } from '../core/tuning';

/** Slider limits for a number we know nothing about but its default. */
export function sliderRange(def: number): { min: number; max: number; step: number } {
  if (def === 0) return { min: 0, max: 1, step: .01 };
  const whole = Number.isInteger(def) && Math.abs(def) >= 3, top = whole ? Math.ceil(Math.abs(def) * 3) : Math.abs(def) * 3;
  const raw = top / 150, mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / mag;
  let step = (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * mag;
  if (whole) step = Math.max(1, Math.round(step));
  /* A default that does not sit on the grid (0.35 with steps of 0.02) would jump as soon as the slider was touched. */
  while (!whole && Math.abs(def / step - Math.round(def / step)) > 1e-6 && step > 1e-5) step /= step / mag === 5 || step / mag === 10 ? 5 : 2;
  const max = Math.ceil(top / step - 1e-9) * step;
  return def < 0 ? { min: -max, max: 0, step } : { min: 0, max, step };
}
const show = (v: number) => String(+v.toPrecision(4));
const LEVEL = /^(sim\.difficulty|ai\.shamsher)\.(easy|normal|hard)$/;   // three groups with the same fields: the header has to say which
const head = (m: RegExpExecArray) => (m[1] === 'ai.shamsher' ? 'his brain: ' : 'difficulty: ') + m[2];
const TONE: Record<Stage, string> = { none: '#3b2f26', startup: '#f0b51f', active: '#d3261c', recovery: '#1b8a86' };
const HISTORY = 120;

export interface Lab { el: HTMLElement; update(f: FrameInfo): void; }
export function createLab(): Lab {
  const el = document.createElement('div'); el.className = 'lab'; el.dir = 'ltr';
  el.innerHTML = '<div class="read"><div class="txt"></div><canvas width="120" height="9"></canvas></div><div class="bar"><button data-a="all">reset all</button><button data-a="copy">copy changes</button></div><div class="body"></div>';
  const txt = el.querySelector<HTMLElement>('.txt')!, cv = el.querySelector('canvas')!, g = cv.getContext('2d')!, body = el.querySelector<HTMLElement>('.body')!;
  let built = ''; let syncs: (() => void)[] = []; let lastTick = -1, lastMove = '', level: Difficulty | null = null;
  const history: [string, string][] = [];

  /** Show the level being fought, fold the other two away. Runs when the level changes, so a group opened by hand stays open. */
  function mark(open: boolean) {
    for (const box of body.querySelectorAll<HTMLDetailsElement>('details')) {
      const m = LEVEL.exec(box.dataset.g!); if (!m) continue;
      const now = m[2] === level, sum = box.querySelector('summary')!; sum.classList.toggle('now', now);
      sum.querySelector('span')!.textContent = `${head(m)}${now ? ' (this duel)' : ''}`; if (open) box.open = now;
    }
  }
  function build() {
    const open = new Set([...body.querySelectorAll('details[open]')].map(d => (d as HTMLElement).dataset.g));
    body.innerHTML = ''; syncs = [];
    for (const [name, group] of tuningGroups()) {
      const defs = tuningDefaults(name) ?? group, box = document.createElement('details'); box.dataset.g = name; box.open = open.has(name);
      const sum = document.createElement('summary'), title = document.createElement('span'), reset = document.createElement('button');
      title.textContent = LEVEL.test(name) ? head(LEVEL.exec(name)!) : name; title.title = name; reset.textContent = 'reset'; sum.append(title, reset); box.append(sum); body.append(box);
      reset.addEventListener('click', e => { e.preventDefault(); resetTuning(name); syncs.forEach(s => s()); reset.blur(); });
      for (const key of Object.keys(defs)) {
        const lab = document.createElement('label'), n = document.createElement('span'), input = document.createElement('input'), out = document.createElement('output');
        const r = sliderRange(defs[key]); n.textContent = n.title = key; input.type = 'range'; input.min = String(r.min); input.max = String(r.max); input.step = String(r.step);
        const sync = () => { input.value = String(group[key]); out.textContent = show(group[key]); lab.classList.toggle('mod', group[key] !== defs[key]); };
        input.addEventListener('input', () => { group[key] = +(+input.value).toFixed(6); sync(); });
        input.addEventListener('change', () => input.blur());          // give the keys back to the fight
        lab.append(n, input, out); box.append(lab); syncs.push(sync); sync();
      }
    }
  }
  el.querySelector('.bar')!.addEventListener('click', e => {
    const b = e.target as HTMLElement, a = b.dataset?.a; if (!a) return; b.blur();
    if (a === 'all') { resetTuning(); syncs.forEach(s => s()); return; }
    const diff: Record<string, Record<string, number>> = {};
    for (const [name, group] of tuningGroups()) { const d = tuningDefaults(name); for (const k in group) if (d && group[k] !== d[k]) (diff[name] ??= {})[k] = group[k]; }
    const s = JSON.stringify(diff, null, 2);
    void navigator.clipboard?.writeText(s).then(() => { b.textContent = 'copied'; setTimeout(() => { b.textContent = 'copy changes'; }, 900); }).catch(() => console.log(s));
  });

  return {
    el,
    update(f) {
      /* Modules register their numbers whenever they load, so rebuild when the set of groups changes. */
      const sig = [...tuningGroups()].map(([k, v]) => k + Object.keys(v).length).join();
      const is = f.state.difficulty ?? 'normal', fresh = is !== level || !/difficulty/.test(built); level = is;
      if (sig !== built) { built = sig; build(); mark(fresh); } else if (fresh) mark(true);
      const s = f.state, p = s.fighters[0], q = s.fighters[1];
      if (s.tick !== lastTick) {
        if (s.tick < lastTick) history.length = 0;
        for (let i = lastTick < 0 || s.tick < lastTick ? 1 : Math.min(HISTORY, s.tick - lastTick); i > 0; i--) history.push([TONE[p.stage], TONE[q.stage]]);
        if (history.length > HISTORY) history.splice(0, history.length - HISTORY);
        lastTick = s.tick;
        g.clearRect(0, 0, 120, 9); history.forEach(([a, b], i) => { g.fillStyle = a; g.fillRect(i, 0, 1, 4); g.fillStyle = b; g.fillRect(i, 5, 1, 4); });
      }
      if (p.moveId) lastMove = p.moveId;
      const pad = (v: string | number, n: number) => String(v).padEnd(n);
      const text = `${pad(p.action, 14)}${pad(p.stage, 9)}${String(p.actionTick).padStart(3)}t ${String(Math.round(p.stageT * 100)).padStart(3)}%\nmove ${pad(p.moveId ?? '(' + (lastMove || 'none') + ')', 13)} gap ${Math.abs(p.x - q.x).toFixed(2)}m\ndum ${pad(p.dum.toFixed(0) + ' / ' + q.dum.toFixed(0), 12)} josh ${p.josh.toFixed(2)}\nstop ${pad(s.hitstop, 3)} slow ${pad(s.slowmo, 3)} beat ${s.beat.phase.toFixed(2)}${s.beat.onBeat ? ' *' : ''}`;
      if (txt.textContent !== text) txt.textContent = text;
    },
  };
}
