"""Shared set pieces for the Lalkara worlds: the meadow rise, the plain, villages, groves, palms, skies."""
import math
import numpy as np
import bpy
from lib import *

class Rise:
    """the grassy rise the camera stands on; it tips over an edge and falls `drop` metres to the plain"""
    def __init__(self, drop=40., edge=13., run=46., seed=3, bump=.9, right=2.6, tilt=.16, flat=False):
        self.drop, self.edge, self.run, self.seed, self.bump, self.right, self.tilt, self.flat = drop, edge, run, seed, bump, right, tilt, flat
    def edge_y(self, x): return self.edge + self.tilt * x + 3.5 * np.sin(x / 15.)
    def z(self, x, y):
        x = np.asarray(x, dtype=np.float64); y = np.asarray(y, dtype=np.float64)
        if self.flat: return self.bump * (fbm(x / 21, y / 21, 4, self.seed) - .5)
        d = np.maximum(y - self.edge_y(x), 0.)
        return (-.055 * (y + 13) - self.drop * (1 - np.exp(-(d / self.run) ** 2)) + self.bump * (fbm(x / 21, y / 21, 4, self.seed) - .5) + self.right * smooth(2, 24, x) * np.exp(-(d / 30.) ** 2) - 1.2 * smooth(-8, -40, x))
    def n(self, x, y, e=.3):
        dx = (self.z(x + e, y) - self.z(x - e, y)) / (2 * e); dy = (self.z(x, y + e) - self.z(x, y - e)) / (2 * e); n = np.stack([-dx, -dy, np.ones_like(dx)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)

def meadow(R, cam_xy, cam_loc, rng, fog, ground=('#2c7d33', '#49a53c'), earth=('#c9a377', '#ecd3a6'), roots=('#1b6a2c', '#237a30', '#2a8032'), tips=('#58bb46', '#74d050', '#48aa40', '#98de5c', '#d6f07a'),
           path=None, blades=520000, reach=185., span=.92, ymax=108., tall=1., trans=.35, flower_n=60000, flower_cols=None, flower_mid=None, flower_emit=.18, flower_cut=.5, flower_size=1., wind=(.8, .3), fine_y=(-18, 42), far_y=150., ymin=-1e9, ground_on=True, flower_reach=110., flower_lift=1., flower_simple=False):
    """ground, grass and flower drifts. path(x, y) gives the distance from a footpath (or None)."""
    pd = (lambda x, y: path(x, y) + .5 * (fbm(x * .9, y * .9, 2, 8) - .5)) if path else (lambda x, y: np.full(np.shape(x), 99.))
    gx, gy = np.meshgrid(np.concatenate([np.linspace(-150, -22, 90), np.linspace(-21.8, 30, 520), np.linspace(30.2, 150, 90)]), np.concatenate([np.linspace(fine_y[0], fine_y[1], 600), np.linspace(fine_y[1] + .3, far_y, 150)]))
    gz = R.z(gx, gy); n1 = fbm(gx / 9, gy / 9, 4, 11)[..., None]; gc = np.array(hexl(ground[0])) * (1 - n1) + np.array(hexl(ground[1])) * n1
    if path:
        pth = (1 - smooth(.6, 1.45, pd(gx, gy)))[..., None] * (gy < 40)[..., None]; pn = fbm(gx * 1.7, gy * 1.7, 3, 41)[..., None]; rut = np.exp(-((path(gx, gy) - .42) / .16) ** 2)[..., None] * .22
        gc = gc * (1 - pth) + (np.array(hexl(earth[0])) * (1 - pn) + np.array(hexl(earth[1])) * pn) * (1 - rut) * pth
    if ground_on: grid('ground', gx, gy, gz, gc, mat_vcol('ground', fog=fog))
    u = rng.random(blades); r = (math.sqrt(.7) + u * (math.sqrt(reach) - math.sqrt(.7))) ** 2; th = rng.uniform(-span, span, blades); px = cam_xy[0] + r * np.sin(th); py = cam_xy[1] + r * np.cos(th)
    keep = (py < ymax) & (py > ymin) & (pd(px, py) > .8 + rng.random(blades) * .6); px, py, r = px[keep], py[keep], r[keep]; n = len(px); patch = smooth(.42, .7, fbm(px / 7, py / 7, 3, 5))
    gh = .30 * tall * (1 + r / 26) ** .75 * rng.uniform(.55, 1.5, n) * (1 + .5 * patch); gw = .016 * (1 + r / 9) ** .9 * rng.uniform(.7, 1.3, n)
    grass('grass', np.stack([px, py, R.z(px, py)], -1), R.n(px, py), gh, gw, rng, pal(roots), pal(tips), patch=patch * .55, lean=.4, wind=wind, mat=mat_vcol('grass', rough=.7, trans=trans, fog=fog))
    if flower_n and flower_cols:
        NF = flower_n; u = rng.random(NF); r = (math.sqrt(1.6) + u * (math.sqrt(flower_reach) - math.sqrt(1.6))) ** 2; th = rng.uniform(-span, span, NF); fx = cam_xy[0] + r * np.sin(th); fy = cam_xy[1] + r * np.cos(th)
        drift = fbm(fx / 4.2, fy / 4.2, 3, 21); ok = pd(fx, fy) > 1.5; keep = ((drift > flower_cut + .14 * rng.random(NF) ** .5 - .06) | (rng.random(NF) < .035)) & ok & (fy < ymax) & (fy > ymin); fx, fy, r = fx[keep], fy[keep], r[keep]
        fz = R.z(fx, fy) + .30 * tall * flower_lift * (1 + r / 26) ** .75 * rng.uniform(.8, 1.2, len(fx)); kz = fbm(fx / 6.5 + 40, fy / 6.5, 2, 33); k = len(flower_cols)
        kind = np.clip(((kz + rng.normal(0, .035, len(fx)) - .32) / .36 * k).astype(int), 0, k - 1)
        fr = .046 * flower_size * (1 + r / 6.5) ** .9 * rng.uniform(.75, 1.3, len(fx))
        FM = mat_vcol('flower', rough=.6, emit=flower_emit, trans=.3, fog=fog); FP = np.stack([fx, fy, fz], -1)
        if flower_simple:      # a crop in flower: each head is one small card, cheap enough to lay down by the hundred thousand
            m = len(fx); a = rng.uniform(0, 2 * np.pi, m); t1 = np.stack([np.cos(a), np.sin(a), np.zeros(m)], -1) * fr[:, None]; t2 = np.stack([-np.sin(a) * .5, np.cos(a) * .5, np.full(m, .75)], -1) * fr[:, None]
            c = pal(flower_cols)[kind] * rng.uniform(.8, 1.1, (m, 1)); mesh_inst('flowers', np.stack([FP + t1, FP + t2, FP - t1, FP - t2], 1), [(0, 1, 2, 3)], np.repeat(c[:, None, :], 4, 1), np.tile(np.array([0, -.5, .86]), (m, 4, 1)), FM)
        else: flowers('flowers', FP, fr, pal(flower_cols)[kind], pal(flower_mid)[kind], rng, cam_loc, FM)

def ribbon(name, pts, width, mat, z, col='#e2c797', n=260, relax=40):
    pts = np.array(pts, dtype=np.float64); t = np.linspace(0, 1, n); k = np.linspace(0, 1, len(pts)); cx = np.interp(t, k, pts[:, 0]); cy = np.interp(t, k, pts[:, 1])
    for _ in range(relax): cx[1:-1] = (cx[:-2] + cx[2:] + cx[1:-1]) / 3; cy[1:-1] = (cy[:-2] + cy[2:] + cy[1:-1]) / 3
    dx = np.gradient(cx); dy = np.gradient(cy); l = np.hypot(dx, dy); nx, ny = -dy / l, dx / l; w = np.asarray(width, dtype=np.float64) if np.ndim(width) else np.full_like(cx, width)
    if np.ndim(width): w = np.interp(t, np.linspace(0, 1, len(w)), w)
    X = np.stack([cx - nx * w / 2, cx + nx * w / 2]); Y = np.stack([cy - ny * w / 2, cy + ny * w / 2]); grid(name, X, Y, np.full_like(X, z), np.tile(np.array(hexl(col)), X.shape + (1,)), mat); return cx, cy, nx, ny

def groves(name, cx, cy, size, z, rng, mat, squash=(1, 1, .85), lo=('#14532a', '#1b6330'), hi=('#3c9a40', '#52b048', '#2d8a3a'), parts=7, trunk='#4a3424', sub=1):
    """far trees: a few soft blobs on a stick. Fine beyond a few hundred metres."""
    n = len(cx); k = parts; ox = rng.normal(0, .5, (n, k)); oy = rng.normal(0, .5, (n, k)); oz = rng.uniform(.7, 1.5, (n, k)); rr = rng.uniform(.34, .7, (n, k)); size = np.asarray(size, dtype=np.float64)
    C = np.stack([cx[:, None] + ox * size[:, None], cy[:, None] + oy * size[:, None], z + oz * size[:, None] * squash[2] * 1.15 + size[:, None] * .5], -1).reshape(-1, 3)
    blobs(name, C, (rr * size[:, None]).reshape(-1), pal(lo)[rng.integers(0, len(lo), n * k)], pal(hi)[rng.integers(0, len(hi), n * k)], rng, mat, squash=squash, sub=sub)
    boxes(name + 't', np.stack([cx, cy, np.full(n, z)], -1), np.stack([size * .16, size * .16, size * 1.3], -1), np.tile(pal([trunk]), (n, 1)), mat)

def village(cx, cy, n, spread, seed, z, fog, mosque=True, walls=('#e8c89a', '#f4e6cf', '#d8a878', '#f0d9b0', '#c98e64', '#fbf3e4'), white='#fffaf0', dome_lo='#cfe0ea', lit=0., grove=90, grove_cols=None, scale=1.):
    r = np.random.default_rng(seed); bx = cx + r.normal(0, spread, n); by = cy + r.normal(0, spread * .7, n); sz = np.stack([r.uniform(9, 20, n), r.uniform(8, 16, n), r.uniform(4.5, 9, n)], -1) * scale
    cols = pal(walls)[r.integers(0, len(walls), n)]; M = mat_vcol('wall%d' % seed, fog=fog); rot = r.normal(.38, .08, n)
    boxes('houses%d' % seed, np.stack([bx, by, np.full(n, z)], -1), sz, cols, M, rot=rot)
    k = n // 3; boxes('upper%d' % seed, np.stack([bx[:k] + 2, by[:k], z + sz[:k, 2]], -1), sz[:k] * np.array([.5, .55, .6]), cols[:k] * 1.05, M, rot=rot[:k])
    if lit:   # lamp-lit windows and doorways facing the camera
        m = n * 2; i = r.integers(0, n, m); wx = bx[i] + r.uniform(-.3, .3, m) * sz[i, 0]; wy = by[i] - sz[i, 1] * .56; wz = z + sz[i, 2] * r.uniform(.3, .7, m)
        boxes('lit%d' % seed, np.stack([wx, wy, wz], -1), np.tile(np.array([[1.1, .8, 1.5]]) * scale, (m, 1)), np.tile(pal(['#ff9a30']), (m, 1)), mat_vcol('lamp%d' % seed, emit=lit))
    if mosque:
        mx, my = cx + spread * .5, cy - spread * 1.3; w = pal([white]); s = scale
        boxes('masjid%d' % seed, np.array([[mx, my, z], [mx - 24 * s, my, z], [mx + 24 * s, my, z]]), np.array([[40, 22, 14], [4.5, 4.5, 40], [4.5, 4.5, 40]]) * s, np.tile(w, (3, 1)), M)
        blobs('domes%d' % seed, np.array([[mx, my, z + 15 * s], [mx - 12 * s, my, z + 14 * s], [mx + 12 * s, my, z + 14 * s], [mx - 24 * s, my, z + 41 * s], [mx + 24 * s, my, z + 41 * s]]), np.array([9., 5.5, 5.5, 3.3, 3.3]) * s, np.tile(pal([dome_lo]), (5, 1)), np.tile(w, (5, 1)), r, M, squash=(1, 1, 1.15), sub=2)
    if grove:
        gc = grove_cols or dict(); groves('grove%d' % seed, cx + r.normal(0, spread * 1.5, grove), cy + r.normal(0, spread * 1.2, grove), r.uniform(7, 14, grove) * scale, z, r, M, parts=11, sub=2, **gc)

def palm(name, base, H, seed, mats, fronds=17, leaf=('#1d5a2a', '#2f7d36', '#5aa646'), lean=.12):
    """a date palm: a bent trunk and arching fronds"""
    r = np.random.default_rng(seed); ns = 12; a = r.uniform(0, 6.283); bend = np.array([math.cos(a), math.sin(a), 0]) * lean * H; base = np.asarray(base, dtype=np.float64)
    tt = np.linspace(0, 1, ns + 1); P = base[None, :] + bend[None, :] * (tt ** 2)[:, None] + np.array([0, 0, H])[None, :] * tt[:, None]; rad = H * .024 * (1.25 - .45 * tt); k = 7
    ring = np.array([[math.cos(i * 2 * math.pi / k), math.sin(i * 2 * math.pi / k), 0] for i in range(k)])
    V = np.zeros((ns, 2 * k, 3)); C = np.zeros((ns, 2 * k, 3)); b0, b1 = np.array(hexl('#3a2a1c')), np.array(hexl('#7a5a3c'))
    for i in range(ns):
        V[i, :k] = P[i] + ring * rad[i]; V[i, k:] = P[i + 1] + ring * rad[i + 1] * (1.12 if i % 2 else 1.); t = (.5 + .5 * ring[:, 0])[:, None]; C[i, :k] = C[i, k:] = b0 * (1 - t) + b1 * t
    mesh_inst(name + '_trunk', V, [(j, (j + 1) % k, k + (j + 1) % k, k + j) for j in range(k)], C, None, mats[0])
    top = P[-1]; st = 9; L = H * r.uniform(.34, .44, fronds); az = np.arange(fronds) * 2.399 + r.uniform(0, 6.28); el = r.uniform(-.25, 1.0, fronds); lp = pal(leaf)
    FV = np.zeros((fronds, (st + 1) * 3, 3)); FC = np.zeros((fronds, (st + 1) * 3, 3))
    for i in range(st + 1):
        t = i / st; out = np.stack([np.cos(az), np.sin(az), np.zeros(fronds)], -1); side = np.stack([-np.sin(az), np.cos(az), np.zeros(fronds)], -1)
        c = top + out * (L * t * np.cos(el * .6))[:, None] + np.array([0, 0, 1.]) * (L * (np.sin(el) * t - (.55 + .35 * (1 - el)) * t * t))[:, None]; w = (L * .17 * math.sin(math.pi * min(t * .92 + .08, 1)) ** .7)[:, None]
        FV[:, i * 3] = c - side * w - np.array([0, 0, 1.]) * w * .55; FV[:, i * 3 + 1] = c; FV[:, i * 3 + 2] = c + side * w - np.array([0, 0, 1.]) * w * .55
        col = lp[r.integers(0, len(lp), fronds)] * (.75 + .25 * t); FC[:, i * 3] = col * .8; FC[:, i * 3 + 1] = col; FC[:, i * 3 + 2] = col * .8
    faces = []
    for i in range(st): faces += [(i * 3, i * 3 + 1, i * 3 + 4, i * 3 + 3), (i * 3 + 1, i * 3 + 2, i * 3 + 5, i * 3 + 4)]
    mesh_inst(name + '_fronds', FV, faces, FC, None, mats[1])

def sky_dirs(w=2048):
    h = w // 2; U, V = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); lon = (U - .5) * 2 * np.pi; lat = (V - .5) * np.pi
    return np.cos(lat) * np.cos(lon), -np.cos(lat) * np.sin(lon), np.sin(lat)      # measured against a render: this is how Blender reads an equirectangular world
def world_image(rgb, strength=1.0):
    """light and backdrop from an equirectangular array (rows from the nadir up), linear colour"""
    h, w, _ = rgb.shape; img = bpy.data.images.new('sky', w, h, alpha=False, float_buffer=True); px = np.ones((h, w, 4), dtype=np.float32); px[..., :3] = rgb; img.pixels.foreach_set(px.reshape(-1)); img.pack()
    wd = bpy.data.worlds.new('world'); bpy.context.scene.world = wd
    try: wd.use_nodes = True
    except Exception: pass
    nt = wd.node_tree; nt.nodes.clear(); N = nt.nodes; env = N.new('ShaderNodeTexEnvironment'); env.image = img; bg = N.new('ShaderNodeBackground'); bg.inputs['Strength'].default_value = strength; out = N.new('ShaderNodeOutputWorld')
    nt.links.new(env.outputs['Color'], bg.inputs['Color']); nt.links.new(bg.outputs[0], out.inputs['Surface']); return wd
def ramp(t, stops):
    """stops: [(pos, hex)] -> linear rgb array for t"""
    t = np.asarray(t); out = np.zeros(t.shape + (3,), dtype=np.float32); ps = [p for p, _ in stops]; cs = [np.array(hexl(c)) for _, c in stops]
    for i in range(3): out[..., i] = np.interp(t, ps, [c[i] for c in cs])
    return out
def disc(name, centre, radius, cam_loc, mat, rings=40, segs=96, colour=None):
    """a flat disc facing the camera, for the sun or the moon. colour(u, v) -> rgb over the unit disc."""
    c = np.asarray(centre, dtype=np.float64); nz = np.asarray(cam_loc) - c; nz /= np.linalg.norm(nz); t1 = np.cross(nz, [0, 0, 1.]); t1 /= np.linalg.norm(t1); t2 = np.cross(t1, nz)
    rr, aa = np.meshgrid(np.linspace(0, 1, rings), np.linspace(0, 2 * np.pi, segs + 1)); u = rr * np.cos(aa); v = rr * np.sin(aa)
    P = c[None, None, :] + (t1[None, None, :] * u[..., None] + t2[None, None, :] * v[..., None]) * radius
    col = colour(u, v) if colour else np.ones(u.shape + (3,)); return grid(name, P[..., 0], P[..., 1], P[..., 2], col, mat)
def far_hills(name, fog, z0, rows, seed=5, x=30000., cols=('#3f6f6a', '#515a94')):
    """rows: [(y0, y1, height, feature size)] bands of low ridges, one behind another"""
    for i, (y0, y1, hgt, f) in enumerate(rows):
        mx, my = np.meshgrid(np.linspace(-x, x, 700), np.linspace(y0, y1, 90)); env = smooth(y0, y0 + (y1 - y0) * .35, my) * (1 - smooth(y0 + (y1 - y0) * .6, y1, my))
        mz = z0 + env * hgt * (ridged(mx / f + i * 7.7, my / f, 5, seed + i) ** 1.2) * (.55 + .9 * fbm(mx / (f * 3.5) + i, my / (f * 3.5), 3, seed + 20 + i))
        t = smooth(0, hgt * .8, mz - z0)[..., None]; grid('%s%d' % (name, i), mx, my, mz, np.array(hexl(cols[0])) * (1 - t) + np.array(hexl(cols[1])) * t, mat_vcol('%s%d' % (name, i), rough=.95, fog=fog))
def stars(name, cam_loc, n, rng, dist=40000., az=(-1.2, 1.2), el=(-.02, 1.2), size=(9, 40), weight=None, cols=('#ffffff', '#cfe0ff', '#ffe9c4', '#ffd0d8'), emit=4.):
    """stars as tiny lit quads on a far shell, so they stay sharp at any resolution. weight(az, el) biases where they fall."""
    a = rng.uniform(az[0], az[1], n * 4); e = np.arcsin(rng.uniform(math.sin(el[0]), math.sin(el[1]), n * 4))
    if weight is not None: w = weight(a, e); keep = rng.random(n * 4) < w / w.max(); a, e = a[keep], e[keep]
    a, e = a[:n], e[:n]; m = len(a); d = np.stack([np.sin(a) * np.cos(e), np.cos(a) * np.cos(e), np.sin(e)], -1); P = np.asarray(cam_loc) + d * dist
    s = (size[0] + (size[1] - size[0]) * rng.random(m) ** 7)[:, None]; t1 = np.cross(d, [0, 0, 1.]); t1 /= np.linalg.norm(t1, axis=1, keepdims=True); t2 = np.cross(d, t1)
    V = np.stack([P + t1 * s, P + t2 * s, P - t1 * s, P - t2 * s], 1); c = pal(cols)[rng.integers(0, len(cols), m)] * (.35 + .65 * rng.random(m)[:, None] ** 2)
    return mesh_inst(name, V, [(0, 1, 2, 3)], np.repeat(c[:, None, :], 4, 1), None, mat_vcol(name, emit=emit), smooth=False)
def point_light(loc, energy, colour='#ffb060', radius=.15):
    ld = bpy.data.lights.new('pt', 'POINT'); ld.energy = energy; ld.color = hexl(colour); ld.shadow_soft_size = radius; ob = link(bpy.data.objects.new('pt', ld)); ob.location = loc; return ob
