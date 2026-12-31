"""Gives every face of a finished model its place in the baked light. There are two kinds of place, by the size of the face:

  - Big plain faces lie in a picture that is wrapped around the model: a lightmap. Faces that look the same way (along x, y or z,
    forwards or back) and lie next to each other make a chart, which keeps its shape and its scale. No two charts overlap, and
    there is a margin around each, so that light never runs from one onto another, even in the smaller copies of the picture that
    the game draws from farther off.
  - Small faces, of which carved and inlaid ornament has thousands, would each need a margin many times their own size. Their
    light is kept at their points instead, and runs evenly from one to the next. Points of a thing that are close together and
    face the same way share one. These faces get the material `ornament`. Things that are alike in shape and color, but for
    where they stand and a turn by quarters, are written to the file once: `src/render/copies.ts` puts them back.

A model says `ornament` for what it knows to be ornament. The rest is sorted here: anything in `ornament` with an edge longer
than LONG texels goes to the picture, and anything whole that has no edge longer than SHORT leaves it. What moves or shines by
itself (LIVE) has no place in either. Nothing here is about one model."""
import math
from collections import defaultdict
from itertools import product
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from kit import hemisphere, material

MARGIN = 2  # texels around each chart
LONG, SHORT = 12, 7  # texels
CELL = 1.2  # texels between points that keep light of their own
LIVE = ('glow', 'flame', 'cloth', 'glass', 'lava')
WIDE = 512  # points in a row of the picture they are kept in
# What `unwrap` found out, by the name of each object: how many texels a side its picture has, where its points are, which way
# they face, and how far apart they are.
LAID = {}
# Each model with all its repeats, and what the file holds instead of them: how many rows of points there are, and for every copy
# the first point of the thing it repeats, how many points that has, its quarter turns, its own first point, and how far it moves.
WHOLE, COPIES = {}, {}
ACROSS = ((2, 1), (0, 2), (0, 1))  # the two directions that a chart that faces x, y or z lies along


class Shape:
    """A finished object's faces, in the game's meters (y up)."""
    def __init__(self, ob):
        me = self.me = ob.data
        co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        self.points = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
        n = np.empty(len(me.polygons) * 3, np.float32); me.polygons.foreach_get('normal', n); n = n.reshape(-1, 3)
        self.normals = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1)
        self.faces = [tuple(p.vertices) for p in me.polygons]
        self.starts = np.array([p.loop_start for p in me.polygons])
        slots = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', slots)
        self.slots, self.names = slots, [m.name.split('.')[0] for m in me.materials]
        self.corners = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', self.corners)
        sizes = np.array([len(f) for f in self.faces])
        self.owner = np.repeat(np.arange(len(self.faces)), sizes)  # of each corner
        follow = np.arange(len(self.corners)) + 1
        follow[self.starts + sizes - 1] = self.starts
        at = self.points[self.corners]
        self.edge = np.zeros(len(self.faces)); np.maximum.at(self.edge, self.owner, np.linalg.norm(at - at[follow], axis=1))
        self.middles = np.stack([np.bincount(self.owner, at[:, k], len(self.faces)) for k in range(3)], 1) / sizes[:, None]


def unseen(shape, ask, reach=.2):
    """Faces shut in by others all around: backs of walls, and what is behind an ornament. They get no room in the picture."""
    points = [Vector(p) for p in shape.points]
    # Only ways that lead well away from the face: along it, one could look a long way between a wall and its backing.
    tree, dirs = BVHTree.FromPolygons(points, shape.faces, epsilon=0), [d for d in hemisphere(24) if d[2] > .7]
    out = np.zeros(len(shape.faces), bool)
    for i in np.flatnonzero(ask):
        face = shape.faces[i]
        n = Vector(shape.normals[i])
        if n.length < .5: out[i] = True; continue
        t = n.orthogonal().normalized(); b = n.cross(t)
        middle = sum((points[v] for v in face), Vector()) / len(face)
        # Looked at every hand's breadth, or a wide face of which only a strip shows would be left in the dark.
        rim = [points[v] for v in face]
        if len(face) < 9: rim = [p.lerp(q, k / n_) for p, q in zip(rim, rim[1:] + rim[:1]) for n_ in (min(24, max(1, math.ceil((q - p).length / .12))),) for k in range(n_)]
        spots = [middle] + [p.lerp(middle, k) for p in rim for k in ((.03, .12, .3, .55, .8) if len(face) < 9 else (.05, .3))]
        out[i] = not any(tree.ray_cast(p + n * .003, t * x + b * y + n * z, reach)[3] is None for p in spots for x, y, z in dirs)
    return out


