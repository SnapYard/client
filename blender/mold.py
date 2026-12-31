"""Tapered castings, cut gems and curved horns in game space.
All dimensions are radii about a center line, so sockets can stay fixed while the outline changes.
"""

from kit import *
from parts_shared import at, rot

I = Matrix.Identity(4)


def scale(x, y, z):
    return Matrix.Diagonal((x, y, z, 1))


def shell(m, rings, mat='plastic', matrix=I, smooth=True):
    """Skin rings with the same number of samples. Always face out, including on mirrored pieces."""
    b = bmesh.new()
    rows = [[b.verts.new(matrix @ Vector(v)) for v in ring] for ring in rings]
    n = len(rows[0])
    for bottom, top in zip(rows, rows[1:]):
        for i in range(n):
            b.faces.new((bottom[i - 1], top[i - 1], top[i], bottom[i]))
    for row in (rows[0], rows[-1]):
        face = b.faces.new(row)
        for edge in face.edges:
            edge.smooth = False
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    m.add(b, mat, smooth=smooth)


def loft(m, rows, mat='plastic', matrix=I, seg=12, roundness=1, smooth=True):
    """Stack cross sections of (y, half-width, depth, optional center-z, center-x).
    Roundness 1 makes an oval. Lower values give the soft square corners of molded toys.
    """

    def soft(v):
        return math.copysign(abs(v) ** roundness, v)

    rim = [(soft(math.cos(i * math.tau / seg)), soft(math.sin(i * math.tau / seg))) for i in range(seg)]

    def row(y, w, d, z=0, x=0):
        return [(x + a * w, y, z + b * d) for a, b in rim]

    shell(m, [row(*r) for r in rows], mat, matrix, smooth)


def sweep(m, knots, mat='plastic', matrix=I, seg=9, smooth=True):
    """A bent, tapered horn or ribbon. Keep the cross-sections from twisting around bends."""
    points = [Vector(p[:3]) for p in knots]
    rings = []
    left = None
    for i, (p, knot) in enumerate(zip(points, knots)):
        tangent = (points[min(len(points) - 1, i + 1)] - points[max(0, i - 1)]).normalized()
        if left is None:
            left = Vector((1, 0, 0)) if abs(tangent.x) < .93 else Vector((0, 0, 1))
        deep = tangent.cross(left).normalized()
        left = deep.cross(tangent).normalized()
        w = knot[3]
        d = knot[4] if len(knot) > 4 else w
        rings.append(
            [
                p + left * (math.cos(i * math.tau / seg) * w) + deep * (math.sin(i * math.tau / seg) * d)
                for i in range(seg)
            ]
        )
    shell(m, rings, mat, matrix, smooth)


def jewel(m, radius, mat='plastic', matrix=I, seg=7):
    """A crystal with a girdle, cut crown and small table. Points up."""
    r = radius
    loft(
        m,
        [
            (-.52 * r, .32 * r, .32 * r),
            (-.08 * r, r, r),
            (.06 * r, r, r),
            (.45 * r, .68 * r, .68 * r),
            (.57 * r, .42 * r, .42 * r),
        ],
        mat,
        matrix,
        seg,
        smooth=False,
    )
