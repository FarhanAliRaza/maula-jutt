"""Scene-building helpers for the Lalkara backdrops. Runs with the bpy module (Blender 5.x), CPU Cycles."""
import bpy, math, random
import numpy as np
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

# ---------- colour ----------
def lin(c): return ((c + .055) / 1.055) ** 2.4 if c > .04045 else c / 12.92
def hexl(h):
    n = int(h.lstrip('#'), 16); return (lin((n >> 16) / 255), lin((n >> 8 & 255) / 255), lin((n & 255) / 255))
def hexa(h): return hexl(h) + (1.0,)
def pal(hexes): return np.array([hexl(h) for h in hexes], dtype=np.float32)

# ---------- noise (numpy, vectorised) ----------
def _hash(ix, iy, seed):
    n = (ix.astype(np.int64) * 374761393 + iy.astype(np.int64) * 668265263 + seed * 1442695041) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; n ^= n >> 16
    return (n & 0xffffff) / float(0xffffff)
def vnoise(x, y, seed=0):
    x = np.asarray(x, dtype=np.float64); y = np.asarray(y, dtype=np.float64)
    ix = np.floor(x); iy = np.floor(y); fx = x - ix; fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
    a = _hash(ix, iy, seed); b = _hash(ix + 1, iy, seed); c = _hash(ix, iy + 1, seed); d = _hash(ix + 1, iy + 1, seed)
    return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy
def fbm(x, y, octaves=5, seed=0, lac=2.03, gain=.5):
    s = 0.; a = .5; f = 1.
    for i in range(octaves): s = s + a * vnoise(np.asarray(x) * f, np.asarray(y) * f, seed + i * 17); f *= lac; a *= gain
    return s
def ridged(x, y, octaves=6, seed=0, lac=2.07, gain=.5):
    s = 0.; a = .5; f = 1.
    for i in range(octaves): s = s + a * (1 - np.abs(2 * vnoise(np.asarray(x) * f, np.asarray(y) * f, seed + i * 31) - 1)); f *= lac; a *= gain
    return s