def overlap(p, q, gap=2e-3):
    """Whether two flat convex shapes cover any of the same place."""
    for a, b in ((p, q), (q, p)):
        for i in range(len(a)):
            (x0, y0), (x1, y1) = a[i], a[(i + 1) % len(a)]
            nx, ny = y0 - y1, x1 - x0
            size = math.hypot(nx, ny)
            if size < 1e-7: continue
            nx, ny = nx / size, ny / size
            pa, pb = [x * nx + y * ny for x, y in a], [x * nx + y * ny for x, y in b]
            if max(pa) <= min(pb) + gap or max(pb) <= min(pa) + gap: return False
    return True


def groups(count, edges):
    """Which of the things that are joined to each other each one is in."""
    root = list(range(count))
    def find(i):
        while root[i] != i: root[i] = root[root[i]]; i = root[i]
        return i
    for a, b in edges:
        a, b = find(a), find(b)
        if a != b: root[max(a, b)] = min(a, b)
    out = defaultdict(list)
    for i in range(count): out[find(i)].append(i)
    return list(out.values())


def near(box, step):
    """Pairs of flat shapes whose boxes touch. `step` is the size of the cells they are sorted into, along each way that counts."""
    cells = defaultdict(list)
    for i, b in enumerate(box):
        for c in product(*(range(math.floor((b[k * 2] - .003) / c), math.floor((b[k * 2 + 1] + .003) / c) + 1) for k, c in enumerate(step))): cells[c].append(i)
    out = set()
    for c in cells.values():
        for n, i in enumerate(c):
            p = box[i]
            for j in c[n + 1:]:
                q = box[j]
                if all(p[k * 2] <= q[k * 2 + 1] + 2e-3 and q[k * 2] <= p[k * 2 + 1] + 2e-3 for k in range(len(step))): out.add((i, j))
    return sorted(out)


def charts(shape, take):
    """The faces of each chart, and the axis it faces."""
    out = []
    way = np.argmax(np.abs(shape.normals) * (1, 1.002, 1.001), axis=1)
    side = np.take_along_axis(shape.normals, way[:, None], 1)[:, 0] > 0
    for axis in range(3):
        a, b = ACROSS[axis]
        for sign in (False, True):
            ids = np.flatnonzero((way == axis) & (side == sign) & take)
            flat = [[(float(shape.points[v][a]), float(shape.points[v][b])) for v in shape.faces[i]] for i in ids]
            deep = [[float(shape.points[v][axis]) for v in shape.faces[i]] for i in ids]
            box = [(min(x for x, _ in f), max(x for x, _ in f), min(y for _, y in f), max(y for _, y in f), min(d), max(d)) for f, d in zip(flat, deep)]
            joined = [(i, j) for i, j in near(box, (1, 1, .25)) if not overlap(flat[i], flat[j])]
            beside = defaultdict(list)
            for i, j in joined: beside[i].append(j)
            for group in groups(len(ids), joined):
                # Where one lies in front of another in the same chart, they go to different sheets.
                clash, parts = defaultdict(set), [group]
                for p, q in near([box[i][:4] for i in group], (.5, .5)) if len(group) > 1 else ():
                    p, q = group[p], group[q]
                    if overlap(flat[p], flat[q]): clash[p].add(q); clash[q].add(p)
                if clash:
                    sheet, rank = {}, {i: n for n, i in enumerate(group)}
                    for i in group:
                        taken = {sheet.get(j) for j in clash[i]}
                        sheet[i] = next(k for k in range(len(taken) + 1) if k not in taken)
                    parts = [[group[k] for k in part] for part in groups(len(group), [(rank[i], rank[j]) for i in group for j in beside[i] if sheet[i] == sheet[j]])]
                for part in parts: out += [(axis, [int(ids[i]) for i in one]) for one in filled(part, flat, box)]
    return out


