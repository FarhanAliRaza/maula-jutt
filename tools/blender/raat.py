"""Night under the Milky Way: a lantern-lit peepal above the canal and the sleeping pind. Usage: python raat.py out.png [width] [samples]"""
import sys, json, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from common import *

out = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 960; S = int(sys.argv[3]) if len(sys.argv) > 3 else 32
sc = setup(W, W * 9 // 16, S); rng = np.random.default_rng(31)
FOG = dict(col='#2a4a8a', d0=300, d1=14000, max=.8, strength=.5); FOGN = dict(col='#2a4a8a', d0=80, d1=1500, max=.16, strength=.5)
R = Rise(drop=36., edge=15., run=40., seed=8, right=2.4, tilt=.12); VZ = -41.
cam_xy = (0., -13.); cam_loc = (cam_xy[0], cam_xy[1], float(R.z(*cam_xy)) + 1.7); cam = camera(cam_loc, (0., 60, cam_loc[2] + 10.5), lens=24)
sun((.45, .55, -.62), energy=1.15, color='#8fb4ff', angle=.2)      # moonlight from behind the left shoulder

# ---- the sky: the Milky Way climbing from the horizon ----
dx, dy, dz = sky_dirs(4096); el = np.clip(dz, 0, 1)
sky = ramp(el, [(0, '#2f6a9a'), (.05, '#245488'), (.14, '#1a3a78'), (.3, '#122660'), (.6, '#0a1644'), (1, '#060c30')])
def _d(a, e): return np.array([math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)])
ax = np.cross(_d(-.42, .03), _d(.16, .8)); ax /= np.linalg.norm(ax); d = dx * ax[0] + dy * ax[1] + dz * ax[2]                       # the band is the great circle normal to this axis
t1 = np.cross(ax, [0, 0, 1.]); t1 /= np.linalg.norm(t1); t2 = np.cross(ax, t1); along = np.arctan2(dx * t2[0] + dy * t2[1] + dz * t2[2], dx * t1[0] + dy * t1[1] + dz * t1[2])
n1 = fbm(along * 3.2 + 5, d * 9, 5, 3); n2 = fbm(along * 9, d * 26 + 2, 4, 7); lane = smooth(.42, .62, fbm(along * 4.2 + 1.5, d * 7 + .25 * np.sin(along * 3), 4, 12)) * np.exp(-(d / .075) ** 2)
live = (1 - .85 * lane) * (dz > -.02); hue = fbm(along * 2.1, d * 3 + 4, 3, 5)[..., None]
halo = (np.array(hexl('#3f6af0')) * (1 - hue) + np.array(hexl('#8a5ae8')) * hue) * (np.exp(-(d / .34) ** 2) * (.5 + .6 * n1) * .42)[..., None]
mid = (np.array(hexl('#b070f0')) * (1 - hue) + np.array(hexl('#f080c8')) * hue) * (np.exp(-(d / .15) ** 2) * (.25 + 1.1 * n1 ** 1.5) * live * .55)[..., None]
core = np.array(hexl('#ffe0c0')) * (np.exp(-(d / .06) ** 2) * (.2 + 1.2 * n2 ** 1.6) * live * .75)[..., None]
sky = sky + halo + mid + core
sky[dz < 0] = np.array(hexl('#0a1838')); world_image(sky.astype(np.float32), 1.0)
def wband(a, e):
    x = np.sin(a) * np.cos(e); y = np.cos(a) * np.cos(e); z = np.sin(e); dd = x * ax[0] + y * ax[1] + z * ax[2]; return .16 + np.exp(-(dd / .15) ** 2)
stars('stars', cam_loc, 20000, rng, el=(.0, 1.35), az=(-1.3, 1.3), size=(7, 46), weight=wband, emit=5.)
stars('dust', cam_loc, 48000, rng, el=(.0, 1.35), az=(-1.3, 1.3), size=(5, 9), weight=lambda a, e: wband(a, e) ** 3, emit=1.6)
# crescent: a lit disc with a dark one set over it
MO = np.array([-.52, 1., .44]); MO /= np.linalg.norm(MO); mc = np.array(cam_loc) + MO * 30000; mr = 30000 * math.tan(math.radians(1.7))
th = np.linspace(-math.pi / 2, math.pi / 2, 48); rot = -.5; cu = np.stack([-np.cos(th), -.42 * np.cos(th)]); cv = np.stack([np.sin(th), np.sin(th)]); ru = cu * math.cos(rot) - cv * math.sin(rot); rv = cu * math.sin(rot) + cv * math.cos(rot)
nz = np.array(cam_loc) - mc; nz /= np.linalg.norm(nz); e1 = np.cross(nz, [0, 0, 1.]); e1 /= np.linalg.norm(e1); e2 = np.cross(e1, nz); P = mc[None, None, :] + (e1[None, None, :] * ru[..., None] + e2[None, None, :] * rv[..., None]) * mr
grid('moon', P[..., 0], P[..., 1], P[..., 2], mat=mat_emit('moonm', '#fff4d8', 2.4))