def smooth(a, b, x): t = np.clip((np.asarray(x) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ---------- scene ----------
def setup(w=960, h=540, samples=48):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles
    c.device = 'CPU'; c.samples = samples; c.use_denoising = True
    try: c.denoiser = 'OPENIMAGEDENOISE'
    except Exception: pass
    c.max_bounces = 4; c.diffuse_bounces = 2; c.glossy_bounces = 2; c.transmission_bounces = 2; c.transparent_max_bounces = 8; c.sample_clamp_indirect = 4
    sc.render.resolution_x = w; sc.render.resolution_y = h; sc.render.resolution_percentage = 100
    try: sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
    except Exception as e: print('view transform', e)
    sc.render.image_settings.file_format = 'PNG'
    return sc
def link(ob): bpy.context.scene.collection.objects.link(ob); return ob
def camera(loc, target, lens=28, clip=60000):
    cd = bpy.data.cameras.new('cam'); cd.lens = lens; cd.clip_start = .05; cd.clip_end = clip
    ob = link(bpy.data.objects.new('cam', cd)); ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.scene.camera = ob; return ob
def sun(direction, energy=4, color='#fff4e0', angle=.03):
    ld = bpy.data.lights.new('sun', 'SUN'); ld.energy = energy; ld.color = hexl(color); ld.angle = angle
    ob = link(bpy.data.objects.new('sun', ld)); ob.rotation_euler = Vector(direction).normalized().to_track_quat('-Z', 'Y').to_euler(); return ob
def _nt(idblock):
    try: idblock.use_nodes = True
    except Exception: pass
    nt = idblock.node_tree; nt.nodes.clear(); return nt
def world_gradient(stops, strength=1.0, lo=-.02, hi=1.0):
    """stops: [(0..1 from horizon to zenith, hex)]"""
    w = bpy.data.worlds.new('world'); bpy.context.scene.world = w; nt = _nt(w); N = nt.nodes; Lk = nt.links.new
    tc = N.new('ShaderNodeTexCoord'); sep = N.new('ShaderNodeSeparateXYZ'); mr = N.new('ShaderNodeMapRange'); ramp = N.new('ShaderNodeValToRGB'); bg = N.new('ShaderNodeBackground'); out = N.new('ShaderNodeOutputWorld')
    Lk(tc.outputs['Generated'], sep.inputs[0]); Lk(sep.outputs['Z'], mr.inputs['Value']); mr.inputs['From Min'].default_value = lo; mr.inputs['From Max'].default_value = hi
    Lk(mr.outputs['Result'], ramp.inputs[0]); el = ramp.color_ramp.elements
    while len(el) > 1: el.remove(el[-1])
    el[0].position = stops[0][0]; el[0].color = hexa(stops[0][1])
    for p, h in stops[1:]: e = el.new(p); e.color = hexa(h)
    Lk(ramp.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = strength; Lk(bg.outputs[0], out.inputs['Surface']); return w

# ---------- materials ----------
def _fog(nt, shader, fog):
    """fog = dict(col=hex, d0, d1, max): mixes every surface toward the haze colour with distance from the camera"""
    if not fog: return shader
    N = nt.nodes; Lk = nt.links.new; cam = N.new('ShaderNodeCameraData'); mr = N.new('ShaderNodeMapRange'); em = N.new('ShaderNodeEmission'); mx = N.new('ShaderNodeMixShader')
    Lk(cam.outputs['View Distance'], mr.inputs['Value']); mr.inputs['From Min'].default_value = fog['d0']; mr.inputs['From Max'].default_value = fog['d1']; mr.inputs['To Min'].default_value = 0; mr.inputs['To Max'].default_value = fog.get('max', .9)
    try: mr.interpolation_type = 'SMOOTHSTEP'
    except Exception: pass
    em.inputs['Color'].default_value = hexa(fog['col']); em.inputs['Strength'].default_value = fog.get('strength', 1.0)
    Lk(mr.outputs['Result'], mx.inputs[0]); Lk(shader, mx.inputs[1]); Lk(em.outputs[0], mx.inputs[2]); return mx.outputs[0]
def mat_vcol(name, rough=.9, emit=0., trans=0., fog=None, spec=0., sss=0.):
    """colour comes from the mesh's 'Col' attribute"""
    m = bpy.data.materials.new(name); nt = _nt(m); N = nt.nodes; Lk = nt.links.new
    at = N.new('ShaderNodeAttribute'); at.attribute_name = 'Col'; b = N.new('ShaderNodeBsdfPrincipled'); out = N.new('ShaderNodeOutputMaterial')
    Lk(at.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = spec
    Lk(at.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = emit
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Scale'].default_value = 40.
    sh = b.outputs[0]
    if trans:
        tr = N.new('ShaderNodeBsdfTranslucent'); Lk(at.outputs['Color'], tr.inputs['Color']); mx = N.new('ShaderNodeMixShader'); mx.inputs[0].default_value = trans; Lk(sh, mx.inputs[1]); Lk(tr.outputs[0], mx.inputs[2]); sh = mx.outputs[0]
    Lk(_fog(nt, sh, fog), out.inputs['Surface']); return m
def mat_fields(name, colours, weights, scale=1 / 45., rot=.42, edge='#2a6a3a', fog=None, seed=0):
    """patchwork of rectangular fields: one flat colour per cell, dark bunds between"""
    m = bpy.data.materials.new(name); nt = _nt(m); N = nt.nodes; Lk = nt.links.new
    geo = N.new('ShaderNodeNewGeometry'); mp = N.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, rot); mp.inputs['Scale'].default_value = (scale, scale * 1.9, 0); mp.inputs['Location'].default_value = (seed * 3.1, seed * 1.7, 0)
    Lk(geo.outputs['Position'], mp.inputs[0])
    v = N.new('ShaderNodeTexVoronoi'); v.distance = 'CHEBYCHEV'; v.voronoi_dimensions = '2D'; v.inputs['Scale'].default_value = 1; Lk(mp.outputs[0], v.inputs['Vector'])
    try: v.inputs['Randomness'].default_value = .75
    except Exception: pass
    e = N.new('ShaderNodeTexVoronoi'); e.distance = 'CHEBYCHEV'; e.voronoi_dimensions = '2D'; e.feature = 'DISTANCE_TO_EDGE'; e.inputs['Scale'].default_value = 1; Lk(mp.outputs[0], e.inputs['Vector'])
    try: e.inputs['Randomness'].default_value = .75
    except Exception: pass
    sep = N.new('ShaderNodeSeparateXYZ'); Lk(v.outputs['Color'], sep.inputs[0])
    ramp = N.new('ShaderNodeValToRGB'); ramp.color_ramp.interpolation = 'CONSTANT'; el = ramp.color_ramp.elements
    while len(el) > 1: el.remove(el[-1])
    acc = 0.; tot = float(sum(weights))
    for i, (c, w) in enumerate(zip(colours, weights)):
        if i == 0: el[0].position = 0; el[0].color = hexa(c)
        else: x = el.new(acc / tot); x.color = hexa(c)
        acc += w
    Lk(sep.outputs['X'], ramp.inputs[0])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = .02; nz.inputs['Detail'].default_value = 3; Lk(geo.outputs['Position'], nz.inputs['Vector'])
    hs = N.new('ShaderNodeHueSaturation'); Lk(ramp.outputs['Color'], hs.inputs['Color']); mr = N.new('ShaderNodeMapRange'); Lk(nz.outputs[0], mr.inputs['Value']); mr.inputs['To Min'].default_value = .82; mr.inputs['To Max'].default_value = 1.18; Lk(mr.outputs[0], hs.inputs['Value'])
    mth = N.new('ShaderNodeMath'); mth.operation = 'LESS_THAN'; Lk(e.outputs['Distance'], mth.inputs[0]); mth.inputs[1].default_value = .035
    mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    def s(coll, ident): return next(x for x in coll if x.identifier == ident)
    Lk(mth.outputs[0], s(mix.inputs, 'Factor_Float')); Lk(hs.outputs['Color'], s(mix.inputs, 'A_Color')); s(mix.inputs, 'B_Color').default_value = hexa(edge)
    b = N.new('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0; Lk(s(mix.outputs, 'Result_Color'), b.inputs['Base Color'])
    out = N.new('ShaderNodeOutputMaterial'); Lk(_fog(nt, b.outputs[0], fog), out.inputs['Surface']); return m
def mat_water(name, colour='#2a7fd0', rough=.04, fog=None, bump=.0, scale=2.):
    m = bpy.data.materials.new(name); nt = _nt(m); N = nt.nodes; Lk = nt.links.new
    b = N.new('ShaderNodeBsdfPrincipled'); b.inputs['Base Color'].default_value = hexa(colour); b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = 1.; b.inputs['Metallic'].default_value = .6
    if bump:
        nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = scale; nz.inputs['Detail'].default_value = 2
        mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, .12, 1); geo = N.new('ShaderNodeNewGeometry'); Lk(geo.outputs['Position'], mp.inputs[0]); Lk(mp.outputs[0], nz.inputs['Vector'])
        bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; Lk(nz.outputs[0], bp.inputs['Height']); Lk(bp.outputs[0], b.inputs['Normal'])
    out = N.new('ShaderNodeOutputMaterial'); Lk(_fog(nt, b.outputs[0], fog), out.inputs['Surface']); return m
def mat_emit(name, colour, strength=1.):
    m = bpy.data.materials.new(name); nt = _nt(m); N = nt.nodes; e = N.new('ShaderNodeEmission'); e.inputs['Color'].default_value = hexa(colour); e.inputs['Strength'].default_value = strength
    out = N.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], out.inputs['Surface']); return m

# ---------- meshes ----------
def mesh_inst(name, V, faces, cols=None, normals=None, mat=None, smooth=True):
    """N copies of one topology. V: (N, k, 3). faces: index tuples into the k verts. cols: (N, k, 3). normals: (N, k, 3)."""
    V = np.asarray(V, dtype=np.float32); n, k, _ = V.shape; me = bpy.data.meshes.new(name)
    me.vertices.add(n * k); me.vertices.foreach_set('co', V.reshape(-1))
    fl = [len(f) for f in faces]; lp = sum(fl); flat = np.concatenate([np.array(f, dtype=np.int64) for f in faces])
    li = flat[None, :] + (np.arange(n, dtype=np.int64) * k)[:, None]
    me.loops.add(n * lp); me.loops.foreach_set('vertex_index', li.reshape(-1).astype(np.int32))
    starts = np.cumsum([0] + fl[:-1]); ls = (np.arange(n, dtype=np.int64) * lp)[:, None] + starts[None, :]
    me.polygons.add(n * len(faces)); me.polygons.foreach_set('loop_start', ls.reshape(-1).astype(np.int32))
    try: me.polygons.foreach_set('loop_total', np.tile(np.array(fl, dtype=np.int32), n))
    except Exception: pass
    me.polygons.foreach_set('use_smooth', np.full(n * len(faces), smooth, dtype=bool))
    me.update(calc_edges=True)
    if cols is not None:
        c = np.ones((n * k, 4), dtype=np.float32); c[:, :3] = np.asarray(cols, dtype=np.float32).reshape(-1, 3); a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', c.reshape(-1))
    if normals is not None:
        nn = np.asarray(normals, dtype=np.float32).reshape(-1, 3); nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-6); me.normals_split_custom_set_from_vertices(nn.tolist())
    ob = link(bpy.data.objects.new(name, me))
    if mat: me.materials.append(mat)
    return ob
def grid(name, X, Y, Z, cols=None, mat=None, smooth=True, normals=None):
    """heightfield from 2-D arrays"""
    ny, nx = X.shape; V = np.stack([X, Y, Z], -1).reshape(-1, 3).astype(np.float32); me = bpy.data.meshes.new(name)
    me.vertices.add(len(V)); me.vertices.foreach_set('co', V.reshape(-1))
    i = np.arange((ny - 1) * (nx - 1)); r = i // (nx - 1); c = i % (nx - 1); a = r * nx + c
    q = np.stack([a, a + 1, a + nx + 1, a + nx], -1).astype(np.int32)
    me.loops.add(q.size); me.loops.foreach_set('vertex_index', q.reshape(-1)); me.polygons.add(len(q)); me.polygons.foreach_set('loop_start', (np.arange(len(q)) * 4).astype(np.int32))
    try: me.polygons.foreach_set('loop_total', np.full(len(q), 4, dtype=np.int32))
    except Exception: pass
    me.polygons.foreach_set('use_smooth', np.full(len(q), smooth, dtype=bool)); me.update(calc_edges=True)
    if cols is not None:
        cc = np.ones((len(V), 4), dtype=np.float32); cc[:, :3] = np.asarray(cols, dtype=np.float32).reshape(-1, 3); at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', cc.reshape(-1))
    if normals is not None: me.normals_split_custom_set_from_vertices(np.asarray(normals, dtype=np.float32).reshape(-1, 3).tolist())
    ob = link(bpy.data.objects.new(name, me))
    if mat: me.materials.append(mat)
    return ob
def icosphere(sub=2):
    import bmesh
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0); bm.verts.ensure_lookup_table()
    v = np.array([x.co[:] for x in bm.verts], dtype=np.float32); f = [tuple(x.index for x in face.verts) for face in bm.faces]; bm.free(); return v, f

