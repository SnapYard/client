"""Mesh helpers. Everything is modeled in game space (meters, y up, -z forward) and turned to Blender space at the end."""
import math, os, random, sys
from array import array
import bpy, bmesh
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree

STUD, PLATE = 0.35, 0.14
STUD_R, STUD_H = STUD * 0.3, 0.07
BEVEL = 0.0095
TO_BLENDER = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))

MATS, DONE = {}, []
def material(name, color=(0.8, 0.8, 0.8), rough=0.3, metal=0.0):
    if name not in MATS:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        b.inputs['Base Color'].default_value = (*color, 1)
        b.inputs['Roughness'].default_value = rough
        b.inputs['Metallic'].default_value = metal
        MATS[name] = m
    return MATS[name]


class Mesh:
    """Collects bmesh pieces, each with a material slot and an optional color."""
    def __init__(self):
        self.bm = bmesh.new()
        self.mats = []
        self.col = self.bm.loops.layers.float_color.new('Col')
        self.tint = (1, 1, 1)

    def slot(self, mat):
        if mat not in self.mats: self.mats.append(mat)
        return self.mats.index(mat)

    def add(self, part, mat='plastic', matrix=None, smooth=True):
        """Merges a temporary bmesh into this one."""
        if matrix is not None: part.transform(matrix)
        s, table = self.slot(mat), {}
        rgba = (*self.tint, 1) if len(self.tint) == 3 else self.tint
        # Blender's bevel hands points back in a different order every run. A fixed order makes the same source give the same file.
        order = sorted(part.verts, key=lambda v: tuple(round(c, 5) + 0.0 for c in v.co)); rank = {v: i for i, v in enumerate(order)}
        for v in order: table[v] = self.bm.verts.new([round(c, 6) + 0.0 for c in v.co])
        sharp = [e for e in part.edges if not e.smooth]
        def turned(f):
            vs = list(f.verts); k = min(range(len(vs)), key=lambda i: rank[vs[i]]); return vs[k:] + vs[:k]
        for f, vs in sorted(((f, turned(f)) for f in part.faces), key=lambda t: [rank[v] for v in t[1]]):
            try: n = self.bm.faces.new([table[v] for v in vs])
            except ValueError: continue
            n.material_index, n.smooth = s, smooth
            for l in n.loops: l[self.col] = rgba
        if sharp:
            self.bm.edges.ensure_lookup_table()
            for e in sharp:
                x = self.bm.edges.get([table[v] for v in e.verts])
                if x: x.smooth = False
        part.free()

    # ---- primitives
    def box(self, x0, x1, y0, y1, z0, z1, mat='plastic', bevel=BEVEL, hollow=0, seg=2, matrix=None, no_bottom=False):
        self.prism([(z0, y0), (z1, y0), (z1, y1), (z0, y1)], x0, x1, mat, bevel, hollow, seg, matrix, no_bottom)

    def prism(self, outline, x0, x1, mat='plastic', bevel=BEVEL, hollow=0, seg=2, matrix=None, no_bottom=False, smooth_angle=0):
        """Extrudes a (z, y) outline along x, bevels it, and hollows it out from below."""
        b = bmesh.new()
        a = [b.verts.new((x0, y, z)) for z, y in outline]
        c = [b.verts.new((x1, y, z)) for z, y in outline]
        n = len(outline)
        b.faces.new(a); b.faces.new(list(reversed(c)))
        for i in range(n): b.faces.new((a[i], c[i], c[(i + 1) % n], a[(i + 1) % n]))
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        if bevel:
            edges = [e for e in b.edges if e.calc_face_angle(0) > max(0.35, smooth_angle)]
            bmesh.ops.bevel(b, geom=edges, offset=bevel, segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
        low = min(v.co.y for v in b.verts)
        down = [f for f in b.faces if f.normal.y < -0.999 and f.calc_center_median().y < low + 1e-4]
        if hollow and down:
            wall = 0.052
            bmesh.ops.inset_region(b, faces=down, thickness=wall, use_even_offset=True)
            r = bmesh.ops.extrude_face_region(b, geom=down)
            bmesh.ops.delete(b, geom=down, context='FACES_ONLY')
            bmesh.ops.translate(b, vec=(0, hollow, 0), verts=[g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)])
        elif no_bottom and down:
            bmesh.ops.delete(b, geom=down, context='FACES_ONLY')
        self.add(b, mat, matrix)

    def lathe(self, profile, seg=24, mat='plastic', matrix=None, smooth=True, cap=False):
        """Spins an (r, y) profile about y. Trace the outside upwards, so faces point out."""
        b, rings = bmesh.new(), []
        for r, y in profile:
            if r < 1e-6: rings.append([b.verts.new((0, y, 0))]); continue
            rings.append([b.verts.new((r * math.cos(t * math.tau / seg), y, r * math.sin(t * math.tau / seg))) for t in range(seg)])
        for p, q in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                if len(p) == 1 and len(q) == 1: continue
                if len(p) == 1: b.faces.new((p[0], q[i], q[j]))
                elif len(q) == 1: b.faces.new((p[j], p[i], q[0]))
                else: b.faces.new((p[j], p[i], q[i], q[j]))
        self.add(b, mat, matrix, smooth)

    def box_faces(self, x0, x1, y0, y1, z0, z1, faces, mat='plastic', matrix=None):
        """Adds only the requested axis-aligned box faces with no bevel, preserving brick-layer seam shading."""
        if not faces: return
        b = bmesh.new()
        v = [b.verts.new((x, y, z)) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
        # index: (ix<<2)|(iy<<1)|iz -> 0:(0,0,0) 1:(0,0,1) 2:(0,1,0) 3:(0,1,1) 4:(1,0,0) 5:(1,0,1) 6:(1,1,0) 7:(1,1,1)
        quads = {
            '-x': (0, 1, 3, 2), '+x': (4, 6, 7, 5),
            '-y': (0, 4, 5, 1), '+y': (2, 3, 7, 6),
            '-z': (0, 2, 6, 4), '+z': (1, 5, 7, 3),
        }
        if matrix is not None: b.transform(matrix)
        s, table = self.slot(mat), {}
        # Slight vertical gradient on side faces preserves the crisp stacked-brick horizon seams without hidden interior geometry.
        lo_col = (self.tint[0] * 0.72, self.tint[1] * 0.72, self.tint[2] * 0.72, 1)
        hi_col = (min(1.0, self.tint[0] * 1.04), min(1.0, self.tint[1] * 1.04), min(1.0, self.tint[2] * 1.04), 1)
        top_col = (*self.tint, 1)
        for side in faces:
            idxs = quads[side]
            verts = []
            for idx in idxs:
                bv = v[idx]
                nv = table.get(bv)
                if nv is None: nv = table[bv] = self.bm.verts.new(bv.co)
                verts.append(nv)
            try: nf = self.bm.faces.new(verts)
            except ValueError: continue
            nf.material_index, nf.smooth = s, True
            is_side = side not in ('+y', '-y')
            for l, idx in zip(nf.loops, idxs):
                if is_side: l[self.col] = hi_col if (idx & 2) else lo_col
                else: l[self.col] = top_col
        b.free()

    def stud(self, x, y, z, seg=20, mat='plastic', matrix=None):
        r, h, v = STUD_R, STUD_H, 0.011
        m = Matrix.Translation((x, y, z))
        if matrix is not None: m = matrix @ m
        k = v * 0.35
        if seg > 12: p = [(r, 0), (r, h - v), (r - k, h - k), (r - v, h), (0, h)]
        elif seg > 7: p = [(r, 0), (r, h - v), (r - v, h), (0, h)]
        else: p = [(r, 0), (r, h), (0, h)]
        self.lathe(p, seg, mat, m)

    def cyl(self, r, y0, y1, seg=24, mat='plastic', bevel=0.01, matrix=None, r1=None, bottom=True):
        r1 = r if r1 is None else r1
        p = [(0, y0)] if bottom else []
        p += [(r - bevel, y0), (r, y0 + bevel), (r1, y1 - bevel), (r1 - bevel, y1), (0, y1)]
        self.lathe(p, seg, mat, matrix)

    def tube(self, r, inner, y0, y1, seg=16, mat='plastic', matrix=None):
        self.lathe([(inner, y1), (inner, y0), (r, y0), (r, y1)], seg, mat, matrix)

    def torus(self, R, r, seg=32, ring=10, mat='plastic', matrix=None):
        b = bmesh.new()
        g = [[b.verts.new(((R + r * math.cos(v * math.tau / ring)) * math.cos(u * math.tau / seg), r * math.sin(v * math.tau / ring), (R + r * math.cos(v * math.tau / ring)) * math.sin(u * math.tau / seg))) for v in range(ring)] for u in range(seg)]
        for u in range(seg):
            for v in range(ring): b.faces.new((g[u][v], g[u][(v + 1) % ring], g[(u + 1) % seg][(v + 1) % ring], g[(u + 1) % seg][v]))
        self.add(b, mat, matrix)

    def ball(self, r, mat='plastic', matrix=None, seg=20, rings=10):
        self.lathe([(r * math.sin(i / rings * math.pi), -r * math.cos(i / rings * math.pi)) for i in range(rings + 1)], seg, mat, matrix)

    def rod(self, a, b, r, mat='metal', seg=10):
        a, b = Vector(a), Vector(b)
        d = b - a
        m = Matrix.Translation(a) @ Vector((0, 1, 0)).rotation_difference(d).to_matrix().to_4x4()
        self.cyl(r, 0, d.length, seg, mat, min(0.006, r * 0.3), m)

    # ---- output
    def finish(self, name, ao=True, tinted=False, samples=48, reach=0.8, ground=False, weld=False, origin=None):
        me = bpy.data.meshes.new(name)
        if weld: bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-5)
        self.bm.to_mesh(me); self.bm.free()
        for m in self.mats: me.materials.append(material(m))
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        mod = ob.modifiers.new('n', 'WEIGHTED_NORMAL'); mod.keep_sharp = True; mod.weight = 80
        dg = bpy.context.evaluated_depsgraph_get()
        done = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        ob.modifiers.clear(); ob.data = done; done.name = name
        bpy.data.meshes.remove(me)
        shade(done, ao, tinted, samples, reach, ground, getattr(self, 'inside', False))
        if getattr(self, 'worn', False): wear_edges(done, self.mats)
        if origin is not None: done.transform(Matrix.Translation(-Vector(origin))); ob.matrix_world = TO_BLENDER @ Matrix.Translation(Vector(origin)) @ TO_BLENDER.inverted()
        # Data goes to Blender's z-up space; the exporter brings it back to y-up.
        done.transform(TO_BLENDER)
        # Keep finished meshes out of the scene, or every new one re-evaluates all the old ones.
        bpy.context.scene.collection.objects.unlink(ob); DONE.append(ob)
        return ob