def sort(shape, density, ob):
    """Which faces go to the picture and which to points, and how fine the light is at each."""
    fine = np.array([density(p, n, ob) for p, n in zip(shape.middles, shape.normals)])
    kinds = np.array(shape.names)[shape.slots]
    lit = ~np.isin(kinds, LIVE)
    # The longest edge of each whole thing: all that shares corners.
    root, first = np.arange(len(shape.points)), shape.corners[shape.starts][shape.owner]
    while True:
        low = np.minimum(root[shape.corners], root[first])
        new = root.copy(); np.minimum.at(new, shape.corners, low); np.minimum.at(new, first, low)
        new = new[new]
        if (new == root).all(): break
        root = new
    whole = root[shape.corners[shape.starts]]
    longest = np.zeros(len(shape.points)); np.maximum.at(longest, whole, shape.edge * fine)
    small = lit & np.where(kinds == 'ornament', shape.edge * fine <= LONG, longest[whole] <= SHORT) | (kinds == 'rock')
    def slot(name):
        if name not in shape.names: shape.me.materials.append(material(name)); shape.names.append(name)
        return shape.names.index(name)
    slots = np.where(kinds == 'rock', shape.slots, np.where(small, slot('ornament'), np.where(lit & (kinds == 'ornament'), slot('plastic'), shape.slots))).astype(np.int32)
    shape.me.polygons.foreach_set('material_index', slots); shape.me.update()
    return lit & ~small, small, fine


def whole(shape, take):
    """The corners of each connected thing among some of the faces, in the order of the faces. Points in the same place count as one."""
    _, weld = np.unique(np.rint(shape.points * 2000).astype(np.int64), axis=0, return_inverse=True)
    at, first = weld.ravel()[shape.corners], None
    first = at[shape.starts][shape.owner]
    mine = take[shape.owner]
    root = np.arange(at.max() + 1)
    while True:
        low = np.minimum(root[at], root[first])
        new = root.copy(); np.minimum.at(new, at[mine], low[mine]); np.minimum.at(new, first[mine], low[mine])
        new = new[new]
        if (new == root).all(): break
        root = new
    ids = np.flatnonzero(mine)
    thing = root[first[ids]]
    order = np.argsort(thing, kind='stable')
    return np.split(ids[order], np.flatnonzero(np.diff(thing[order])) + 1) if len(ids) else []


def turned(p, times):
    """Points turned about the upright axis by quarters."""
    for _ in range(times): p = np.stack([p[:, 2], p[:, 1], -p[:, 0]], 1)
    return p


def repeats(shape, things):
    """For each thing the first one that has its very shape and colors, how many quarter turns bring that one round to it, and
    how far apart they are."""
    color = np.empty(len(shape.me.loops) * 4, np.float32); shape.me.color_attributes['Col'].data.foreach_get('color', color)
    color = np.rint(color.reshape(-1, 4) * 255).astype(np.int32)
    seen, out = defaultdict(list), []
    for n, ids in enumerate(things):
        p = shape.points[shape.corners[ids]].astype(np.float64); middle = p.mean(0); p = p - middle
        kinds = tuple(np.diff(np.flatnonzero(np.diff(shape.owner[ids], prepend=-1)), append=len(ids)))
        key = kinds, color[ids[:1]].tobytes()
        found = None
        for m, q, mid, col in seen[key]:
            if not (col == color[ids]).all(): continue
            for turn in range(4):
                if np.abs(turned(q[:3], turn) - p[:3]).max() < 6e-4 and np.abs(turned(q, turn) - p).max() < 6e-4: found = m, turn, middle - turned(mid[None], turn)[0]; break
            if found: break
        if not found: seen[key].append((n, p, middle, color[ids])); found = n, 0, np.zeros(3)
        out.append(found)
    return out


