"""Makes clothes fit the figure.

Recipes for clothes are written on a tailor's dummy: a stand of simple solids that is never built and never seen, on which a hat
is a lathe and a breastplate a loft. It is only for measuring, and is not what anybody looks like. The dummy's measurements are
below, in one place, and docs/adding-an-outfit.md has them in a table. They never change. When a recipe is built, every point of
it is carried from the dummy to the same place on the figure of figure_body.py: what lay on the dummy's temple lies on the
figure's temple, and what stood 2 cm off it still does.

An item says how it goes over with `fit`, in `@item('back/rocket', 'torso', fit='firm')`:

  'soft'  Point by point, so that it takes the figure's shape. For all that is worn close to the body.
  'firm'  Moved in one piece, so that it keeps its own shape. For what is held, and packs and wings.
  'own'   Not at all: the recipe is written on the figure itself, with `arm`, `grip` and the rest from figure_body.py.

Without a `fit` it goes by the slot, as in WAY.
"""
import math
from kit import bmesh, Matrix, Vector
from parts_shared import at, rot
import figure_body as B
from figure_shapes import Zoned

# ---------------------------------------------------------------- the dummy
HEAD_R, CHIN, CROWN = .19, 1.2, 1.535
SHOULDER, SPLAY, REACH, SLEEVE = (.3, 1.09), 9, .52, .095
HIP, THIGH = (.13, .55), (.117, .115)
CHEST = (.7, 1.17)  # from the waist to the shoulders, and half the width and depth at either end
CHEST_W, CHEST_D = (.255, .2), (.135, .115)
PELVIS, PELVIS_Y = (.255, .137), (.56, .71)
PIVOT = dict(wingL=(-.06, 1.05, .15), wingR=(.06, 1.05, .15), key=(0, .95, .13))

WAY = dict(held='firm', crest='firm', back='firm', glider='own', gear='own')
# Longer edges than this are divided first, so that a flat plate can take the figure's shape.
FINE = .06
# Heights of the dummy's leg and the same places on the figure's, whose boots are taller.
LEG = [(0, 0), (.04, .05), (.1, .27), (.16, .3), (.55, .6), (.65, .69)]


def arm(s):
    """The dummy's shoulder, leaning with its arm."""
    return at(s * SHOULDER[0], SHOULDER[1], 0) @ rot('Z', s * SPLAY)


def side(bone):
    return -1 if bone.endswith('L') else 1


def beyond(v, a, b):
    """A place across the body: in proportion inside it, and as far off its surface as before outside."""
    return v * b / a if abs(v) < a else math.copysign(b + abs(v) - a, v)


def on_head(p):
    a, r = math.atan2(p.x, -p.z), math.hypot(p.x, p.z)
    up = p.y - CROWN
    y = B.CROWN + up * ((B.CROWN - B.CHIN) / (CROWN - CHIN) if up < 0 else 1.06)
    R = B.around(a, y)
    r = r * R / HEAD_R if r < HEAD_R else R + (r - HEAD_R) * 1.08
    return Vector((math.sin(a) * r, y, -math.cos(a) * r))


def on_chest(p):
    (a, b), lo, hi = CHEST, B.WIDTH[0][0], B.WIDTH[-1][0]
    k = max(0, min(1, (p.y - a) / (b - a)))
    y = lo + k * (hi - lo) + (p.y - a if p.y < a else p.y - b if p.y > b else 0)
    x = beyond(p.x, CHEST_W[0] + (CHEST_W[1] - CHEST_W[0]) * k, B.between(B.WIDTH, y))
    return Vector((x, y, beyond(p.z, CHEST_D[0] + (CHEST_D[1] - CHEST_D[0]) * k, B.front(x, y))))


