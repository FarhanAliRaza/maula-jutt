import type { ArenaDef, ArenaId, FighterLook } from './contracts';

/* Where the fighters stand in each rendered backdrop. The numbers come from the Blender scenes (tools/blender): the
   camera projects the fighters' line to these pixels, so feet drawn here sit on the rendered ground. */
const LAL = '#d3261c', SARSON = '#f0b51f', MOR = '#1b8a86';
const hero = (skin: string, kurta: string, cloth: string, steel: string): FighterLook => ({ skin, kurta, cloth, turban: LAL, scarf: SARSON, hem: SARSON, steel, wood: '#5a3a22', bulk: 1, height: 1.75 });
const rival = (skin: string, cloth: string, steel: string): FighterLook => ({ skin, kurta: skin, cloth, turban: MOR, scarf: '#0f5f5c', hem: null, steel, wood: '#3a2416', bulk: 1.14, height: 1.86 });
const drummer = (skin: string, kurta: string, cloth: string): FighterLook => ({ skin, kurta, cloth, turban: SARSON, scarf: null, hem: null, steel: '#000000', wood: '#6a2f12', bulk: 1.05, height: 1.7 });

export const ARENAS: Record<ArenaId, ArenaDef> = {
  field_dusk: {
    id: 'field_dusk', back: 'field_dusk.jpg', front: 'field_dusk_front.png',
    groundY: 317.3, pxPerM: 65.35, centreX: 320, bounds: [-3.4, 3.4], start: [-3.4, 3.1],
    light: [430, 198], rim: '#ffc070', shadow: '#10071a', drummerX: -4.45, ambient: 'chaff',
    looks: [hero('#24121c', '#4b3352', '#1c1434', '#f0cdb8'), rival('#24121c', '#10071a', '#f0cdb8'), drummer('#24121c', '#5a3a2a', '#2a1420')],
  },
  field_dawn: {
    id: 'field_dawn', back: 'field_dawn.jpg', front: 'field_dawn_front.png',
    groundY: 317.3, pxPerM: 65.35, centreX: 320, bounds: [-3.4, 3.4], start: [-3.4, 3.1],
    light: [430, 198], rim: '#ffe6c8', shadow: '#241a3c', drummerX: -4.45, ambient: 'pollen',
    looks: [hero('#34222e', '#7a6a94', '#2c2452', '#f4ecf4'), rival('#34222e', '#241a3c', '#f4ecf4'), drummer('#34222e', '#8a6a5a', '#3a2a4a')],
  },
  akhara: {
    id: 'akhara', back: 'akhara.jpg', front: null,
    groundY: 317.9, pxPerM: 65.8, centreX: 362.5, bounds: [-3.7, 3.0], start: [-3.2, 2.6],
    light: [550, 53], rim: '#ffa24a', shadow: '#060308', drummerX: -3.72, ambient: 'embers',
    looks: [hero('#150b10', '#2c1a20', '#170f22', '#c9ae90'), rival('#150b10', '#060308', '#c9ae90'), drummer('#150b10', '#e9c46a', '#7a2a2a')],
  },
};
export const arenaDef = (id: ArenaId): ArenaDef => ARENAS[id];
