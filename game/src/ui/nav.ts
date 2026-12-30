/* Up and down for menus, and the pad's A button, which every pad player presses to accept. InputFrame has neither, so
   the interface listens for them here, only for its own lists. */
const UP = new Set(['ArrowUp', 'KeyW']), DOWN = new Set(['ArrowDown', 'KeyS']);

export interface Vertical { sample(): -1 | 0 | 1; /** Pad A went down since the last call. */ accept(): boolean; dispose(): void; }
export function createVertical(target: Window): Vertical {
  const held = new Set<string>(); let taps: (-1 | 1)[] = [], gap = false, wasA = false;
  const dir = (code: string): -1 | 0 | 1 => (UP.has(code) ? -1 : DOWN.has(code) ? 1 : 0);
  const onDown = (e: KeyboardEvent) => { const d = dir(e.code); if (!d || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; held.add(e.code); if (taps.length < 4) taps.push(d); };
  const onUp = (e: KeyboardEvent) => { held.delete(e.code); };
  const onBlur = () => { held.clear(); taps = []; };
  target.addEventListener('keydown', onDown); target.addEventListener('keyup', onUp); target.addEventListener('blur', onBlur);
  const pads = (): (Gamepad | null)[] => { try { return target.navigator.getGamepads?.() ?? []; } catch { return []; } };
  const pad = (): -1 | 0 | 1 => {
    for (const p of pads()) {
      if (!p || !p.connected || p.mapping !== 'standard') continue;
      if (p.buttons[12]?.pressed) return -1;
      if (p.buttons[13]?.pressed) return 1;
      const y = p.axes[1] ?? 0; if (Math.abs(y) > .55 && Math.abs(y) > Math.abs(p.axes[0] ?? 0)) return y < 0 ? -1 : 1;
    }
    return 0;
  };
  return {
    sample() {
      /* Between two queued taps the axis goes back to centre for a tick, so each tap is seen as its own step. */
      if (gap) { gap = false; return 0; }
      const tap = taps.shift();
      if (tap) { if (taps.length) gap = true; return tap; }
      for (const c of held) return dir(c);
      return pad();
    },
    accept() { const a = pads().some(p => !!p && p.connected && p.mapping === 'standard' && !!p.buttons[0]?.pressed), hit = a && !wasA; wasA = a; return hit; },
    dispose() { target.removeEventListener('keydown', onDown); target.removeEventListener('keyup', onUp); target.removeEventListener('blur', onBlur); },
  };
}
