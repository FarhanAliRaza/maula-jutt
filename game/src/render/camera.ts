import type { ArenaDef, CameraState, DuelState, GameEvent, Vec2 } from '../core/contracts';
import { LOGICAL_H, LOGICAL_W } from '../core/contracts';
import { approach, clamp, DEG, lerp, smooth } from '../core/math';
import { tuning } from '../core/tuning';

/* The camera looks at the rendered picture, not at a 3D world, so everything here is in "picture pixels": the arena's
   640 x 360 image, where a world point is (centreX + x * pxPerM, groundY - y * pxPerM). A View maps those to the
   screen. CameraState.x / y are metres from the rest framing (0, 0 shows the whole picture), tilt is in degrees. */

export const CAM = tuning('render.camera', {
  zoomMin: 1.02, zoomMax: 1.32, margin: 4.2,        // metres of air kept around the two men
  follow: .16, zoomHalf: .28, slack: 28,            // seconds to close half the gap; picture px it may look past the edge
  windLight: .015, windHeavy: .07, windFinisher: .2, lean: .22,
  punch2: .035, punchHeavy: .07, punch3: .17, punch4: .2, punchHalf: .2,
});
export const SHAKE = tuning('render.shake', {
  maxPx: 15, maxTilt: 3.2, decay: 1.7, speed: 1,
  tier1: .16, tier2: .3, heavy: .48, tier3: .55, tier4: .95, roar: .6, kick4: 5,
});

const CX = LOGICAL_W / 2, CY = LOGICAL_H / 2;

/** An affine map from picture pixels to screen pixels, in the order canvas transform() takes it. */
export interface View { a: number; b: number; c: number; d: number; e: number; f: number }

export const picX = (A: ArenaDef, x: number) => A.centreX + x * A.pxPerM;
export const picY = (A: ArenaDef, y: number) => A.groundY - y * A.pxPerM;

export function setView(v: View, A: ArenaDef, c: CameraState): View {
  const t = c.tilt * DEG, cs = Math.cos(t) * c.zoom, sn = Math.sin(t) * c.zoom, fx = CX + c.x * A.pxPerM, fy = CY - c.y * A.pxPerM;
  v.a = cs; v.b = sn; v.c = -sn; v.d = cs;
  v.e = CX + c.shakeX - (cs * fx - sn * fy); v.f = CY + c.shakeY - (sn * fx + cs * fy);
  return v;
}
export const viewX = (v: View, x: number, y: number) => v.a * x + v.c * y + v.e;
export const viewY = (v: View, x: number, y: number) => v.b * x + v.d * y + v.f;
export const projectWorld = (v: View, A: ArenaDef, x: number, y: number): Vec2 => {
  const px = picX(A, x), py = picY(A, y); return [viewX(v, px, py), viewY(v, px, py)];
};

/** True when any corner of the screen falls outside the picture, so the stretched edges are needed. */
export function seesPastEdge(v: View): boolean {
  const k = v.a * v.d - v.b * v.c;
  for (let i = 0; i < 4; i++) {
    const X = (i & 1 ? LOGICAL_W : 0) - v.e, Y = (i & 2 ? LOGICAL_H : 0) - v.f;
    const x = (v.d * X - v.c * Y) / k, y = (v.a * Y - v.b * X) / k;
    if (x < 0 || y < 0 || x > LOGICAL_W || y > LOGICAL_H) return true;
  }
  return false;
}

/** The picture row to put at the frame's middle so that, however close we are, the feet stay low in the frame. */
export const focusY = (A: ArenaDef, zoom: number) => A.groundY - (A.groundY + (zoom - 1) * 12 - CY) / zoom;
export const focusX = (x: number, zoom: number, slack: number) => { const h = CX / zoom; return clamp(x, h - slack, LOGICAL_W - h + slack); };

// smooth noise from three sines that never line up: cheap, and continuous so a slow frame does not teleport the picture
const noise = (t: number, s: number) => .55 * Math.sin(t * 61 + s) + .3 * Math.sin(t * 97.3 + s * 2.7) + .25 * Math.sin(t * 37.9 + s * 5.1);

export interface CameraRig {
  readonly state: CameraState;
  readonly view: View;
  trauma: number;
  reset(): void;
  event(e: GameEvent, A: ArenaDef): void;
  /** dt is 0 while paused, which freezes the frame shake and all. */
  update(s: DuelState, A: ArenaDef, dt: number, shake: number): void;
  snap(zoom: number, worldX: number, A: ArenaDef): void;
}

