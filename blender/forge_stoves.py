"""The three stoves that heat the furnace's wind: tall, domed, banded with brass, with a fire door each, a walkway along them and
one main that carries what they heat."""
from forge_kit import *
from forge_plan import *
from forge_furnace import ladder
from forge_walls import Z0, deck, rail

AT_Z = -21.0, -17.3, -13.6
X, R = 1.85, 1.5
MAIN = 4.0, 9.75  # x and height of the pipe that joins them
WALK = 6.6


def stove(c, z, k):
    P = at(X, FLOOR, z)
    c.turned(P, [(1.82, 0), (1.82, .55), (1.74, .62), (1.74, .7)], 28, 'coping2'); c.turned(P, [(1.66, .7), (1.66, 1.05), (R, 1.12)], 28, 'iron2')
    top = 7.9
    c.turned(P, [(R, 1.1), (R, top), (1.42, 8.35), (1.18, 8.85), (.8, 9.22), (.36, 9.4)], 28, ('gun', 'plate', 'gun')[k])
    # Plates: straps up its side, with rivets, and bands around it.
    for i in range(12 if not c.lod else 0):
        a = i * 30 + 15
        G = P @ rot('Y', a)
        if a in (75, 105): continue
        c.bar([(0, 1.1, R + .01), (0, top, R + .01)], .13, .05, 'iron', (1, 0, 0), 0, G)
        for s in (-.13, .13): c.rivets(G, s, 1.6, s, top - .3, .62, R - .005, .05)
    for y, h, o, col in ((1.62, .2, .07, 'iron2'), (2.95, .3, .09, 'iron2'), (3.02, .16, .13, 'brass'), (4.6, .22, .07, 'iron2'), (6.2, .22, .07, 'iron2'), (7.55, .4, .1, 'iron2'), (7.65, .2, .15, 'brass')):
        c.turned(P, [(R - .02, y), (R + o, y + .02), (R + o, y + h - .02), (R - .02, y + h)], 28, col, False)
    for i in range(8 if not c.lod else 0):  # ribs over its dome
        G = P @ rot('Y', i * 45)
        c.bar([(0, top, R + .02), (0, 8.35, 1.44), (0, 8.85, 1.2), (0, 9.22, .82), (0, 9.4, .4)], .12, .06, 'iron2', (1, 0, 0), 0, G)
    c.turned(P, [(.42, 9.3), (.42, 9.5), (.3, 9.55), (.3, 10.1), (.44, 10.14), (.44, 10.3), (0, 10.36)], 16, 'brass')
    # The fire door, toward the hall: an iron box with an arched mouth, bars, and embers.
    T = east_face(X + 1.92, z)
    c.box(X + 1.2, X + 1.92, FLOOR + .1, FLOOR + 2.55, z - .82, z + .82, 'iron2', .05); c.slab(T, -.9, .9, 2.5, 2.72, -.7, .1, 'brass', .03); c.slab(T, -.92, .92, .08, .36, -.7, .1, 'coping2', .04)
    head = [(.46 * math.cos(math.pi * i / 8), 1.45 + .46 * math.sin(math.pi * i / 8)) for i in range(9)]
    c.relief(T, [(-.46, .62), (.46, .62)] + head, .02, 'ember', 0, 0); c.relief(T, [(-.3, .64), (.3, .64), (.22, 1.1), (0, 1.35), (-.22, 1.1)], .035, 'hot', 0, 0)
    for i in range(9):
        a, b = math.pi * (i + .06) / 9, math.pi * (i + .94) / 9
        c.relief(T, [(q * math.cos(t), 1.45 + q * math.sin(t)) for q, t in ((.46, a), (.7, a), (.7, b), (.46, b))], .13, 'brass' if i == 4 else 'gun', .02)
    for s in (-1, 1): c.slab(T, *sorted((s * .46, s * .7)), .5, 1.45, 0, .13, 'gun', .02)
    for u in (-.28, 0, .28): c.slab(T, u - .035, u + .035, .6, 1.45 + math.sqrt(.46 ** 2 - u * u), .06, .1, 'soot', 0)
    for y in (.95, 1.4): c.slab(T, -.46, .46, y - .03, y + .03, .06, .11, 'soot', 0)
    for u in (-.74, .74):
        for y in (.55, 2.3): c.rivet(T, u, y, 0, .06, 'brass')
    # What it is worked by.
    c.gauge(east_face(X + R + .07, z) @ at(0, 4.15, 0), .3, (20, -60, 80)[k])
    V = east_face(X + R + .02, z)
    c.pipe([V @ Vector((-.9, 2.2, -.3)), V @ Vector((-.9, 3.7, .2)), V @ Vector((-.55, 5.4, .02))], .1, 'copper', 8, .5, 'brass', 9); c.handwheel(V @ at(.85, 3.55, -.35), .27, 'red', .42); c.hub(V @ at(.85, 3.55, -.2), .17, .3, 'brass')
    # Its breath goes over to the main.
    c.pipe([(X + .9, MAIN[1] - .1, z), (MAIN[0] - .1, MAIN[1] - .1, z)], .33, 'copper', 14, None, 'brass', 1.2)
    c.handwheel(at(3.15, MAIN[1] + .28, z) @ rot('X', -90), .3, 'red', .3)


def east_face(x, z):
    """A frame on something in the hall that looks east: x runs toward the north."""
    return at(x, FLOOR, z) @ rot('Y', 90)


def stoves(c):
    for k, z in enumerate(AT_Z): stove(c, z, k)
    x, y = MAIN
    c.pipe([(x, y, -12.2), (x, y, -20.4), (7.0, y, -21.2), (8.6, 9.0, -21.7)], .44, 'copper', 16, 1.0, 'brass', 2.6)
    c.turned(at(x, y, -12.2) @ rot('X', 90), [(0, 0), (.44, .0), (.44, .1), (.3, .34), (0, .42)], 16, 'brass')
    for z in (-19.2, -15.4, -12.6): c.bar([(3.75, y - .5, z), (x + .55, y - .5, z)], .14, .12, 'iron2', (0, 0, 1), .2); c.bar([(3.4, y - 1.7, z), (x + .45, y - .5, z)], .1, .1, 'iron2', (0, 0, 1), .2); c.bar([(3.3, y - .5, z), (3.3, WALK + FLOOR - 1.4, z)], .12, .12, 'iron2', (0, 0, 1), .2)
    # The walkway in front of them, and the ladder up to it.
    y, z0, z1 = FLOOR + WALK - 1.2, Z0 + .4, -11.95
    c.box(3.45, 4.3, y - .08, y, z0, z1, 'iron2', .02); c.box(4.2, 4.32, y - .3, y + .02, z0, z1, 'iron', .02); c.box(4.31, 4.34, y - .04, y + .03, z0, z1, 'brass', 0)
    rail(c, (4.24, z1 - .05), (4.24, z0 + .05), y)
    rail(c, (3.45, z1 - .06), (4.2, z1 - .06), y)
    for z in (-22.2, -19.15, -15.45, -12.2): c.bar([(3.2, y - 1.0, z), (4.25, y - .1, z)], .12, .12, 'iron2', (0, 0, 1), .2); c.bar([(3.0, y - .16, z), (4.25, y - .16, z)], .12, .12, 'iron2', (0, 0, 1), .2)
    ladder(c, 3.72, -11.85, FLOOR, y + 1.05, 0)
