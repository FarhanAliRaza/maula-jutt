"""Moonrise on the Chenab: a sand bank with kana reeds, a beached boat and its lantern, the boatman's reed hut and fire, a net hung to dry, clay pots by the water, a full moon over the far bank. Usage: python chand.py out.png [width] [samples]"""
import sys, json, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from punjab import *

out = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 960; S = int(sys.argv[3]) if len(sys.argv) > 3 else 32
sc = setup(W, W * 9 // 16, S); rng = np.random.default_rng(23)
MIST = '#5c70aa'; FOG = dict(col=MIST, d0=260, d1=9000, max=.72, strength=.6); FOGN = dict(col=MIST, d0=70, d1=1400, max=.18, strength=.6); WZ = -.6
def bank(x, y):
    d = y + 1.6 * np.sin(x / 9.) + .05 * x; ripple = .045 * np.sin(2 * np.pi * (y * .95 + x * .32) / .9 + 5 * fbm(x / 3.5, y / 3.5, 2, 3)) * (.35 + .65 * fbm(x / 6, y / 6, 2, 9))
    return -1.5 * smooth(3.5, 15., d) + ripple * (1 - smooth(5., 9., d)) + .35 * (fbm(x / 7, y / 5, 3, 2) - .5)                # the sand shelves gently into the river
R = Land(bank, bump=.3, seed=6); cam_xy = (0., -13.); cam_loc = (0., -13., float(R.z(0, -13)) + 1.8); cam = camera(cam_loc, (1.2, 47., cam_loc[2] + 5.6), lens=26)
MOON = np.array([.17, 1., .2]); MOON /= np.linalg.norm(MOON)
sun(tuple(-MOON * np.array([1, 1, 1.9])), energy=2.5, color='#e4ecff', angle=.1); sun((.3, .8, -.6), energy=.95, color='#6f86d8', angle=.4)

# ---- the sky: night blue, paler toward the water, a warm ring round the moon ----
dx, dy, dz = sky_dirs(2048); el = np.clip(dz, 0, 1); cosd = dx * MOON[0] + dy * MOON[1] + dz * MOON[2]
sky = ramp(el, [(0, '#7e94c8'), (.05, '#5c78bc'), (.14, '#3a56a4'), (.3, '#203a88'), (.6, '#122466'), (1, '#081240')])
sky = sky + np.array(hexl('#fff0cc'))[None, None, :] * (np.exp(-(1 - cosd) / .012) * .5 + np.exp(-(1 - cosd) / .16) * .16)[..., None]; sky[dz < 0] = np.array(hexl('#1c2a50')); world_image(sky.astype(np.float32), 1.0)
def moon_col(u, v):
    m = fbm(u * 2.2 + 3, v * 2.2, 4, 9); m2 = fbm(u * 6 + 1, v * 6, 3, 14); mare = smooth(.47, .6, m)[..., None]; a = np.array(hexl('#fff8e6')); b = np.array(hexl('#c8c0b0'))
    c = a * (1 - mare * .8) + b * mare * .8; return c * (.93 + .1 * m2[..., None]) * (1 - .1 * smooth(.75, 1., np.hypot(u, v))[..., None])
disc('moon', np.array(cam_loc) + MOON * 50000, 50000 * math.tan(math.radians(3.1)), cam_loc, mat_vcol('moonm', emit=1.05), colour=moon_col)
stars('stars', cam_loc, 2600, rng, el=(.1, 1.2), size=(9, 40), emit=3.)
M_cloud = mat_vcol('cloud', rough=1, emit=.5)
for i, (x, y, z, sz) in enumerate([(-9000, 26000, 4200, 3000), (12000, 24000, 6400, 3200), (-15000, 18000, 7600, 2600), (3000, 30000, 2600, 3400), (19000, 28000, 3400, 2600), (-2000, 14000, 8800, 2200)]):
    cumulus('streak%d' % i, (x, y, z), sz, 70 + i, M_cloud, lo='#e4e8f8', hi='#4a5a92', cores=12, kids=9, grand=4, stretch=(3.2, 1.4, .13), gamma=1.1)

# ---- the near bank: pale sand, dry tufts, kana in plume ----
meadow(R, cam_xy, cam_loc, rng, FOGN, ground=('#c4b694', '#e8dcb8'), roots=('#5a5c3a', '#66683e', '#707044'), tips=('#9a9a60', '#b0ac6c', '#c8c080', '#d8d09a', '#ece4b8'), path=None, blades=900, reach=30., ymax=5., span=.8,
       flower_n=0, tall=.42, trans=.4, wind=(.9, .1), fine_y=(-18, 42), far_y=60.)
M_reed = mat_vcol('reed', rough=.7, trans=.55, fog=FOGN)
kx = np.array([-12.5, -10.2, -8.6, -13.5, -6.9, -15., -9.4, 9.8, 11.6, 13.2, 10.6, 14.8, 12.2, 16.5, -17.5, 18.5, -5.6, 8.2]); ky = np.array([1.5, 3.4, .2, 5.6, 4.9, 7.5, 6.8, -.5, 2.2, 4.6, 6.4, 7.0, -2.4, 3.8, 3.2, 7.2, -3.2, -3.6]) - 2.
kana('kana', R, kx, ky, rng, M_reed, per=52, height=(2.0, 3.3), spread=.5, wind=(.9, .1), green=('#2c4a3a', '#3a5c40', '#4a6c48'), straw=('#a8a070', '#c8c090'), plume=('#f4f0e0', '#ffffff', '#e4e0cc'))
M_bark = mat_vcol('bark', rough=1, fog=FOGN); M_leaf = mat_vcol('leaf', rough=.55, trans=.5, fog=FOGN); M_plain = mat_vcol('plain', rough=.8, fog=FOGN)
tb = (-11.5, 3.5); tree('tahli', (tb[0], tb[1], float(R.z(*tb)) - .3), 11.5, 12, 'peepal', ['#0c1c2c', '#12283a', '#1a3a4a', '#2a5258', '#4a7a70', '#9ac0a0'], bark=('#14141c', '#3c3440'), leaf=.1, dens=.8, mats=(M_bark, M_leaf), crown_squash=.85, lean=(.26, .05))

# ---- the boat, its lantern, the pots ----
bq = (6.2, 7.4); bz = float(R.z(*bq)) + .05; boat('beri', bq[0], bq[1], bz, .32, M_plain); boxes('pole', np.array([[bq[0] + 1.9, bq[1] + .6, bz + .3]]), np.array([[.07, .07, 2.5]]), pal(['#2a1c14']), M_plain)
M_lamp = mat_vcol('lamp', emit=9.); KB = Kit('ghat', M_plain, M_lamp, rng, shade=night_tone((.6, .58, .9), .7, .55)); KB.at(0, 0, 0); KB.rod((bq[0] + 1.9, bq[1] + .6, bz + 2.72), (bq[0] + 1.9, bq[1] + .3, bz + 2.78), .02, WOOD, segs=4); laltain(KB, (bq[0] + 1.9, bq[1] + .32, bz + 2.74), 1.5)
KB.at(bq[0], bq[1], bz, .32)
for x in (-1.7, -.2, 1.4): KB.box((x, 0, .4), (.2, 1.25, .05), '#7a5636')
KB.rod((-2.9, -.95, .2), (.9, -.8, .78), .03, '#8a6a44', segs=5); KB.hexa(np.array([[-3.7, -1.1, .02], [-2.9, -1.1, .16], [-2.9, -.84, .2], [-3.7, -.84, .06], [-3.7, -1.1, .05], [-2.9, -1.1, .2], [-2.9, -.84, .24], [-3.7, -.84, .09]]), '#8a6a44')      # the oar, laid against the hull
hq = (-8.3, 6.0); KB.at(hq[0], hq[1], float(R.z(*hq)) - .03, .45); jhuggi(KB, rng); fq = (-5.6, 4.3); KB.at(fq[0], fq[1], float(R.z(*fq))); dhuni(KB, rng, .3); point_light((fq[0], fq[1] - .1, float(R.z(*fq)) + .55), 260, '#ff8a30', .15)
nq = (10.8, 5.0); KB.at(nq[0], nq[1], float(R.z(*nq)), .25); jaal(KB); KB.at(-3.2, 6.6, float(R.z(-3.2, 6.6)), 2.2); KB.rod((0, 0, .06), (2.2, .2, .1), .07, '#5a4a3a', segs=6, r1=.04); KB.flush(); point_light((bq[0] + 1.9, bq[1] + .2, bz + 2.3), 420, '#ffa040', .12)
pots('gharra', [(.9, 4.6, float(R.z(.9, 4.6))), (1.55, 5.0, float(R.z(1.55, 5.0))), (-4.6, 5.6, float(R.z(-4.6, 5.6)))], rng, M_plain, r=.28)

# ---- the river, its sandbars, the far bank with its lamps ----
wx, wy = np.meshgrid(np.linspace(-40000, 40000, 40), np.linspace(-60, 60000, 60)); grid('river', wx, wy, np.full_like(wx, WZ), mat=mat_water('water', '#b4c2ee', rough=.035, bump=.15, scale=.07))
bn = 22; bx = rng.uniform(-700, 700, bn); by = 70 + rng.random(bn) ** 1.3 * 600; bs = rng.uniform(14, 50, bn) * (1 + by / 500)
blobs('bars', np.stack([bx, by, np.full(bn, WZ - .25)], -1), bs, np.tile(pal(['#5a6488']), (bn, 1)), np.tile(pal(['#c4cce0']), (bn, 1)), rng, mat_vcol('sandm', fog=FOG), squash=np.stack([np.ones(bn), rng.uniform(.14, .26, bn), np.full(bn, .014)], -1), sub=3)
fx, fy = np.meshgrid(np.linspace(-30000, 30000, 300), np.linspace(760, 40000, 30)); fz = WZ + .1 + 2.2 * smooth(760, 900, fy + 120 * (fbm(fx / 400, fy / 400, 3, 4) - .5))
grid('farbank', fx, fy, fz, np.tile(np.array(hexl('#26365a')), fx.shape + (1,)), mat_vcol('farbank', fog=FOG))
M_far = mat_vcol('fartree', fog=FOG); n = 1500; tx = rng.uniform(-5000, 5000, n); ty = 900 + rng.random(n) ** 2 * 2600; m = fbm(tx / 200, ty / 200, 3, 9) > .45; tx, ty = tx[m], ty[m]
groves('vt', tx, ty, rng.uniform(7, 13, len(tx)) * (1 + ty / 3000), WZ + 2.2, rng, M_far, squash=(1.3, 1.3, .6), lo=('#16243e', '#1a2a46'), hi=('#30486a', '#3a5674', '#2a4062'), parts=6)
NT = night_tone(k=.5); village(-470, 900, 40, 60, 1, WZ + 2.2, FOG, lit=6., grove=0, tint=NT); village(700, 1150, 40, 60, 2, WZ + 2.2, FOG, lit=6., grove=0, mosque=False, tint=NT)
b2 = (-34., 150.); boat('beri2', b2[0], b2[1], WZ - .12, .1, mat_vcol('boat2', rough=.8, fog=FOG), L=9., Wd=2.4, col=('#0c1020', '#1c2440')); boxes('lantern2', np.array([[b2[0] + 1., b2[1], WZ + 1.5]]), np.array([[.4, .4, .5]]), pal(['#ffa030']), M_lamp); point_light((b2[0] + 1., b2[1] - .6, WZ + 1.8), 2600, '#ffa040', .3)

spots = {'hero': (-2.2, 1.0), 'rival': (3.4, 2.0)}
anch = {k: project(cam, [(x, y, float(R.z(x, y)))])[0] for k, (x, y) in spots.items()}; anch['moon'] = project(cam, [tuple(np.array(cam_loc) + MOON * 50000)])[0]; anch['lantern'] = project(cam, [(bq[0] + 1.9, bq[1] + .45, bz + 2.3)])[0]; anch['fire'] = project(cam, [(fq[0], fq[1], float(R.z(*fq)) + .4)])[0]
json.dump(anch, open(out.replace('.png', '.json'), 'w')); print('anchors', anch)
render(out)