def hemisphere(n, seed=7):
    rnd, out = random.Random(seed), []
    for i in range(n):
        u, v = (i + 0.5) / n, (i * 0.61803398875 + rnd.random() * 0.02) % 1
        r = math.sqrt(u)
        out.append((r * math.cos(math.tau * v), r * math.sin(math.tau * v), math.sqrt(1 - u)))
    return out

def shade(me, ao, tinted, samples, reach, ground, inside=False):
    """Bakes ambient occlusion by casting rays from every vertex. Tinted meshes bake it into RGB, leaving alpha for a finish code.
    With `inside` (set it on the Mesh) each face is looked at within its edges too: a long face whose corners are buried under a rim
    or a collar takes its shade from what shows of it, and not from the dark that its corners stand in."""
    col = me.color_attributes.get('Col') or me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    dirs = hemisphere(samples)
    # Bulk copies: touching mesh attributes one element at a time is quadratic in Blender.
    def bulk(items, field, n, kind='f'):
        buf = array(kind, [0]) * (len(items) * n); items.foreach_get(field, buf); return buf
    co, corner, no = bulk(me.vertices, 'co', 3), bulk(me.loops, 'vertex_index', 1, 'i'), bulk(me.corner_normals, 'vector', 3)
    color = bulk(col.data, 'color', 4)
    points = [Vector(co[i:i + 3]) for i in range(0, len(co), 3)]
    faces = [tuple(p.vertices) for p in me.polygons]
    tree = BVHTree.FromPolygons(points, faces, epsilon=0) if ao else None
    floor = min((v.y for v in points), default=0)
    cache, li = {}, 0

    def open_at(p, n):
        t = n.orthogonal().normalized(); b = n.cross(t)
        hit = 0.0
        for x, y, z in dirs:
            d = t * x + b * y + n * z
            far = tree.ray_cast(p, d, reach)[3]
            if far is None and ground and d.y < -0.02:
                g = (floor - p.y) / d.y
                far = g if g < reach else None
            if far is not None: hit += 1 - (max(far, 0.0) / reach) ** 0.7 * 0.75
        return max(0.0, 1 - hit / len(dirs))
    for face in faces:
        middle = None
        center = sum((points[i] for i in face), Vector()) / len(face)
        for vi in face:
            value = 1.0
            if ao:
                n = Vector(no[li * 3:li * 3 + 3])
                key = (vi, round(n.x, 1), round(n.y, 1), round(n.z, 1))
                value = cache.get(key)
                if value is None: value = cache[key] = open_at(points[vi] + n * 0.004 + (center - points[vi]) * 0.02, n)
                if inside and value < .5:
                    if middle is None:
                        up = (points[face[1]] - points[face[0]]).cross(points[face[-1]] - points[face[0]])
                        up = up.normalized() if up.length > 1e-12 else n
                        up = up if up.dot(n) > 0 else n
                        middle = [open_at(center + up * .004, up), up]
                    shown = (open_at(points[vi].lerp(center, .4) + middle[1] * .004, middle[1]) + middle[0]) / 2
                    k = max(0.0, min(1.0, (.55 * shown - value) / (.25 * shown + 1e-6)))
                    value += k * (.92 * shown - value)
            for c in range(3): color[li * 4 + c] = color[li * 4 + c] * (0.3 + 0.7 * value) if tinted else value
            if not tinted: color[li * 4 + 3] = 1
            li += 1
    assert li == len(corner)
    col.data.foreach_set('color', color)
    me.color_attributes.active_color = col
    me.color_attributes.render_color_index = list(me.color_attributes).index(col)