# ---------- nature ----------
def grass(name, pos, nrm, height, width, rng, colours_root, colours_tip, patch=None, lean=.35, wind=(1, 0), mat=None):
    """pos (N,3) on the ground, nrm (N,3) ground normal. Each blade is a tapered strip of five vertices."""
    n = len(pos); ang = rng.uniform(0, 2 * np.pi, n); side = np.stack([np.cos(ang), np.sin(ang), np.zeros(n)], -1)
    bend = np.stack([-np.sin(ang), np.cos(ang), np.zeros(n)], -1) * rng.uniform(.3, 1, n)[:, None] * lean + np.array([wind[0], wind[1], 0]) * lean * .6
    h = height[:, None]; w = width[:, None]; up = np.array([0, 0, 1.])
    mid = pos + up * h * .55 + bend * h * .22; tip = pos + up * h + bend * h * .75
    V = np.stack([pos - side * w, pos + side * w, mid - side * w * .62, mid + side * w * .62, tip], 1)
    k = rng.integers(0, len(colours_root), n); k2 = rng.integers(0, len(colours_tip), n); cr = colours_root[k]; ct = colours_tip[k2]
    if patch is not None: ct = ct * (1 - patch[:, None]) + patch[:, None] * colours_tip[-1]
    C = np.stack([cr, cr, (cr + ct) / 2, (cr + ct) / 2, ct], 1)
    Nn = np.repeat((nrm * .8 + up * .35 + bend * .25)[:, None, :], 5, 1)
    return mesh_inst(name, V, [(0, 1, 3, 2), (2, 3, 4)], C, Nn, mat)
