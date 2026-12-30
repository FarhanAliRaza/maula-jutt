"""Basant noon: sarson in flower between earth bunds, a footpath to the pind and its mosque, a tubewell running, a sheesham with a charpai, a huqqa and a cart under it. Usage: python din.py out.png [width] [samples]"""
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
MJ = (22., 80.); PV = scatter(rng, 15, -10., 58., 27., 8., 11.5, avoid=[(MJ[0], MJ[1] - 5., 17.)] + [(2.2 + 2.6 * math.sin((y + 13) / 11.) - .07 * (y + 13), y, 6.5) for y in range(36, 66, 5)])      # where the houses stand, and the mosque
BU = np.array([-64., -31., 23., 58., 96.]); BV = np.array([-40., 27., 58., 92., 128.]); PA = .1
def plot(x, y): u = x * math.cos(PA) + y * math.sin(PA); v = -x * math.sin(PA) + y * math.cos(PA); return u, v
def bund(x, y): u, v = plot(x, y); return np.minimum(np.abs(u[..., None] - BU).min(-1), np.abs(v[..., None] - BV).min(-1)) + .5                  # the earth ridges that divide one plot from the next
def mustard(x, y): u, v = plot(x, y); k = np.searchsorted(BU, u) * 10 + np.searchsorted(BV, v); return ~np.isin(k, [12, 31, 33, 3, 42, 24])                  # most plots are sarson; a few are green wheat
def path(x, y):      # footpath, channel, bunds, the swept ground under the tree, round the tubewell and the cart, and the bare earth of the pind
    p = np.minimum(np.minimum(track(x, y) + 40 * (y > 44), np.abs(x - KX) + .25 + 50 * (y > 16.2)), np.minimum(np.hypot(x - 8.4, y - 6.0) - 3.9, np.hypot(x + 11., (y - 17.5) * 1.25) - 6.2)); p = np.minimum(p, np.hypot(x + 4.6, y - 17.) - 2.7)
    far = y > 34
    if np.any(far): xf, yf = x[far], y[far]; q = (np.hypot(xf[..., None] - PV[:, 0], (yf[..., None] - PV[:, 1] + 3.) * .8) - 8.6).min(-1); q = np.minimum(q, np.hypot(xf - MJ[0], (yf - MJ[1] + 5.) * .8) - 14.); p = p.copy(); p[far] = np.minimum(p[far], q)
    return np.minimum(p, bund(x, y) + 60 * (y < -6))
meadow(R, cam_xy, cam_loc, rng, FOGN, ground=('#2a6a2c', '#3f8a34'), earth=('#b89068', '#e2c090'), roots=('#1f6a2a', '#2a7a30', '#2f8434'), tips=('#4aa83c', '#62bc44', '#86cc4c', '#b4d858', '#e6e060'), path=path, blades=520000,
       flower_n=520000, flower_cols=['#ffe11a', '#ffd400', '#ffea4a', '#fff27a', '#f7c800'], flower_mid=['#d9a00c'] * 5, flower_emit=.12, flower_cut=.34, flower_size=.6, flower_lift=1.08, flower_reach=160., reach=200., ymax=150., span=.62,
       tall=1.15, trans=.45, wind=(.8, .2), fine_y=(-18, 42), far_y=160., flower_simple=True, flower_ok=mustard, earth_y=150.)
M_water = mat_water('water', '#bfe2f2', rough=.05, bump=.1, scale=.4); M_plain = mat_vcol('plain', fog=FOGN); M_foam = mat_vcol('foam', rough=.4, emit=.25)
K = Kit('near', M_plain, None, rng); K.at(-14.4, 17.4, float(R.z(-14.4, 17.4)) - .05, 0.); TW = tubewell(K, rng, M_water, M_foam); ox, oy = float(TW['out'][0]), float(TW['out'][1])
PL = [TW['pole']]
for x, y in [(-20., 34.), (-24., 50.), (-12., 64.), (10., 70.)]: K.at(x, y, float(R.z(x, y)) - .1, math.atan2(y - 17, x + 16) - 1.5708); PL.append(bijli(K, (0, 0, 0))); wires(K, PL[-2], PL[-1], sag=.8)
ribbon('khaal', [(KX, 16.6), (KX, 6.), (KX, -4.), (KX, -15.)], .62, M_water, float(R.z(KX, 4.)) + .02, relax=0); boxes('khaalhead', np.array([[(ox + KX) / 2 - .6, oy, float(R.z(KX, 16.)) + .0]]), np.array([[abs(ox - KX) + 2.4, .62, .05]]), pal(['#bfe2f2']), M_water)

