import { Btn, type Ui } from '../core/contracts';
/* STUB. Replaced by the UI module. Any key starts a duel. */
export function createUi(): Ui {
  let act: Parameters<Ui['mount']>[1] | null = null;
  return { mount(_root, actions) { act = actions; }, update(hud, _f, app) { if (app.screen !== 'duel') { hud.fillStyle = '#f0e6d2'; hud.font = '16px serif'; hud.textAlign = 'center'; hud.fillText('LALKARA  ·  press any key', 320, 180); } },
    input(frame, app) { if (app.screen !== 'duel' && frame.pressed & Btn.Any) act?.startDuel(); }, dispose() {} };
}
