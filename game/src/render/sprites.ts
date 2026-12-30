import { rng, TAU } from '../core/math';
/* Small pictures painted once and stamped many times: building a gradient per puff per frame is what makes canvas slow. */
const cache = new Map<string, HTMLCanvasElement>();
function make(key: string, w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  let c = cache.get(key);
  if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')!); cache.set(key, c); }
  return c;
}
/** A soft round glow. */
export const glow = (col: string) => make('glow' + col, 96, 96, g => {
  const gr = g.createRadialGradient(48, 48, 0, 48, 48, 48); gr.addColorStop(0, col); gr.addColorStop(.35, col + '99'); gr.addColorStop(.7, col + '2e'); gr.addColorStop(1, col + '00');
  g.fillStyle = gr; g.fillRect(0, 0, 96, 96);
});
/** A cel-painted ball of dust: lumpy edge, a lit top and a shaded belly, like the clouds in the backdrops. */
export const DUST_VARIANTS = 4;
export const dust = (lit: string, dark: string, v: number) => make('dust' + lit + dark + v, 128, 128, g => {
  const r = rng(70 + v), B: number[][] = [[64, 66, 31]];
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + r() * .5, d = 24 + r() * 10; B.push([64 + Math.cos(a) * d, 66 + Math.sin(a) * d * .8, 12 + r() * 11]); }
  const blobs = (dx: number, dy: number, k: number) => { g.beginPath(); for (const b of B) { g.moveTo(b[0] + dx + b[2] * k, b[1] + dy); g.arc(b[0] + dx, b[1] + dy, b[2] * k, 0, TAU); } g.fill(); };
  g.fillStyle = dark; blobs(0, 0, 1);
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = lit; blobs(5, -9, .88);
  g.globalCompositeOperation = 'destination-in';   // thin out toward the rim so overlapping puffs melt together
  const gr = g.createRadialGradient(64, 64, 10, 64, 64, 60); gr.addColorStop(0, 'rgba(0,0,0,.95)'); gr.addColorStop(.72, 'rgba(0,0,0,.8)'); gr.addColorStop(1, 'rgba(0,0,0,.25)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
