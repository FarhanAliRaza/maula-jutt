import { describe, expect, it } from 'vitest';
import type { DuelState } from '../core/contracts';
import { airFor, drumFor } from './engine';
import { fillFor, nextBeat, notesBetween } from './patterns';
describe('drum patterns', () => {
  it('gives the same notes however the time is sliced', () => {
    for (const s of ['heartbeat', 'groove', 'double'] as const) {
      const whole = notesBetween(s, 0, 32, .18, true), parts = []; let a = 0;
      while (a < 32) { const b = Math.min(32, a + .1234); parts.push(...notesBetween(s, a, b, .18, true)); a = b; }
      const key = (n: { pos: number; stroke: string }) => n.pos.toFixed(6) + n.stroke;
      expect(parts.map(key).sort()).toEqual(whole.map(key).sort());
    }
  });
  it('strikes every beat exactly on the beat, and loudest there', () => {
    for (const s of ['groove', 'double'] as const) for (let b = 0; b < 16; b++) {
      const n = notesBetween(s, b, b + 1, .18), on = n.filter(x => x.pos === b); expect(on.some(x => x.stroke === 'dagga')).toBe(true);
      if (b % 4 !== 3) expect(Math.max(...on.map(x => x.vel))).toBe(Math.max(...n.map(x => x.vel)));
    }
  });
  it('heartbeat is bass only at half time; stop and dagga plan nothing', () => {
    const n = notesBetween('heartbeat', 0, 8, .18); expect(n.every(x => x.stroke === 'dagga')).toBe(true); expect(n.filter(x => x.vel > .6).map(x => x.pos)).toEqual([0, 2, 4, 6]);
    expect(notesBetween('stop', 0, 8, 0)).toEqual([]); expect(notesBetween('dagga', 0, 8, 0)).toEqual([]);
  });
  it('double time has twice the strokes; ghosts exist; fills come now and then', () => {
    expect(notesBetween('double', 0, 2, 0).length).toBe(2 * notesBetween('groove', 0, 2, 0).length);
    expect(notesBetween('groove', 0, 2, 0).filter(x => x.vel < .3).length).toBeGreaterThan(1);
    const f = Array.from({ length: 32 }, (_, i) => fillFor(i) >= 0); expect(f[3] && f[7] && !f[0]).toBe(true); expect(f.filter(Boolean).length).toBeLessThan(16);
  });
  it('works before the origin and lands changes on a beat', () => { expect(notesBetween('groove', -2, 0, 0)[0].pos).toBe(-2); expect(nextBeat(3)).toBe(3); expect(nextBeat(3.01)).toBe(4); });
  it('the drum is silent from the look until the fight', () => {
    const st = (phase: string, drummer: string) => ({ phase, beat: { drummer } }) as unknown as DuelState;
    expect(drumFor(st('walk', 'heartbeat'))).toBe('heartbeat'); expect(drumFor(st('stare', 'heartbeat'))).toBe('stop'); expect(drumFor(st('fight', 'groove'))).toBe('groove');
    expect(airFor(st('tasveer', 'stop'))).toMatchObject({ wind: 0, drone: 0 }); expect(airFor(st('stare', 'heartbeat')).pitch).toBeLessThan(airFor(st('walk', 'heartbeat')).pitch);
  });
});
