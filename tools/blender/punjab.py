"""Things that make a place read as Punjab, apart from its buildings (those are in build.py): the land, a brick kiln, buffalo, clay pots, a boat, kana reeds, festival lights, a canal bridge."""
from common import *
from build import *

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

def bridge(name, x0, x1, y, z, mat, brick=('#7a3e2c', '#a8583c')):
    """pul: a low brick bridge over the canal"""
    w = x1 - x0; cx = (x0 + x1) / 2
    boxes(name, np.array([[cx, y, z + 1.5], [cx, y - 1.5, z + 1.9], [cx, y + 1.5, z + 1.9], [x0 + w * .33, y, z - 1.6], [x0 + w * .67, y, z - 1.6]]), np.array([[w + 3, 3.4, .45], [w + 3, .3, .8], [w + 3, .3, .8], [.7, 3.2, 3.2], [.7, 3.2, 3.2]]), pal([brick[1], brick[0], brick[0], brick[0], brick[0]]), mat)
