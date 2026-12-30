"""The duelling ground: an earth bund through mustard in flower, side-on. Usage: python field.py out.png tone(dusk|dawn) [width] [samples] [front]
With `front`, only the crop between the lens and the fighters is rendered, on a clear background, to be drawn over them."""
import sys, json, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from common import *

out = sys.argv[1]; tone = sys.argv[2]; W = int(sys.argv[3]) if len(sys.argv) > 3 else 960; S = int(sys.argv[4]) if len(sys.argv) > 4 else 32; FRONT = len(sys.argv) > 5 and sys.argv[5] == 'front'
T = dict(
  dusk=dict(fog='#ff9a58', sunc='#ff9040', sune=7.5, fillc='#f0a0b4', fille=2.6, disc='#fff0a8',
            warm=[(0, '#fff0a0'), (.05, '#ffcf62'), (.12, '#ff9a4a'), (.21, '#f7606a'), (.33, '#b4448e'), (.52, '#553a8c'), (1, '#1c1f5c')], cool=[(0, '#ffb48a'), (.07, '#f0808a'), (.17, '#b4589a'), (.32, '#6a4290'), (.6, '#2e2c74'), (1, '#14184a')],
            glow='#ffd070', under='#5a3040', clouds=[('#ffd070', '#d0607a'), ('#ffb860', '#b04a80'), ('#ff8a5a', '#7a3c86'), ('#f86a72', '#623684'), ('#e2588a', '#4c3080'), ('#c44e8c', '#402a72'), ('#aa4690', '#382664')],
            ground=('#1c4a26', '#2f6a2c'), earth=('#e8a868', '#ffd690'), front=['#e0a814', '#c88c0c', '#f0bc20', '#d89a10', '#b87a08'], roots=('#1e4a20', '#28582a', '#30662c'), tips=('#3f8a36', '#5aa23c', '#7ab444', '#a8c050', '#e0c85a'), flowers=['#ffd21f', '#ffc21a', '#ffe04a', '#fff2a6', '#ffb818'], mids=['#d9780c'] * 5,
            fields=['#d4a422', '#2f6a34', '#e0b22a', '#3f7d3a', '#c8981e', '#e8bc30', '#6d8f3c', '#b88a1e'], edge='#1f4a28', tree=['#143f1f', '#1f5a2a', '#35783a', '#6aa04a'], far=(('#0f3a1e', '#143f22'), ('#2a6a30', '#356f34', '#1f5a2a')),
            walls=('#c99a6e', '#d8b088', '#b07a54', '#e0c098', '#a8704c'), white='#8a5672', dome='#5c4270', lit=3.5, hills=('#5a3a6a', '#3f3070'), water='#ffe2b0'),
  dawn=dict(fog='#f4c4cc', sunc='#ffd0a8', sune=5.2, fillc='#9ab0ff', fille=2.0, disc='#fff6dc',
            warm=[(0, '#fff2d8'), (.05, '#ffd8b8'), (.12, '#ffb4b8'), (.22, '#d89ad0'), (.36, '#9a8ad8'), (.58, '#5a78c8'), (1, '#2c4a9a')], cool=[(0, '#f8d0d0'), (.07, '#e8b0c8'), (.18, '#b89cd4'), (.34, '#8088d0'), (.6, '#4a66b8'), (1, '#28428c')],
            glow='#ffe8c0', under='#6a5a70', clouds=[('#fff0d0', '#e0a0b8'), ('#ffe0c0', '#c890c0'), ('#ffc8c0', '#a888c8'), ('#f0b0c8', '#8a80c8'), ('#d8a0d0', '#7078c0'), ('#c098d0', '#6070b8'), ('#a890d0', '#5068b0')],
            ground=('#245a3a', '#3a7a44'), earth=('#c8a68c', '#f0d8bc'), front=['#ecc83a', '#d8b02a', '#f4d858', '#e0bc30', '#c8a020'], roots=('#184a30', '#1e5836', '#22603a'), tips=('#4a9a52', '#62b05c', '#84c468', '#b0d67a', '#e4e890'), flowers=['#ffe04a', '#ffd21f', '#fff08a', '#fff8c0', '#ffc832'], mids=['#e08a1a'] * 5,
            fields=['#e4c240', '#3f8a4c', '#f0cc48', '#58a058', '#d8b038', '#f4d860', '#8ab464', '#c8a040'], edge='#2a6a40', tree=['#1c5234', '#2a6e40', '#44904e', '#80b864'], far=(('#2a5a4a', '#306454'), ('#5a9a70', '#68a878', '#4a8864')),
            walls=('#d8b8a0', '#e8ccb4', '#c8a088', '#f0d8c0', '#b89078'), white='#e8d2dc', dome='#a898c8', lit=1.5, hills=('#7a6aa0', '#6a62a8'), water='#ffe8e0'))[tone]
