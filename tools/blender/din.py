"""Basant noon: a flowered hill above the mustard plain, snow mountains behind. Usage: python din.py out.png [width] [samples]"""
import sys, json, math, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from lib import *

out = sys.argv[1]; W = int(sys.argv[2]) if len(sys.argv) > 2 else 960; S = int(sys.argv[3]) if len(sys.argv) > 3 else 32
sc = setup(W, W * 9 // 16, S); rng = np.random.default_rng(7)
FOG = dict(col='#c2e2f6', d0=400, d1=11000, max=.72); FOGM = dict(col='#b4d6f2', d0=5000, d1=24000, max=.5)

def edge_y(x): return 13. + .16 * x + 3.5 * np.sin(x / 15.)      # where the meadow tips over into the drop
def hill(x, y):
    x = np.asarray(x, dtype=np.float64); y = np.asarray(y, dtype=np.float64); d = np.maximum(y - edge_y(x), 0.)
    return (-.055 * (y + 13) - 150 * (1 - np.exp(-(d / 46.) ** 2)) + .9 * (fbm(x / 21, y / 21, 4, 3) - .5) + 2.6 * smooth(2, 24, x) * np.exp(-(d / 30.) ** 2) - 1.2 * smooth(-8, -40, x))
def hill_n(x, y, e=.3):
    dx = (hill(x + e, y) - hill(x - e, y)) / (2 * e); dy = (hill(x, y + e) - hill(x, y - e)) / (2 * e); n = np.stack([-dx, -dy, np.ones_like(dx)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
def path_d(x, y):   # distance from the footpath that climbs to the crest
    return np.abs(x - (.6 + 2.9 * np.sin((y + 13) / 8.5) - .1 * (y + 13)))

cam_xy = (1.5, -13.); cam_loc = (cam_xy[0], cam_xy[1], float(hill(*cam_xy)) + 1.75)
cam = camera(cam_loc, (0.5, 60, cam_loc[2] + 4.6), lens=24)
sun((.72, .30, -.60), energy=4.6, color='#fff1d8', angle=.02)
world_gradient([(0, '#d6eef8'), (.12, '#a5d5f2'), (.4, '#5aa6e8'), (1, '#1f62c8')], strength=1.05)

# ---- the hill ----
gx, gy = np.meshgrid(np.concatenate([np.linspace(-150, -22, 90), np.linspace(-21.8, 30, 520), np.linspace(30.2, 150, 90)]), np.concatenate([np.linspace(-18, 42, 600), np.linspace(42.3, 150, 150)])); gz = hill(gx, gy)
n1 = fbm(gx / 9, gy / 9, 4, 11)[..., None]; pth = (1 - smooth(.6, 1.45, path_d(gx, gy) + .5 * (fbm(gx * .9, gy * .9, 2, 8) - .5)))[..., None] * (gy < 40)[..., None]
gc = np.array(hexl('#2c7d33')) * (1 - n1) + np.array(hexl('#49a53c')) * n1; pn = fbm(gx * 1.7, gy * 1.7, 3, 41)[..., None]; rut = np.exp(-((path_d(gx, gy) - .42) / .16) ** 2)[..., None] * .22
gc = gc * (1 - pth) + (np.array(hexl('#c9a377')) * (1 - pn) + np.array(hexl('#ecd3a6')) * pn) * (1 - rut) * pth
M_ground = mat_vcol('ground', fog=FOG); grid('hill', gx, gy, gz, gc, M_ground)

# ---- grass: dense by the lens, thinning with distance ----
N = 520000; u = rng.random(N); r = (math.sqrt(.7) + u * (math.sqrt(185) - math.sqrt(.7))) ** 2; th = rng.uniform(-.92, .92, N)
px = cam_xy[0] + r * np.sin(th); py = cam_xy[1] + r * np.cos(th); keep = (py < 108) & (path_d(px, py) + .5 * (fbm(px * .9, py * .9, 2, 8) - .5) > .8 + rng.random(N) * .6)
px, py, r = px[keep], py[keep], r[keep]; pz = hill(px, py); P = np.stack([px, py, pz], -1); n = len(P)
patch = smooth(.42, .7, fbm(px / 7, py / 7, 3, 5))
gh = .30 * (1 + r / 26) ** .75 * rng.uniform(.55, 1.5, n) * (1 + .5 * patch); gw = .016 * (1 + r / 9) ** .9 * rng.uniform(.7, 1.3, n)
M_grass = mat_vcol('grass', rough=.7, trans=.35, fog=FOG)
grass('grass', P, hill_n(px, py), gh, gw, rng, pal(['#1b6a2c', '#237a30', '#2a8032']), pal(['#58bb46', '#74d050', '#48aa40', '#98de5c', '#d6f07a']), patch=patch * .55, lean=.4, wind=(.8, .3), mat=M_grass)

# ---- flowers in drifts: each drift is mostly one kind ----
NF = 60000; u = rng.random(NF); r = (math.sqrt(1.6) + u * (math.sqrt(110) - math.sqrt(1.6))) ** 2; th = rng.uniform(-.9, .9, NF); fx = cam_xy[0] + r * np.sin(th); fy = cam_xy[1] + r * np.cos(th)
drift = fbm(fx / 4.2, fy / 4.2, 3, 21); keep = (drift > .5 + .14 * rng.random(NF) ** .5 - .06) & (path_d(fx, fy) > 1.5) | (rng.random(NF) < .035) & (path_d(fx, fy) > 1.5); fx, fy, r = fx[keep], fy[keep], r[keep]
fz = hill(fx, fy) + .30 * (1 + r / 26) ** .75 * rng.uniform(.8, 1.2, len(fx)); kz = fbm(fx / 6.5 + 40, fy / 6.5, 2, 33); kind = np.digitize(kz + rng.normal(0, .035, len(fx)), [.36, .44, .5, .56, .63])
FC = pal(['#ffffff', '#ffd21f', '#ffffff', '#ff6fa8', '#f2362e', '#a884ff']); CC = pal(['#ffc21a', '#d9780c', '#ffc21a', '#ffe45a', '#2a1408', '#ffe45a'])
M_flower = mat_vcol('flower', rough=.6, emit=.18, trans=.3, fog=FOG)
fr = .046 * (1 + r / 6.5) ** .9 * rng.uniform(.75, 1.3, len(fx))
flowers('flowers', np.stack([fx, fy, fz], -1), fr, FC[kind], CC[kind], rng, cam_loc, M_flower)
print('flowers', len(fx))

# ---- the hero peepal, leaning into frame on the right ----
M_bark = mat_vcol('bark', rough=1, fog=FOG); M_leaf = mat_vcol('leaf', rough=.55, trans=.42, fog=FOG)
tb = (12.5, 6.0); tree('peepal', (tb[0], tb[1], float(hill(*tb)) - .3), 14.0, 4, 'peepal', ['#0f4a25', '#17652c', '#22823a', '#35a046', '#5fc456', '#b8e86a'], leaf=.115, dens=1.0, mats=(M_bark, M_leaf))
tb2 = (-24, 3); tree('kikar', (tb2[0], tb2[1], float(hill(*tb2)) - .3), 9, 9, 'kikar', ['#1c5a2a', '#2a7a36', '#3f9a44', '#7cc45a', '#c4e676'], leaf=.10, dens=.6, mats=(M_bark, M_leaf))
# ---- the plain: a patchwork of mustard, wheat and fodder ----
VZ = -148.
vx, vy = np.meshgrid(np.linspace(-9000, 9000, 60), np.linspace(45, 9500, 60)); grid('plain', vx, vy, np.full_like(vx, VZ),
     mat=mat_fields('fields', ['#ffd426', '#3fa845', '#f7c61a', '#62bd4c', '#2f8f3f', '#ffe04a', '#8fcf58', '#c9a468', '#f5cc22', '#4cae48'], [3, 2, 3, 2, 2, 3, 1.4, 1, 2, 2], scale=1 / 95., rot=.38, edge='#2c7a3a', fog=FOG))
def ribbon(name, pts, width, mat, z):
    pts = np.array(pts, dtype=np.float64); t = np.linspace(0, 1, 260); k = np.linspace(0, 1, len(pts)); cx = np.interp(t, k, pts[:, 0]); cy = np.interp(t, k, pts[:, 1])
    for _ in range(40): cx[1:-1] = (cx[:-2] + cx[2:] + cx[1:-1]) / 3; cy[1:-1] = (cy[:-2] + cy[2:] + cy[1:-1]) / 3
    dx = np.gradient(cx); dy = np.gradient(cy); l = np.hypot(dx, dy); nx, ny = -dy / l, dx / l; w = width if np.ndim(width) else np.full_like(cx, width)
    X = np.stack([cx - nx * w / 2, cx + nx * w / 2]); Y = np.stack([cy - ny * w / 2, cy + ny * w / 2]); grid(name, X, Y, np.full_like(X, z), np.tile(np.array(hexl('#e2c797')), X.shape + (1,)), mat); return cx, cy, nx, ny
M_water = mat_water('water', '#bfe6ff', rough=.03, fog=dict(FOG, max=.5))
canal = [(-3600, 1050), (-2000, 1250), (-900, 1150), (-150, 1400), (520, 1750), (900, 2500), (650, 3500), (1100, 4800), (800, 7500)]
ccx, ccy, cnx, cny = ribbon('canal', canal, 34, M_water, VZ + .25)
ribbon('canalbank', canal, 56, mat_vcol('bank', fog=FOG), VZ + .12)
rdx, rdy, _, _ = ribbon('road', [(-200, 500), (-380, 900), (-620, 1400), (-520, 2000), (-300, 2700), (-900, 3800), (-600, 7000)], 12, mat_vcol('roadm', fog=FOG), VZ + .2)

# ---- trees on the plain: lines on the bunds, poplars on the canal, groves by the villages ----
M_far = mat_vcol('fartree', fog=FOG)
def trees(cx, cy, size, squash, lo, hi, name, parts=7):
    n = len(cx); k = parts; ox = rng.normal(0, .5, (n, k)); oy = rng.normal(0, .5, (n, k)); oz = rng.uniform(.7, 1.5, (n, k)); rr = rng.uniform(.34, .7, (n, k))
    C = np.stack([cx[:, None] + ox * size[:, None], cy[:, None] + oy * size[:, None], VZ + oz * size[:, None] * squash[2] * 1.15 + size[:, None] * .5], -1).reshape(-1, 3)
    R = (rr * size[:, None]).reshape(-1); lo_ = pal(lo)[rng.integers(0, len(lo), n * k)]; hi_ = pal(hi)[rng.integers(0, len(hi), n * k)]
    blobs(name, C, R, lo_, hi_, rng, M_far, squash=squash, sub=1)
    boxes(name + 't', np.stack([cx, cy, np.full(n, VZ)], -1), np.stack([size * .16, size * .16, size * 1.3], -1), np.tile(pal(['#4a3424']), (n, 1)), M_far)
n = 11000; tx = rng.uniform(-6500, 6500, n); ty = 560 + rng.random(n) ** 1.5 * 7200; m = fbm(tx / 300, ty / 300, 3, 51) > .52; tx, ty = tx[m], ty[m]
trees(tx, ty, rng.uniform(7, 15, len(tx)) * (1 + ty / 3800), (1, 1, .85), ['#14532a', '#1b6330'], ['#3c9a40', '#52b048', '#2d8a3a'], 'vt')
i = rng.integers(0, len(ccx), 420); s = rng.choice([-1, 1], 420); trees(ccx[i] + cnx[i] * s * 32, ccy[i] + cny[i] * s * 32, rng.uniform(6, 9, 420) * (1 + ccy[i] / 3500), (.42, .42, 2.0), ['#1a5c2c'], ['#4aa844', '#63bb4e'], 'poplar', parts=3)

def village(cx, cy, n, spread, seed, mosque=True):
    r = np.random.default_rng(seed); bx = cx + r.normal(0, spread, n); by = cy + r.normal(0, spread * .7, n); sz = np.stack([r.uniform(9, 20, n), r.uniform(8, 16, n), r.uniform(4.5, 9, n)], -1)
    cols = pal(['#e8c89a', '#f4e6cf', '#d8a878', '#f0d9b0', '#c98e64', '#fbf3e4'])[r.integers(0, 6, n)]
    M = mat_vcol('wall%d' % seed, fog=FOG); boxes('houses%d' % seed, np.stack([bx, by, np.full(n, VZ)], -1), sz, cols, M, rot=r.normal(.38, .08, n))
    k = n // 3; boxes('upper%d' % seed, np.stack([bx[:k] + 2, by[:k], VZ + sz[:k, 2]], -1), sz[:k] * np.array([.5, .55, .6]), cols[:k] * 1.05, M, rot=r.normal(.38, .08, k))
    if mosque:
        mx, my = cx + spread * .5, cy - spread * 1.3; white = pal(['#fffaf0'])
        boxes('masjid%d' % seed, np.array([[mx, my, VZ], [mx - 24, my, VZ], [mx + 24, my, VZ]]), np.array([[40, 22, 14], [4.5, 4.5, 40], [4.5, 4.5, 40]]), np.tile(white, (3, 1)), M)
        blobs('domes%d' % seed, np.array([[mx, my, VZ + 15], [mx - 12, my, VZ + 14], [mx + 12, my, VZ + 14], [mx - 24, my, VZ + 41], [mx + 24, my, VZ + 41]]), np.array([9., 5.5, 5.5, 3.3, 3.3]), np.tile(pal(['#cfe0ea']), (5, 1)), np.tile(white, (5, 1)), r, M, squash=(1, 1, 1.15), sub=2)
    g = 90; trees(cx + r.normal(0, spread * 1.5, g), cy + r.normal(0, spread * 1.2, g), r.uniform(7, 14, g), (1, 1, .9), ['#14532a'], ['#3c9a40', '#52b048'], 'grove%d' % seed)
village(-520, 1500, 90, 75, 1); village(1500, 2300, 70, 90, 2); village(-2300, 2700, 70, 100, 3, mosque=False); village(300, 4200, 80, 120, 4)

# ---- the mountains: a far snow range behind blue foothills ----
mx, my = np.meshgrid(np.linspace(-24000, 24000, 1500), np.linspace(7600, 30000, 620)); wq = 2.2 * (fbm(mx / 5200., my / 5200., 3, 77) - .5)
u = mx / 4600. + wq; v = my / 4600. + 1.4 * (fbm(mx / 5200. + 9, my / 5200., 3, 78) - .5)
main = smooth(11500, 17500, my) * (np.exp(-((mx + 2400) / 8200.) ** 2) * .78 + np.exp(-((mx - 13500) / 5600.) ** 2) * .46 + np.exp(-((mx + 17000) / 6000.) ** 2) * .42 + .26)
foot = smooth(7600, 9800, my) * (1 - smooth(10500, 13500, my)) * .17 * (.6 + .8 * fbm(mx / 4200., my / 4200., 3, 12))
rd = ridged(u + 3.3, v, 6, 5) ** 1.2
mz = VZ + main * rd * 8600 + foot * (ridged(u * 2.3, v * 2.3, 5, 19) ** 1.2) * 7400
dzx = np.gradient(mz, axis=1) / (mx[0, 1] - mx[0, 0]); dzy = np.gradient(mz, axis=0) / (my[1, 0] - my[0, 0]); slope = np.hypot(dzx, dzy)
hrel = (mz - VZ); snow = (smooth(1250, 1850, hrel + 600 * (fbm(u * 6, v * 6, 4, 3) - .5)) * (1 - .8 * smooth(1.5, 2.6, slope)))[..., None]
t = smooth(300, 2300, hrel)[..., None]; rock = np.array(hexl('#3f6f6a')) * (1 - t) + np.array(hexl('#515a94')) * t
grid('mountains', mx, my, mz, rock * (1 - snow) + np.array(hexl('#ffffff')) * snow, mat_vcol('mount', rough=.9, fog=FOGM))

# ---- cumulus: built from many soft puffs, flat underneath ----
M_cloud = mat_vcol('cloud', rough=1, emit=.5)
for i, (x, y, z, sz) in enumerate([(-11500, 19000, 3600, 4200), (-1500, 23000, 4200, 5200), (9500, 20000, 3900, 4400), (17500, 16000, 3300, 3000), (-19000, 15000, 3000, 3000), (3800, 11000, 6500, 1900), (-7000, 9500, 6100, 1500), (-800, 6000, 5200, 800)]):
    cumulus('cloud%d' % i, (x, y, z), sz, 60 + i, M_cloud, cores=11 if sz > 2500 else 7)

# kites are flown by the page, so they can move

# ---- where the fighters stand, for the page ----
spots = {'hero': (-1.5, 6.0), 'drummer': (-4.6, 8.0), 'rival': (5.0, 9.0)}
anch = {k: project(cam, [(x, y, float(hill(x, y)))])[0] for k, (x, y) in spots.items()}
json.dump(anch, open(out.replace('.png', '.json'), 'w')); print('anchors', anch)
render(out)
