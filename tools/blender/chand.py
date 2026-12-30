"""Moonrise on the Chenab: a giant moon over the river, a blossom tree on the near bank. Usage: python chand.py out.png [width] [samples]"""
import sys, json, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from common import *

out = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 960; S = int(sys.argv[3]) if len(sys.argv) > 3 else 32
sc = setup(W, W * 9 // 16, S); rng = np.random.default_rng(23)
FOG = dict(col='#e0a8d4', d0=300, d1=15000, max=.78, strength=.85); FOGN = dict(col='#e0a8d4', d0=80, d1=1500, max=.2, strength=.85)
R = Rise(drop=8., edge=9., run=15., seed=6, right=.4, tilt=-.14, bump=.7); VZ = -10.2
cam_xy = (0., -13.); cam_loc = (cam_xy[0], cam_xy[1], float(R.z(*cam_xy)) + 1.7); cam = camera(cam_loc, (1.2, 60, cam_loc[2] + 7.0), lens=26)
MOON = np.array([.20, 1., .185]); MOON /= np.linalg.norm(MOON)
sun(tuple(-MOON * np.array([1, 1, 1.9])), energy=2.6, color='#ffd4e4', angle=.12)    # moonlight, a little steeper than the painted moon
sun((.3, .8, -.6), energy=2.1, color='#9aa0ff', angle=.4)                          # blue fill from the sky behind the camera

# ---- the sky: peach at the water, rose, lilac, then deep blue ----
dx, dy, dz = sky_dirs(2048); el = np.clip(dz, 0, 1)
sky = ramp(el, [(0, '#ffd0b4'), (.05, '#ffb0b8'), (.13, '#f088c0'), (.24, '#b47adc'), (.4, '#6a62d0'), (.62, '#3340a0'), (1, '#161c60')])
cosd = dx * MOON[0] + dy * MOON[1] + dz * MOON[2]; sky = sky + np.array(hexl('#ffe0e8'))[None, None, :] * (np.exp(-(1 - cosd) / .035) * .2)[..., None]
sky[dz < 0] = np.array(hexl('#5a3a6a')); world_image(sky.astype(np.float32), 1.1)
def moon_col(u, v):
    m = fbm(u * 2.2 + 3, v * 2.2, 4, 9); m2 = fbm(u * 6 + 1, v * 6, 3, 14); mare = smooth(.47, .6, m)[..., None]; a = np.array(hexl('#fffaf0')); b = np.array(hexl('#e8a8c0'))
    c = a * (1 - mare * .9) + b * mare * .9; return c * (.93 + .1 * m2[..., None]) * (1 - .1 * smooth(.75, 1., np.hypot(u, v))[..., None])
disc('moon', np.array(cam_loc) + MOON * 50000, 50000 * math.tan(math.radians(7.4)), cam_loc, mat_vcol('moonm', emit=.9), colour=moon_col)
stars('stars', cam_loc, 1500, rng, el=(.3, 1.2), size=(10, 44), emit=3.)

# ---- pink cumulus banked on the horizon, thin streaks above ----
M_cloud = mat_vcol('cloud', rough=1, emit=.85)
for i, (x, y, z, sz, st) in enumerate([(-15000, 30000, 600, 5200, (1.5, 1, .78)), (-5500, 36000, 500, 3600, (1.6, 1, .6)), (19000, 30000, 500, 5600, (1.5, 1, .8)), (30000, 26000, 500, 4200, (1.5, 1, .7)), (-27000, 24000, 500, 4000, (1.5, 1, .7))]):
    cumulus('cloud%d' % i, (x, y, z), sz, 40 + i, M_cloud, lo='#9a70cc', hi='#ffd0e0', cores=11, kids=12, grand=5, stretch=st, gamma=.7)
for i, (x, y, z, sz) in enumerate([(-7000, 24000, 8200, 3000), (9000, 20000, 9800, 2800), (-13000, 15000, 9600, 2400), (4000, 12000, 10400, 2000), (15000, 26000, 6600, 2600)]):
    cumulus('streak%d' % i, (x, y, z), sz, 70 + i, M_cloud, lo='#ffb4c8', hi='#8a6cd0', cores=12, kids=9, grand=4, stretch=(3.0, 1.4, .14), gamma=1.1)

# ---- the near bank ----
meadow(R, cam_xy, cam_loc, rng, FOGN, ground=('#1c4a52', '#2c6a66'), roots=('#123c44', '#184a4e', '#1c5256'), tips=('#3f9484', '#58ac94', '#7cc4a4', '#a8dcb8', '#e0f0d0'), path=None, blades=460000, ymax=46.,
       flower_n=60000, flower_cols=['#ffffff', '#ffb0dc', '#ffffff', '#c8a8ff', '#ff86c0'], flower_mid=['#ffe08a', '#ffe8a0', '#ffd86a', '#fff0b0', '#ffe08a'], flower_emit=.3, flower_cut=.5, trans=.45, wind=(.9, .1))
M_bark = mat_vcol('bark', rough=1, fog=FOGN); M_leaf = mat_vcol('leaf', rough=.55, trans=.5, emit=.06, fog=FOGN)
tb = (-10.5, 4.5); tree('kachnar', (tb[0], tb[1], float(R.z(*tb)) - .3), 12.5, 12, 'gulmohar', ['#a83a7c', '#d4589a', '#f47cb8', '#ffa4d0', '#ffc8e4', '#fff0f8'], bark=('#2a2030', '#5a4458'), leaf=.10, dens=.8, mats=(M_bark, M_leaf), crown_squash=1.15, lean=(.3, .06))

# ---- the river, its sandbars, and the far bank ----
wx, wy = np.meshgrid(np.linspace(-40000, 40000, 40), np.linspace(-60, 60000, 60)); grid('river', wx, wy, np.full_like(wx, VZ), mat=mat_water('water', '#f4c8e4', rough=.035, bump=.16, scale=.05))
bn = 26; bx = rng.uniform(-900, 900, bn); by = 90 + rng.random(bn) ** 1.3 * 2100; bs = rng.uniform(30, 110, bn) * (1 + by / 1500)
blobs('bars', np.stack([bx, by, np.full(bn, VZ - .5)], -1), bs, np.tile(pal(['#8a6aa8']), (bn, 1)), np.tile(pal(['#f0c8d8']), (bn, 1)), rng, mat_vcol('sandm', fog=FOG), squash=np.stack([np.ones(bn), rng.uniform(.14, .26, bn), np.full(bn, .018)], -1), sub=3)
fx, fy = np.meshgrid(np.linspace(-40000, 40000, 300), np.linspace(2900, 60000, 40)); fz = VZ + .1 + 6 * smooth(2900, 3400, fy + 500 * (fbm(fx / 900, fy / 900, 3, 4) - .5))
grid('farbank', fx, fy, fz, np.tile(np.array(hexl('#3a5a6a')), fx.shape + (1,)), mat_vcol('farbank', fog=FOG))
M_far = mat_vcol('fartree', fog=FOG); n = 2600; tx = rng.uniform(-14000, 14000, n); ty = 3300 + rng.random(n) ** 2 * 6000
groves('vt', tx, ty, rng.uniform(10, 22, n) * (1 + ty / 5000), VZ + 5, rng, M_far, lo=('#243a5a', '#2a4466'), hi=('#4a7a8a', '#5a8a94', '#3f6a80'), parts=5)
village(-2400, 3700, 70, 110, 1, VZ + 6, FOG, walls=('#b89ab8', '#d0b0c8', '#a888a8'), white='#f4e4f0', dome_lo='#a890c8', lit=5., grove=0, scale=1.5)
village(3900, 4300, 60, 130, 2, VZ + 6, FOG, walls=('#b89ab8', '#d0b0c8', '#a888a8'), white='#f4e4f0', dome_lo='#a890c8', lit=5., grove=0, mosque=False, scale=1.5)
far_hills('hills', dict(col='#e4a8d0', d0=6000, d1=48000, max=.7, strength=.9), VZ, [(12000, 17000, 520, 2800), (19000, 30000, 1300, 5000)], cols=('#5a4a98', '#7a64b8'))

# ---- a boat with a lantern ----
bq = np.array([14., 120., VZ]); M_boat = mat_vcol('boat', rough=.8)
boxes('boat', np.array([bq + [0, 0, .1], bq + [-5.2, 0, .5], bq + [5.2, 0, .5], bq + [1.6, 0, .9]]), np.array([[9.5, 2.2, .9], [2.2, 1.6, .8], [2.2, 1.6, .8], [.16, .16, 3.4]]), pal(['#2a2038', '#2a2038', '#2a2038', '#3a2a40']), M_boat)
boxes('lantern', np.array([bq + [1.6, 0, 4.1]]), np.array([[.6, .6, .8]]), pal(['#ffc46a']), mat_vcol('lanternm', emit=14.)); point_light(tuple(bq + [1.6, -.6, 4.4]), 9000, '#ffb45a', .4)

spots = {'hero': (-1.5, 2.0), 'drummer': (-5.0, 3.5), 'rival': (4.5, 3.0)}
anch = {k: project(cam, [(x, y, float(R.z(x, y)))])[0] for k, (x, y) in spots.items()}; anch['moon'] = project(cam, [tuple(np.array(cam_loc) + MOON * 50000)])[0]
json.dump(anch, open(out.replace('.png', '.json'), 'w')); print('anchors', anch)
render(out)
