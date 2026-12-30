"""Pind at night: a shrine strung with lamps, a banyan with a charpai and lanterns under it, kacha houses with lit doorways, sarson in the dark, stars. Usage: python raat.py out.png [width] [samples]"""
import sys, json, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from punjab import *

out = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 960; S = int(sys.argv[3]) if len(sys.argv) > 3 else 32
sc = setup(W, W * 9 // 16, S); rng = np.random.default_rng(31)
NIGHT = '#22407a'; FOG = dict(col=NIGHT, d0=300, d1=12000, max=.8, strength=.5); FOGN = dict(col=NIGHT, d0=80, d1=1500, max=.16, strength=.5)
R = Land(bump=.22, seed=8); cam_xy = (0., -13.); cam_loc = (0., -13., float(R.z(0, -13)) + 2.0); cam = camera(cam_loc, (.5, 47., cam_loc[2] + 7.6), lens=26)
sun((.45, .55, -.62), energy=1.2, color='#8fb4ff', angle=.2)      # moonlight from behind the left shoulder

# ---- the sky: deep blue, the Milky Way faint above the village, a thin moon ----
dx, dy, dz = sky_dirs(4096); el = np.clip(dz, 0, 1)
sky = ramp(el, [(0, '#2c5c8c'), (.05, '#224a80'), (.14, '#183670'), (.3, '#10245a'), (.6, '#091540'), (1, '#050b2c')])
def _d(a, e): return np.array([math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)])
ax = np.cross(_d(-.5, .03), _d(.1, .8)); ax /= np.linalg.norm(ax); d = dx * ax[0] + dy * ax[1] + dz * ax[2]
t1 = np.cross(ax, [0, 0, 1.]); t1 /= np.linalg.norm(t1); t2 = np.cross(ax, t1); along = np.arctan2(dx * t2[0] + dy * t2[1] + dz * t2[2], dx * t1[0] + dy * t1[1] + dz * t1[2])
n1 = fbm(along * 3.2 + 5, d * 9, 5, 3); n2 = fbm(along * 9, d * 26 + 2, 4, 7); lane = smooth(.42, .62, fbm(along * 4.2 + 1.5, d * 7 + .25 * np.sin(along * 3), 4, 12)) * np.exp(-(d / .075) ** 2); live = (1 - .85 * lane) * (dz > -.02)
sky = sky + np.array(hexl('#3a5cc8')) * (np.exp(-(d / .34) ** 2) * (.5 + .6 * n1) * .24)[..., None] + np.array(hexl('#9aa0e0')) * (np.exp(-(d / .15) ** 2) * (.25 + 1.1 * n1 ** 1.5) * live * .3)[..., None] + np.array(hexl('#ffe8d0')) * (np.exp(-(d / .06) ** 2) * (.2 + 1.2 * n2 ** 1.6) * live * .4)[..., None]
sky[dz < 0] = np.array(hexl('#0a1838')); world_image(sky.astype(np.float32), 1.0)
def wband(a, e):
    x = np.sin(a) * np.cos(e); y = np.cos(a) * np.cos(e); z = np.sin(e); dd = x * ax[0] + y * ax[1] + z * ax[2]; return .3 + np.exp(-(dd / .15) ** 2)
stars('stars', cam_loc, 16000, rng, el=(.0, 1.35), az=(-1.3, 1.3), size=(7, 46), weight=wband, emit=5.); stars('dust', cam_loc, 30000, rng, el=(.0, 1.35), az=(-1.3, 1.3), size=(5, 9), weight=lambda a, e: wband(a, e) ** 3, emit=1.4)
MO = np.array([.62, 1., .46]); MO /= np.linalg.norm(MO); mc = np.array(cam_loc) + MO * 30000; mr = 30000 * math.tan(math.radians(1.5))
th = np.linspace(-math.pi / 2, math.pi / 2, 48); rot = .5; cu = np.stack([np.cos(th), .42 * np.cos(th)]); cv = np.stack([np.sin(th), np.sin(th)]); ru = cu * math.cos(rot) - cv * math.sin(rot); rv = cu * math.sin(rot) + cv * math.cos(rot)
nz = np.array(cam_loc) - mc; nz /= np.linalg.norm(nz); e1 = np.cross(nz, [0, 0, 1.]); e1 /= np.linalg.norm(e1); e2 = np.cross(e1, nz); P = mc[None, None, :] + (e1[None, None, :] * ru[..., None] + e2[None, None, :] * rv[..., None]) * mr
grid('moon', P[..., 0], P[..., 1], P[..., 2], mat=mat_emit('moonm', '#fff4d8', 2.4))

