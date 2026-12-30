import type { ArenaDef, CameraState, PostPass, PostState, Renderer, Rig, RigJoints, Vec2 } from '../core/contracts';
import { LOGICAL_W, LOGICAL_H } from '../core/contracts';
import { loadArt } from '../core/art';
import { arenaDef } from '../core/arenas';
/* STUB. Replaced by the render module. Draws the backdrop and two sticks. */
const POST0: PostState = { drain: 0, flash: 0, invert: 0, aberration: 0, vignette: 0, grain: 0, bloom: 0, time: 0 };
export function createRenderer(deps: { rig: Rig }): Renderer {
  let back: HTMLImageElement | null = null, front: HTMLImageElement | null = null, A: ArenaDef = arenaDef('field_dusk'); const J: (RigJoints | null)[] = [null, null];
  const project = (x: number, y: number): Vec2 => [A.centreX + x * A.pxPerM, A.groundY - y * A.pxPerM];
  return {
    async load(arena) { A = arena; back = await loadArt(arena.back); front = arena.front ? await loadArt(arena.front) : null; },
    draw(g, f) {
      if (back) g.drawImage(back, 0, 0, LOGICAL_W, LOGICAL_H); else { g.fillStyle = '#120a14'; g.fillRect(0, 0, LOGICAL_W, LOGICAL_H); }
      for (const ft of f.state.fighters) { const [x] = project(ft.x, 0); J[ft.id] = deps.rig.draw(g, { x, ground: A.groundY, scale: A.pxPerM, facing: ft.facing, pose: deps.rig.poseFor(ft, f.time), weapon: ft.weapon, look: A.looks[ft.id], mode: 'paint', light: A.light, rim: A.rim, shadow: A.shadow, time: f.time }); }
      if (front) g.drawImage(front, 0, 0, LOGICAL_W, LOGICAL_H);
    },
    camera: (): CameraState => ({ x: 0, y: 0, zoom: 1, shakeX: 0, shakeY: 0, tilt: 0 }), project, joints: (id) => J[id], trail: () => [], post: () => POST0,
  };
}
export function createPostPass(_canvas: HTMLCanvasElement): PostPass { return { ok: false, resize() {}, present() {} }; }
