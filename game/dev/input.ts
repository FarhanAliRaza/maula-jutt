import { Btn, type InputFrame } from '../src/core/contracts';
import { createInput } from '../src/input';

const input = createInput(window);
const names = Object.entries(Btn) as [keyof typeof Btn, number][];
const say = (bits: number) => names.filter(([, b]) => bits & b).map(([n]) => n).join('+') || '.';
const now = document.getElementById('now')!, btns = document.getElementById('btns')!, log = document.getElementById('log')!;
const cells = names.map(([n, b]) => { const el = document.createElement('div'); el.className = 'b'; el.textContent = n; btns.append(el); return [el, b] as const; });
const lines: string[] = []; let tick = 0; const history: InputFrame[] = [];
(window as any).__frames = history;
let last = performance.now(), acc = 0;
function frame(t: number) {
  requestAnimationFrame(frame); acc += Math.min(100, t - last); last = t;
  while (acc >= 1000 / 60) {
    acc -= 1000 / 60; tick++;
    const f = input.sample();
    if (f.pressed || f.released) { history.push(f); lines.unshift(`${String(tick).padStart(6)}  move ${String(f.move).padStart(2)}  pressed ${say(f.pressed).padEnd(16)} released ${say(f.released)}`); lines.length = Math.min(lines.length, 24); log.textContent = lines.join('\n'); if (f.pressed & Btn.Any) input.rumble(.6, 90); }
    for (const [el, b] of cells) el.classList.toggle('held', !!(f.held & b));
    now.textContent = `tick ${tick}   device ${input.device()}   move ${f.move}   held ${say(f.held)}`;
  }
}
requestAnimationFrame(frame);
