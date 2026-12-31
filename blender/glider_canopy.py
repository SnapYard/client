"""The Reed Canopy: a glider woven like a basket. Ten flat gores of cane between ten ribs, on a rim of small bricks, with a
capped vent at the crown. It has no halves: it closes around its middle like an umbrella (`FURLED` in src/render/figure/wing.ts).
"""
from kit import *
from figure_body import BAR
from gliders import hand_bar
from parts import at, rot
from wardrobe_shapes import item, polar, soften

KEEL = 2.3  # the lowest edge of the rim, which the fold closes on
GORES, TURN = 10, 36
RIBS = [TURN / 2 + TURN * i for i in range(GORES)]
FLAT = math.cos(math.radians(TURN / 2))  # how much nearer the middle of a side is than its corners
# The bends of a rib, from the rim to the crown: (out, up).
BEND = [(1.73, 2.42), (1.75, 2.72), (1.65, 3.08), (1.36, 3.41), (.86, 3.66), (.27, 3.79)]
# Between two bends: how many upright stakes a gore has there, and what each strand of reed is, from the lowest up.
WEAVE = [
    (3, ['reed', 'straw', 'reed', 'straw']),
    (3, ['straw', 'reed', 'straw', 'straw', 'reed']),
    (3, ['straw', 'main', 'trim', 'main', 'straw', 'reed']),
    (2, ['straw', 'straw', 'reed', 'straw', 'straw', 'reed', 'straw']),
    (1, ['reed', 'straw', 'reed', 'straw', 'reed', 'straw', 'reed']),
]


def strand(b, corner, out, ends, edge, open_ends=False):
    """One plate of the weave on the middle of the cloth, thickest along its middle. `ends` and `edge` are how far its slopes
    reach in from its short and its long sides. It has no back, which the plate on the other side hides."""
    low = [b.verts.new(p) for p in corner]
    along, up = corner[1] - corner[0], corner[3] - corner[0]
    k, e = min(.45, ends / along.length), min(.3, edge / up.length)
    at_ = lambda u, v: corner[0].lerp(corner[1], u).lerp(corner[3].lerp(corner[2], u), v) + out
    top = [b.verts.new(at_(u, v)) for u, v in ((k, e), (1 - k, e), (1 - k, 1 - e), (k, 1 - e))]
    faces = [top] + [[low[i], low[(i + 1) % 4], top[(i + 1) % 4], top[i]] for i in range(4) if not (open_ends and i % 2 == 0)]
    for f in faces:
        n = (f[1].co - f[0].co).cross(f[2].co - f[0].co)
        b.faces.new(f if n.dot(out) > 0 else f[::-1])


def weave(m):
    """Every strand goes in front of one stake and behind the next, and the strand above it the other way about."""
    made = {}
    piece = lambda mat: made.setdefault(mat, bmesh.new())
    for g in range(GORES):
        row = 0
        for t, (stakes, strands) in enumerate(WEAVE):
            foot, head = ([polar(*p, g * TURN + s) for s in (-TURN / 2, TURN / 2)] for p in BEND[t:t + 2])
            out = (head[0] - foot[0]).cross(foot[1] - foot[0]).normalized()
            out = out if out.dot(foot[0] + foot[1] - Vector((0, 5, 0))) > 0 else -out
            point = lambda u, v: foot[0].lerp(foot[1], u).lerp(head[0].lerp(head[1], u), v)
            at_stake = [(k + .5) / stakes for k in range(stakes)]
            for i, mat in enumerate(strands):
                v0, v1 = i / len(strands), (i + 1) / len(strands)
                for side in (1, -1):
                    # Behind these stakes, so that they show, and the strand's plates end there.
                    behind = [u for k, u in enumerate(at_stake) if (k + row + (side > 0)) % 2]
                    cuts = [0] + behind + [1]
                    for u0, u1 in zip(cuts, cuts[1:]):
                        corner = [point(u, v) for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))]
                        strand(piece(mat), corner, out * side * .027, .1, .02)
                    for u in behind:
                        w = .024 / (foot[1] - foot[0]).length
                        corner = [point(u + x, v) for x, v in ((-w, v0), (w, v0), (w, v1), (-w, v1))]
                        strand(piece('cane'), corner, out * side * .015, .01, 0, True)
                row += 1
    for mat, b in made.items():
        dyed = mat in ('main', 'trim')
        if dyed:
            m.zone = mat
        m.add(b, 'plastic' if dyed else mat)


def rib(m, a, path, section, mat):
    """A bent cane: its cross section is (across, out), carried along (out, up) bends."""
    b = bmesh.new()
    side = polar(1, 0, a + 90)
    rings = []
    for i, (r, y) in enumerate(path):
        p, q = path[max(0, i - 1)], path[min(len(path) - 1, i + 1)]
        d = Vector((q[0] - p[0], q[1] - p[1])).normalized()
        rings.append([b.verts.new(polar(r + d.y * o, y - d.x * o, a) + side * x) for x, o in section])
    for p, q in zip(rings, rings[1:]):
        for i in range(len(section)):
            j = (i + 1) % len(section)
            b.faces.new((p[i], p[j], q[j], q[i]))
    b.faces.new(rings[0])
    b.faces.new(rings[-1])
    soften(b, 0)
    m.add(b, mat, smooth=False)