def on_hips(p):
    (a, b), (lo, hi) = PELVIS_Y, B.HIPS
    k = max(0, min(1, (p.y - a) / (b - a)))
    y = lo + k * (hi - lo) + (p.y - a if p.y < a else p.y - b if p.y > b else 0)
    return Vector((beyond(p.x, PELVIS[0], B.PELVIS[0]), y, beyond(p.z, PELVIS[1], B.PELVIS[1])))


def on_leg(s):
    def go(p):
        x = beyond(abs(p.x) - HIP[0], THIGH[0], B.THIGH[0])
        return Vector((s * (.118 + x), B.between(LEG, p.y) + min(0, p.y), beyond(p.z, THIGH[1], B.THIGH[1])))
    return go


def on_arm(s):
    new, old, k = B.arm(s), arm(s).inverted(), .103 / SLEEVE

    def go(p):
        q = old @ p
        return new @ Vector((q.x * k, q.y * (B.REACH / REACH if q.y < 0 else k), q.z * k))
    return go


def moved(bone):
    """Where a stiff thing goes, as one matrix."""
    s = side(bone)
    if bone.startswith(('hand', 'arm')):
        return B.grip(s) @ (arm(s) @ at(0, -REACH, -.01)).inverted()
    if bone.startswith('leg'):
        return at(s * (.118 - HIP[0]), B.HIP[1] - HIP[1], 0)
    if bone in PIVOT:
        return Matrix.Translation(Vector(B.PIVOT[bone]) - Vector(PIVOT[bone]))
    # On the back, the shoulders and the head it keeps its distance to the top of what it is on.
    return dict(
        torso=at(0, B.WIDTH[-1][0] - CHEST[1], .02),
        hips=at(0, B.HIPS[1] - PELVIS_Y[1], 0),
        head=at(0, B.CROWN - CROWN, 0),
    ).get(bone, Matrix.Identity(4))


def fitted(bone, way):
    """What carries a point from the dummy to the figure, or None."""
    if way == 'own': return None
    if way == 'firm' or bone.startswith(('hand', 'wing', 'key')):
        M = moved(bone)
        return lambda p: M @ p
    if bone.startswith('leg'): return on_leg(side(bone))
    if bone.startswith('arm'): return on_arm(side(bone))
    return dict(head=on_head, torso=on_chest, hips=on_hips)[bone]


def divide(part, longest):
    """Halves edges until none is longer. What bends with the body needs points to bend at."""
    for _ in range(4):
        long = [e for e in part.edges if e.calc_length() > longest]
        if not long: return
        wide = [f for f in part.faces if len(f.verts) > 4 and any(e.calc_length() > longest for e in f.edges)]
        if wide: bmesh.ops.triangulate(part, faces=wide)
        long = [e for e in part.edges if e.calc_length() > longest]
        bmesh.ops.subdivide_edges(part, edges=long, cuts=1, use_grid_fill=True)


class Fitted(Zoned):
    """A mesh that a recipe draws on the dummy and that comes out on the figure."""

    def __init__(self, bone, way='soft'):
        super().__init__()
        self.carry = fitted(bone, way)
        self.bends = way == 'soft' and not bone.startswith(('hand', 'wing', 'key'))

    def add(self, part, mat='plastic', matrix=None, smooth=True):
        if self.carry:
            if matrix is not None:
                if matrix.to_3x3().determinant() < 0:
                    bmesh.ops.reverse_faces(part, faces=part.faces[:])
                part.transform(matrix)
                matrix = None
            if self.bends: divide(part, FINE)
            for v in part.verts: v.co = self.carry(v.co)
        super().add(part, mat, matrix, smooth)


def way(name, fit=None):
    """How an item goes over to the figure: what it says itself, or else what its slot does."""
    return fit or WAY.get(name.split('/')[0], 'soft')


def piece(name, bone, draw, fit='soft', reach=.35):
    """A part of somebody's kit, such as football pads, drawn on the dummy like clothes."""
    m = Fitted(bone, fit)
    draw(m)
    m.finish(name, origin=B.PIVOT[bone], samples=32, reach=reach)