def wear_edges(me, mats, wide=.03, metals=('plastic', 'iron', 'dark')):
    """Marks the narrow cut edges of plates, for the finish to show bare metal there. The fourth channel is 1 on every other piece,
    so anything below it means wear. Set `worn` on the Mesh to have it."""
    col = me.color_attributes['Col']
    edges = {}
    for p in me.polygons:
        for k in p.edge_keys: edges.setdefault(k, []).append(p.index)
    v, polys = [Vector(q.co) for q in me.vertices], [(p.normal.copy(), p.center.copy()) for p in me.polygons]
    color = array('f', [0]) * (len(col.data) * 4); col.data.foreach_get('color', color)
    for p in me.polygons:
        if mats[p.material_index] not in metals or len(p.vertices) != 4: continue
        a, b, c, d = [v[i] for i in p.vertices]
        ks = [tuple(sorted((p.vertices[i], p.vertices[(i + 1) % 4]))) for i in range(4)]
        e0, e1 = ((a - b).length + (c - d).length) / 2, ((b - c).length + (d - a).length) / 2
        # The two long edges of a cut edge, and the faces beyond them, which have to fall away from it on both sides.
        across, long, pair = (e1, e0, (ks[0], ks[2])) if e0 > e1 else (e0, e1, (ks[1], ks[3]))
        if across > wide or long < across * 2: continue
        falls = 0
        for k in pair:
            for q in edges[k]:
                if q == p.index: continue
                away = polys[q][1] - v[k[0]]
                if polys[q][0].dot(p.normal) < .95 and away.dot(p.normal) < 1e-5: falls += 1
        if falls < 2: continue
        for i in p.loop_indices:
            color[i * 4 + 3] = .25
    col.data.foreach_set('color', color)


def srgb(h):
    c = [(h >> s & 255) / 255 for s in (16, 8, 0)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear(); DONE.clear()

def clear():
    """Forget the objects already exported, keeping the materials."""
    for ob in DONE: bpy.data.objects.remove(ob)
    DONE.clear()

def export(path):
    """Writes everything finished to one file, which takes its place only when it is whole: a game may be reading the old one."""
    from pack import pack_glb
    whole, path = path, path[:-4] + '.part.glb'
    for ob in DONE: bpy.context.scene.collection.objects.link(ob)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=False, export_normals=True, export_texcoords=any(ob.data.uv_layers for ob in DONE),
        export_tangents=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False, export_skins=False, export_morph=False,
        export_meshopt_compression_enable=False)
    lightmap = sys.modules.get('lightmap')
    pack_glb(path, lightmap.COPIES if lightmap else {})
    os.replace(path, whole)