export function createCamera(): CameraRig {
  const state: CameraState = { x: 0, y: 0, zoom: 1, shakeX: 0, shakeY: 0, tilt: 0 };
  const view: View = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  let zoom = 1, cx = CX, punch = 0, punchX = CX, kick = 0, clock = 0, fresh = true;
  const bump = (z: number, x: number) => { if (z >= punch) punchX = x; punch = Math.max(punch, z); };
  const cam: CameraRig = {
    state, view, trauma: 0,
    reset() { fresh = true; punch = 0; kick = 0; cam.trauma = 0; },
    snap(z, x, A) { zoom = z; cx = picX(A, x); fresh = false; },
    event(e, A) {
      const add = (t: number) => { cam.trauma = Math.min(1, cam.trauma + t); };
      switch (e.type) {
        case 'hit': if (e.tier === 1) add(SHAKE.tier1); else { add(e.heavy ? SHAKE.heavy : SHAKE.tier2); bump(e.heavy ? CAM.punchHeavy : CAM.punch2, picX(A, e.x)); } break;
        case 'perfectRok': case 'perfectDodge': add(SHAKE.tier3); bump(CAM.punch3, picX(A, e.x)); break;
        case 'guardBreak': add(SHAKE.heavy); bump(CAM.punchHeavy, picX(A, e.x)); break;
        case 'dumBreak': add(SHAKE.tier4); bump(CAM.punch4, picX(A, e.x)); kick = SHAKE.kick4 * (e.by === 0 ? 1 : -1); break;
        case 'finisherHit': add(1); bump(CAM.punch4, picX(A, e.x)); kick = SHAKE.kick4 * (e.fighter === 0 ? 1 : -1); break;
        case 'roar': add(SHAKE.roar); break;
      }
    },
    update(s, A, dt, shake) {
      const [p, q] = s.fighters, gap = Math.abs(p.x - q.x);
      let tx = picX(A, (p.x + q.x) / 2), tz = clamp(LOGICAL_W / A.pxPerM / (gap + CAM.margin), CAM.zoomMin, CAM.zoomMax), hz = CAM.zoomHalf, hx = CAM.follow, breathe = 1;
      switch (s.phase) {
        case 'walk': tx = CX; tz = CAM.zoomMin; break;
        case 'stare': tz = lerp(1.12, 1.32, smooth(0, 220, s.phaseTick)); hz = .5; hx = .5; breathe = 0; break;
        case 'roar': case 'clash': tz = 1.38; hz = .35; breathe = 0; break;
        case 'settle': case 'over': case 'tasveer': tx = CX; tz = CAM.zoomMin; hz = .75; hx = .75; break;
        default:
          for (let i = 0; i < 2; i++) {
            const f = s.fighters[i], up = f.tell && f.stage === 'startup';
            if (!up && f.action !== 'heavyCharge') continue;
            const w = f.action === 'heavyCharge' ? CAM.windHeavy * (.5 + f.charge) : (f.tell === 'finisher' ? CAM.windFinisher : f.tell === 'light' ? CAM.windLight : CAM.windHeavy) * smooth(0, 1, f.stageT);
            tz += w; tx += (picX(A, f.x) - tx) * CAM.lean * Math.min(1, w * 8);
          }
          if (p.action === 'broken' || q.action === 'broken') tz += .05;
      }
      clock += dt * SHAKE.speed;
      if (fresh) { zoom = tz; cx = tx; fresh = false; }
      else if (dt > 0) {
        zoom = approach(zoom, tz, dt, hz); cx = approach(cx, tx, dt, hx);
        punch = approach(punch, 0, dt, CAM.punchHalf); kick = approach(kick, 0, dt, .13);
        cam.trauma = Math.max(0, cam.trauma - dt * SHAKE.decay * (.35 + cam.trauma));
      }
      const z = zoom + punch + breathe * .008 * (1 + Math.sin(clock * .5)), pull = clamp(punch * 2.6, 0, .5);
      const fx = focusX(lerp(cx, punchX, pull) + breathe * Math.sin(clock * .33) * 2.5, z, CAM.slack), fy = focusY(A, z);
      const k = cam.trauma * cam.trauma * shake;
      state.x = (fx - CX) / A.pxPerM; state.y = (CY - fy) / A.pxPerM; state.zoom = z;
      state.shakeX = k * SHAKE.maxPx * noise(clock, 1); state.shakeY = k * SHAKE.maxPx * .8 * noise(clock, 4);
      state.tilt = k * SHAKE.maxTilt * noise(clock * .7, 9) + kick * Math.min(1, shake);
      setView(view, A, state);
    },
  };
  return cam;
}
