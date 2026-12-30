"""Things that make a place read as Punjab: kacha houses, haystacks, a tubewell, a brick kiln, buffalo, a charpai, clay pots, kana reeds, a shrine with its lamps."""
from common import *

MUD = ('#b98a5e', '#c99a6e', '#a87a52', '#d4a878', '#9c7048')
def _rot(ox, oy, a): return ox * np.cos(a) - oy * np.sin(a), ox * np.sin(a) + oy * np.cos(a)
def _tile(h, n): return np.tile(pal([h]), (n, 1))

class Land:
    """flat farmland with gentle bumps, plus whatever shape(x, y) adds: a canal cut, a river bank"""
    def __init__(self, shape=None, bump=.22, seed=5): self.shape, self.bump, self.seed = shape, bump, seed
    def z(self, x, y):
        x = np.asarray(x, dtype=np.float64); y = np.asarray(y, dtype=np.float64); b = self.bump * (fbm(x / 21, y / 21, 4, self.seed) - .5)
        return b + self.shape(x, y) if self.shape else b
    def n(self, x, y, e=.3):
        dx = (self.z(x + e, y) - self.z(x - e, y)) / (2 * e); dy = (self.z(x, y + e) - self.z(x, y - e)) / (2 * e); n = np.stack([-dx, -dy, np.ones_like(dx)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)

def tube(name, base, r0, r1, h, c0, c1, mat, segs=16, rings=5):
    """a round tapered column: chimney, minaret, well head"""
    A, T = np.meshgrid(np.linspace(0, 2 * np.pi, segs + 1), np.linspace(0, 1, rings)); r = r0 + (r1 - r0) * T; c0 = np.array(hexl(c0)); c1 = np.array(hexl(c1))
    return grid(name, base[0] + r * np.cos(A), base[1] + r * np.sin(A), base[2] + h * T, c0 * (1 - T[..., None]) + c1 * T[..., None], mat)

def houses(name, spots, rng, mat, lamp=None, lit=.0, cols=MUD, yard=.6):
    """spots: rows of (x, y, z, width, depth, height, turn). Flat mud roofs with a parapet, beam ends under it, a doorway toward the camera and a yard wall."""
    S = np.asarray(spots, dtype=np.float64); n = len(S); x, y, z, w, d, h, a = S.T; c = pal(cols)[rng.integers(0, len(cols), n)] * rng.uniform(.9, 1.08, (n, 1))
    boxes(name, np.stack([x, y, z], -1), np.stack([w, d, h], -1), c, mat, rot=a)
    boxes(name + 'p', np.stack([x, y, z + h], -1), np.stack([w + .3, d + .3, np.full(n, .38)], -1), c * 1.14, mat, rot=a)
    boxes(name + 'f', np.stack([x, y, z], -1), np.stack([w + .25, d + .25, np.full(n, .45)], -1), c * .78, mat, rot=a)          # the damp, darker foot of the wall
    ox, oy = _rot(w * rng.uniform(-.25, .25, n), -d / 2 - .04, a); on = rng.random(n) < lit if lamp else np.zeros(n, bool); D = np.stack([x + ox, y + oy, z], -1); ds = np.tile([1.05, .16, 1.95], (n, 1))
    if (~on).any(): boxes(name + 'd', D[~on], ds[~on], _tile('#24160e', (~on).sum()), mat, rot=a[~on])
    if on.any(): boxes(name + 'l', D[on], ds[on], _tile('#ff9a30', on.sum()), lamp, rot=a[on])
    k = 5; j = np.tile(np.arange(k), n); i = np.repeat(np.arange(n), k); bx, by = _rot(w[i] * (-.4 + .2 * j), -d[i] / 2 - .1, a[i])
    boxes(name + 'b', np.stack([x[i] + bx, y[i] + by, z[i] + h[i] - .3], -1), np.tile([.14, .34, .14], (n * k, 1)), _tile('#3a2416', n * k), mat, rot=a[i])
    m = rng.random(n) < yard
    if m.any():
        yx, yy = _rot(w[m] * .95, -d[m] * .95, a[m]); boxes(name + 'y', np.stack([x[m] + yx, y[m] + yy, z[m]], -1), np.stack([w[m] * 1.5, np.full(m.sum(), .32), np.full(m.sum(), 1.45)], -1), c[m] * .96, mat, rot=a[m])
    return D

def pind(name, cx, cy, z, n, spread, rng, mat, lamp=None, lit=0., size=(4.2, 6.6), turn=.25):
    """a cluster of kacha houses; returns their rows for placing other things among them"""
    x = cx + rng.normal(0, spread, n); y = cy + rng.normal(0, spread * .55, n); o = np.argsort(-y); x, y = x[o], y[o]
    S = np.stack([x, y, np.full(n, z), rng.uniform(size[0], size[1], n), rng.uniform(3.6, 5.2, n), rng.uniform(2.9, 3.9, n), rng.normal(0, turn, n)], -1); houses(name, S, rng, mat, lamp, lit); return S

def haystacks(name, pts, rng, mat, size=(1.5, 2.3)):
    """toori da kupp: domed stacks of straw"""
    P = np.asarray(pts, dtype=np.float64); n = len(P); r = rng.uniform(size[0], size[1], n)
    blobs(name, P + np.stack([np.zeros(n), np.zeros(n), r * .85], -1), r, _tile('#7a5a24', n), _tile('#d8b45c', n), rng, mat, squash=(1, 1, 1.3), sub=3, wobble=.16)
    blobs(name + 'c', P + np.stack([np.zeros(n), np.zeros(n), r * 2.05], -1), r * .34, _tile('#a88440', n), _tile('#e0c070', n), rng, mat, squash=(1, 1, 1.1), sub=2)

def charpai(name, x, y, z, a, mat):
    L, Wd, Hh = 1.95, .95, .46; C = []; Sz = []; Col = []
    for lx, ly in [(-L / 2 + .05, -Wd / 2 + .05), (L / 2 - .05, -Wd / 2 + .05), (L / 2 - .05, Wd / 2 - .05), (-L / 2 + .05, Wd / 2 - .05)]:
        ox, oy = _rot(lx, ly, a); C.append((x + ox, y + oy, z)); Sz.append((.08, .08, Hh + .1)); Col.append('#4a2e1a')
    C.append((x, y, z + Hh - .04)); Sz.append((L, Wd, .07)); Col.append('#dcc89c'); boxes(name, np.array(C), np.array(Sz), pal(Col), mat, rot=np.full(5, a))

def pots(name, pts, rng, mat, r=.21):
    """gharra: round clay water pots"""
    P = np.asarray(pts, dtype=np.float64); n = len(P); rr = r * rng.uniform(.8, 1.2, n)
    blobs(name, P + np.stack([np.zeros(n), np.zeros(n), rr * .88], -1), rr, _tile('#6a3018', n), _tile('#d8824a', n), rng, mat, squash=(1, 1, .92), sub=2)
    blobs(name + 'n', P + np.stack([np.zeros(n), np.zeros(n), rr * 1.78], -1), rr * .46, _tile('#8a4424', n), _tile('#e09058', n), rng, mat, squash=(1, 1, .55), sub=2)

def kiln(name, x, y, z, h, mat, rng, smoke=None, wind=(1., .15), brick=('#6a3024', '#b05a3c')):
    """bhatta: a brick kiln chimney on its mound, trailing smoke. smoke = (material, low colour, high colour)"""
    tube(name, (x, y, z), h * .085, h * .04, h, brick[0], brick[1], mat); boxes(name + 'b', np.array([[x, y, z]]), np.array([[h * 1.5, h * .9, h * .09]]), pal([brick[0]]), mat)
    if smoke:
        k = 18; t = np.linspace(0, 1, k); C = np.stack([x + wind[0] * h * 3.2 * t ** 1.2, y + wind[1] * h * 3.2 * t ** 1.2, z + h + h * .55 * t ** .6], -1) + rng.normal(0, h * .03, (k, 3))
        blobs(name + 's', C, h * (.05 + .25 * t), _tile(smoke[1], k), _tile(smoke[2], k), rng, smoke[0], sub=2, wobble=.18)

def tubewell(name, x, y, z, a, mat, water, foam, rng):
    """a brick pump room, its pipe, and a cement tank brim-full. Returns the tank's outlet, where the khaal begins."""
    def at(ox, oy): rx, ry = _rot(ox, oy, a); return x + rx, y + ry
    P = [(0, 0, 0, 2.8, 2.8, 2.5, '#9a4a34'), (0, 0, 2.5, 3.15, 3.15, .16, '#b8a898'), (0, -1.42, 0, .8, .1, 1.8, '#20140e'), (2.0, -.3, .95, 1.5, .2, .2, '#34343c'), (3.7, -.3, 0, 2.6, 2.0, .75, '#a8a090')]
    C = []; Sz = []; Col = []
    for ox, oy, oz, sx, sy, sz, col in P: px, py = at(ox, oy); C.append((px, py, z + oz)); Sz.append((sx, sy, sz)); Col.append(col)
    boxes(name, np.array(C), np.array(Sz), pal(Col), mat, rot=np.full(len(P), a))
    wx, wy = at(3.7, -.3); boxes(name + 'w', np.array([[wx, wy, z + .73]]), np.array([[2.3, 1.7, .04]]), pal(['#bfe4f0']), water, rot=np.array([a]))
    t = np.linspace(0, 1, 7); jx, jy = at(2.75 + .5 * t, np.full(7, -.3)); blobs(name + 'j', np.stack([jx, jy, z + 1.05 - .32 * t ** 2], -1), .12 + .08 * t, _tile('#cfe8f8', 7), _tile('#ffffff', 7), rng, foam, sub=2)
    return at(5.0, -.3)

def buffalo(name, spots, rng, mat, wading=False):
    """spots: rows of (x, y, z, heading). Dark, rounded, slow. When wading only the back and the head stand clear of the water."""
    S = np.asarray(spots, dtype=np.float64); n = len(S); x, y, z, a = S.T; hx, hy = np.cos(a), np.sin(a); zb = z + (.12 if wading else 1.02); C = []; Rr = []
    for off, r, dz in [(-.6, .5, 0), (0, .55, -.02), (.6, .5, .02), (1.02, .3, -.02 if wading else -.06), (1.3, .23, .0 if wading else -.2)]: C.append(np.stack([x + hx * off, y + hy * off, zb + dz], -1)); Rr.append(np.full(n, r))
    for side in (-1, 1): C.append(np.stack([x + hx * 1.2 - hy * .2 * side, y + hy * 1.2 + hx * .2 * side, zb + (.2 if wading else .0)], -1)); Rr.append(np.full(n, .085))
    C = np.concatenate(C); Rr = np.concatenate(Rr); blobs(name, C, Rr, _tile('#100e14', len(C)), _tile('#3e3a46', len(C)), rng, mat, squash=(1, 1, .86), sub=2)
    if not wading:
        L = np.concatenate([np.stack([x + hx * o - hy * .22 * s, y + hy * o + hx * .22 * s, z], -1) for o in (-.6, .6) for s in (-1, 1)]); boxes(name + 'l', L, np.tile([.15, .15, .8], (len(L), 1)), _tile('#141218', len(L)), mat)

def boat(name, x, y, z, a, mat, L=6.4, Wd=1.8, col=('#241810', '#7a5636')):
    """beri: a broad wooden river boat with lifted ends"""
    U, V = np.meshgrid(np.linspace(-1, 1, 34), np.linspace(-1, 1, 11)); half = Wd / 2 * (1 - np.abs(U) ** 2.6) ** .55; lx = U * L / 2; ly = V * half; lz = .6 * V ** 2 + .75 * np.abs(U) ** 3.2
    rx, ry = _rot(lx, ly, a); t = np.clip(lz / 1.1, 0, 1)[..., None]; grid(name, x + rx, y + ry, z + lz, np.array(hexl(col[0])) * (1 - t) + np.array(hexl(col[1])) * t, mat)
    sx, sy = _rot(np.array([-.9, .9]), np.zeros(2), a); boxes(name + 't', np.stack([x + sx, y + sy, np.full(2, z + .42)], -1), np.tile([.22, Wd * .92, .06], (2, 1)), _tile(col[1], 2), mat, rot=np.full(2, a))

def kana(name, land, cx, cy, rng, mat, per=44, height=(1.7, 2.9), spread=.42, wind=(.8, .2), green=('#4a6a2a', '#63842f', '#7f9440'), straw=('#b8a060', '#d8c484'), plume=('#efe4cc', '#fff8ea', '#e0d0b4')):
    """sarkanda: tall reed clumps of the river belt, each with pale feathery heads"""
    n = len(cx); px = (cx[:, None] + rng.normal(0, spread, (n, per))).ravel(); py = (cy[:, None] + rng.normal(0, spread, (n, per))).ravel(); m = len(px); up = np.tile([0, 0, 1.], (m, 1))
    grass(name, np.stack([px, py, land.z(px, py)], -1), up, rng.uniform(height[0], height[1], m) * rng.uniform(.55, 1, m), np.full(m, .03), rng, pal(green), pal(straw), lean=.5, wind=wind, mat=mat)
    k = per // 3; qx = (cx[:, None] + rng.normal(0, spread * .8, (n, k))).ravel(); qy = (cy[:, None] + rng.normal(0, spread * .8, (n, k))).ravel(); q = len(qx); base = np.stack([qx, qy, land.z(qx, qy)], -1)
    h = rng.uniform(height[0], height[1], q) * 1.12; lean = np.stack([rng.normal(wind[0] * .14, .09, q), rng.normal(wind[1] * .14, .09, q), np.zeros(q)], -1); top = base + np.array([0, 0, 1.]) * h[:, None] + lean * h[:, None]
    ang = rng.uniform(0, 2 * np.pi, q); side = np.stack([np.cos(ang), np.sin(ang), np.zeros(q)], -1); u = np.array([0, 0, 1.]); hl = rng.uniform(.4, .65, q)[:, None]
    V = np.stack([base - side * .012, base + side * .012, top, top - u * hl, top - u * hl * .45 + side * .075, top + u * hl * .35 + lean * .3, top - u * hl * .45 - side * .075], 1)
    cs = pal(straw)[rng.integers(0, len(straw), q)]; cp = pal(plume)[rng.integers(0, len(plume), q)]; C = np.stack([cs, cs, cs, cp * .9, cp, cp, cp], 1)
    mesh_inst(name + 'p', V, [(0, 1, 2), (3, 4, 5, 6)], C, np.tile(np.array([0, -.4, .9]), (q, 7, 1)), mat)

def string_lights(name, p0, p1, n, lamp, sag=.6, cols=('#ffb040', '#ff5a3a', '#5ad08a', '#ffe08a'), size=.11):
    t = np.linspace(0, 1, n); P = np.asarray(p0)[None, :] + (np.asarray(p1) - np.asarray(p0))[None, :] * t[:, None]; P[:, 2] -= sag * 4 * t * (1 - t)
    boxes(name, P, np.full((n, 3), size), pal(cols)[np.arange(n) % len(cols)], lamp)

def shrine(name, x, y, z, s, mat, lamp, rng, white='#e8e2d2', green=('#145a36', '#4ab87a'), diyas=44):
    """a small mazar: white room on a plinth, green dome, four corner turrets, flags, and a row of diyas"""
    C = [(0, 0, 0, 8, 8, .5, '#c8c0ac'), (0, 0, .5, 6, 6, 4.2, white), (0, 0, 4.7, 6.35, 6.35, .42, green[0]), (0, 0, 5.1, 3.9, 3.9, .7, white)]
    for sx in (-1, 1):
        for sy in (-1, 1): C.append((sx * 3.0, sy * 3.0, .5, .56, .56, 5.6, white))
    C += [(-4.6, -3.6, 0, .08, .08, 7.6, '#5a4a3a'), (4.8, -3.2, 0, .08, .08, 6.6, '#5a4a3a'), (-4.0, -3.6, 6.7, 1.2, .03, .8, '#1f8a4a'), (5.35, -3.2, 5.8, 1.1, .03, .7, '#c8242a')]
    A = np.array([c[:6] for c in C], dtype=np.float64) * s; boxes(name, A[:, :3] + [x, y, z], A[:, 3:], pal([c[6] for c in C]), mat)
    D = np.array([[0, 0, 5.75, 2.75]] + [[sx * 3.0, sy * 3.0, 6.25, .46] for sx in (-1, 1) for sy in (-1, 1)]) * s
    blobs(name + 'd', D[:, :3] + [x, y, z], D[:, 3], _tile(green[0], 5), _tile(green[1], 5), rng, mat, squash=(1, 1, 1.18), sub=3)
    boxes(name + 'k', np.array([[x, y, z + 8.9 * s]]), np.array([[.1, .1, 1.1]]) * s, pal(['#e8c050']), mat)
    boxes(name + 'o', np.array([[x, y - 3.02 * s, z + .5 * s]]), np.array([[1.5, .14, 2.6]]) * s, pal(['#ffa840']), lamp)
    if diyas:
        t = np.linspace(-1, 1, diyas // 2); P = np.concatenate([np.stack([x + t * 3.9 * s, np.full_like(t, y - 4.0 * s), np.full_like(t, z + .5 * s)], -1), np.stack([x + t * 3.1 * s, np.full_like(t, y - 3.18 * s), np.full_like(t, z + 5.12 * s)], -1)])
        boxes(name + 'y', P, np.full((len(P), 3), .1 * s), _tile('#ffb040', len(P)), lamp)
    return (x, y - 3.4 * s, z + 2.0 * s)

def mosque(name, x, y, z, s, mat, rng, white='#f0ece0', green=('#1a6a44', '#5ac88a'), arch='#2a2420'):
    """a village mosque: a white hall with three green domes and two slim minarets"""
    C = [(0, 0, 0, 16, 8, 6, white), (0, 0, 6, 16.5, 8.5, .5, white)] + [(i * 4.6, -4.05, 0, 2.2, .12, 3.9, arch) for i in (-1, 0, 1)]
    A = np.array([c[:6] for c in C], dtype=np.float64) * s; boxes(name, A[:, :3] + [x, y, z], A[:, 3:], pal([c[6] for c in C]), mat)
    D = np.array([[0, 0, 7.3, 3.3], [-5, 0, 6.9, 2.2], [5, 0, 6.9, 2.2], [-9.2, -3.2, 17.3, .95], [9.2, -3.2, 17.3, .95]]) * s
    blobs(name + 'd', D[:, :3] + [x, y, z], D[:, 3], _tile(green[0], 5), _tile(green[1], 5), rng, mat, squash=(1, 1, 1.2), sub=3)
    for i, sx in enumerate((-1, 1)):
        tube(name + 'm%d' % i, (x + sx * 9.2 * s, y - 3.2 * s, z), .95 * s, .62 * s, 16.6 * s, white, white, mat); tube(name + 'r%d' % i, (x + sx * 9.2 * s, y - 3.2 * s, z + 12.4 * s), 1.15 * s, 1.15 * s, .5 * s, white, white, mat, rings=2)

def bridge(name, x0, x1, y, z, mat, brick=('#7a3e2c', '#a8583c')):
    """pul: a low brick bridge over the canal"""
    w = x1 - x0; cx = (x0 + x1) / 2
    boxes(name, np.array([[cx, y, z + 1.5], [cx, y - 1.5, z + 1.9], [cx, y + 1.5, z + 1.9], [x0 + w * .33, y, z - 1.6], [x0 + w * .67, y, z - 1.6]]), np.array([[w + 3, 3.4, .45], [w + 3, .3, .8], [w + 3, .3, .8], [.7, 3.2, 3.2], [.7, 3.2, 3.2]]), pal([brick[1], brick[0], brick[0], brick[0], brick[0]]), mat)