def hoop(m, section, mat='plastic', bevel=.008):
    """A ten-sided ring with its corners at the ribs. `section` is its four (out, up) corners there."""
    b = bmesh.new()
    rows = [[b.verts.new(polar(r, y, a)) for r, y in section] for a in RIBS]
    for p, q in zip(rows, rows[1:] + rows[:1]):
        for i in range(4):
            j = (i + 1) % 4
            b.faces.new((p[i], p[j], q[j], q[i]))
    soften(b, bevel, 1, .7)
    m.add(b, mat, smooth=False)


def ring(m, r, y0, y1, deep, mat='plastic', bevel=.008):
    """An upright hoop: `r` is to a corner, outside."""
    hoop(m, [(r, y0), (r, y1), (r - deep, y1), (r - deep, y0)], mat, bevel)


def binding(m, i):
    """A cane around the outside and the inside of the cloth where it bends, square to it."""
    (r, y), (r0, y0), (r1, y1) = BEND[i], BEND[i - 1], BEND[i + 1]
    d = ((Vector((r, y)) - Vector((r0, y0))).normalized() + (Vector((r1, y1)) - Vector((r, y))).normalized()).normalized()
    hoop(
        m, [(r + d.y * o + d.x * u, y - d.x * o + d.y * u) for o, u in ((.038, -.017), (.038, .017), (-.04, .017), (-.04, -.017))],
        'cane', 0,
    )


def rim(m):
    """Small bricks end to end, on a plate that stands out below them, and a post under every rib."""
    R = 1.88
    m.zone = 'trim'
    ring(m, R + .015, KEEL, KEEL + .05, .16)
    ring(m, R - .06, KEEL + .04, KEEL + .185, .05, 'cane', 0)
    near = R * FLAT
    long = R * math.sin(math.radians(TURN / 2)) - .085
    for g in range(GORES):
        T = rot('Y', -g * TURN)
        w = 2 * long / 3
        m.zone = 'main'
        for i in range(3):
            x = -long + i * w
            m.box(x + .004, x + w - .004, KEEL + .05, KEEL + .2, -near, -near + .125, bevel=.009, seg=1, matrix=T)
            for k in (.25, .75):
                m.lathe([(.047, 0), (.047, .024), (.04, .031), (0, .031)], 12, matrix=T @ at(x + w * k, KEEL + .2, -near + .062))
        P = rot('Y', -RIBS[g])
        m.box(-.085, .085, KEEL + .05, KEEL + .235, -R - .012, -R + .15, bevel=.012, seg=1, matrix=P)
        m.zone = 'trim'
        m.lathe([(.05, 0), (.05, .026), (.042, .034), (0, .034)], 14, matrix=P @ at(0, KEEL + .143, -R - .012) @ rot('X', -90))


def crown(m):
    """A lid on short posts over the vent, and the hub that the ribs meet in."""
    y = BEND[-1][1]
    m.zone = 'trim'
    ring(m, .4, y - .012, y + .045, .16)
    for a in RIBS:
        m.box(-.022, .022, y + .03, y + .125, -.335, -.29, 'cane', bevel=0, matrix=rot('Y', -a))
    m.zone = 'main'
    m.cyl(.43, y + .115, y + .175, GORES, bevel=.014)
    m.cyl(.3, y + .175, y + .235, GORES, bevel=.014)
    m.zone = 'trim'
    m.cyl(.17, y + .235, y + .28, 20, bevel=.01)
    m.zone = 'main'
    m.stud(0, y + .28, 0, 20)
    # Seen from below
    m.cyl(.3, y - .1, y - .03, GORES, bevel=.012)
    m.zone = 'trim'
    m.cyl(.17, y - .145, y - .1, 20, bevel=.01)
    m.zone = 'main'
    m.lathe([(0, 0), (.09, 0), (.1, .01), (.1, .06)], 20, matrix=at(0, y - .2, 0))


@item('glider/reed-canopy', 'glider')
def _(m, _b):
    m.inside = True  # the corners of the hoops lie under the ribs, and must not darken all of a hoop
    weave(m)
    bar = [(-.036, -.05), (.036, -.05), (.036, .03), (.02, .05), (-.02, .05), (-.036, .03)]
    for a in RIBS:
        rib(m, a, [(1.74, KEEL + .1)] + BEND, bar, 'cane')
    for i in range(1, len(BEND) - 1):
        binding(m, i)
    rim(m)
    crown(m)
    # The hand bar and its lines
    hand_bar(m, .024, 'cane')
    for s in (-1, 1):
        m.zone = 'main'
        m.cyl(.033, -.06, .06, 14, bevel=.006, matrix=at(s * .385, *BAR) @ rot('Z', 90))
        m.zone = 'trim'
        m.ball(.042, matrix=at(s * .53, *BAR), seg=14, rings=8)
        for a in (18, 54, 90, 126, 162):
            foot = polar(1.8, KEEL + .004, s * a)
            m.rod((s * .53, *BAR), foot, .0115, 'dark', 6)
            m.cyl(.036, -.03, .006, 10, bevel=.006, matrix=Matrix.Translation(foot))
