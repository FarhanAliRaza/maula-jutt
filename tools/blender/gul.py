"""Gulmohar dusk: the sun going down over the river plain, a flame tree on the rise. Usage: python gul.py out.png [width] [samples]"""
import sys, json, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from common import *

out = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 960; S = int(sys.argv[3]) if len(sys.argv) > 3 else 32
sc = setup(W, W * 9 // 16, S); rng = np.random.default_rng(11)
FOG = dict(col='#ff9a58', d0=250, d1=12000, max=.86, strength=.9); FOGN = dict(col='#ff9a58', d0=60, d1=1500, max=.25, strength=.9)
R = Rise(drop=42., edge=15., run=40., seed=4, right=2.2, tilt=.10); VZ = -47.
cam_xy = (-1., -13.); cam_loc = (cam_xy[0], cam_xy[1], float(R.z(*cam_xy)) + 1.7); cam = camera(cam_loc, (-2.5, 60, cam_loc[2] + 4.0), lens=26)
SUN = np.array([-.115, 1., .062]); SUN /= np.linalg.norm(SUN)
sun((.115, -1., -.21), energy=7.5, color='#ff9040', angle=.05)       # the key light sits a little higher than the painted sun so the grass and petals catch it
sun((-.35, .8, -.55), energy=1.5, color='#b48ae6', angle=.3)        # violet fill from the sky behind the camera

# ---- the sky: gold at the sun, rose around it, violet overhead ----
dx, dy, dz = sky_dirs(2048); el = np.clip(dz, 0, 1); az = np.arctan2(dx - SUN[0], np.maximum(dy, 1e-3)); near = np.exp(-(np.arctan2(dx, dy) - math.atan2(SUN[0], SUN[1])) ** 2 / .5) * (dy > -.2)
warm = ramp(el, [(0, '#fff0a0'), (.05, '#ffcf62'), (.12, '#ff9a4a'), (.21, '#f7606a'), (.33, '#b4448e'), (.52, '#553a8c'), (1, '#1c1f5c')])
cool = ramp(el, [(0, '#ffb48a'), (.07, '#f0808a'), (.17, '#b4589a'), (.32, '#6a4290'), (.6, '#2e2c74'), (1, '#14184a')])
sky = cool * (1 - near[..., None]) + warm * near[..., None]; cosd = dx * SUN[0] + dy * SUN[1] + dz * SUN[2]
sky = sky + np.array(hexl('#ffd070'))[None, None, :] * (np.exp(-(1 - cosd) / .003) * .8 + np.exp(-(1 - cosd) / .03) * .45)[..., None]
sky[dz < 0] = np.array(hexl('#5a3040')); world_image(sky.astype(np.float32), 1.15)
disc('sun', np.array(cam_loc) + SUN * 60000, 60000 * math.tan(math.radians(1.45)), cam_loc, mat_emit('sunm', '#fff0a8', 2.6))

# ---- streaked cloud, lit from underneath ----
M_cloud = mat_vcol('cloud', rough=1, emit=.95)
CL = [(-9000, 30000, 4600, 3600, '#ffd070', '#d0607a'), (7000, 34000, 5600, 4600, '#ffb860', '#b04a80'), (-1500, 27000, 7600, 4200, '#ff8a5a', '#7a3c86'), (15000, 24000, 6800, 3400, '#f86a72', '#623684'),
      (-16000, 22000, 7200, 3400, '#f86a72', '#623684'), (4000, 15500, 8200, 2800, '#e2588a', '#4c3080'), (-7500, 12500, 8700, 2500, '#c44e8c', '#402a72'), (9500, 9500, 8300, 2100, '#aa4690', '#382664'), (-2500, 6500, 8000, 1700, '#96408a', '#30245c'),
      (-4000, 40000, 3000, 2600, '#fff0a0', '#ff9a5a'), (11000, 42000, 2600, 3000, '#ffe08a', '#f0806a'), (-17000, 38000, 2400, 2600, '#ffd880', '#e0707a'), (2500, 44000, 1900, 2200, '#fff4b0', '#ffb060')]
for i, (x, y, z, sz, lo, hi) in enumerate(CL):
    cumulus('cloud%d' % i, (x, y, z), sz, 80 + i, M_cloud, lo=lo, hi=hi, cores=14, kids=11, grand=5, stretch=(2.9, 1.5, .17), gamma=1.1)

# ---- the rise, its grass, and fallen gulmohar petals ----
def path(x, y): return np.abs(x - (-1.6 + 2.6 * np.sin((y + 13) / 9.) + .02 * (y + 13)))
meadow(R, cam_xy, cam_loc, rng, FOGN, ground=('#1c4a26', '#2f6a2c'), earth=('#8a5a3e', '#c08a5a'), roots=('#123a1c', '#18482a', '#1c5026'), tips=('#3f8a36', '#5aa23c', '#7ab444', '#a8c050', '#e0c85a'), path=path,
       flower_n=52000, flower_cols=['#ff4a26', '#ffffff', '#ff7a2e', '#ffd21f', '#e0261c'], flower_mid=['#ffc04a', '#ffc21a', '#ffd86a', '#d9780c', '#ffb04a'], flower_emit=.12, flower_cut=.55, trans=.5, wind=(.9, -.2))

M_bark = mat_vcol('bark', rough=1, fog=FOGN); M_leaf = mat_vcol('leaf', rough=.55, trans=.5, fog=FOGN)
tb = (9.5, 10.5); tree('gulmohar', (tb[0], tb[1], float(R.z(*tb)) - .3), 12.5, 5, 'gulmohar', ['#8a1116', '#c21a1c', '#ea2e1e', '#ff4f26', '#ff7a30', '#ffc452'], leaf=.10, dens=.9, mats=(M_bark, M_leaf), crown_squash=.62, pal2=['#123f20', '#1c5a2a', '#2f7a34', '#5a9a40', '#a8c860'], frac2=.3, lean=(-.22, 0))
for i, (x, y, h) in enumerate([(-17.5, 12., 11.5), (-22.5, 17., 8.5), (-27., 9., 13.)]): palm('palm%d' % i, (x, y, float(R.z(x, y)) - .2), h, 30 + i, (M_bark, M_leaf), leaf=('#16401f', '#22592a', '#3d7a34'))
tk = (-36., 20.); tree('kikar', (tk[0], tk[1], float(R.z(*tk)) - .3), 8.5, 9, 'kikar', ['#143f1f', '#1f5a2a', '#35783a', '#6aa04a'], leaf=.09, dens=.5, mats=(M_bark, M_leaf), crown_squash=.5)

# ---- the plain and the river ----
vx, vy = np.meshgrid(np.linspace(-12000, 12000, 60), np.linspace(40, 12000, 60)); grid('plain', vx, vy, np.full_like(vx, VZ),
     mat=mat_fields('fields', ['#d4a422', '#2f6a34', '#e0b22a', '#3f7d3a', '#24552d', '#c8981e', '#6d8f3c', '#8a6a44', '#b88a1e', '#356f34'], [3, 2, 3, 2, 2, 3, 1.4, 1, 2, 2], scale=1 / 80., rot=.3, edge='#1f4a28', fog=FOG))
M_water = mat_water('water', '#ffe2b0', rough=.05, fog=dict(FOG, max=.35), bump=.12, scale=.02)
river = [(-2600, 160), (-1300, 300), (-420, 430), (260, 700), (380, 1150), (-150, 1600), (-620, 2300), (-420, 3300), (-700, 5200), (-900, 12000)]
rx, ry, rnx, rny = ribbon('river', river, [150, 170, 190, 230, 240, 230, 260, 300, 360, 420], M_water, VZ + .3)
ribbon('sand', river, [190, 215, 240, 290, 300, 290, 330, 380, 450, 520], mat_vcol('sand', fog=FOG), VZ + .15, col='#d8b078')
M_far = mat_vcol('fartree', fog=FOG)
n = 9000; tx = rng.uniform(-7000, 7000, n); ty = 260 + rng.random(n) ** 1.5 * 8000; d = np.min(np.hypot(tx[:, None] - rx[None, ::6], ty[:, None] - ry[None, ::6]), 1); m = (fbm(tx / 300, ty / 300, 3, 51) > .52) & (d > 190); tx, ty = tx[m], ty[m]
groves('vt', tx, ty, rng.uniform(7, 15, len(tx)) * (1 + ty / 3800), VZ, rng, M_far, lo=('#0f3a1e', '#143f22'), hi=('#2a6a30', '#356f34', '#1f5a2a'))
village(-520, 1750, 90, 75, 1, VZ, FOG, walls=('#c99a6e', '#d8b088', '#b07a54', '#e0c098', '#a8704c'), white='#f0dcc0', dome_lo='#b8a0a8', lit=3.5)
village(1300, 2100, 70, 90, 2, VZ, FOG, walls=('#c99a6e', '#d8b088', '#b07a54', '#e0c098', '#a8704c'), white='#f0dcc0', dome_lo='#b8a0a8', lit=3.5); village(-2600, 3200, 60, 110, 3, VZ, FOG, mosque=False, lit=3.)
far_hills('hills', dict(col='#ff9a62', d0=6000, d1=42000, max=.72, strength=.95), VZ, [(11500, 16000, 620, 2600), (17000, 26000, 1250, 4200), (27000, 40000, 2100, 6500)], cols=('#5a3a6a', '#3f3070'))

spots = {'hero': (-2.2, 7.0), 'drummer': (-5.4, 9.0), 'rival': (3.6, 9.5)}
anch = {k: project(cam, [(x, y, float(R.z(x, y)))])[0] for k, (x, y) in spots.items()}; anch['sun'] = project(cam, [tuple(np.array(cam_loc) + SUN * 60000)])[0]
json.dump(anch, open(out.replace('.png', '.json'), 'w')); print('anchors', anch)
render(out)
