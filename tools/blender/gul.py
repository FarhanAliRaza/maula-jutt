"""Nehr at dusk: a canal running straight into the sun between rows of sheesham and kikar, ripe wheat, buffalo in the water, kiln smoke on the horizon. Usage: python gul.py out.png [width] [samples]"""
import sys, json, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from punjab import *

out = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 960; S = int(sys.argv[3]) if len(sys.argv) > 3 else 32
sc = setup(W, W * 9 // 16, S); rng = np.random.default_rng(11)
DUST = '#ffac68'; FOG = dict(col=DUST, d0=140, d1=6000, max=.9, strength=.95); FOGN = dict(col=DUST, d0=28, d1=620, max=.42, strength=.95)
XC = 8.5; WZ = -.75                                                                    # the canal's centre line and its water level
def cut(x, y): d = np.abs(x - XC); return -1.95 * (1 - smooth(4.0, 6.6, d)) + .6 * np.exp(-((d - 8.6) / 2.4) ** 2)     # the trench, and the raised banks either side
R = Land(cut, bump=.2, seed=4); TX = -.6; CX = 2.1; cam_xy = (CX, -13.); cam_loc = (CX, -13., float(R.z(CX, -13)) + 2.0); cam = camera(cam_loc, (3.6, 47., cam_loc[2] + 3.3), lens=26)       # the track runs up the left, the canal up the right
SUN = np.array([.05, 1., .066]); SUN /= np.linalg.norm(SUN)
sun((-SUN[0], -SUN[1], -.2), energy=7.5, color='#ff9440', angle=.05); sun((-.35, .8, -.55), energy=2.3, color='#e8b494', angle=.3)

# ---- the sky: dust-gold at the sun, burnt orange, then a smoky mauve and slate ----
dx, dy, dz = sky_dirs(2048); el = np.clip(dz, 0, 1); near = np.exp(-(np.arctan2(dx, dy) - math.atan2(SUN[0], SUN[1])) ** 2 / .55) * (dy > -.2)
warm = ramp(el, [(0, '#fff0b0'), (.04, '#ffd878'), (.1, '#ffb458'), (.2, '#f0905a'), (.34, '#c07868'), (.55, '#806c80'), (1, '#44507a')])
cool = ramp(el, [(0, '#f8c898'), (.08, '#e4a47c'), (.2, '#b88c7c'), (.4, '#786e82'), (1, '#3c4a74')])
sky = cool * (1 - near[..., None]) + warm * near[..., None]; cosd = dx * SUN[0] + dy * SUN[1] + dz * SUN[2]
sky = sky + np.array(hexl('#ffd070'))[None, None, :] * (np.exp(-(1 - cosd) / .003) * .8 + np.exp(-(1 - cosd) / .03) * .45)[..., None]; sky[dz < 0] = np.array(hexl('#6a4434')); world_image(sky.astype(np.float32), 1.15)
disc('sun', np.array(cam_loc) + SUN * 60000, 60000 * math.tan(math.radians(1.55)), cam_loc, mat_emit('sunm', '#fff0a8', 2.8))
M_cloud = mat_vcol('cloud', rough=1, emit=.95)
for i, (x, y, z, sz, lo, hi) in enumerate([(-9000, 30000, 4200, 3400, '#ffe0a0', '#d89060'), (9000, 34000, 5200, 4200, '#ffc880', '#b87860'), (-1500, 27000, 7400, 3800, '#f0a870', '#8a6868'), (15000, 24000, 6600, 3200, '#d89870', '#6e6074'),
                                           (-16000, 22000, 7000, 3200, '#d89870', '#6e6074'), (5000, 15500, 8600, 2600, '#b08070', '#58546e'), (-7500, 12500, 9000, 2300, '#947470', '#4c4c6c')]):
    cumulus('cloud%d' % i, (x, y, z), sz, 80 + i, M_cloud, lo=lo, hi=hi, cores=14, kids=11, grand=5, stretch=(2.9, 1.5, .15), gamma=1.1)

# ---- the banks: ripe wheat either side, a cart track on the near bank ----
def path(x, y): return np.minimum(np.abs(x - TX) - .15, np.abs(x - XC) - 4.5)
meadow(R, cam_xy, cam_loc, rng, FOGN, ground=('#5a4a22', '#7a6430'), earth=('#c89058', '#f0c080'), roots=('#6a5a20', '#7a6a28', '#8a7830'), tips=('#d8a630', '#e8bc44', '#f2d060', '#f8dc80', '#ffeeb0'), path=path, blades=420000,
       flower_n=0, reach=200., ymax=160., span=.7, tall=1.2, trans=.5, wind=(.9, -.2), fine_y=(-18, 60), far_y=170.)
M_water = mat_water('water', '#ffdca8', rough=.04, bump=.1, scale=.25); wx, wy = np.meshgrid(np.linspace(XC - 6.4, XC + 6.4, 4), np.linspace(-40, 172, 30)); grid('nehr', wx, wy, np.full_like(wx, WZ), mat=M_water)
ribbon('nehrfar', [(XC, 170), (XC, 900), (XC, 2400)], 10.5, mat_water('waterfar', '#ffdca8', rough=.05, fog=dict(FOG, max=.4)), -.32, relax=0)
M_reed = mat_vcol('reed', rough=.7, trans=.5, fog=FOGN); ky = np.array([-3., 3.5, 9., 16., 22., 31., 40., 52., 5., 14., 27., 38.]); kx = np.where(np.arange(12) < 8, XC - 5.7, XC + 5.6) + rng.normal(0, .25, 12)
kana('kana', R, kx, ky, rng, M_reed, per=40, height=(1.5, 2.4), wind=(.9, -.2), green=('#4a5a22', '#63702a', '#7f8438'), straw=('#c8a050', '#e8c478'), plume=('#ffe6b0', '#fff2cc', '#f0d49c'))

# ---- the tree rows, the buffalo, the bridge ----
M_bark = mat_vcol('bark', rough=1, fog=FOGN); M_leaf = mat_vcol('leaf', rough=.55, trans=.5, fog=FOGN); M_plain = mat_vcol('plain', rough=.7, fog=FOGN); LEAF = ['#162c18', '#1f4020', '#2f5628', '#4a7030', '#8a963c', '#d8b050']
for i, y in enumerate([4., 21., 38., 56.]):
    for j, x in enumerate([TX - 4.6, XC + 9.2]):
        xx = x + rng.normal(0, .8); yy = y + rng.normal(0, 2.) + j * 7.; kind = 'peepal'
        tree('row%d_%d' % (i, j), (xx, yy, float(R.z(xx, yy)) - .25), rng.uniform(9., 11.5), 60 + i * 2 + j, kind, LEAF, leaf=.1, dens=max(.3, .7 - .12 * i), mats=(M_bark, M_leaf), crown_squash=rng.uniform(.75, 1.05), lean=(.06 * (1 - 2 * j), 0))
buffalo('majh', [(XC - 1.6, 15., WZ, 1.2), (XC + 1.3, 18.5, WZ, 1.9), (XC - .4, 24., WZ, .6), (XC + 2.4, 33., WZ, 2.4)], rng, M_plain, wading=True)
buffalo('majh2', [(XC + 8.2, 30., float(R.z(XC + 8.2, 30.)), 2.9), (XC + 7.6, 43., float(R.z(XC + 7.6, 43.)), 1.9)], rng, M_plain)
bridge('pul', XC - 7.2, XC + 7.2, 98., .25, M_plain)
for i, (x, y, h) in enumerate([(-22., 42., 12.5), (-27., 49., 9.5), (-17., 58., 14.), (36., 66., 12.)]): palm('palm%d' % i, (x, y, float(R.z(x, y)) - .2), h, 30 + i, (M_bark, M_leaf), leaf=('#16301a', '#22482a', '#4a6a30'))

# ---- beyond: the pind, the rest of the plain, kilns smoking against the light ----
M_far = mat_vcol('far', fog=FOG); M_lamp = mat_vcol('lamp', emit=3.); pind('pind', -62., 128., -.1, 24, 17., rng, M_far, M_lamp, lit=.5); mosque('masjid', -34., 150., -.1, .85, M_far, rng, white='#d8a888', green=('#3a5a40', '#8aa070'))
haystacks('kupp', [(-40., 108., -.1), (-36., 111., -.1), (-84., 112., -.1)], rng, M_far, size=(1.9, 2.8))
vx, vy = np.meshgrid(np.linspace(-12000, 12000, 60), np.linspace(165, 12000, 60)); grid('plain', vx, vy, np.full_like(vx, -.4),
     mat=mat_fields('fields', ['#d4a422', '#8a7a30', '#e0b22a', '#6a6a2c', '#c8981e', '#e8bc30', '#8f8a3c', '#b88a1e'], [3, 2, 3, 2, 3, 3, 1.4, 2], scale=1 / 70., rot=.0, edge='#5a4a22', fog=FOG))
gy = np.concatenate([np.arange(76., 1600., 19.)] * 2); gx = np.concatenate([np.full(len(gy) // 2, TX - 4.6), np.full(len(gy) // 2, XC + 9.2)]) + rng.normal(0, 1.2, len(gy))
groves('rows', gx, gy + rng.normal(0, 3, len(gy)), rng.uniform(2.6, 3.5, len(gy)), -.1, rng, M_far, lo=('#101c12', '#14241a'), hi=('#22381e', '#2a4424', '#1c3020'), parts=8, sub=2)
n = 6000; tx = rng.uniform(-5000, 5000, n); ty = 230 + rng.random(n) ** 1.6 * 7000; m = (fbm(tx / 260, ty / 260, 3, 51) > .52) & (np.abs(tx - XC) > 40); tx, ty = tx[m], ty[m]
groves('vt', tx, ty, rng.uniform(6, 12, len(tx)) * (1 + ty / 3000), -.4, rng, M_far, lo=('#16301a', '#1c3a1e'), hi=('#3a5a2a', '#4a6a30', '#2f4e26'))
village(420, 900, 60, 80, 2, -.4, FOG, walls=MUD, white='#d8a888', dome_lo='#6a8a60', lit=3., grove_cols=dict(lo=('#16301a', '#1c3a1e'), hi=('#3a5a2a', '#4a6a30', '#2f4e26')))
SM = (mat_vcol('smoke', rough=1, emit=.1, fog=FOG), '#5a3c44', '#c88a6a'); kiln('bhatta', 250., 560., -.4, 34., M_far, rng, smoke=SM, wind=(1., .1)); kiln('bhatta2', -260., 820., -.4, 38., M_far, rng, smoke=SM, wind=(-1., .1)); kiln('bhatta3', 900., 1700., -.4, 40., M_far, rng, smoke=SM, wind=(1., .1))

spots = {'hero': (TX, 3.0), 'rival': (TX + .3, 10.0)}
anch = {k: project(cam, [(x, y, float(R.z(x, y)))])[0] for k, (x, y) in spots.items()}; anch['sun'] = project(cam, [tuple(np.array(cam_loc) + SUN * 60000)])[0]
json.dump(anch, open(out.replace('.png', '.json'), 'w')); print('anchors', anch)
render(out)
