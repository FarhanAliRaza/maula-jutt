"""Architecture and village furniture: plastered walls, arched doors, lathed domes and minarets, verandas, stairs, yard walls, a tubewell, haystacks, a cart, power lines.
Everything is added to a Kit in the building's own coordinates (front toward -y), placed with Kit.at, and written out with Kit.flush."""
import math
import numpy as np
from lib import *

BOXF = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
NP = 5                                                                       # a wall face is NP x NP cells, so plaster can vary across it
PATCHF = [(r * (NP + 1) + c, r * (NP + 1) + c + 1, (r + 1) * (NP + 1) + c + 1, (r + 1) * (NP + 1) + c) for r in range(NP) for c in range(NP)]
def _c(col): return np.array(hexl(col), dtype=np.float64) if isinstance(col, str) else np.asarray(col, dtype=np.float64)
def rotz(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.]])
ROTX90 = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.]])                       # turns a lathe's axis from up to forward, for wheels

class Kit:
    def __init__(self, name, mat, lamp=None, rng=None, shade=1.):
        self.name, self.mat, self.lamp, self.rng, self.shade = name, mat, lamp, rng or np.random.default_rng(1), shade
        self.o = np.zeros(3); self.a = 0.; self.s = 1.; self.G = {}; self.nl = 0
    def tone(self, col): return self.shade(_c(col)) if callable(self.shade) else _c(col) * self.shade                  # every unlit colour passes through here, so one kit can be built for noon or for night
    def at(self, x, y, z, a=0., s=1.): self.o = np.array([x, y, z], dtype=np.float64); self.a = a; self.s = s; return self
    def w(self, P): P = np.asarray(P, dtype=np.float64); return (P * self.s) @ rotz(self.a).T + self.o                 # local -> world
    def _add(self, kind, mat, V, C): self.G.setdefault((kind, id(mat), V.shape[0]), [mat, [], []]); g = self.G[(kind, id(mat), V.shape[0])]; g[1].append(V); g[2].append(C)
    def _m(self, lit, mat): return mat if mat is not None else (self.lamp if lit and self.lamp is not None else self.mat)
    def hexa(self, V8, col, lit=False, mat=None): self._add('h', self._m(lit, mat), self.w(V8), np.tile((_c(col) if lit or mat is not None else self.tone(col)), (8, 1)))
    def box(self, c, size, col, lit=False, turn=0., mat=None):
        """a plain block standing on its base centre"""
        k = np.array([[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]) * np.array([.5, .5, 1.]) * np.asarray(size); self.hexa(k @ rotz(turn).T + np.asarray(c), col, lit, mat)
    def wall(self, c, size, col, taper=0., foot=.2, grain=.1, turn=0.):
        """a plastered block: it leans in a little toward the top, is darker where damp at the foot, and its colour wanders"""
        w, d, h = size; u, v = np.meshgrid(np.linspace(0, 1, NP + 1), np.linspace(0, 1, NP + 1)); u = u.ravel(); v = v.ravel(); sc = 1 - taper * v; col = self.tone(col); R = rotz(turn); c = np.asarray(c, dtype=np.float64)
        faces = [np.stack([(u - .5) * w * sc, -d / 2 * sc, v * h], -1), np.stack([(.5 - u) * w * sc, d / 2 * sc, v * h], -1), np.stack([w / 2 * sc, (u - .5) * d * sc, v * h], -1), np.stack([-w / 2 * sc, (.5 - u) * d * sc, v * h], -1),
                 np.stack([(u - .5) * w * (1 - taper), (v - .5) * d * (1 - taper), np.full_like(u, h)], -1)]
        for i, F in enumerate(faces):
            P = self.w(F @ R.T + c); zz = F[:, 2] + c[2]; n = fbm(P[:, 0] * 1.1 + P[:, 2] * .9, P[:, 1] * 1.1 + P[:, 2] * 1.3, 3, 17) - .5
            k = (1 + grain * 2 * n) * (1 - foot * np.exp(-np.maximum(zz, 0) / .55) * (i < 4)) * (1.05 if i == 4 else 1.)
            self._add('w', self.mat, P, col[None, :] * k[:, None])
    def panel(self, pts, origin, face=0., off=.03, col='#000000', lit=False, mat=None):
        """a flat shape on a wall. pts are (across, up) from origin; face 0 looks toward -y, pi/2 toward +x."""
        pts = np.asarray(pts, dtype=np.float64); o = np.asarray(origin, dtype=np.float64); ax = np.array([math.cos(face), math.sin(face), 0]); nr = np.array([math.sin(face), -math.cos(face), 0])
        P = o[None, :] + pts[:, :1] * ax[None, :] + pts[:, 1:2] * np.array([0, 0, 1.])[None, :] + nr[None, :] * off
        self._add('p', self._m(lit, mat), self.w(P), np.tile((_c(col) if lit or mat is not None else self.tone(col)), (len(pts), 1)))
    def arch(self, origin, w, h, face=0., off=.03, col='#1c1a18', lit=False, kind='pointed', k=.42):
        """a door or window shape standing on origin: pointed arch, round disc or plain rectangle"""
        if kind == 'rect': pts = [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]
        elif kind == 'disc': pts = [(w / 2 * math.cos(t), h / 2 + h / 2 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 9)[:-1]]
        else:
            R = w / 2 * (1 + k); cx = w / 2 - R; tm = math.acos(k / (1 + k)); sp = h - R * math.sin(tm); th = np.linspace(0, tm, 8)
            right = [(cx + R * math.cos(t), sp + R * math.sin(t)) for t in th]; pts = [(-w / 2, 0), (w / 2, 0)] + right + [(-x, y) for x, y in right[-2::-1]]
        self.panel(pts, origin, face, off, col, lit)
    def lathe(self, c, profile, segs=20, smooth=True, M=None, lit=False, mat=None):
        """a shape turned about its axis: domes, minarets, haystacks, pots, wheels. profile is [(radius, height, colour)]."""
        r = np.array([p[0] for p in profile], dtype=np.float64); z = np.array([p[1] for p in profile], dtype=np.float64); cols = np.array([_c(p[2]) if lit else self.tone(p[2]) for p in profile])
        A, Rr = np.meshgrid(np.linspace(0, 2 * math.pi, segs + 1), r); _, Z = np.meshgrid(np.zeros(segs + 1), z); L = np.stack([Rr * np.cos(A), Rr * np.sin(A), Z], -1)
        if M is not None: L = L @ np.asarray(M).T
        P = self.w(L + np.asarray(c, dtype=np.float64)); self.nl += 1
        grid('%s_l%d' % (self.name, self.nl), P[..., 0], P[..., 1], P[..., 2], np.repeat(cols[:, None, :], segs + 1, 1), self._m(lit, mat), smooth=smooth)
    def rod(self, p0, p1, r, col, lit=False, mat=None, segs=6, r1=None):
        """a round bar between two points: posts, pipes, spokes, wires"""
        p0 = np.asarray(p0, dtype=np.float64); p1 = np.asarray(p1, dtype=np.float64); d = p1 - p0; d /= max(np.linalg.norm(d), 1e-9); e1 = np.cross(d, [0, 0, 1.] if abs(d[2]) < .95 else [1., 0, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(d, e1)
        t = np.linspace(0, 2 * math.pi, segs + 1); ring = np.cos(t)[:, None] * e1 + np.sin(t)[:, None] * e2; V = np.concatenate([p0 + ring * r, p1 + ring * (r if r1 is None else r1)])
        self._add('r', self._m(lit, mat), self.w(V), np.tile((_c(col) if lit or mat is not None else self.tone(col)), (len(V), 1)))
    def flush(self):
        for i, ((kind, _, k), (mat, Vs, Cs)) in enumerate(self.G.items()):
            V = np.stack(Vs); C = np.stack(Cs); nm = '%s_%s%d' % (self.name, kind, i)
            if kind == 'h': mesh_inst(nm, V, BOXF, C, None, mat, smooth=False)
            elif kind == 'w': mesh_inst(nm, V, PATCHF, C, None, mat, smooth=False)
            elif kind == 'p': mesh_inst(nm, V, [tuple(range(k))], C, None, mat, smooth=False)
            else: s = k // 2; mesh_inst(nm, V, [(j, j + 1, s + j + 1, s + j) for j in range(s - 1)], C, None, mat, smooth=True)
        self.G = {}

MUDS = ['#b98a5e', '#c99a6e', '#a87a52', '#d4a878', '#9c7048', '#c2946a']; DOORS = ['#2f6f8a', '#3a7a5a', '#7a5230', '#8a3a2a', '#3f5f9a', '#6a4a2a']; WOOD = '#4a2e1a'; LIME = '#e8e0cc'; STRAW = ('#a8842e', '#d8b85a')
def mix(a, b, t): return _c(a) * (1 - t) + _c(b) * t
def night_tone(tint=(.30, .42, .9), k=.8, keep=.35):
    """a Kit shade for moonlight: most of each colour's hue drains away and what is left is washed blue"""
    tint = np.asarray(tint)
    def f(c): lum = c @ np.array([.3, .55, .15]); return (c * keep + lum[..., None] * (1 - keep)) * tint * k
    return f

def dome(K, c, R, lo, hi, drum=.35, white=LIME, gold='#e8c050', segs=24, finial=True):
    """a bulbed dome on a short drum, with a finial: wide at the shoulder, drawn in to a point"""
    P = [(R * .9, 0, white), (R * .9, drum * R, white), (R * .97, drum * R, lo), (R * .97, drum * R + .08 * R, lo)]; z0 = drum * R + .08 * R; a0 = -.42
    for t in np.linspace(0, 1, 13):
        a = a0 + (math.pi / 2 - a0) * t; r = R * 1.07 * math.cos(a) * (1 - .1 * t ** 3); z = z0 + R * 1.07 * (math.sin(a) - math.sin(a0)) * (1 + .12 * t ** 2); P.append((max(r, .05 * R), z, mix(lo, hi, .15 + .85 * math.sin(max(a, 0)))))
    zt = P[-1][1]
    if finial: P += [(.05 * R, zt, gold), (.05 * R, zt + .16 * R, gold), (.13 * R, zt + .22 * R, gold), (.13 * R, zt + .3 * R, gold), (.04 * R, zt + .36 * R, gold), (.1 * R, zt + .44 * R, gold), (.02 * R, zt + .52 * R, gold), (0, zt + .78 * R, gold)]
    K.lathe(c, P, segs=segs); return c[2] + zt + (.78 * R if finial else 0)

def minaret(K, c, H, white=LIME, lo='#176a44', hi='#4fbf85', r=.62, segs=10, speakers=True):
    """a slim tower: plinth, banded shaft, balcony, lantern, small dome"""
    b = H * .62; P = [(r * 1.5, 0, white), (r * 1.5, H * .07, white), (r * 1.15, H * .07, white)]
    for f in (.22, .42):
        P += [(r * (1.15 - .25 * f), H * f, white), (r * (1.15 - .25 * f), H * f, lo), (r * (1.15 - .25 * f), H * f + .28 * r, lo), (r * (1.15 - .25 * f), H * f + .28 * r, white)]
    P += [(r * .98, b, white), (r * 1.75, b + .12 * r, white), (r * 1.75, b + .5 * r, lo), (r * 1.55, b + .5 * r, lo), (r * 1.55, b + 1.1 * r, white), (r * .8, b + 1.1 * r, white), (r * .74, H * .86, white), (r * 1.2, H * .87, white), (r * 1.2, H * .9, lo), (r * .95, H * .9, lo)]
    K.lathe(c, P, segs=segs); top = dome(K, (c[0], c[1], c[2] + H * .9), r * 1.0, lo, hi, drum=.1, white=white, segs=segs)
    if speakers:
        for sx in (-1, 1): K.box((c[0] + sx * r * 1.2, c[1] - r * 1.3, c[2] + b + 1.5 * r), (.36, .5, .36), '#8c8c92')
    return top

def ghar(K, rng, w=6., d=4.6, h=3.3, mud=None, lit=False, veranda=None, stairs=None, yard=None, detail=True, night=False):
    """a kacha house: battered mud walls, a parapet with corner knobs, a plinth, a painted plank door in a lime border, a window, a lamp niche, beam ends,
    a rain spout and its stain, sometimes a thatched veranda, outside stairs and a walled yard. Returns the door and the yard centre in world coordinates."""
    mud = _c(mud if mud is not None else MUDS[rng.integers(0, len(MUDS))]) * rng.uniform(.92, 1.06); veranda = rng.random() < .45 if veranda is None else veranda; stairs = rng.random() < .4 if stairs is None else stairs; yard = rng.random() < .6 if yard is None else yard
    K.wall((0, 0, 0), (w, d, h), mud, taper=.05); t = 1 - .05; K.wall((0, 0, h), (w * t + .26, d * t + .26, .42), mud * 1.1, foot=0)
    for sx in (-1, 1):
        for sy in (-1, 1): K.box((sx * (w * t / 2), sy * (d * t / 2), h + .42), (.34, .34, .2), mud * 1.16)
    fy = -d / 2; K.wall((0, fy - .55, 0), (w + .5, 1.3, .26), mud * .9, foot=0, grain=.06)
    dx = w * rng.uniform(-.2, .2); dz = .26; paint = DOORS[rng.integers(0, len(DOORS))]
    K.arch((dx, fy, dz), 1.55, 2.38, off=.02, col=LIME, kind='rect'); K.arch((dx, fy, dz), 1.24, 2.14, off=.04, col='#2a1a10', kind='rect')
    if lit: K.arch((dx, fy, dz), 1.0, 2.0, off=.06, col='#ff9a34', lit=True, kind='rect'); K.arch((dx + .68, fy, dz), .34, 2.0, off=.1, col=paint, kind='rect')
    else:
        for sx in (-1, 1): K.arch((dx + sx * .27, fy, dz), .5, 2.0, off=.06, col=_c(paint) * (1. if sx < 0 else .88), kind='rect')
    wx = dx + (1 if dx < 0 else -1) * w * .3; K.arch((wx, fy, 1.45), .98, 1.0, off=.02, col=LIME, kind='rect'); K.arch((wx, fy, 1.53), .78, .84, off=.04, col='#ffb050' if lit and rng.random() < .6 else '#22160e', lit=lit, kind='rect')
    for sx in (-1, 0, 1): K.arch((wx + sx * .24, fy, 1.53), .05, .84, off=.06, col='#2a1a10', kind='rect')
    nx = dx - (1 if dx < 0 else -1) * w * .26
    if abs(nx) < w / 2 - .5: K.arch((nx, fy, 1.6), .38, .52, off=.03, col='#3a2414'); K.box((nx, fy - .05, 1.62), (.09, .09, .1), '#ffb040' if night else '#8a4a2a', lit=night)
    for j in range(7): K.box((w * t * (-.42 + .14 * j), fy * t - .14, h - .34), (.13, .3, .13), '#3a2416')
    px = w * .4 * (1 if rng.random() < .5 else -1); K.box((px, fy * t - .26, h - .02), (.16, .5, .1), '#6a4a30'); K.arch((px, fy, h - 1.9), .2, 1.8, off=.015, col=mud * .72, kind='rect')
    if veranda:
        vy = fy - 2.0; vz = 2.25
        for sx in (-.42, 0, .42): K.rod((sx * w, vy, .26), (sx * w, vy, vz), .075, WOOD)
        K.rod((-.46 * w, vy, vz), (.46 * w, vy, vz), .07, WOOD)
        for sx in np.linspace(-.44, .44, 6): K.rod((sx * w, fy - .05, vz + .55), (sx * w, vy - .25, vz - .06), .045, WOOD)
        K.hexa(np.array([[-.5 * w - .2, vy - .4, vz - .08], [.5 * w + .2, vy - .4, vz - .08], [.5 * w + .2, fy, vz + .6], [-.5 * w - .2, fy, vz + .6], [-.5 * w - .2, vy - .4, vz + .08], [.5 * w + .2, vy - .4, vz + .08], [.5 * w + .2, fy, vz + .76], [-.5 * w - .2, fy, vz + .76]]), mix(STRAW[0], STRAW[1], rng.random()))
    if stairs:
        sd = 1 if px < 0 else -1; n = 8
        for i in range(n): K.wall((sd * (w / 2 + .46), fy + .5 + i * .46, 0), (.92, .46, (i + 1) * h / n), mud * .95, foot=.1, grain=.05)
    yc = None
    if yard:
        L = rng.uniform(5.2, 6.8); ext = rng.uniform(2.2, 4.2); side = 1 if rng.random() < .5 else -1; x0 = -w / 2 - (ext if side < 0 else 0); x1 = w / 2 + (ext if side > 0 else 0); hy = 1.5; th = .34; gy = fy - L; gx = (x0 + x1) / 2 + rng.uniform(-1.2, 1.2); gw = 1.5
        for x in (x0, x1): K.wall((x, fy - L / 2, 0), (th, L, hy), mud * .96, taper=.08)
        for a, b in ((x0, gx - gw / 2), (gx + gw / 2, x1)): K.wall(((a + b) / 2, gy, 0), (b - a, th, hy), mud * .96, taper=.08)
        for x in (gx - gw / 2 - .1, gx + gw / 2 + .1): K.wall((x, gy, 0), (.46, .46, 1.95), mud * 1.04, taper=.06); K.box((x, gy, 1.95), (.3, .3, .16), mud * 1.14)
        if detail:
            cx0 = (x0 + gx - gw / 2) / 2
            for i in range(5):
                for j in range(3): K.arch((cx0 - .7 + i * .34, gy - th / 2, .45 + j * .33), .27, .27, off=.03, col=mix('#4a3a26', '#6a563a', rng.random()), kind='disc')     # dung cakes drying on the wall
        yc = K.w(((x0 + x1) / 2 + (1.2 if side > 0 else -1.2), fy - L * .55, 0))
    return dict(door=K.w((dx, fy - .5, dz + 1.2)), yard=yc, front=K.w((0, fy - 2.6, 0)), roof=K.w((0, 0, h + .05)))

def masjid(K, rng, white='#f2eee0', lo='#176a44', hi='#4fbf85', trim='#1f8a5a', dark='#1c1a18', lit=False, court=True):
    """a village mosque: a hall with a tall middle portal and an arch either side, a tiled cornice, merlons, three bulbed domes, two banded minarets, a courtyard wall with its gate"""
    W_, D_, H_ = 15., 7., 5.6; fy = -D_ / 2; K.wall((0, 0, 0), (W_, D_, H_), white, foot=.08, grain=.05); K.wall((0, fy - .3, 0), (5.2, .6, 7.3), white, foot=.08, grain=.05); py = fy - .6; ac = '#ffb050' if lit else dark
    K.box((0, fy - .3, 7.3), (5.5, .8, .32), trim)
    for sx in (-1, 1): K.lathe((sx * 2.45, fy - .3, 7.3), [(.2, 0, white), (.2, .9, white), (.3, .9, trim), (.3, 1.0, trim), (.0, 1.5, trim)], segs=8)
    K.arch((0, py, .25), 3.5, 5.9, off=.02, col=trim); K.arch((0, py, .25), 2.9, 5.4, off=.05, col=ac, lit=lit)
    for sx in (-1, 1): K.arch((sx * 5.1, fy, .25), 2.9, 4.5, off=.02, col=trim); K.arch((sx * 5.1, fy, .25), 2.3, 4.0, off=.05, col=ac, lit=lit)
    K.box((0, 0, H_), (W_ + .3, D_ + .3, .34), trim)
    for x in np.linspace(-W_ / 2 + .3, W_ / 2 - .3, 24):
        if abs(x) > 2.8: K.box((x, fy - .02, H_ + .34), (.36, .2, .42), white)
    K.wall((0, fy - 1.2, 0), (4.4, 1.2, .25), white, foot=0, grain=.04)
    dome(K, (0, .2, H_ + .34), 2.85, lo, hi, white=white); dome(K, (-5.0, .2, H_ + .34), 1.95, lo, hi, white=white); dome(K, (5.0, .2, H_ + .34), 1.95, lo, hi, white=white)
    top = [minaret(K, (sx * 8.5, fy + .6, 0), 14.5, white, lo, hi) for sx in (-1, 1)]
    if court:
        cy = fy - 9.; hw = 1.2
        for a, b in ((-10., -1.5), (1.5, 10.)): K.wall(((a + b) / 2, cy, 0), (b - a, .4, 1.7), white, foot=.12, grain=.05)
        for x in (-10., 10.): K.wall((x, (cy + fy) / 2, 0), (.4, fy - cy, 1.7), white, foot=.12, grain=.05)
        for sx in (-1, 1): K.wall((sx * 1.75, cy, 0), (.7, .7, 3.4), white, foot=.1, grain=.05); K.lathe((sx * 1.75, cy, 3.4), [(.3, 0, trim), (.42, .15, trim), (.3, .5, trim), (0, .9, trim)], segs=8)
        K.box((0, cy, 3.0), (4.2, .5, .4), trim)
    return dict(top=max(top), door=K.w((0, py - .8, 2.2)))

def mazar(K, rng, white='#ece6d6', lo='#145a36', hi='#49b877', trim='#1b7a4a', lit=True, diyas=True):
    """a saint's shrine: a stepped plinth, a square chamber with an arched door and blind arches, merlons, corner turrets, an eight-sided drum and a green dome, flags on bamboo poles"""
    K.wall((0, 0, 0), (9.4, 9.4, .6), '#cfc6b0', foot=.1, grain=.06)
    for i in range(3): K.wall((0, -4.7 - .35 - i * .35, 0), (3.4, .35, .6 - (i + 1) * .15), '#cfc6b0', foot=0, grain=.05)
    z0 = .6; S_ = 6.; Hc = 4.5; K.wall((0, 0, z0), (S_, S_, Hc), white, taper=.03, foot=.1, grain=.05); f = S_ / 2
    K.arch((0, -f, z0), 2.4, 3.7, off=.02, col=trim); K.arch((0, -f, z0), 1.75, 3.2, off=.05, col='#ffa840' if lit else '#1c1a18', lit=lit)
    if lit: K.arch((0, -f, z0), .9, 1.5, off=.07, col='#ffd890', lit=True); K.arch((0, -f, z0 + .0), 1.75, .5, off=.08, col='#3a8a5a', kind='rect')          # the brighter heart of the room, and the cloth over the grave
    for face, sx, sy in ((math.pi / 2, f, 0), (-math.pi / 2, -f, 0)):
        K.arch((sx, sy, z0 + .5), 2.2, 3.0, face=face, off=.02, col=trim); K.arch((sx, sy, z0 + .5), 1.6, 2.6, face=face, off=.05, col=mix(white, '#8a8a80', .35)); K.arch((sx, sy, z0 + 1.2), .8, 1.3, face=face, off=.07, col='#2a2622')
    for sx in (-1.9, 1.9): K.arch((sx, -f, z0 + 1.5), .5, .8, off=.03, col='#3a2e22'); K.box((sx, -f - .06, z0 + 1.52), (.1, .1, .12), '#ffb040', lit=diyas)
    zc = z0 + Hc; K.box((0, 0, zc), (S_ * .97 + .36, S_ * .97 + .36, .32), trim)
    for t_ in np.linspace(-1, 1, 10)[1:-1]:
        for face in range(4):
            a = face * math.pi / 2; p = np.array([t_ * (f - .1), -(f - .08), zc + .32]) @ rotz(a).T; K.box(p, (.34, .2, .42), white, turn=a)
    tops = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            c = (sx * (f - .05), sy * (f - .05), z0); K.lathe(c, [(.4, 0, white), (.36, Hc * .5, white), (.36, Hc * .5, trim), (.36, Hc * .5 + .2, trim), (.34, Hc * .5 + .2, white), (.33, Hc + 1.2, white), (.5, Hc + 1.25, trim), (.5, Hc + 1.42, trim)], segs=8)
            tops.append(dome(K, (c[0], c[1], z0 + Hc + 1.42), .46, lo, hi, drum=.1, white=white, segs=10))
    K.lathe((0, 0, zc + .3), [(2.62, 0, white), (2.62, 1.0, white), (2.75, 1.0, trim), (2.75, 1.24, trim), (2.55, 1.24, white)], segs=8, smooth=False)
    top = dome(K, (0, 0, zc + 1.54), 2.62, lo, hi, drum=.12, white=white, segs=28)
    for px, py, ph, fc in ((-4.2, -4.3, 8.6, '#1f8a4a'), (4.3, -4.2, 7.4, '#c8242a'), (-3.6, 4.0, 9.4, '#101010')):
        K.rod((px, py, 0), (px + .1, py, ph), .05, '#8a7a4a'); K.panel([(0, 0), (1.5, -.42), (0, -.84)], (px + .1, py, ph - .08), 0., 0., fc); K.panel([(0, 0), (1.5, -.42), (0, -.84)], (px + .1, py + .01, ph - .08), 0., 0., fc)
    if diyas:
        for x in np.linspace(-4.5, 4.5, 22): K.box((x, -4.62, .6), (.1, .1, .11), '#ffb040', lit=True)
        for x in np.linspace(-2.8, 2.8, 14): K.box((x, -f - .1, zc + .32), (.1, .1, .11), '#ffb040', lit=True)
    return dict(door=K.w((0, -f - .6, z0 + 1.6)), top=K.w((0, 0, top)), front=K.w((0, -7.0, 0)))

def tubewell(K, rng, water, foam, pole=True):
    """a brick pump room with a slab roof and a steel door, its delivery pipe, a cement tank brim-full, and the power pole that feeds it. Returns the tank outlet and the pole top."""
    brick = '#a0583c'; K.wall((0, 0, 0), (3.1, 3.1, 2.7), brick, foot=.25, grain=.2); K.wall((0, 0, 0), (3.2, 3.2, .45), LIME, foot=.3, grain=.08); K.box((0, 0, 2.7), (3.6, 3.6, .16), '#b4ac9c'); K.box((0, 0, 2.44), (3.14, 3.14, .26), LIME)
    for z in np.arange(.62, 2.4, .2): K.box((0, 0, z), (3.13, 3.13, .025), '#6a3626')                  # mortar courses
    K.box((0, 0, 2.86), (.9, .9, .5), '#3a3a40'); K.arch((1.0, -1.55, .9), .34, .5, off=.05, col='#5a6066', kind='rect')                  # the roof tank, the meter box
    K.arch((-.3, -1.55, 0), 1.06, 2.05, off=.02, col='#2a2622', kind='rect'); K.arch((-.3, -1.55, 0), .9, 1.95, off=.04, col='#4a6a7a', kind='rect'); K.arch((.95, -1.55, 1.7), .5, .4, off=.03, col='#1c1814', kind='rect')
    py = -.5; K.rod((1.5, py, 1.05), (2.95, py, 1.05), .11, '#3a3a40', segs=8); K.rod((2.95, py, 1.05), (3.05, py, .9), .11, '#3a3a40', segs=8)
    cx = 4.1; cem = '#aaa294'
    for c, sz in (((cx, py - 1.0, 0), (2.7, .18, .82)), ((cx, py + 1.0, 0), (2.7, .18, .82)), ((cx - 1.26, py, 0), (.18, 2.0, .82)), ((cx + 1.26, py, 0), (.18, 2.0, .82))): K.wall(c, sz, cem, foot=.3, grain=.08)
    K.box((cx, py, .7), (2.36, 1.84, .04), '#bfe4f0', mat=water)
    for i in range(5): t = i / 4; K.rod((3.02 + .22 * t, py, .98 - .2 * t * t), (3.02 + .22 * (t + .25), py, .98 - .2 * (t + .25) ** 2), .1 + .03 * t, '#eaf6ff', mat=foam)
    K.wall((cx + 1.9, py, 0), (1.2, .7, .3), cem, foot=.2, grain=.08)
    out = K.w((cx + 2.6, py, 0)); top = None
    if pole: top = bijli(K, (-2.4, 1.2, 0), transformer=True)
    return dict(out=out, pole=top)

def bijli(K, c, h=7.2, transformer=False):
    """a concrete power pole with a cross-arm; returns the three wire points in world coordinates"""
    c = np.asarray(c, dtype=np.float64); K.rod(c, c + [0, 0, h], .13, '#8e8a80', segs=8, r1=.09); K.box(c + [0, 0, h - .5], (1.7, .1, .1), '#6a665e')
    for sx in (-.75, 0, .75): K.box(c + [sx, 0, h - .4], (.07, .07, .16), '#d8d4c8')
    if transformer: K.box(c + [.0, -.35, h * .55], (.7, .55, .9), '#7a7f86'); K.box(c + [0, -.35, h * .55 + .9], (.5, .4, .12), '#5a5e64')
    return [K.w(c + [sx, 0, h - .22]) for sx in (-.75, 0, .75)]

def wires(K, A, B, sag=.5, n=7):
    """three sagging wires between two poles' wire points (world coordinates)"""
    o, a, s = K.o, K.a, K.s; K.at(0, 0, 0)
    for p, q in zip(A, B):
        t = np.linspace(0, 1, n + 1); P = p[None, :] + (q - p)[None, :] * t[:, None]; P[:, 2] -= sag * 4 * t * (1 - t)
        for i in range(n): K.rod(P[i], P[i + 1], .018, '#1c1c20', segs=3)
    K.o, K.a, K.s = o, a, s

def kupp(K, rng, R=1.9):
    """a straw stack: belled, banded where each layer of thatch overlaps the last, roped, with a twisted top"""
    H = R * 2.3; P = []
    for i, t in enumerate(np.linspace(0, 1, 17)):
        r = R * (.84 + .18 * math.sin(t * 1.9)) * (1 - t ** 2.6) + .1 * R * (1 - t); c = mix(STRAW[0], STRAW[1], .25 + .6 * t + (.18 if i % 2 else -.1)); P.append((r, H * t, c))
        if i in (5, 10): P += [(r * 1.03, H * t, '#6a5020'), (r * 1.03, H * t + .05, '#6a5020')]
    P += [(.1 * R, H, STRAW[0]), (.16 * R, H + .12 * R, STRAW[1]), (0, H + .3 * R, STRAW[0])]; K.lathe((0, 0, 0), P, segs=18)

def manji(K, khes=True):
    """a charpai: turned legs, a wooden frame, a woven bed, sometimes a folded striped khes"""
    L, W_, H_ = 1.95, .98, .5
    for sx in (-1, 1):
        for sy in (-1, 1): K.rod((sx * L / 2, sy * W_ / 2, 0), (sx * L / 2, sy * W_ / 2, H_ + .1), .05, WOOD, r1=.04)
        K.rod((sx * L / 2, -W_ / 2, H_), (sx * L / 2, W_ / 2, H_), .035, WOOD)
    for sy in (-1, 1): K.rod((-L / 2, sy * W_ / 2, H_), (L / 2, sy * W_ / 2, H_), .035, WOOD)
    for i in range(6): K.box((-L / 2 + .16 + i * (L - .32) / 5, 0, H_ - .02), ((L - .3) / 6.4, W_ - .08, .03), '#dcc89c' if i % 2 else '#c8b284')
    if khes: K.box((L / 2 - .32, 0, H_ + .02), (.42, .8, .12), '#a8322a'); K.box((L / 2 - .32, 0, H_ + .14), (.42, .8, .03), '#e8d8b0')

def huqqa(K):
    K.lathe((0, 0, 0), [(.0, 0, '#8a5a2a'), (.13, .02, '#8a5a2a'), (.16, .14, '#b07a3a'), (.1, .26, '#b07a3a'), (.03, .32, '#3a2a1a'), (.03, .72, '#3a2a1a'), (.07, .74, '#8a4a2a'), (.09, .84, '#8a4a2a'), (.0, .86, '#3a2a1a')], segs=10); K.rod((.02, 0, .34), (.5, .12, .5), .012, '#3a2a1a', segs=4)

def nalka(K):
    """a hand pump on its slab"""
    K.box((0, 0, 0), (1.1, 1.1, .1), '#aaa294'); K.lathe((0, 0, .1), [(.07, 0, '#3a5a4a'), (.06, .75, '#3a5a4a'), (.1, .78, '#3a5a4a'), (.1, 1.0, '#3a5a4a'), (.03, 1.05, '#3a5a4a')], segs=8); K.rod((0, 0, 1.0), (-.55, 0, 1.22), .022, '#2a3a32', segs=4); K.rod((.08, 0, .82), (.34, 0, .78), .035, '#3a5a4a', segs=5)

def gadda(K, rng, load=True):
    """a bullock cart: two tall spoked wheels, a plank bed with stake sides, a yoke pole resting on the ground"""
    wr = .72
    for sy in (-1, 1):
        c = (0, sy * .82, wr); K.lathe(c, [(wr - .09, -.05, '#3a2616'), (wr, -.05, '#3a2616'), (wr, .05, '#2a1a10'), (wr - .09, .05, '#3a2616'), (wr - .09, -.05, '#3a2616')], segs=20, M=ROTX90); K.lathe(c, [(.0, -.09, WOOD), (.11, -.09, WOOD), (.11, .09, WOOD), (.0, .09, WOOD)], segs=8, M=ROTX90)
        for a in np.linspace(0, math.pi, 5)[:-1]: K.rod((wr * .92 * math.cos(a), sy * .82, wr + wr * .92 * math.sin(a)), (-wr * .92 * math.cos(a), sy * .82, wr - wr * .92 * math.sin(a)), .028, '#5a3a22', segs=4)
    K.rod((0, -.9, wr), (0, .9, wr), .05, WOOD); K.box((0, 0, wr + .06), (2.5, 1.36, .09), '#6a4a2a')
    for sx in np.linspace(-1.15, 1.15, 5):
        for sy in (-1, 1): K.rod((sx, sy * .64, wr + .1), (sx, sy * .7, wr + .75), .028, '#5a3a22', segs=4)
    for sy in (-1, 1): K.rod((-1.2, sy * .7, wr + .72), (1.2, sy * .7, wr + .72), .028, '#5a3a22', segs=4)
    K.rod((1.2, 0, wr + .05), (3.5, 0, .12), .05, WOOD); K.rod((3.3, -.75, .16), (3.3, .75, .16), .045, WOOD)
    if load: K.hexa(np.array([[-1.15, -.6, wr + .15], [1.15, -.6, wr + .15], [1.15, .6, wr + .15], [-1.15, .6, wr + .15], [-.95, -.5, wr + 1.1], [.95, -.5, wr + 1.1], [.95, .5, wr + 1.1], [-.95, .5, wr + 1.1]]), mix('#3f7a34', '#8aa040', rng.random()))

def khurli(K): K.wall((0, 0, 0), (2.2, .7, .55), '#a87a52', taper=.08, grain=.08); K.box((0, 0, .5), (1.9, .44, .06), '#5a7a34')

def bagla(K, n, rng, spread=2.5):
    """cattle egrets: small white birds that follow the buffalo"""
    for i in range(n):
        x, y = rng.normal(0, spread, 2); a = rng.uniform(0, 6.28); c, s = math.cos(a), math.sin(a)
        K.rod((x, y, .22), (x + c * .2, y + s * .2, .3), .055, '#fbfbf4', segs=5, r1=.03); K.rod((x + c * .16, y + s * .16, .3), (x + c * .26, y + s * .26, .5), .018, '#fbfbf4', segs=4); K.rod((x + c * .26, y + s * .26, .5), (x + c * .36, y + s * .36, .48), .012, '#e8a020', segs=3)
        for o in (-.03, .03): K.rod((x - s * o, y + c * o, 0), (x - s * o, y + c * o, .22), .008, '#2a2a2a', segs=3)

def scatter(rng, n, cx, cy, sx, sy, gap, avoid=()):
    """n points round a centre, none closer than gap to another, none inside the avoid circles (x, y, r)"""
    P = []
    for _ in range(n * 60):
        p = np.array([cx + rng.normal(0, sx), cy + rng.normal(0, sy)])
        if all(np.hypot(*(p - q)) > gap for q in P) and all(np.hypot(p[0] - ax, p[1] - ay) > ar for ax, ay, ar in avoid): P.append(p)
        if len(P) == n: break
    return np.array(P)

def pind(K, P, z, rng, lit=0., night=False, look=(0., -13.), detail=True, size=(5., 7.2)):
    """kacha houses at the points P (from scatter), each turned roughly toward the camera, with stacks, carts, pumps and charpais among them. Returns each house's anchors."""
    P = np.asarray(P); P = P[np.argsort(-P[:, 1])]; out = []; zf = z if callable(z) else (lambda x, y: z)
    for i, (x, y) in enumerate(P):
        a = math.atan2(look[0] - x, y - look[1]) * .6 + rng.normal(0, .22); K.at(x, y, float(zf(x, y)), a)
        r = ghar(K, rng, w=rng.uniform(*size), d=rng.uniform(3.8, 5.2), h=rng.uniform(2.9, 3.8), lit=rng.random() < lit, night=night, detail=detail); out.append(r)
        if detail:
            q = r['yard'] if r['yard'] is not None else r['front']; k = rng.integers(0, 6); K.at(q[0], q[1], q[2], a + rng.uniform(-.6, .6))
            if k == 0: manji(K)
            elif k == 1: nalka(K)
            elif k == 2: khurli(K)
            elif k == 3: gadda(K, rng, load=rng.random() < .5)
            elif k == 4: K.at(q[0], q[1], q[2], 0., rng.uniform(.75, 1.05)); kupp(K, rng)
    return out

def daraava(K, rng):
    """a scarecrow: crossed sticks, an old kurta, an upturned pot for a head"""
    K.rod((0, 0, 0), (0, 0, 1.9), .03, WOOD, segs=4); K.rod((-.75, 0, 1.45), (.75, 0, 1.45), .025, WOOD, segs=4); c = DOORS[rng.integers(0, len(DOORS))]
    K.hexa(np.array([[-.3, -.05, .8], [.3, -.05, .8], [.3, .05, .8], [-.3, .05, .8], [-.24, -.07, 1.5], [.24, -.07, 1.5], [.24, .07, 1.5], [-.24, .07, 1.5]]), c)
    for sx in (-1, 1): K.hexa(np.array([[sx * .24, -.05, 1.36], [sx * .7, -.05, 1.3], [sx * .7, .05, 1.3], [sx * .24, .05, 1.36], [sx * .24, -.05, 1.52], [sx * .7, -.05, 1.5], [sx * .7, .05, 1.5], [sx * .24, .05, 1.52]]), _c(c) * .9)
    K.lathe((0, 0, 1.86), [(.0, .3, '#8a4a2a'), (.12, .28, '#8a4a2a'), (.17, .16, '#a8603a'), (.15, .04, '#a8603a'), (.09, 0, '#6a3a22')], segs=10)

def pul(K, span=14.4, width=3.6, brick='#8a4630', dark='#24160f', cope='#c8a888'):
    """a brick canal bridge: three arches down to the water, a deck, parapet walls with a coping, a pier at each corner. Stands with its deck 1.3 above the local ground."""
    w = span + 3.; K.wall((0, 0, -2.4), (w, width, 3.7), brick, foot=0, grain=.16)
    for sx in (-1, 0, 1): K.arch((sx * span * .3, -width / 2, -2.4), span * .23, 3.1, off=.03, col=dark, k=.06)
    K.box((0, 0, 1.3), (w + .3, width + .3, .2), cope)
    for sy in (-1, 1):
        K.wall((0, sy * (width / 2 - .15), 1.5), (w, .3, .8), brick, foot=0, grain=.16); K.box((0, sy * (width / 2 - .15), 2.3), (w, .42, .1), cope)
        for sx in (-1, 1): K.wall((sx * w / 2, sy * (width / 2 - .15), 1.3), (.62, .62, 1.3), brick, foot=0, grain=.12); K.box((sx * w / 2, sy * (width / 2 - .15), 2.6), (.76, .76, .14), cope)

def burji(K):
    """a canal distance stone: a squat whitewashed pillar with a red cap"""
    K.wall((0, 0, 0), (.5, .5, .85), LIME, taper=.15, foot=.25); K.box((0, 0, .85), (.46, .46, .14), '#a8402c')

def laltain(K, c, s=1.):
    """a hurricane lantern: tank, glowing chimney, cap and wire handle. Hangs from c (its top)."""
    d = '#2a2a30'; c = np.asarray(c, dtype=np.float64) - [0, 0, .46 * s]
    K.lathe(c, [(0, 0, d), (.1 * s, 0, d), (.1 * s, .06 * s, d), (.05 * s, .09 * s, d)], segs=8); K.lathe(c + [0, 0, .09 * s], [(.055 * s, 0, '#ffb040'), (.095 * s, .09 * s, '#ffc860'), (.055 * s, .21 * s, '#ffb040')], segs=8, lit=True)
    K.lathe(c + [0, 0, .3 * s], [(.07 * s, 0, d), (.05 * s, .05 * s, d), (.02 * s, .1 * s, d), (0, .1 * s, d)], segs=8)
    for sx in (-1, 1): K.rod(c + [sx * .1 * s, 0, .04 * s], c + [sx * .11 * s, 0, .3 * s], .008 * s, d, segs=3); K.rod(c + [sx * .11 * s, 0, .3 * s], c + [0, 0, .46 * s], .008 * s, d, segs=3)

def jhuggi(K, rng, lit=True):
    """a boatman's shelter: a ridge pole on two posts, reed thatch down to the sand on both sides, open toward -y"""
    L, Wd, H = 3.4, 2.9, 2.0
    for sy in (-L / 2, L / 2): K.rod((0, sy, 0), (0, sy, H + .18), .05, WOOD)
    K.rod((0, -L / 2 - .3, H), (0, L / 2 + .3, H), .045, WOOD)
    for sx in (-1, 1):
        n = np.array([sx * H, 0, Wd / 2]); n = n / np.linalg.norm(n) * .1; q = np.array([[sx * Wd / 2, -L / 2 - .12, 0], [sx * Wd / 2, L / 2, 0], [0, L / 2, H + .04], [0, -L / 2 - .12, H + .04]]); K.hexa(np.concatenate([q, q + n]), mix(STRAW[0], STRAW[1], rng.uniform(.2, .6)))
        for t in (.25, .55, .85): p = np.array([sx * Wd / 2 * (1 - t), 0, H * t]) + n * 1.3; K.rod(p + [0, -L / 2 - .15, 0], p + [0, L / 2 + .05, 0], .028, '#6a5020', segs=4)
    K.panel([(-Wd / 2, 0), (Wd / 2, 0), (0, H)], (0, L / 2, 0), 0., .04, mix(STRAW[0], '#2a1c10', .55)); K.box((0, .4, 0), (1.5, 2.0, .07), '#8a6a3a')
    if lit: laltain(K, (.35, .2, H - .08), 1.2)

def jaal(K, w=3.2, h=1.75):
    """a fishing net hung to dry between two stakes"""
    for sx in (-1, 1): K.rod((sx * w / 2, 0, 0), (sx * w / 2 * 1.04, 0, h + .1), .035, WOOD)
    f = lambda x, z: np.array([x, .12 * (1 - z / h) * math.sin(x * 2.1), z - .3 * (1 - (2 * x / w) ** 2) * (z / h) ** .5])
    for x in np.linspace(-w / 2, w / 2, 13)[1:-1]:
        for z0, z1 in ((.3, .9), (.9, h)): K.rod(f(x, z0), f(x, z1), .012, '#5a5a4a', segs=3)
    for z in np.linspace(.35, h, 6):
        xs = np.linspace(-w / 2, w / 2, 9)
        for x0, x1 in zip(xs[:-1], xs[1:]): K.rod(f(x0, z), f(x1, z), .012 if z < h - .01 else .018, '#5a5a4a', segs=3)
    for x in np.linspace(-w / 2 + .3, w / 2 - .3, 5): K.lathe(f(x, .28), [(0, 0, '#8a4a2a'), (.05, .03, '#8a4a2a'), (.05, .07, '#8a4a2a'), (0, .1, '#8a4a2a')], segs=6)          # clay sinkers along the foot rope

def dhuni(K, rng, glow=1.):
    """a small fire: crossed logs, a ring of ash, flame"""
    K.lathe((0, 0, 0), [(.55, .0, '#6a6460'), (.5, .03, '#8a847c'), (.2, .04, '#3a3430'), (0, .04, '#2a2420')], segs=12)
    for a in np.linspace(0, math.pi, 4)[:-1] + rng.uniform(0, .5): K.rod((math.cos(a) * .42, math.sin(a) * .42, .05), (-math.cos(a) * .3, -math.sin(a) * .3, .2), .05, '#2a1c14', segs=5)
    K.lathe((0, 0, .1), [(r, z, _c(c) * glow) for r, z, c in [(.0, 0, '#ff5a10'), (.15, .03, '#ff6a18'), (.17, .14, '#ff8a20'), (.1, .3, '#ffb030'), (.05, .44, '#ffd060'), (0, .6, '#ffe890')]], segs=8, lit=True)
