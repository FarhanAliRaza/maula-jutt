import * as A from './audio_measure';
import { Engine } from '../src/audio/engine';
import { Desk } from '../src/audio/mix';
import { DEFAULT_SETTINGS } from '../src/core/settings';
import type { DrummerState, FrameInfo } from '../src/core/contracts';
/* The bench. Buttons for a person, window.__audio for a script. */
const root = document.getElementById('app')!, log = document.getElementById('log')!, settings = { ...DEFAULT_SETTINGS };
let ctx: AudioContext | null = null, engine: Engine, desk: Desk, scope: AnalyserNode, duel = new A.FakeDuel(), running = false, acc = 0, last = 0, script: A.Script | undefined;
function on(): AudioContext {
  if (!ctx) { ctx = new AudioContext(); scope = ctx.createAnalyser(); scope.fftSize = 2048; scope.connect(ctx.destination); engine = new Engine(ctx, scope, 3); desk = new Desk(ctx, scope); requestAnimationFrame(loop); }
  void ctx.resume(); return ctx;
}
function loop(now: number) {
  requestAnimationFrame(loop); const dt = Math.min(.1, (now - last) / 1000); last = now; desk.levels(settings);
  if (running) { acc += dt * 60; while (acc >= 1) { duel.step(script); acc--; } }
  const f: FrameInfo = { state: duel.state, events: duel.events, time: now / 1000, dt, paused: !running, settings }; engine.update(f, acc); duel.events = [];
  const c = document.getElementById('scope') as HTMLCanvasElement, g = c.getContext('2d')!, d = new Float32Array(2048); scope.getFloatTimeDomainData(d);
  g.fillStyle = '#0d0912'; g.fillRect(0, 0, 1200, 60); g.strokeStyle = '#f0b51f'; g.beginPath(); d.forEach((v, i) => g.lineTo(i * 1200 / 2048, 30 - v * 29)); g.stroke();
}
const section = (t: string) => { const h = document.createElement('h2'); h.textContent = t; const d = document.createElement('div'); root.append(h, d); return d; };
const button = (into: HTMLElement, t: string, f: () => void) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { on(); f(); }; into.append(b); return b; };
const vol = section('Faders'); for (const k of ['master', 'music', 'sfx'] as const) { const l = document.createElement('label'), i = document.createElement('input'); i.type = 'range'; i.min = '0'; i.max = '1'; i.step = '.01'; i.value = String(settings[k]); i.oninput = () => { settings[k] = +i.value; }; l.append(k + ' ', i); vol.append(l); }
const dr = section('The drummer'), states: DrummerState[] = ['heartbeat', 'groove', 'double', 'stop', 'dagga'];
for (const s of states) button(dr, s, () => { script = undefined; if (!running) { duel = new A.FakeDuel(); duel.state.beat.drummer = s; running = true; } else duel.drummer(s); });
button(dr, 'pause / resume', () => { running = !running; });
button(dr, 'whole duel (28 s)', () => { duel = new A.FakeDuel(); A.DUEL.setup(duel); script = A.DUEL.script; running = true; acc = 0; });
const groups: Record<string, HTMLElement> = {};
for (const [n, play] of Object.entries(A.SOUNDS)) { const k = /^(hit|perfect|guard break|clash)/.test(n) ? 'Hits' : /^(dagga|tili|chimta|dhol)/.test(n) ? 'Drum, one stroke' : /^tell/.test(n) ? 'Warnings' : /^(bharak|grunt|exhale|crowd)/.test(n) ? 'Voices' : /^ui/.test(n) ? 'Menu' : 'Moves and the rest'; button(groups[k] ??= section(k), n, () => play(on(), desk.sfx, on().currentTime + .01, Math.random)); }
button(section('Check'), 'measure everything', async () => { log.textContent = 'rendering...'; log.textContent = JSON.stringify({ desk: await A.measureDesk(), groove: await A.measureGroove(), stop: await A.measureStop(), duck: await A.measureDuck(), pile: await A.measurePile(), sounds: await A.measureSounds() }, null, 1); });
(window as any).__audio = A;
