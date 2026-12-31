"""The skirt under the sun barge: a white and gold sponson that closes around a pair of large hover pads.

It covers the pads from the middle of their housing up, and its shoulder rises on both sides to meet the hull's bilge.
The solid shapes are in src/core/catalog/barque-dress.ts.
"""
from parts_shared import *
from mold import shell as skin

# Half the length and half the breadth of its outline in studs, and how square the outline is.
ACROSS, ALONG, SQUARE = 4.78, 2.98, 3.5
TOP = 2 * PLATE


def around(a, inset):
    """A point of the outline, drawn in by some studs, as (x, z)."""
    soft = lambda v, k: math.copysign(abs(v) ** (2 / SQUARE), v) * (k - inset) * STUD
    return soft(math.cos(a), ACROSS), soft(math.sin(a), ALONG)


def shoulder(m, side, D):
    """The mound beside the hull. It runs straight over the pads' outer studs, sinks into the bilge and dies away at both ends."""
    rings = []
    for z in (-2.75, -2.6, -2.42, -2.22, -2.05, 0, 2.05, 2.22, 2.42, 2.6, 2.75) if D else (-2.75, -2.42, -2.05, 2.05, 2.42, 2.75):
        k = max(0, min(1, (2.75 - abs(z)) / .7))
        k = k * k * (3 - 2 * k)
        edge = (ACROSS - .16) * (1 - (abs(z) / (ALONG - .1)) ** SQUARE) ** (1 / SQUARE)
        inner = min(edge - .3, 2.95 + .65 * k)
        ring = [(inner, TOP - .04), (edge, TOP - .04)]
        for f in (0, .25, .5, .75, 1) if D else (0, .5, 1):
            ring.append((edge + (inner - edge) * f, TOP - .014 + k * .25 * (.35 * f + .65 * f * f)))
        # On inside the hull, which draws in where a bow or a stern begins.
        ring.append((min(edge - .4, inner - .5 * k), TOP - .014 + k * .25))
        rings.append([(side * x * STUD, y, z * STUD) for x, y in ring])
    skin(m, rings, 'plastic')


def barque_skirt(m, d, D):
    n = 40 if D else 16
    turns = [(i + .5) / n * math.tau for i in range(n + 1)]

    def band(section, mat):
        """A molding all the way around. `section` gives (inset in studs, height)."""
        skin(m, [[(x, y, z) for q, y in section for x, z in (around(a, q),)] for a in turns], mat)
    if D:
        band([(.4, .004), (.12, 0), (.05, .018), (.05, .05), (.12, .07), (.4, .07)], 'gold')
        band([(.4, .06), (.13, .06), (.02, .095), (0, .15), (.02, .21), (.13, .245), (.4, .245)], 'plastic')
        band([(.4, .235), (.1, .235), (.05, .25), (.1, .268), (.4, .268)], 'gold')
    else:
        band([(.4, 0), (.05, 0), (.05, .07), (.4, .07)], 'gold')
        band([(.4, .06), (.02, .07), (.02, .24), (.4, .24)], 'plastic')
        band([(.4, .235), (.06, .235), (.06, .268), (.4, .268)], 'gold')

    # The rim that lies under the hull's floor, and the shoulders beside it.
    band([(1, TOP - .034), (.16, TOP - .034), (.16, TOP - .014), (1, TOP - .014)], 'plastic')
    for side in (-1, 1):
        shoulder(m, side, D)
    # Cut stones around the cheek, like those of the hull's band. They sit between the points of the outline, which keeps the shading clean.
    step = math.tau / 40
    for a in [q + s * k * step for q, ks in ((0, (0, 1)), (.25, (0, 1, 3)), (.5, (0, 1)), (.75, (0, 1, 3))) for q in (q * math.tau,) for k in ks for s in ((-1, 1) if k else (1,))]:
        x, z = around(a, 0)
        p = Vector((x, .152, z))
        # Square to the outline.
        g = Vector((math.copysign((abs(x) / STUD / ACROSS) ** (SQUARE - 1) / ACROSS, x), 0, math.copysign((abs(z) / STUD / ALONG) ** (SQUARE - 1) / ALONG, z))).normalized()
        t = Vector((0, 1, 0)).cross(g)
        for long, tall, out, mat in ((.105, .058, .014, 'enamel'), (.05, .028, .024, 'gold')):
            rings = [[p + g * o + q * k for q in (t * long, Vector((0, tall, 0)), -t * long, Vector((0, -tall, 0)))] for o, k in ((-.012, 1), (out - .004, 1), (out, .86))]
            skin(m, rings, mat, smooth=False)
    studs(m, d, 10 if D else 5)