# ---- the sheesham, its shade, and what waits in it ----
M_bark = mat_vcol('bark', rough=1, fog=FOGN); M_leaf = mat_vcol('leaf', rough=.55, trans=.5, fog=FOGN); GREEN = ['#14501f', '#1f6a2a', '#2f8a34', '#4aa63c', '#7cc44c', '#b8dc64']
tb = (11., 9.5); tree('sheesham', (tb[0], tb[1], float(R.z(*tb)) - .3), 13., 3, 'peepal', GREEN, leaf=.105, dens=.95, mats=(M_bark, M_leaf), lean=(-.2, 0))
K.at(6.9, 4.6, float(R.z(6.9, 4.6)), .45); manji(K); K.at(8.1, 3.6, float(R.z(8.1, 3.6))); huqqa(K); K.at(-4.6, 17., float(R.z(-4.6, 17.)), 2.75); gadda(K, rng)
K.at(-3.4, 25., float(R.z(-3.4, 25.)), .3, 1.25); daraava(K, np.random.default_rng(2)); K.at(-17.5, 22.5, float(R.z(-17.5, 22.5))); bagla(K, 4, rng, 1.6); K.at(-3.5, 14., float(R.z(-3.5, 14.))); bagla(K, 3, rng, 1.2); K.flush(); pots('pots', [(9.2, 4.0, float(R.z(9.2, 4.0))), (9.75, 4.3, float(R.z(9.75, 4.3))), (9.3, 4.7, float(R.z(9.3, 4.7)))], rng, M_plain, r=.25)
for i, (x, y, h, kind, sq) in enumerate([(-34., 44., 9., 'peepal', .7), (-2., 74., 9., 'peepal', .75), (40., 56., 10.5, 'peepal', 1.), (-52., 70., 11., 'peepal', 1.), (58., 84., 9., 'peepal', .7), (-22., 96., 14., 'peepal', .8), (-74., 78., 10., 'peepal', .75), (74., 110., 12., 'peepal', 1.)]):
    tree('tree%d' % i, (x, y, float(R.z(x, y)) - .2), h, 40 + i, kind, GREEN, leaf=.15, dens=.2, mats=(M_bark, M_leaf), crown_squash=sq)      # far enough that fewer, larger leaves read the same

# ---- the pind: kacha houses, haystacks, palms, the mosque ----
M_far = mat_vcol('far', fog=FOG); KV = Kit('pind', M_far, None, rng); zf = lambda x, y: float(R.z(x, y)) - .08; H = pind(KV, PV, zf, rng)
for x, y, s in [(-46., 48., 1.), (-42.5, 50.5, .8), (9., 52., .9), (38., 62., 1.), (41., 65., .75)]: KV.at(x, y, zf(x, y), 0., s); kupp(KV, rng)
KV.at(MJ[0], MJ[1], zf(*MJ), -.12); masjid(KV, rng)
P2 = scatter(rng, 9, 54., 98., 16., 6., 11.5, avoid=[(MJ[0], MJ[1] - 5., 19.)]); pind(KV, P2, -.1, rng, detail=False); KV.flush()
for i, (x, y, h) in enumerate([(-30., 78., 12.), (-26., 82., 9.5), (38., 92., 13.), (44., 96., 10.), (-56., 90., 11.), (4., 92., 11.5)]): palm('palm%d' % i, (x, y, -.3), h, 30 + i, (M_bark, M_leaf), leaf=('#1d5a2a', '#2f7d36', '#5aa646'))
buffalo('majh', [(-40., 42., -.1, .3), (-43., 44.5, -.1, 2.6), (5., 47., -.1, 3.3), (-19., 22., float(R.z(-19., 22.)), .4)], rng, M_far)

# ---- the plain beyond: mustard and wheat in squares, tree lines, far villages, a brick kiln ----
vx, vy = np.meshgrid(np.linspace(-12000, 12000, 60), np.linspace(120, 12000, 60)); grid('plain', vx, vy, np.full_like(vx, -.4),
     mat=mat_fields('fields', ['#f2cc1c', '#3f9a38', '#ffd92a', '#2f8a34', '#e8c020', '#58ac40', '#ffe04a', '#8a7a4a'], [3, 2.4, 3, 2, 3, 2, 2, .5], scale=1 / 75., rot=.3, edge='#2a6a2c', fog=FOG))
n = 6500; tx = rng.uniform(-5000, 5000, n); ty = 210 + rng.random(n) ** 1.6 * 7000; m = fbm(tx / 240, ty / 240, 3, 51) > .52; tx, ty = tx[m], ty[m]
groves('vt', tx, ty, rng.uniform(6, 12, len(tx)) * (1 + ty / 3000), -.4, rng, M_far, lo=('#14531f', '#1b632a'), hi=('#3c9a40', '#52b048', '#2d8a3a'))
village(-460, 620, 40, 60, 2, -.4, FOG); village(520, 900, 40, 80, 3, -.4, FOG); village(-1500, 1800, 40, 110, 4, -.4, FOG, mosque=False)
kiln('bhatta', 150., 420., -.4, 30., M_far, rng, smoke=(mat_vcol('smoke', rough=1, emit=.25, fog=FOG), '#8a8a90', '#e4e4e4'), wind=(1., .1)); kiln('bhatta2', -900., 1500., -.4, 36., M_far, rng, smoke=(mat_vcol('smoke2', rough=1, emit=.25, fog=FOG), '#9a9aa0', '#eaeaea'))

spots = {'hero': (2.9, 5.0), 'drummer': (-.2, 6.2), 'rival': (6.0, 9.0)}
anch = {k: project(cam, [(x, y, float(R.z(x, y)))])[0] for k, (x, y) in spots.items()}
json.dump(anch, open(out.replace('.png', '.json'), 'w')); print('anchors', anch)
render(out)