# ---- the ground: a lane through sarson to the shrine, swept earth under the banyan and round the houses ----
SH = (8.5, 26.); BN = (-11.5, 8.5)
def lane_(x, y): return np.abs(x - (1.2 + 2.2 * np.sin((y + 13) / 10.) + .14 * (y + 13))) - .3
def path(x, y): return np.minimum(np.minimum(lane_(x, y), np.hypot(x - BN[0] - 2., y - BN[1] + 1.5) - 5.2), np.minimum(np.hypot(x - SH[0], (y - SH[1] + 2.5) * 1.2) - 10.5, np.hypot(x - 22., (y - 22.) * .8) - 8.))
meadow(R, cam_xy, cam_loc, rng, FOGN, ground=('#0e2a44', '#16384e'), earth=('#4a4a5a', '#7a7480'), roots=('#0c2a40', '#10364a', '#143c4c'), tips=('#245a60', '#2f6e6a', '#3f8272', '#5a967a', '#8ab088'), path=path, blades=420000,
       flower_n=380000, flower_cols=['#d8c23a', '#c8b030', '#e4d050', '#f0e078', '#c0a828'], flower_mid=['#a08018'] * 5, flower_emit=.1, flower_cut=.36, flower_size=.6, flower_lift=1.08, flower_reach=120., reach=160., ymax=110., span=.7,
       tall=1.15, trans=.4, wind=(.6, .4), fine_y=(-18, 60), far_y=160., flower_simple=True)

# ---- the banyan, its lanterns, the charpai ----
M_bark = mat_vcol('bark', rough=1, fog=FOGN); M_leaf = mat_vcol('leaf', rough=.6, trans=.45, fog=FOGN); M_plain = mat_vcol('plain', rough=.85, fog=FOGN); M_lamp = mat_vcol('lamp', emit=6.); M_bulb = mat_vcol('bulb', emit=9.); M_door = mat_vcol('door', emit=2.2)
NL = ['#0c2840', '#123a50', '#1a5060', '#266a6c', '#3c8a7c', '#8ac8a0']; bz = float(R.z(*BN))
tree('bohr', (BN[0], BN[1], bz - .3), 15.5, 4, 'peepal', NL, bark=('#1a1c30', '#4a3c48'), leaf=.115, dens=.9, mats=(M_bark, M_leaf), crown_squash=.8, lean=(.16, -.03))
rn = 26; rx = BN[0] + rng.uniform(-5.5, 6.5, rn); ry = BN[1] + rng.uniform(-3.5, 3.5, rn); rl = rng.uniform(1.6, 4.2, rn); boxes('roots', np.stack([rx, ry, 7.6 - rl + rng.uniform(-.6, .6, rn)], -1), np.stack([np.full(rn, .035), np.full(rn, .035), rl], -1), np.tile(pal(['#241c2c']), (rn, 1)), M_bark)
L = np.array([[BN[0] + 3.4, BN[1] - 2.2, bz + 2.5], [BN[0] - 1.6, BN[1] - 3.0, bz + 3.2], [BN[0] + 6.0, BN[1] + .6, bz + 3.6]])
KL = Kit('laltain', M_plain, M_lamp, rng, shade=.4)
for p in L: laltain(KL, p + [0, 0, .36], 1.5)
KL.flush(); boxes('ropes', L + [0, 0, .36], np.stack([np.full(3, .025), np.full(3, .025), 7.4 - L[:, 2]], -1), np.tile(pal(['#1a1420']), (3, 1)), M_bark)
point_light(tuple(L[0] + [0, -.3, .1]), 520, '#ffa850', .2); point_light(tuple(L[2] + [0, -.3, .1]), 260, '#ffa850', .2)
KN = Kit('near', M_plain, M_lamp, rng, shade=night_tone((.5, .5, .95), .55, .4)); KN.at(BN[0] + 3.2, BN[1] - 3.4, float(R.z(BN[0] + 3.2, BN[1] - 3.4)), -.3); manji(KN); KN.at(BN[0] + 4.6, BN[1] - 4.2, bz); huqqa(KN); pots('pots', [(BN[0] + 5.3, BN[1] - 2.6, bz), (BN[0] + 5.8, BN[1] - 2.2, bz)], rng, M_plain, r=.25)

# ---- the shrine: green dome, diyas along its walls, strings of bulbs, flags ----
sz = float(R.z(*SH)); KS = Kit('mazar', M_plain, M_door, rng, shade=.9); KS.at(SH[0], SH[1], sz, 0., 1.25); MZ = mazar(KS, rng); KS.flush(); door = tuple(MZ['door'])
point_light((SH[0], SH[1] - 8.5, sz + 1.2), 300, '#ffb060', .5); point_light((SH[0] - 7., SH[1] - 8., sz + 7.5), 260, '#ffc890', .6)
top = np.array(MZ['top']) - [0, .3, 1.7]
for i, (px, py, ph) in enumerate([(SH[0] - 10.5, SH[1] - 7., 5.2), (SH[0] + 10.5, SH[1] - 6., 5.4), (SH[0] - 6., SH[1] - 10., 4.6), (SH[0] + 6.5, SH[1] - 10.5, 4.6)]):
    boxes('pole%d' % i, np.array([[px, py, sz]]), np.array([[.09, .09, ph]]), pal(['#3a3040']), M_plain); string_lights('bulbs%d' % i, top, (px, py, sz + ph), 22, M_bulb, sag=.9, size=.13)
string_lights('bulbsf', (SH[0] - 6., SH[1] - 10., sz + 4.6), (SH[0] + 6.5, SH[1] - 10.5, sz + 4.6), 26, M_bulb, sag=.7, size=.13)