sc = setup(W, W * 9 // 16, S); rng = np.random.default_rng(17)
if FRONT: sc.render.film_transparent = True; sc.render.image_settings.color_mode = 'RGBA'
FOG = dict(col=T['fog'], d0=180, d1=9000, max=.86, strength=.9); FOGN = dict(col=T['fog'], d0=40, d1=900, max=.3, strength=.9)
R = Rise(flat=True, bump=.22, seed=5); FY = -3.36; EDGE = -7.6                       # the fighters' line, and where the near crop begins
cam_xy = (0., -13.); cam_loc = (0., -13., float(R.z(0, -13)) + 1.44); p = math.radians(4.); cam = camera(cam_loc, (0., -13. + math.cos(p) * 50, cam_loc[2] + math.sin(p) * 50), lens=35)
SUN = np.array([math.sin(math.radians(10.)), math.cos(math.radians(10.)), math.sin(math.radians(2.3))]); SUN /= np.linalg.norm(SUN)
sun((-SUN[0], -SUN[1], -.22), energy=T['sune'], color=T['sunc'], angle=.05); sun((-.35, .8, -.55), energy=T['fille'], color=T['fillc'], angle=.3)
dx, dy, dz = sky_dirs(2048); el = np.clip(dz, 0, 1); near = np.exp(-(np.arctan2(dx, dy) - math.atan2(SUN[0], SUN[1])) ** 2 / .5) * (dy > -.2)
sky = ramp(el, T['cool']) * (1 - near[..., None]) + ramp(el, T['warm']) * near[..., None]; cosd = dx * SUN[0] + dy * SUN[1] + dz * SUN[2]
sky = sky + np.array(hexl(T['glow']))[None, None, :] * (np.exp(-(1 - cosd) / .003) * .8 + np.exp(-(1 - cosd) / .03) * .45)[..., None]; sky[dz < 0] = np.array(hexl(T['under'])); world_image(sky.astype(np.float32), 1.15)

def bund(x, y): return np.abs(y - (FY - 2.1)) - 3.7 + .0 * x                # the bare earth bund the duel is fought on
K = dict(ground=T['ground'], earth=T['earth'], roots=T['roots'], tips=T['tips'], tall=1.75, trans=.5, wind=(.9, -.2), flower_cols=T['flowers'], flower_mid=T['mids'], flower_emit=.16, flower_cut=.36, flower_size=.9, flower_lift=1.08, flower_reach=150., reach=200., ymax=150., span=.5, flower_simple=True)
if FRONT:
    KF = dict(K, tall=1.05, flower_cols=T['front'], flower_size=.6, flower_emit=.05, ymax=EDGE)        # low and a little darker: it sits in front of the fighters' feet, not over the fight
    meadow(R, cam_xy, cam_loc, rng, FOGN, path=None, blades=500000, flower_n=500000, ground_on=False, **KF)
    render(out); sys.exit(0)
meadow(R, cam_xy, cam_loc, rng, FOGN, path=bund, blades=500000, flower_n=500000, ymin=FY + 1.2, fine_y=(-18, 42), far_y=160., **K)
disc('sun', np.array(cam_loc) + SUN * 60000, 60000 * math.tan(math.radians(1.3)), cam_loc, mat_emit('sunm', T['disc'], 2.6))
M_cloud = mat_vcol('cloud', rough=1, emit=.95); CP = [(7000, 34000, 4200, 4200), (-9000, 30000, 5600, 3600), (15000, 26000, 6400, 3600), (-1500, 27000, 8200, 4000), (-16000, 22000, 7400, 3200), (5000, 15500, 8600, 2600), (-7500, 12500, 9000, 2300), (12000, 40000, 2400, 2800), (2000, 44000, 1900, 2200)]
for i, (x, y, z, sz) in enumerate(CP):
    lo, hi = T['clouds'][min(i, len(T['clouds']) - 1)] if i < 7 else T['clouds'][0]; cumulus('cloud%d' % i, (x, y, z), sz, 80 + i, M_cloud, lo=lo, hi=hi, cores=14, kids=11, grand=5, stretch=(2.9, 1.5, .17), gamma=1.1)

# ---- behind the fighters: one tall kikar, more down the bunds, palms, a canal, the pind ----
M_bark = mat_vcol('bark', rough=1, fog=FOGN); M_leaf = mat_vcol('leaf', rough=.55, trans=.5, fog=FOGN)
for i, (x, y, h, kind) in enumerate([(9.2, 9.5, 10.5, 'kikar'), (-27., 46., 9., 'kikar'), (34., 70., 11., 'kikar'), (-12., 104., 10., 'peepal'), (58., 118., 9., 'kikar')]):
    tree('tree%d' % i, (x, y, float(R.z(x, y)) - .2), h, 40 + i, kind, T['tree'], leaf=.085, dens=.5 if i else .65, mats=(M_bark, M_leaf), crown_squash=.55 if kind == 'kikar' else 1., lean=(-.16, 0) if i == 0 else (0, 0))
for i, (x, y, h) in enumerate([(-30., 62., 12.), (-38., 70., 9.), (-19., 84., 13.5)]): palm('palm%d' % i, (x, y, float(R.z(x, y)) - .2), h, 30 + i, (M_bark, M_leaf), leaf=tuple(T['tree'][:3]))
vx, vy = np.meshgrid(np.linspace(-12000, 12000, 60), np.linspace(120, 12000, 60)); grid('plain', vx, vy, np.full_like(vx, -.4), mat=mat_fields('fields', T['fields'], [3, 2, 3, 2, 3, 3, 1.4, 2], scale=1 / 70., rot=.3, edge=T['edge'], fog=FOG))
ribbon('canal', [(-900, 96), (-200, 88), (300, 92), (900, 82)], 7.5, mat_water('water', T['water'], rough=.04, bump=.1, scale=.2), .12, relax=10); ribbon('canalbank', [(-900, 96), (-200, 88), (300, 92), (900, 82)], 11., mat_vcol('bank', fog=FOGN), .06, col=T['earth'][0], relax=10)
M_far = mat_vcol('fartree', fog=FOG); n = 7000; tx = rng.uniform(-5000, 5000, n); ty = 190 + rng.random(n) ** 1.6 * 7000; m = fbm(tx / 260, ty / 260, 3, 51) > .5; tx, ty = tx[m], ty[m]
groves('vt', tx, ty, rng.uniform(6, 12, len(tx)) * (1 + ty / 3000), -.4, rng, M_far, lo=T['far'][0], hi=T['far'][1])
village(-78, 225, 22, 36, 1, -.4, FOG, walls=T['walls'], white=T['white'], dome_lo=T['dome'], lit=T['lit'], grove=26, grove_cols=dict(lo=T['far'][0], hi=T['far'][1]), scale=.62)
KP = Kit('line', mat_vcol('linem', fog=FOG), None, rng, shade=.5); PL = []
for x in np.arange(-150., 151., 50.):      # the power line that follows the canal
    KP.at(x, 104. + .02 * x, -.3, 1.5708); PL.append(bijli(KP, (0, 0, 0), h=8.5))
    if len(PL) > 1: wires(KP, PL[-2], PL[-1], sag=1.1)
KP.flush()
village(420, 900, 40, 80, 2, -.4, FOG, walls=T['walls'], white=T['white'], dome_lo=T['dome'], lit=T['lit'], mosque=False, grove_cols=dict(lo=T['far'][0], hi=T['far'][1]))
far_hills('hills', dict(col=T['fog'], d0=6000, d1=42000, max=.72, strength=.95), -.4, [(11500, 16000, 520, 2600), (17000, 26000, 1050, 4200), (27000, 40000, 1800, 6500)], cols=T['hills'])

anch = {'hero': project(cam, [(-.9, FY, float(R.z(-.9, FY)))])[0], 'rival': project(cam, [(1.12, FY, float(R.z(1.12, FY)))])[0], 'sun': project(cam, [tuple(np.array(cam_loc) + SUN * 60000)])[0]}
json.dump(anch, open(out.replace('.png', '.json'), 'w')); print('anchors', anch)
render(out)
