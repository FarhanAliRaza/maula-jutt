"""The akhara at night: a clay wrestling pit ringed with torches, the village watching, a banyan hung with lanterns. Usage: python akhara.py out.png [width] [samples]"""
import sys, json, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from common import *
from build import *

out = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 960; S = int(sys.argv[3]) if len(sys.argv) > 3 else 32
sc = setup(W, W * 9 // 16, S); rng = np.random.default_rng(41)
FOG = dict(col='#2a3a7a', d0=120, d1=6000, max=.75, strength=.5); FOGN = dict(col='#2a3a7a', d0=40, d1=900, max=.12, strength=.5)
R = Rise(flat=True, bump=.12, seed=5); FY = -3.36; PIT = (0., -.4, 7.6)                 # the fighters' line; the pit's centre and radius
cam_loc = (0., -13., 1.44); p = math.radians(4.); cam = camera(cam_loc, (0., -13. + math.cos(p) * 50, cam_loc[2] + math.sin(p) * 50), lens=35)
sun((-.5, .5, -.6), energy=1.7, color='#8fb0ff', angle=.2)

# ---- the sky: deep blue, a rose glow low down, the Milky Way faint behind the banyan ----
dx, dy, dz = sky_dirs(4096); el = np.clip(dz, 0, 1)
sky = ramp(el, [(0, '#6a3a78'), (.04, '#4a3486'), (.12, '#2a2a78'), (.3, '#16205c'), (.6, '#0c1444'), (1, '#070c30')])
def _d(a, e): return np.array([math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)])
ax = np.cross(_d(.5, .02), _d(-.05, .8)); ax /= np.linalg.norm(ax); d = dx * ax[0] + dy * ax[1] + dz * ax[2]
t1 = np.cross(ax, [0, 0, 1.]); t1 /= np.linalg.norm(t1); t2 = np.cross(ax, t1); along = np.arctan2(dx * t2[0] + dy * t2[1] + dz * t2[2], dx * t1[0] + dy * t1[1] + dz * t1[2])
n1 = fbm(along * 3.2 + 5, d * 9, 5, 3); hue = fbm(along * 2.1, d * 3 + 4, 3, 5)[..., None]
sky = sky + (np.array(hexl('#5a6af0')) * (1 - hue) + np.array(hexl('#c070e0')) * hue) * (np.exp(-(d / .2) ** 2) * (.3 + .9 * n1) * .4 * (dz > -.02))[..., None]
sky[dz < 0] = np.array(hexl('#0a1030')); world_image(sky.astype(np.float32), 1.0)
stars('stars', cam_loc, 9000, rng, el=(.02, 1.2), az=(-1.0, 1.0), size=(8, 44), weight=lambda a, e: .25 + np.exp(-((np.sin(a) * np.cos(e) * ax[0] + np.cos(a) * np.cos(e) * ax[1] + np.sin(e) * ax[2]) / .16) ** 2), emit=5.)
MO = _d(.36, .255); mc = np.array(cam_loc) + MO * 30000
def moon_col(u, v): m = smooth(.48, .6, fbm(u * 2.2 + 3, v * 2.2, 4, 9))[..., None]; return np.array(hexl('#fff8e8')) * (1 - m * .8) + np.array(hexl('#c8c8e8')) * m * .8
disc('moon', mc, 30000 * math.tan(math.radians(2.6)), cam_loc, mat_vcol('moonm', emit=1.6), colour=moon_col)

# ---- the ground: packed earth, and a round pit of raked clay ----
gx, gy = np.meshgrid(np.linspace(-80, 80, 520), np.linspace(-18, 140, 520)); rr = np.hypot(gx - PIT[0], gy - PIT[1]); inpit = (1 - smooth(PIT[2] - .25, PIT[2] + .25, rr))
gz = R.z(gx, gy) + .22 * np.exp(-((rr - PIT[2] - .5) / .5) ** 2) - .05 * inpit; n1 = fbm(gx / 3, gy / 3, 4, 11)[..., None]; rake = (.5 + .5 * np.sin(rr * 9 + 2 * fbm(gx, gy, 2, 4)))[..., None]
gc = (np.array(hexl('#5a4a52')) * (1 - n1) + np.array(hexl('#7a6660')) * n1) * (1 - inpit[..., None]) + (np.array(hexl('#c89a6a')) * (.86 + .14 * rake) * (.9 + .2 * n1)) * inpit[..., None]
grid('ground', gx, gy, gz, gc, mat_vcol('ground', rough=.95, fog=FOGN))

# ---- torches round the back of the pit ----
M_post = mat_vcol('post', rough=1, fog=FOGN); M_flame = mat_vcol('flame', emit=3.2); tn = 9; ta = np.linspace(-.15, math.pi + .15, tn); tx = PIT[0] + np.cos(ta) * (PIT[2] + 1.6); ty = PIT[1] + np.sin(ta) * (PIT[2] + 1.6)
boxes('posts', np.stack([tx, ty, np.zeros(tn)], -1), np.tile(np.array([[.13, .13, 2.5]]), (tn, 1)), np.tile(pal(['#2a1c1c']), (tn, 1)), M_post)
blobs('flames', np.stack([tx, ty, np.full(tn, 2.72)], -1), np.full(tn, .13), np.tile(pal(['#ffd060']), (tn, 1)), np.tile(pal(['#ff6a1a']), (tn, 1)), rng, M_flame, squash=(1, 1, 2.3), sub=2, wobble=.35)
for x, y in zip(tx, ty): point_light((float(x), float(y) - .25, 2.95), 1100, '#ff9a40', .22)
torches = [(float(x), float(y), 2.8) for x, y in zip(tx, ty)]