def flowers(name, pos, radius, colours, centres, rng, cam, mat=None, tilt=.55, petals=6):
    """flat daisy heads that lean toward the camera: a disc centre and rounded petals"""
    n = len(pos); a0 = rng.uniform(0, 2 * np.pi, n); to = np.asarray(cam)[None, :] - pos; to /= np.linalg.norm(to, axis=1, keepdims=True)
    nz = to * tilt + np.array([0, 0, 1.]) * (1 - tilt) + rng.normal(0, .14, (n, 3)); nz /= np.linalg.norm(nz, axis=1, keepdims=True)
    t1 = np.cross(nz, np.array([0, 0, 1.])); t1 /= np.maximum(np.linalg.norm(t1, axis=1, keepdims=True), 1e-6); t2 = np.cross(nz, t1)
    def at(ang, rr, lift=0.): return pos + (t1 * np.cos(ang)[:, None] + t2 * np.sin(ang)[:, None]) * (radius * rr)[:, None] + nz * (radius * lift)[:, None]
    V = []; C = []; faces = []; hw = np.pi / petals * .78; one = np.ones(n)
    for j in range(petals):
        a = a0 + j * 2 * np.pi / petals; i0 = len(V)
        V += [at(a, one * .16), at(a - hw, one * .66), at(a - hw * .45, one * 1.0), at(a + hw * .45, one * 1.0), at(a + hw, one * .66)]
        shade = .86 + .14 * (j % 2); C += [colours * .78, colours * shade, colours * shade, colours * shade, colours * shade]; faces.append((i0, i0 + 1, i0 + 2, i0 + 3, i0 + 4))
    i0 = len(V); k = 7
    for j in range(k): V.append(at(a0 + j * 2 * np.pi / k, one * .3, .1)); C.append(centres)
    faces.append(tuple(range(i0, i0 + k)))
    V = np.stack(V, 1); C = np.stack(C, 1)
    return mesh_inst(name, V, faces, C, np.repeat(nz[:, None, :], V.shape[1], 1), mat)