def share(shape, small, fine):
    """The points that keep light of their own, and which of them each corner of a small face reads. Each thing has a run of
    points to itself, and things of the same shape have the same points in the same order: a file then needs the shape once."""
    things = whole(shape, small)
    if not things: return np.zeros((0, 3)), np.zeros((0, 3)), np.zeros(0), np.zeros(0, int), np.zeros(0, int), [], []
    same = repeats(shape, things)
    n = np.empty(len(shape.me.loops) * 3, np.float32); shape.me.corner_normals.foreach_get('vector', n); n = n.reshape(-1, 3)
    n = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1)
    read, count = [], []
    for ids, (first, *_) in zip(things, same):
        if first < len(read): read.append(read[first]); count.append(count[first]); continue
        p, way, cell = shape.points[shape.corners[ids]], np.rint(n[ids] * 1.6), CELL / fine[shape.owner[ids]]
        flat = way / np.maximum(np.linalg.norm(way, axis=1), 1)[:, None]
        grid, deep = np.floor((p - p.min(0)) / cell[:, None] + .25), np.floor((p * flat).sum(1) / (cell * .4))
        _, which = np.unique(np.concatenate([way, grid, deep[:, None]], 1).astype(np.int64), axis=0, return_inverse=True); which = which.ravel()
        # Numbered as they come up, which packs smallest.
        _, at, which = np.unique(which, return_index=True, return_inverse=True)
        rank = np.empty(len(at), int); rank[np.argsort(at)] = np.arange(len(at))
        read.append(rank[which.ravel()]); count.append(len(at))
    # Things that stand together have their light together in the file, for it is much alike.
    middles = np.array([shape.points[shape.corners[ids]].mean(0) for ids in things])
    k, wind = np.floor((middles - middles.min(0)) * 2).astype(np.int64), np.zeros(len(things), np.int64)
    for bit in range(12):
        for axis in range(3): wind |= (k[:, axis] >> bit & 1) << (bit * 3 + axis)
    start, total = np.zeros(len(things), int), 0
    for i in np.argsort(wind, kind='stable'): start[i] = total; total += count[i]
    corners, which = np.concatenate(things), np.concatenate([r + s for r, s in zip(read, start)])
    p, f = shape.points[shape.corners[corners]], shape.owner[corners]
    # A little way in from the corner of its face, where it is not in the crack beside it.
    to = shape.middles[f] - p
    p = p + to * np.minimum(.25, .015 / np.maximum(np.linalg.norm(to, axis=1), 1e-6))[:, None]
    middle = np.stack([np.bincount(which, p[:, a], total) for a in range(3)], 1) / np.bincount(which, minlength=total)[:, None]
    # The one nearest the middle of those that share stands for them all.
    order = np.lexsort((np.linalg.norm(p - middle[which], axis=1), which))
    best = order[np.unique(which[order], return_index=True)[1]]
    copies = [(start[m], count[m], turn, start[i], away) for i, (m, turn, away) in enumerate(same) if m != i]
    return p[best], n[corners][best], (CELL / fine[f])[best], corners, which, copies, [things[i] for i, (m, *_) in enumerate(same) if m != i]


def once(ob, shape, extra, before, rows):
    """Takes the repeats out of what is written to the file, and notes where they belong. The bake gets the model with all of them."""
    import bmesh
    copies, gone = extra
    WHOLE[ob.name] = shape.me
    COPIES[ob.name] = rows, [(a + before, n, turn, b + before, away) for a, n, turn, b, away in copies]
    if not copies: return
    out = np.zeros(len(shape.faces), bool)
    for ids in gone: out[shape.owner[ids]] = True
    b = bmesh.new(); b.from_mesh(shape.me); b.faces.ensure_lookup_table()
    bmesh.ops.delete(b, geom=[b.faces[i] for i in np.flatnonzero(out)], context='FACES')
    ob.data = shape.me.copy(); b.to_mesh(ob.data); b.free()


def filled(group, flat, box):
    """Cuts a chart in two for as long as most of its rectangle is empty, as with the edge that runs around a roof."""
    x0, x1 = min(box[i][0] for i in group), max(box[i][1] for i in group)
    y0, y1 = min(box[i][2] for i in group), max(box[i][3] for i in group)
    whole = (x1 - x0) * (y1 - y0)
    area = sum(abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(flat[i], flat[i][1:] + flat[i][:1]))) / 2 for i in group)
    if len(group) < 2 or whole < .8 or area > whole * .5: return [group]
    k = 0 if x1 - x0 > y1 - y0 else 2
    order = sorted(group, key=lambda i: (box[i][k] + box[i][k + 1], i))
    mids = [box[i][k] + box[i][k + 1] for i in order]
    cut = max(range(1, len(order)), key=lambda n: (mids[n] - mids[n - 1]) * min(n, len(order) - n) ** .5)
    return filled(order[:cut], flat, box) + filled(order[cut:], flat, box)


def shelves(sizes, order, size):
    """Lays rectangles in rows, the tallest first. None if they do not fit."""
    x = y = row = 0
    at = [None] * len(sizes)
    for i in order:
        w, h = sizes[i]
        if x + w > size: x, y, row = 0, y + row, 0
        if w > size or y + h > size: return None
        at[i] = (x, y); x += w; row = max(row, h)
    return at


INSIDE, HIGH_UP, OUTSIDE, ROOF, FAR = 20, 14, 9.5, 5, 1.2


