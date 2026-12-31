"""The shapes that the figure is molded from: flat-sided and rounded solids, fingers and the press stud at its joints."""
from kit import *

HEXAGON = [(.5, -1), (1, 0), (.5, 1), (-.5, 1), (-1, 0), (-.5, -1)]
OCTAGON = [(.6, -1), (1, -.52), (1, .52), (.6, 1), (-.6, 1), (-1, .52), (-1, -.52), (-.6, -1)]


class Zoned(Mesh):
    """Everything drawn takes the current zone unless told otherwise."""

    zone = 'main'

    def add(self, part, mat='plastic', matrix=None, smooth=True):
        # Mirrored pauldrons, wing halves and blades must still face out.
        if matrix is not None and matrix.to_3x3().determinant() < 0:
            bmesh.ops.reverse_faces(part, faces=part.faces[:])
        super().add(part, self.zone if mat == 'plastic' else mat, matrix, smooth)


def power(v, p):
    return math.copysign(abs(v) ** p, v)


def skin(m, rings, mat='plastic', matrix=None, bevel=0, seg=3, angle=.16):
    """Joins rings of points, from the lowest up, and closes both ends. Edges sharper than `angle` are beveled."""
    b = bmesh.new()
    rows = [[b.verts.new(p) for p in r] for r in rings]
    n = len(rows[0])
    for p, q in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            b.faces.new((p[i], q[i], q[j], p[j]))
    b.faces.new(rows[0])
    b.faces.new(rows[-1][::-1])
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    if bevel:
        e = [e for e in b.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > angle]
        bmesh.ops.bevel(b, geom=e, offset=bevel, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    m.add(b, mat, matrix)


def facet(m, rows, sides=OCTAGON, bevel=.012, mat='plastic', matrix=None, seg=0):
    """A flat-sided solid: an outline seen from above through each (y, half width, half depth, z). A broad bevel is round and
    a narrow one a single cut."""
    skin(
        m, [[Vector((x * w, y, z * d + (o[0] if o else 0))) for x, z in sides] for y, w, d, *o in rows],
        mat, matrix, bevel, seg or (2 if bevel > .0075 else 1),
    )


def bend(line, r=.3, n=3):
    """Rounds the corners of a line a little, so that knuckles stay knuckles."""
    line = [Vector(p) for p in line]
    out = [line[0]]
    for a, b, c in zip(line, line[1:], line[2:]):
        p, q = b.lerp(a, r), b.lerp(c, r)
        out += [p.lerp(b, t).lerp(b.lerp(q, t), t) for t in (i / n for i in range(n + 1))]
    return out + [line[-1]]


def digit(m, M, line, half, thick, wide=(1, 0, 0), taper=.94, tip=.019, seg=14, square=3.2):
    """A finger along a line: `half` its width, measured along `wide`, half its thickness, how slim it gets, and a round tip."""
    path = bend(line)
    end = (path[-1] - path[-2]).normalized()
    far = [0]
    for a, b in zip(path, path[1:]):
        far.append(far[-1] + (b - a).length)
    rows = [(p, 1 + (taper - 1) * f / far[-1]) for p, f in zip(path, far)]
    rows += [(path[-1] + end * tip * math.sin(a), taper * max(.03, math.cos(a)) ** .75) for a in (.4, .75, 1.1, 1.35, 1.57)]
    side, rings = Vector(wide), []
    for i, (p, k) in enumerate(rows):
        along = end if i >= len(path) else (path[min(len(path) - 1, i + 1)] - path[max(0, i - 1)]).normalized()
        side = (side - along * side.dot(along)).normalized()
        up = along.cross(side)
        rings.append([
            p + side * power(math.cos(a), 2 / square) * half * k + up * power(math.sin(a), 2 / square) * thick * k
            for a in (j / seg * math.tau for j in range(seg))
        ])
    b = bmesh.new()
    rings = [[b.verts.new(p) for p in r] for r in rings]
    for p, q in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            b.faces.new((p[i], q[i], q[j], p[j]))
    b.faces.new(rings[0])
    b.faces.new(rings[-1][::-1])
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    m.add(b, matrix=M)


def snap(m, M, r, base='plastic', cap='steel'):
    """The press stud at a joint: a molded cup, a dark gap and a domed cap with a socket. Its y axis points out."""
    m.lathe(
        [(r, -.02), (r, .012), (r * .95, .02), (r * .84, .022), (r * .8, .016), (r * .8, .004)],
        20, base, M,
    )
    m.lathe([(r * .8, .006), (0, .006)], 20, 'dark', M)
    k = r * .7
    m.lathe(
        [(k * .93, .004), (k, .013), (k * .95, .022), (k * .78, .031), (k * .5, .034), (k * .4, .03), (k * .37, .02), (0, .019)],
        20, cap, M,
    )