def trunk_dir(seed, lean=(0, 0)):
    """the direction tree() gives its trunk for this seed, so things can be fitted to it (paint, rope, a swing)"""
    r = random.Random(seed); d = np.array([r.uniform(-.08, .08) + lean[0], r.uniform(-.08, .08) + lean[1], 1.]); d /= np.linalg.norm(d); d = d + [r.uniform(-.18, .18), r.uniform(-.18, .18), r.uniform(-.05, .12)]; return d / np.linalg.norm(d)
def tree(name, base, H, seed, kind, leaf_pal, bark=('#3a2a1c', '#6a4c32'), leaf=.34, dens=1.0, mats=None, crown_squash=1.0, pal2=None, frac2=.3, lean=(0, 0)):
    """A tree grown by recursion. Leaves are diamond cards gathered in clumps, with normals pointing out of the clump so each clump shades as one soft volume."""
    K = dict(peepal=dict(depth=6, trunk=.24, girth=.036, split=.55, shrink=.72, tri=.5, up=.25, leaf_from=2, clump=.085),
             gulmohar=dict(depth=5, trunk=.30, girth=.03, split=.75, shrink=.70, tri=.4, up=-.05, leaf_from=1, clump=.10),
             kikar=dict(depth=5, trunk=.34, girth=.024, split=.7, shrink=.72, tri=.25, up=-.12, leaf_from=0, clump=.085))[kind]
    rnd = random.Random(seed); rng = np.random.default_rng(seed); segs = []; tips = []
    def grow(p, d, length, r, depth):
        d = (d + Vector((rnd.uniform(-.18, .18), rnd.uniform(-.18, .18), rnd.uniform(-.05, .12)))).normalized(); p2 = p + d * length; segs.append((p, p2, r, r * .68))
        if depth <= K['leaf_from']: tips.append(p2)
        if depth == 0: return
        nb = 3 if rnd.random() < K['tri'] else 2; ph = rnd.uniform(0, 6.28)
        for i in range(nb):
            a = ph + i * 6.283 / nb + rnd.uniform(-.4, .4); sp = K['split'] * rnd.uniform(.7, 1.25)
            side = Vector((math.cos(a), math.sin(a), 0)); side = (side - d * side.dot(d)).normalized()
            nd = (d * math.cos(sp) + side * math.sin(sp) + Vector((0, 0, K['up']))).normalized()
            grow(p2, nd, length * (K['shrink'] + rnd.uniform(0, .12)), r * .68, depth - 1)
    grow(Vector(base), Vector((rnd.uniform(-.08, .08) + lean[0], rnd.uniform(-.08, .08) + lean[1], 1)).normalized(), H * K['trunk'], H * K['girth'], K['depth'])
    ns = 8; ring = np.array([[math.cos(i * 2 * math.pi / ns), math.sin(i * 2 * math.pi / ns)] for i in range(ns)])
    V = np.zeros((len(segs), ns * 2, 3)); C = np.zeros((len(segs), ns * 2, 3)); b0, b1 = hexl(bark[0]), hexl(bark[1])
    for i, (p, p2, r0, r1) in enumerate(segs):
        d = (p2 - p).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); u = np.array(u); w = np.array(w)
        for j in range(ns):
            off = u * ring[j, 0] + w * ring[j, 1]; V[i, j] = np.array(p) + off * r0 * (1.25 if i == 0 else 1); V[i, ns + j] = np.array(p2) + off * r1
            t = .5 + .5 * ring[j, 0]; C[i, j] = C[i, ns + j] = np.array(b0) * (1 - t) + np.array(b1) * t
    faces = [(j, (j + 1) % ns, ns + (j + 1) % ns, ns + j) for j in range(ns)]
    trunk = mesh_inst(name + '_wood', V, faces, C, None, mats[0] if mats else None)
    T = np.array([t[:] for t in tips]); crown = T.mean(0); crown_r = np.linalg.norm(T - crown, axis=1).max() + H * K['clump']
    P = []; Nn = []; Cc = []; lp1 = pal(leaf_pal); lp2 = pal(pal2) if pal2 else lp1
    for c in T:
        lp = lp2 if rng.random() < frac2 else lp1
        R = H * K['clump'] * rng.uniform(.75, 1.35); m = int(1300 * dens * (R / (H * K['clump'])) ** 2)
        d = rng.normal(0, 1, (m, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); rad = rng.uniform(.25, 1, m) ** .5
        p = c + d * rad[:, None] * R * np.array([1, 1, crown_squash * .8])
        nn = d * .75 + (p - crown) / crown_r * .55 + np.array([0, 0, .2]); depth_in = np.clip(rad, 0, 1)
        k = rng.integers(0, len(lp) - 1, m); col = lp[k] * (0.5 + .5 * depth_in[:, None]) ; hi = rng.random(m) < .16 * depth_in ** 2; col[hi] = lp[-1]
        P.append(p); Nn.append(nn); Cc.append(col)
    P = np.concatenate(P); Nn = np.concatenate(Nn); Cc = np.concatenate(Cc); m = len(P); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True)
    a = rng.normal(0, 1, (m, 3)); t1 = np.cross(Nn, a); t1 /= np.maximum(np.linalg.norm(t1, axis=1, keepdims=True), 1e-6); t2 = np.cross(Nn, t1); s = (leaf * rng.uniform(.7, 1.3, m))[:, None]
    LV = np.stack([P + t1 * s, P + (t1 * .45 + t2 * .6) * s, P + (-t1 * .5 + t2 * .62) * s, P - t1 * s * .95, P + (-t1 * .5 - t2 * .62) * s, P + (t1 * .45 - t2 * .6) * s], 1)
    leaves = mesh_inst(name + '_leaf', LV, [(0, 1, 2, 3, 4, 5)], np.repeat(Cc[:, None, :], 6, 1), np.repeat(Nn[:, None, :], 6, 1), mats[1] if mats else None)
    return trunk, leaves, crown, crown_r