def by_rooms(rooms):
    """The rule for how fine the light is, in texels to a meter: the most inside the pack's rooms up to where somebody looks
    closely, fewer above that and outside, fewest on roofs that only a pilot sees and on the far model (`name@1`)."""
    def density(p, n, ob):
        if ob.name.endswith('@1'): return FAR
        x, y, z = p
        for x0, x1, y0, y1, z0, z1 in rooms:
            # A little past the walls, for the faces of things set into them.
            if x0 - .3 < x < x1 + .3 and y0 - .3 < y < y1 + .3 and z0 - .3 < z < z1 + .3: return INSIDE if y < y0 + 6.5 else HIGH_UP
        return ROOF if n[1] > .5 and y > 5 else OUTSIDE
    return density


def unwrap(objects, size, density):
    """Gives the near and the far model of a landmark a layer of UVs: for big faces in one square picture, `size` texels a side,
    and for small ones the middle of a texel of their own in a picture of points. `density(point, normal, object)` says how many
    texels to a meter something deserves. All charts are scaled alike to fill the picture, and what they get is given back."""
    rects, plans, before = [], [], 0
    for ob in objects:
        shape = Shape(ob)
        big, small, fine = sort(shape, density, ob)
        big &= ~unseen(shape, big)
        at, facing, apart, corners, which, *extra = share(shape, small, fine)
        LAID[ob.name] = size, at, facing, apart
        plans.append((ob, shape, corners, which + before, extra, before)); before += len(at)
        for axis, faces in charts(shape, big):
            a, b = ACROSS[axis]
            p = shape.points[sorted({v for f in faces for v in shape.faces[f]})]
            low, high = p.min(0), p.max(0)
            normal = np.zeros(3); normal[axis] = np.sign(shape.normals[faces[0]][axis])
            rects.append((ob, shape, axis, faces, low[a], low[b], high[a] - low[a], high[b] - low[b], density((low + high) / 2, normal, ob)))
    fit, low, high = None, .1, 4.0
    for _ in range(16):
        k = (low + high) / 2
        # The first and last texels lie half in the chart, so that its edges are read from their middles.
        sizes = [(max(2, math.ceil(r[6] * r[8] * k) + 1) + 2 * MARGIN, max(2, math.ceil(r[7] * r[8] * k) + 1) + 2 * MARGIN) for r in rects]
        at = shelves(sizes, sorted(range(len(rects)), key=lambda i: (-sizes[i][1], -sizes[i][0], i)), size - 4)
        if at: fit, low = (k, sizes, at), k
        else: high = k
    if not fit: raise SystemExit(f'{len(rects)} charts do not fit in the picture: more of the model has to be `ornament`')
    k, sizes, at = fit
    rows, lie = max(1, math.ceil(before / WIDE)), {}
    for ob, shape, corners, which, *_ in plans:
        # Whatever is never seen reads one dark texel in the corner that no chart uses.
        uv = lie[ob.name] = np.full((len(shape.me.loops), 2), 1 - 1.5 / size, np.float32)
        # The first row of points is the top one of their picture.
        if len(corners): uv[corners] = np.stack([(which % WIDE + .5) / WIDE, 1 - (which // WIDE + .5) / rows], 1)
    for (ob, shape, axis, faces, u0, v0, _, _, d), (x, y) in zip(rects, at):
        a, b = ACROSS[axis]
        for f in faces:
            i = shape.starts[f] + np.arange(len(shape.faces[f])); p = shape.points[list(shape.faces[f])]
            lie[ob.name][i] = np.stack([x + MARGIN + .5 + (p[:, a] - u0) * d * k, y + MARGIN + .5 + (p[:, b] - v0) * d * k], 1) / size
    for ob, shape, _, _, extra, start in plans:
        shape.me.uv_layers.new(name='light').data.foreach_set('uv', lie[ob.name].ravel())
        once(ob, shape, extra, start, rows)
    used = sum(w * h for w, h in sizes) / size ** 2
    print(f'-- {objects[0].name}: {len(rects)} charts on {used:.0%} of the picture, {INSIDE * k:.1f} texels to a meter inside and {OUTSIDE * k:.1f} outside; {before} points for {sum(len(p[2]) for p in plans)} corners of ornament, of which {sum(len(i) for p in plans for i in p[4][1]) / max(1, sum(len(p[2]) for p in plans)):.0%} are repeats', flush=True)
    return k
