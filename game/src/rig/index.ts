import type { Pose, Rig } from '../core/contracts';
import { drummerPose, poseFor } from './animate';
import { drapeOf } from './cloth';
import { drawSkel } from './composite';
import { KEYS, type KeyName } from './keys';
import { blendPose } from './pose';
import { jointsOf, makeSkel, solveSkel } from './skeleton';
export { KEY_NAMES } from './keys';

const J = makeSkel();

/* Poses: lean, head and rot all grow toward the way the man faces, so a fall on the back is rot -90. */
export function createRig(): Rig {
  return {
    poseFor, drummerPose, blend: blendPose,
    /** A fresh copy: the caller may change it. An unknown name is a mistake worth hearing about. */
    key(name: string): Pose { const k = KEYS[name as KeyName] as Pose | undefined; if (!k) throw new Error('no key pose called ' + name); return structuredClone(k); },
    solve: o => jointsOf(solveSkel(o, J), o),
    draw(g, o) { solveSkel(o, J); drawSkel(g, o, J, drapeOf(o, J)); return jointsOf(J, o); },
  };
}