def blobs(name, centres, radii, colours_lo, colours_hi, rng, mat=None, squash=(1, 1, 1), sub=1, wobble=.0):
    """round masses with sphere normals: far trees, bushes, cloud puffs. Colour runs from lo at the bottom to hi at the top."""
    v, f = icosphere(sub); n = len(centres); sq = np.asarray(squash, dtype=np.float32)
    if np.ndim(sq) == 1: sq = np.repeat(sq[None, :], n, 0)
    V = centres[:, None, :] + v[None, :, :] * radii[:, None, None] * sq[:, None, :]
    if wobble:
        d = fbm(V[..., 0] / radii[:, None] * 1.4 + V[..., 2] * .01, V[..., 1] / radii[:, None] * 1.4 + V[..., 2] / radii[:, None], 3, 5) - .5
        V = V + v[None, :, :] * (d * wobble * radii[:, None])[..., None]
    t = (v[:, 2] * .5 + .5)[None, :, None]; C = colours_lo[:, None, :] * (1 - t) + colours_hi[:, None, :] * t
    return mesh_inst(name, V, f, C, np.repeat(v[None, :, :], n, 0), mat)
def boxes(name, centres, sizes, colours, mat=None, rot=None):
    """axis-aligned boxes sitting on their base centre"""
    c = np.array([[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], dtype=np.float32) * np.array([.5, .5, 1])
    V = c[None, :, :] * sizes[:, None, :]
    if rot is not None:
        cs = np.cos(rot)[:, None]; sn = np.sin(rot)[:, None]; x = V[..., 0] * cs - V[..., 1] * sn; y = V[..., 0] * sn + V[..., 1] * cs; V = np.stack([x, y, V[..., 2]], -1)
    V = V + centres[:, None, :]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return mesh_inst(name, V, f, np.repeat(colours[:, None, :], 8, 1), None, mat, smooth=False)
def project(cam, points):
    bpy.context.view_layer.update()
    """world points -> (x, y) in 0..1 from the top left, and metres-to-frame-height scale at that depth"""
    sc = bpy.context.scene; out = []
    for p in points:
        v = world_to_camera_view(sc, cam, Vector(p)); v2 = world_to_camera_view(sc, cam, Vector(p) + Vector((0, 0, 1))); out.append((round(v.x, 4), round(1 - v.y, 4), round(abs(v2.y - v.y), 4)))
    return out
def render(path): bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)

