import { LOGICAL_W, LOGICAL_H } from './contracts';

/* The page furniture. One 16:9 box, letterboxed in the window, holding from back to front:
     view   the visible picture (WebGL when the full-screen pass works, otherwise the 2D scene itself)
     hud    a transparent 2D canvas for meters and prompts, not touched by the full-screen pass
     ui     a DOM layer for menus
   The scene is drawn into an offscreen 2D canvas at the box's real pixel size, with the context scaled so that all
   drawing is done in logical 640 x 360 pixels. */
export interface Stage {
  box: HTMLElement;
  view: HTMLCanvasElement;
  scene: HTMLCanvasElement;
  hud: HTMLCanvasElement;
  ui: HTMLElement;
  /** Contexts with the logical-pixel transform already applied. Call begin() before drawing a frame. */
  sceneCtx: CanvasRenderingContext2D;
  hudCtx: CanvasRenderingContext2D;
  /** Real pixels per logical pixel. */
  scale: number;
  /** Re-fit to the window. Returns true when the pixel size changed. */
  fit(): boolean;
  /** Reset both contexts to the logical transform and clear the HUD. */
  begin(): void;
  /** Share of full resolution to draw at, 0.5 to 1. Takes effect at the next fit(). */
  quality: number;
  /** Show the 2D scene directly (no full-screen pass). */
  direct(on: boolean): void;
}

const MAX_W = 1920;

export function createStage(root: HTMLElement): Stage {
  root.innerHTML = '';
  const box = document.createElement('div'); box.className = 'stage';
  const view = document.createElement('canvas'); view.className = 'layer view';
  const scene = document.createElement('canvas'); scene.className = 'layer scene';
  const hud = document.createElement('canvas'); hud.className = 'layer hud';
  const ui = document.createElement('div'); ui.className = 'layer ui';
  box.append(view, hud, ui); root.append(box);
  const sceneCtx = scene.getContext('2d', { alpha: false })!;
  const hudCtx = hud.getContext('2d')!;
  let isDirect = false;
  const st: Stage = {
    box, view, scene, hud, ui, sceneCtx, hudCtx, scale: 1, quality: 1,
    fit() {
      const ww = root.clientWidth || innerWidth, wh = root.clientHeight || innerHeight;
      const cssW = Math.max(160, Math.floor(Math.min(ww, wh * LOGICAL_W / LOGICAL_H))), cssH = Math.round(cssW * LOGICAL_H / LOGICAL_W);
      box.style.width = cssW + 'px'; box.style.height = cssH + 'px';
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(480, Math.round(Math.min(MAX_W, cssW * dpr) * st.quality)), h = Math.round(w * LOGICAL_H / LOGICAL_W);
      st.scale = w / LOGICAL_W;
      if (scene.width === w && scene.height === h) return false;
      for (const c of [scene, hud, view]) { c.width = w; c.height = h; }
      return true;
    },
    begin() {
      sceneCtx.setTransform(st.scale, 0, 0, st.scale, 0, 0); sceneCtx.globalAlpha = 1; sceneCtx.globalCompositeOperation = 'source-over'; sceneCtx.filter = 'none';
      hudCtx.setTransform(1, 0, 0, 1, 0, 0); hudCtx.clearRect(0, 0, hud.width, hud.height); hudCtx.setTransform(st.scale, 0, 0, st.scale, 0, 0); hudCtx.globalAlpha = 1;
    },
    direct(on) {
      if (on === isDirect) return; isDirect = on;
      if (on) view.replaceWith(scene); else scene.replaceWith(view);
    },
  };
  st.fit();
  return st;
}
