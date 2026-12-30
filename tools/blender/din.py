"""Basant noon: sarson in flower to the horizon, a footpath to the pind, a tubewell running, a sheesham with a charpai under it. Usage: python din.py out.png [width] [samples]"""
import sys, json, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from punjab import *

out = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 960; S = int(sys.argv[3]) if len(sys.argv) > 3 else 32
sc = setup(W, W * 9 // 16, S); rng = np.random.default_rng(7)
HAZE = '#dfe9ee'; FOG = dict(col=HAZE, d0=220, d1=7000, max=.84, strength=.9); FOGN = dict(col=HAZE, d0=60, d1=1400, max=.22, strength=.9)
R = Land(bump=.25, seed=5); cam_xy = (0., -13.); cam_loc = (0., -13., float(R.z(0, -13)) + 3.1); cam = camera(cam_loc, (.6, 47., cam_loc[2] + 3.6), lens=26)
sun((.42, .5, -.76), energy=5.6, color='#fff0d2', angle=.02); sun((-.5, -.6, -.5), energy=.7, color='#bcd8ff', angle=.4)

# ---- the sky: a clear spring blue that pales into dust haze at the horizon, a few fair-weather clouds ----
dx, dy, dz = sky_dirs(2048); el = np.clip(dz, 0, 1)
sky = ramp(el, [(0, '#e6eef0'), (.04, '#cfe2ee'), (.12, '#9cc6ea'), (.28, '#6aa8e2'), (.55, '#4288d4'), (1, '#2c6cc0')]); sky[dz < 0] = np.array(hexl('#b8a878')); world_image(sky.astype(np.float32), 1.15)
M_cloud = mat_vcol('cloud', rough=1, emit=.9)
for i, (x, y, z, sz) in enumerate([(-15000, 30000, 2600, 2300), (-4000, 36000, 3000, 2600), (9000, 32000, 2500, 2000), (21000, 30000, 3200, 2800), (-27000, 27000, 3100, 2400), (3000, 24000, 4300, 1500), (-11000, 22000, 4700, 1300), (15000, 21000, 4900, 1400)]):
    cumulus('cloud%d' % i, (x, y, z), sz, 30 + i, M_cloud, lo='#a8bedc', hi='#ffffff', cores=9, kids=11, grand=5, stretch=(1.7, 1.1, .55), gamma=.6)

# ---- the field: a footpath and a water channel through mustard in flower ----
def track(x, y): return np.abs(x - (2.2 + 2.6 * np.sin((y + 13) / 11.) - .07 * (y + 13)))
KX = -7.6
def path(x, y): return np.minimum(np.minimum(track(x, y), np.abs(x - KX) + .25 + 50 * (y > 16.2)), np.minimum(np.hypot(x - 8.4, y - 6.0) - 3.9, np.hypot(x + 12.5, (y - 17.) * 1.3) - 4.6))      # footpath, channel, the swept ground under the tree and round the tubewell
meadow(R, cam_xy, cam_loc, rng, FOGN, ground=('#2a6a2c', '#3f8a34'), earth=('#b89068', '#e2c090'), roots=('#1f6a2a', '#2a7a30', '#2f8434'), tips=('#4aa83c', '#62bc44', '#86cc4c', '#b4d858', '#e6e060'), path=path, blades=520000,
       flower_n=520000, flower_cols=['#ffe11a', '#ffd400', '#ffea4a', '#fff27a', '#f7c800'], flower_mid=['#d9a00c'] * 5, flower_emit=.12, flower_cut=.34, flower_size=.6, flower_lift=1.08, flower_reach=160., reach=200., ymax=150., span=.62,
       tall=1.15, trans=.45, wind=(.8, .2), fine_y=(-18, 42), far_y=160., flower_simple=True)
M_water = mat_water('water', '#bfe2f2', rough=.05, bump=.1, scale=.4); M_plain = mat_vcol('plain', fog=FOGN); M_foam = mat_vcol('foam', rough=.4, emit=.25)
ox, oy = tubewell('tubewell', -14.2, 17.4, float(R.z(-14.2, 17.4)) - .05, .0, M_plain, M_water, M_foam, rng)
ribbon('khaal', [(KX, 16.6), (KX, 6.), (KX, -4.), (KX, -15.)], .62, M_water, float(R.z(KX, 4.)) + .02, relax=0); boxes('khaalhead', np.array([[(ox + KX) / 2 - .6, oy, float(R.z(KX, 16.)) + .0]]), np.array([[abs(ox - KX) + 2.4, .62, .05]]), pal(['#bfe2f2']), M_water)

# ---- the sheesham, its shade, and what waits in it ----
M_bark = mat_vcol('bark', rough=1, fog=FOGN); M_leaf = mat_vcol('leaf', rough=.55, trans=.5, fog=FOGN); GREEN = ['#14501f', '#1f6a2a', '#2f8a34', '#4aa63c', '#7cc44c', '#b8dc64']
tb = (11., 9.5); tree('sheesham', (tb[0], tb[1], float(R.z(*tb)) - .3), 13., 3, 'peepal', GREEN, leaf=.105, dens=.95, mats=(M_bark, M_leaf), lean=(-.2, 0))
charpai('charpai', 6.9, 4.6, float(R.z(6.9, 4.6)), .45, M_plain); pots('pots', [(9.2, 4.0, float(R.z(9.2, 4.0))), (9.75, 4.3, float(R.z(9.75, 4.3))), (9.3, 4.7, float(R.z(9.3, 4.7)))], rng, M_plain, r=.25)
for i, (x, y, h, kind, sq) in enumerate([(-24., 40., 9., 'peepal', .7), (-4., 52., 8., 'peepal', .75), (32., 50., 10.5, 'peepal', 1.), (-46., 66., 11., 'peepal', 1.), (54., 84., 9., 'peepal', .7), (-4., 94., 14., 'peepal', .8), (-70., 78., 10., 'peepal', .75), (70., 110., 12., 'peepal', 1.)]):
    tree('tree%d' % i, (x, y, float(R.z(x, y)) - .2), h, 40 + i, kind, GREEN, leaf=.15, dens=.2, mats=(M_bark, M_leaf), crown_squash=sq)      # far enough that fewer, larger leaves read the same

# ---- the pind: kacha houses, haystacks, palms, the mosque ----
M_far = mat_vcol('far', fog=FOG); H = pind('pind', -14., 84., -.1, 30, 19., rng, M_far, turn=.2); H2 = pind('pind2', 36., 112., -.1, 16, 12., rng, M_far, turn=.2)
haystacks('kupp', [(-40., 66., -.1), (-36.5, 68.5, -.1), (6., 68., -.1), (24., 96., -.1), (50., 100., -.1)], rng, M_far, size=(1.9, 2.8))
mosque('masjid', 12., 100., -.1, .8, M_far, rng)
for i, (x, y, h) in enumerate([(-30., 78., 12.), (-26., 82., 9.5), (24., 92., 13.), (42., 98., 10.), (-52., 90., 11.)]): palm('palm%d' % i, (x, y, -.3), h, 30 + i, (M_bark, M_leaf), leaf=('#1d5a2a', '#2f7d36', '#5aa646'))
buffalo('majh', [(-44., 62., -.1, .3), (-47., 64.5, -.1, 2.6), (2., 64., -.1, 3.3), (-19., 21., float(R.z(-19., 21.)), .4)], rng, M_far)

# ---- the plain beyond: mustard and wheat in squares, tree lines, far villages, a brick kiln ----
vx, vy = np.meshgrid(np.linspace(-12000, 12000, 60), np.linspace(120, 12000, 60)); grid('plain', vx, vy, np.full_like(vx, -.4),
     mat=mat_fields('fields', ['#f2cc1c', '#3f9a38', '#ffd92a', '#2f8a34', '#e8c020', '#58ac40', '#ffe04a', '#8a7a4a'], [3, 2.4, 3, 2, 3, 2, 2, .5], scale=1 / 75., rot=.3, edge='#2a6a2c', fog=FOG))
n = 6500; tx = rng.uniform(-5000, 5000, n); ty = 210 + rng.random(n) ** 1.6 * 7000; m = fbm(tx / 240, ty / 240, 3, 51) > .52; tx, ty = tx[m], ty[m]
groves('vt', tx, ty, rng.uniform(6, 12, len(tx)) * (1 + ty / 3000), -.4, rng, M_far, lo=('#14531f', '#1b632a'), hi=('#3c9a40', '#52b048', '#2d8a3a'))
village(-460, 620, 60, 60, 2, -.4, FOG, walls=MUD, white='#f4f0e4', dome_lo='#2a8a5a'); village(520, 900, 60, 80, 3, -.4, FOG, walls=MUD, white='#f4f0e4', dome_lo='#2a8a5a'); village(-1500, 1800, 60, 110, 4, -.4, FOG, walls=MUD, mosque=False)
kiln('bhatta', 150., 420., -.4, 30., M_far, rng, smoke=(mat_vcol('smoke', rough=1, emit=.25, fog=FOG), '#8a8a90', '#e4e4e4'), wind=(1., .1)); kiln('bhatta2', -900., 1500., -.4, 36., M_far, rng, smoke=(mat_vcol('smoke2', rough=1, emit=.25, fog=FOG), '#9a9aa0', '#eaeaea'))

spots = {'hero': (2.9, 5.0), 'drummer': (-.2, 6.2), 'rival': (6.0, 9.0)}
anch = {k: project(cam, [(x, y, float(R.z(x, y)))])[0] for k, (x, y) in spots.items()}
json.dump(anch, open(out.replace('.png', '.json'), 'w')); print('anchors', anch)
render(out)