def cumulus(name, c, size, seed, mat, lo='#93aede', hi='#ffffff', cores=10, kids=12, grand=5, flat=True, stretch=(1, 1, 1), gamma=.55):
    """a cumulus built the way one is drawn: a row of big bodies, smaller puffs riding on them, smaller still on those, and a flat base"""
    r = np.random.default_rng(seed); t = np.sort(r.uniform(-1, 1, cores)); prof = (1 - np.abs(t) ** 1.7) * (.45 + .75 * r.random(cores)); prof[np.argmax(prof)] *= 1.35
    R0 = size * (.22 + .30 * prof) ; C0 = np.stack([t * size * 1.5, r.normal(0, size * .18, cores), R0 * .55 + prof * size * .25], -1)
    Cs = [C0]; Rs = [R0]; par = (C0, R0)
    for cnt, sc in ((kids, (.32, .58)), (grand, (.3, .5))):
        pc, pr = par; m = len(pc) * cnt; idx = np.repeat(np.arange(len(pc)), cnt); d = r.normal(0, 1, (m, 3)); d[:, 2] = np.abs(d[:, 2]) * .9 + .12; d /= np.linalg.norm(d, axis=1, keepdims=True)
        rr = pr[idx] * r.uniform(sc[0], sc[1], m); cc = pc[idx] + d * (pr[idx] * r.uniform(.72, .98, m))[:, None]; Cs.append(cc); Rs.append(rr); par = (cc, rr)
    st = np.asarray(stretch, dtype=np.float64); C = np.concatenate(Cs) * st + np.asarray(c, dtype=np.float64); R = np.concatenate(Rs); n = len(C); v, f = icosphere(2)
    V = C[:, None, :] + v[None, :, :] * R[:, None, None] * st[None, None, :]
    d = fbm(V[..., 0] / (size * .22) + seed, V[..., 1] / (size * .22) + V[..., 2] / (size * .22), 3, seed) - .5; V = V + v[None, :, :] * (d * .5 * R[:, None])[..., None]
    base = c[2] + size * .05 * st[2]
    if flat: V[..., 2] = np.maximum(V[..., 2], base + .1 * size * (fbm(V[..., 0] / (size * .5), V[..., 1] / (size * .5), 2, seed + 3) - .5))
    top = V[..., 2].max(); h = np.clip((V[..., 2] - base) / (top - base), 0, 1)[..., None]; lo_, hi_ = np.array(hexl(lo)), np.array(hexl(hi)); col = lo_ * (1 - h ** gamma) + hi_ * (h ** gamma)
    return mesh_inst(name, V, f, col, np.repeat(v[None, :, :], n, 0), mat)