# ---- the pind around it ----
HS = [(20.5, 20., 0, 5.6, 4.4, 3.3, -.35), (27.5, 28., 0, 6.2, 4.6, 3.6, -.2), (19., 45., 0, 5.4, 4.2, 3.2, .1), (-22., 34., 0, 6., 4.6, 3.4, .3), (-31., 43., 0, 5.6, 4.4, 3.7, .2), (-15., 52., 0, 5., 4.2, 3.1, .05), (33., 50., 0, 6., 4.6, 3.4, -.1), (-40., 60., 0, 5.6, 4.4, 3.3, .2)]
D = []
for x, y, _, w, d, h, a in HS: KN.at(x, y, float(R.z(x, y)) - .05, a); D.append(ghar(KN, rng, w=w, d=d, h=h, lit=len(D) in (0, 1, 3, 4, 6), night=True)['door'])
D = np.array(D)
for i in (0, 1, 3): point_light((float(D[i, 0]), float(D[i, 1]) - 1.2, float(D[i, 2]) + 1.5), 240, '#ffa850', .2)
for x, y, s in [(26.5, 15., .7), (-27., 27., .75)]: KN.at(x, y, float(R.z(x, y)), 0., s); kupp(KN, rng)
KN.at(17.2, 15.2, float(R.z(17.2, 15.2)), .5); gadda(KN, rng); KN.at(14.6, 19.6, float(R.z(14.6, 19.6)), .4); nalka(KN); KN.at(-17., 31., float(R.z(-17., 31.)), .2); khurli(KN)
PL = []
for x, y in [(16.5, 31.), (-14., 41.), (-44., 52.)]:      # the line that brings power to the pind, with one bare bulb on the nearest pole
    KN.at(x, y, float(R.z(x, y)) - .1, .3); PL.append(bijli(KN, (0, 0, 0)))
    if len(PL) > 1: wires(KN, PL[-2], PL[-1], sag=.9)
KN.at(16.5, 31., float(R.z(16.5, 31.))); KN.rod((0, 0, 5.2), (0, -.7, 5.4), .03, '#3a3a40'); KN.box((0, -.72, 5.22), (.16, .16, .2), '#ffd890', lit=True); KN.flush()
for i, (x, y, h) in enumerate([(-2., 46., 13.), (2.5, 50., 10.), (20., 40., 12.), (-36., 50., 11.)]): palm('palm%d' % i, (x, y, float(R.z(x, y)) - .2), h, 30 + i, (M_bark, M_leaf), leaf=('#0c2a40', '#143c50', '#266068'))
tree('tahli', (30., 36., float(R.z(30., 36.)) - .3), 11., 9, 'peepal', NL, bark=('#1a1c30', '#3a3448'), leaf=.11, dens=.5, mats=(M_bark, M_leaf))

# ---- beyond: dark fields, far lamps ----
vx, vy = np.meshgrid(np.linspace(-12000, 12000, 60), np.linspace(150, 12000, 60)); grid('plain', vx, vy, np.full_like(vx, -.4),
     mat=mat_fields('fields', ['#1f4a6a', '#143a5a', '#275a70', '#183f5c', '#2f6478', '#123250', '#3a6a7a', '#1c4464'], [3, 2, 3, 2, 2, 3, 1.4, 1], scale=1 / 85., rot=.34, edge='#0c2644', fog=FOG))
M_far = mat_vcol('fartree', fog=FOG); n = 5000; tx = rng.uniform(-5000, 5000, n); ty = 170 + rng.random(n) ** 1.6 * 6000; m = fbm(tx / 260, ty / 260, 3, 51) > .5; tx, ty = tx[m], ty[m]
groves('vt', tx, ty, rng.uniform(6, 12, len(tx)) * (1 + ty / 3000), -.4, rng, M_far, lo=('#0a2444', '#0c2a4c'), hi=('#1c4a6a', '#225674', '#18405e'))
W_ = ('#3a4a7a', '#4a5a8a', '#2f3f6c', '#56669a'); GC = dict(lo=('#0a2444', '#0c2a4c'), hi=('#1c4a6a', '#225674'))
NT = night_tone(k=.5); village(-420, 520, 40, 60, 1, -.4, FOG, lit=8., grove_cols=GC, tint=NT); village(600, 900, 40, 80, 2, -.4, FOG, lit=8., grove_cols=GC, tint=NT); village(-1700, 1900, 40, 110, 3, -.4, FOG, mosque=False, lit=8., grove_cols=GC, tint=NT)

spots = {'hero': (1.6, 4.0), 'rival': (4.2, 9.0)}
anch = {k: project(cam, [(x, y, float(R.z(x, y)))])[0] for k, (x, y) in spots.items()}; anch['lantern'] = project(cam, [tuple(L[0])])[0]; anch['door'] = project(cam, [door])[0]; anch['dome'] = project(cam, [tuple(top)])[0]
json.dump(anch, open(out.replace('.png', '.json'), 'w')); print('anchors', anch)
render(out)