# ---- the village watching: seated rows on the ground, then standing rows behind ----
cn = 640; ca = rng.uniform(.1, math.pi - .1, cn); row = rng.integers(0, 6, cn); cr = PIT[2] + 3.0 + row * 1.0 + rng.normal(0, .18, cn); cx = PIT[0] + np.cos(ca) * cr * 1.45; cy = PIT[1] + np.sin(ca) * cr
stand = row >= 3; bh = np.where(stand, 1.12, .6) + rng.uniform(-.06, .06, cn) + row * .09; cloth = pal(['#3a3a5a', '#5a4a44', '#b8a890', '#5a4a6a', '#44506a', '#7a5a40', '#6a5a50', '#4a3a44', '#3a4458', '#8a7a68'])[rng.integers(0, 10, cn)]
M_crowd = mat_vcol('crowd', rough=.9, fog=FOGN)
wide = np.where(stand, .78, 1.12); blobs('bodies', np.stack([cx, cy, bh * .5], -1), np.full(cn, .34), cloth * .5, cloth, rng, M_crowd, squash=np.stack([wide, np.full(cn, .7), bh / .34 * .5], -1), sub=2)
blobs('shoulders', np.stack([cx, cy, bh * .86], -1), np.full(cn, .2), cloth * .8, cloth, rng, M_crowd, squash=np.stack([np.where(stand, 1.25, 1.45), np.full(cn, .8), np.full(cn, .62)], -1), sub=2)
blobs('heads', np.stack([cx, cy, bh * 1.05 + .12], -1), np.full(cn, .12), np.tile(pal(['#4a2e22']), (cn, 1)), np.tile(pal(['#8a5a3e']), (cn, 1)), rng, M_crowd, sub=2)
tcol = pal(['#d8322c', '#f2c230', '#1f8a86', '#f4ecdc', '#f4ecdc', '#e07a1a', '#7a4cc0', '#f4ecdc'])[rng.integers(0, 8, cn)]
blobs('turbans', np.stack([cx, cy, bh * 1.05 + .22], -1), np.full(cn, .15), tcol * .65, tcol, rng, M_crowd, squash=(1.05, 1.05, .72), sub=2)

# ---- the banyan with its lanterns, the haveli and the pind behind ----
M_bark = mat_vcol('bark', rough=1, fog=FOGN); M_leaf = mat_vcol('leaf', rough=.6, trans=.4, fog=FOGN)
tb = (-15.5, 13.); tree('banyan', (tb[0], tb[1], -.3), 16., 14, 'peepal', ['#0c2840', '#123a50', '#1a5060', '#266a6c', '#3c8a7c', '#8ac8a0'], bark=('#1a1c30', '#4a3c48'), leaf=.11, dens=.8, mats=(M_bark, M_leaf), lean=(.14, -.02))
ln = 7; lx = tb[0] + rng.uniform(-1., 9.5, ln); ly = tb[1] + rng.uniform(-6.5, -1.5, ln); lz = rng.uniform(3.4, 5.6, ln); M_lamp = mat_vcol('lamp', emit=1.7)
KL = Kit('laltain', M_bark, M_lamp, rng, shade=.5)
for i in range(ln): laltain(KL, (lx[i], ly[i], lz[i] + .38), 1.6)
KL.flush(); boxes('ropes', np.stack([lx, ly, lz + .38], -1), np.stack([np.full(ln, .025), np.full(ln, .025), 9.5 - lz], -1), np.tile(pal(['#1a1420']), (ln, 1)), M_bark)
for x, y, z in zip(lx, ly, lz): point_light((float(x), float(y) - .25, float(z) + .1), 420, '#ffb050', .2)
WL = ('#3a3a6a', '#4a4a7c', '#30305e', '#54548a'); GC = dict(lo=('#0a1c3c', '#0c2244'), hi=('#1c3c60', '#22486c'))
NT = night_tone((.5, .42, .95), 1.1, .4); village(-10., 138., 46, 62, 1, 0., FOG, mosque=False, lit=2.6, grove=0, scale=.62, tint=NT); village(30., 205., 14, 26, 2, 0., FOG, lit=2.6, grove=0, scale=.55, tint=NT)
village(130., 230., 24, 50, 3, 0., FOG, mosque=False, lit=2.6, grove=0, tint=NT)
for i, (x, y, h) in enumerate([(26., 44., 13.), (31., 52., 10.), (-27., 58., 12.), (48., 70., 11.)]): palm('palm%d' % i, (x, y, -.2), h, 30 + i, (M_bark, M_leaf), leaf=('#0c2840', '#143a50', '#1e5060'))
M_far = mat_vcol('fartree', fog=FOG); n = 2400; fx = rng.uniform(-1500, 1500, n); fy = 260 + rng.random(n) ** 1.6 * 3000; groves('vt', fx, fy, rng.uniform(6, 12, n) * (1 + fy / 2500), 0., rng, M_far, **GC)
far_hills('hills', dict(col='#2a3a80', d0=4000, d1=42000, max=.7, strength=.55), 0., [(9000, 14000, 600, 2600), (16000, 26000, 1400, 4200)], cols=('#12204a', '#1a2c5c'))

anch = {'hero': project(cam, [(-.65, FY, 0.)])[0], 'rival': project(cam, [(1.95, FY, 0.)])[0], 'drummer': project(cam, [(-3.1, FY, 0.)])[0], 'moon': project(cam, [tuple(mc)])[0], 'torches': project(cam, torches)}
json.dump(anch, open(out.replace('.png', '.json'), 'w')); print('anchors', {k: v for k, v in anch.items() if k != 'torches'})
render(out)