# ---- the rise ----
def path(x, y): return np.abs(x - (-.8 + 2.4 * np.sin((y + 13) / 9.) + .18 * (y + 13)))
meadow(R, cam_xy, cam_loc, rng, FOGN, ground=('#10305a', '#1a4468'), earth=('#4a5a80', '#7a8ab0'), roots=('#0c2a50', '#103660', '#143c64'), tips=('#2a6a8a', '#3a82a0', '#52a0b0', '#7ac0c4', '#b8e4dc'), path=path,
       flower_n=42000, flower_cols=['#ffffff', '#dce8ff', '#fff4c0'], flower_mid=['#ffe08a', '#ffe8a0', '#ffd86a'], flower_emit=.5, flower_cut=.58, trans=.4, wind=(.6, .4))
M_bark = mat_vcol('bark', rough=1, fog=FOGN); M_leaf = mat_vcol('leaf', rough=.6, trans=.45, fog=FOGN)
tb = (10.5, 9.0); tz = float(R.z(*tb)); tree('peepal', (tb[0], tb[1], tz - .3), 15., 4, 'peepal', ['#0c2c48', '#124058', '#1a5868', '#267478', '#3c9488', '#8ad0a8'], bark=('#1a1c30', '#3a3448'), leaf=.115, dens=.95, mats=(M_bark, M_leaf))
# the lantern hung in the tree, and a small fire's worth of light around it
lq = np.array([tb[0] - 2.6, tb[1] - 1.0, tz + 2.3]); boxes('lantern', np.array([lq]), np.array([[.24, .24, .36]]), pal(['#ffb040']), mat_vcol('lanternm', emit=7.)); point_light(tuple(lq + [0, -.3, .2]), 7500, '#ffa850', .25)
boxes('lanternrope', np.array([lq + [0, 0, .5]]), np.array([[.03, .03, 2.2]]), pal(['#2a2030']), M_bark)

# ---- the plain: dark fields, a canal carrying the sky, the pind with its lamps ----
vx, vy = np.meshgrid(np.linspace(-12000, 12000, 60), np.linspace(40, 12000, 60)); grid('plain', vx, vy, np.full_like(vx, VZ),
     mat=mat_fields('fields', ['#1f4a6a', '#143a5a', '#275a70', '#183f5c', '#2f6478', '#123250', '#3a6a7a', '#1c4464'], [3, 2, 3, 2, 2, 3, 1.4, 1], scale=1 / 85., rot=.34, edge='#0c2644', fog=FOG))
M_water = mat_water('water', '#9ac0ff', rough=.03, bump=.05, scale=.03)
canal = [(-3000, 380), (-1500, 470), (-500, 420), (150, 620), (520, 1050), (300, 1700), (700, 2700), (450, 4200), (800, 12000)]
ccx, ccy, cnx, cny = ribbon('canal', canal, [60, 64, 70, 80, 90, 100, 120, 150, 200], M_water, VZ + .3)
M_far = mat_vcol('fartree', fog=FOG); n = 9000; tx = rng.uniform(-7000, 7000, n); ty = 300 + rng.random(n) ** 1.5 * 8000
dd = np.min(np.hypot(tx[:, None] - ccx[None, ::6], ty[:, None] - ccy[None, ::6]), 1); m = (fbm(tx / 300, ty / 300, 3, 51) > .52) & (dd > 80); tx, ty = tx[m], ty[m]
groves('vt', tx, ty, rng.uniform(7, 15, len(tx)) * (1 + ty / 3800), VZ, rng, M_far, lo=('#0a2444', '#0c2a4c'), hi=('#1c4a6a', '#225674', '#18405e'))
i = rng.integers(0, len(ccx), 300); sgn = rng.choice([-1, 1], 300); groves('poplar', ccx[i] + cnx[i] * sgn * 52, ccy[i] + cny[i] * sgn * 52, rng.uniform(6, 9, 300) * (1 + ccy[i] / 3500), VZ, rng, M_far, squash=(.42, .42, 2.0), lo=('#0a2444',), hi=('#1c4a6a', '#24587a'), parts=3)
W_ = ('#3a4a7a', '#4a5a8a', '#2f3f6c', '#56669a'); GC = dict(lo=('#0a2444', '#0c2a4c'), hi=('#1c4a6a', '#225674'))
village(-620, 900, 90, 70, 1, VZ, FOG, walls=W_, white='#8a9ad0', dome_lo='#4a5a9a', lit=9., grove_cols=GC); village(1500, 1900, 70, 90, 2, VZ, FOG, walls=W_, white='#8a9ad0', dome_lo='#4a5a9a', lit=9., grove_cols=GC)
village(-2600, 2800, 60, 110, 3, VZ, FOG, walls=W_, mosque=False, lit=8., grove_cols=GC); village(500, 4400, 70, 130, 4, VZ, FOG, walls=W_, white='#8a9ad0', dome_lo='#4a5a9a', lit=8., grove_cols=GC)
far_hills('hills', dict(col='#2a5a94', d0=6000, d1=42000, max=.7, strength=.55), VZ, [(11500, 16000, 700, 2600), (17000, 26000, 1500, 4200), (27000, 40000, 2600, 6500)], cols=('#12244e', '#1a3060'))

spots = {'hero': (-1.5, 6.5), 'drummer': (-5.0, 8.5), 'rival': (4.0, 8.5), 'lantern': (float(lq[0]), float(lq[1]))}
anch = {k: project(cam, [(x, y, float(R.z(x, y)))])[0] for k, (x, y) in spots.items()}; anch['lantern'] = project(cam, [tuple(lq)])[0]
json.dump(anch, open(out.replace('.png', '.json'), 'w')); print('anchors', anch)
render(out)
