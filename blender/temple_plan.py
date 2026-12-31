"""The temple's measurements, in meters: +x east, +y up, +z out of the front door. The walls that are drawn and the boxes
that are bumped into both come from here, so they cannot disagree. Nothing here needs Blender."""

FLOOR = .14
HALL = (-11, 11, -8.5, 11.5)  # x0, x1, z0, z1 inside
VAULT = (.3, 12.3, -20.5, -10.5)
DAIS = (4.3, 8.3, -17.5, -13.5)
DAIS_TOP = FLOOR + .28
NICHE = (-10.5, -.7, FLOOR, FLOOR + 5.6)  # x0, x1, y0, y1
NICHE_BACK = -9.2
ENTRY = (-3, 3, 0, FLOOR + 7)
GATE = (4.55, 8.05, 0, 5.04)  # the way to the vault: the door stands .1 deep in its slot, and its top is flush when sunk
GATE_AT = -9.3
WIDE = 13.5  # outside of the long walls
BACK = -22
FACE = 15.6  # the front, between the towers
AISLE, AISLE_TOP = 8.2, 8.9  # under and over the side roofs
HIGH, HIGH_TOP = 12.6, 13.4  # the raised middle and the space across the back
CELL, CELL_TOP = 7.14, 7.9  # the vault's roof
RISE = 12.6  # outside of the raised part across the back of the hall
NAVE_IN, NAVE_OUT = 4.75, 5.75
CROSS_IN, CROSS_OUT = -3.2, -2.2
BEAM = 7.5
COLUMN_X, COLUMN = 5.25, .7
COLUMN_Z = (9, 5.1, 1.2, -2.7)
# x0, x1, z0, z1. The sun through the first crosses the hall between two columns and comes down on the floor of the east aisle.
OCULUS = (-10.45, -4.85, -7.4, -4.6)
MOON = (5.25, 7.35, -7.35, -5.25)
SKYLIGHT = (4.8, 7.8, -17, -14)
WINDOW = (9.35, 11.5)  # the windows of the raised middle: from, to
WINDOWS = ((5.95, 8.15), (2.05, 4.25), (-1.85, .35))  # along z, one over each gap between columns
PYLON = ((6.3, 16.9, 11.5, 17.5), (7.35, 15.85, 12.45, 16.4), 15.2)  # the gate tower on the east: x0, x1, z0, z1 at the foot and at the top, and how high
GATE_TOP = 11.2  # of the wall between the towers, under its cornice
GATE_HALF = 6.75
SUNK = .3  # how deep the squares of a painted ceiling go
APRON = (4.9, 23)
CURB = (4.9, 5.9, 17.35, 23, .9)  # x0, x1, z0, z1, height
POST = (4.75, 6.25, 21.5, 23, 1.6)
PORTAL = (3, 4.55, 16.27)  # the frame around the entrance: x0, x1, how far out


def minus(rect, holes):
    """What is left of a rectangle (u0, u1, v0, v1) around its holes, as rectangles."""
    left = [rect]
    for a0, a1, b0, b1 in holes:
        out = []
        for u0, u1, v0, v1 in left:
            if a0 >= u1 or a1 <= u0 or b0 >= v1 or b1 <= v0:
                out.append((u0, u1, v0, v1))
                continue
            if b0 > v0: out.append((u0, u1, v0, b0))
            if b1 < v1: out.append((u0, u1, b1, v1))
            lo, hi = max(v0, b0), min(v1, b1)
            if a0 > u0: out.append((u0, a0, lo, hi))
            if a1 < u1: out.append((a1, u1, lo, hi))
        left = out
    return left


def tiers(n=5):
    """The leaning tower on the east as `n` boxes, each as wide as it is at its foot."""
    (x0, x1, z0, z1), (u0, u1, w0, w1), top = PYLON
    at = lambda a, b, k: a + (b - a) * k / n
    return [(at(x0, u0, k), at(x1, u1, k), top * k / n, top * (k + 1) / n, at(z0, w0, k), at(z1, w1, k)) for k in range(n)]


# The paved terrace before the front: half its width, and where it starts and ends; then the road from it to the stair.
TERRACE = 28, 17, 58
ROAD = 3.4, 60


def solids(all_=True):
    """Every box that stops somebody, as (x0, x1, y0, y1, z0, z1). Without `all_`, only what is solid through and through, for
    the light: its ceilings start above the squares that are cut into them, and its towers lie within their leaning faces."""
    out = []
    add = lambda *b: out.append(b)
    both = lambda x0, x1, *r: (add(x0, x1, *r), add(-x1, -x0, *r))
    hx, hz0, hz1 = HALL[1], HALL[2], HALL[3]
    vx0, vx1, vz0, vz1 = VAULT
    up = 0 if all_ else SUNK
    # The ground goes down a little way, so that nobody is caught on an edge.
    add(-WIDE, WIDE, -.5, FLOOR, BACK, FACE)
    add(-APRON[0], APRON[0], -.5, FLOOR, FACE, APRON[1])
    add(-TERRACE[0], TERRACE[0], -.5, FLOOR, *TERRACE[1:])
    add(-ROAD[0], ROAD[0], -.5, FLOOR, TERRACE[2], ROAD[1])
    both(hx, WIDE, FLOOR, AISLE_TOP, vz1, hz1)
    both(ENTRY[1], GATE_HALF, FLOOR, GATE_TOP + (1.3 if all_ else 0), hz1, FACE)
    add(ENTRY[0], ENTRY[1], ENTRY[3] + up, GATE_TOP + (1.3 if all_ else 0), hz1, FACE)
    if all_:
        for t in tiers(): both(*t)
        (_, _, _, _), (u0, u1, w0, w1), top = PYLON
        both(u0 - .7, u1 + .7, top + .3, top + 1.5, w0 - .7, w1 + .7)
    else:
        for (x0, x1, y0, y1, z0, z1), (u0, u1, _, _, w0, w1) in zip(tiers(), tiers()[1:] + [(*PYLON[1][:2], 0, 0, *PYLON[1][2:])]): both(u0, u1, y0, y1, w0, w1)
    # The wall between the hall and the vault, around the niche and the doorway.
    add(-hx, NICHE[0], FLOOR, HIGH_TOP, NICHE_BACK, hz0)
    add(-hx, NICHE[1], FLOOR, HIGH_TOP, vz1, NICHE_BACK)
    add(NICHE[0], NICHE[1], NICHE[3], HIGH_TOP, NICHE_BACK, hz0)
    add(NICHE[1], GATE[0], FLOOR, HIGH_TOP, vz1, hz0)
    add(GATE[0], GATE[1], GATE[3], HIGH_TOP, vz1, hz0)
    add(GATE[1], hx, FLOOR, HIGH_TOP, vz1, hz0)
    both(hx, RISE, AISLE_TOP, HIGH_TOP, vz1, CROSS_OUT)
    # Behind it: solid on the west, the vault on the east.
    add(-WIDE, vx0, FLOOR, CELL_TOP, BACK, vz1)
    add(vx1, WIDE, FLOOR, CELL_TOP, BACK, vz1)
    add(vx0, vx1, FLOOR, CELL_TOP, BACK, vz0)
    for x0, x1, z0, z1 in minus((vx0, vx1, vz0, vz1), [SKYLIGHT]): add(x0, x1, CELL, CELL_TOP, z0, z1)
    both(NAVE_IN, NAVE_OUT, BEAM, HIGH_TOP, CROSS_IN, hz1)
    both(NAVE_OUT, hx, BEAM, HIGH_TOP, CROSS_IN, CROSS_OUT)
    both(NAVE_OUT, hx, AISLE + up, AISLE_TOP, CROSS_OUT, hz1)
    add(-NAVE_IN, NAVE_IN, HIGH + up, HIGH_TOP, CROSS_IN, hz1)
    for x0, x1, z0, z1 in minus((-hx, hx, hz0, CROSS_IN), [OCULUS, MOON]): add(x0, x1, HIGH + up, HIGH_TOP, z0, z1)
    if not all_: return out
    # The dais in two steps, and what the tablet floats over.
    add(DAIS[0] - .55, DAIS[1] + .55, FLOOR, FLOOR + .14, DAIS[2] - .55, DAIS[3] + .55)
    add(*DAIS[:2], FLOOR, DAIS_TOP, *DAIS[2:])
    cx, cz = (DAIS[0] + DAIS[1]) / 2, (DAIS[2] + DAIS[3]) / 2
    add(cx - .45, cx + .45, DAIS_TOP, DAIS_TOP + .42, cz - .45, cz + .45)
    both(PORTAL[0], PORTAL[1], 0, 8.5, FACE, PORTAL[2])
    add(SKYLIGHT[0], SKYLIGHT[1], CELL_TOP, CELL_TOP + .3, *SKYLIGHT[2:])  # its bars keep people out
    for s in (-1, 1):
        for z in COLUMN_Z: add(s * COLUMN_X - COLUMN, s * COLUMN_X + COLUMN, FLOOR, BEAM, z - COLUMN, z + COLUMN)
    for x in (vx0, vx1 - .7):  # corner columns in the vault
        for z in (vz0, vz1 - .7): add(x, x + .7, FLOOR, CELL, z, z + .7)
    # The foot of the walls.
    both(WIDE, WIDE + .42, 0, 1.1, BACK - .42, hz1)
    add(-WIDE, WIDE, 0, 1.1, BACK - .42, BACK)
    # The great cornices, which are the parapets of the roofs behind them.
    lip = lambda x: (x + .35, x + 1)
    both(*lip(WIDE), AISLE_TOP - .2, AISLE_TOP + 1, vz1, hz1)
    both(*lip(WIDE), CELL_TOP - .2, CELL_TOP + 1, BACK - 1, vz1)
    add(-WIDE - .4, WIDE + .4, CELL_TOP - .2, CELL_TOP + 1, BACK - 1, BACK - .35)
    both(NAVE_OUT, NAVE_OUT + .6, HIGH_TOP, HIGH_TOP + 1, CROSS_OUT, hz1)
    both(RISE, RISE + .6, HIGH_TOP, HIGH_TOP + 1, vz1 - .6, CROSS_OUT + .6)
    both(NAVE_OUT + .6, RISE, HIGH_TOP, HIGH_TOP + 1, CROSS_OUT, CROSS_OUT + .6)
    add(-RISE, RISE, HIGH_TOP, HIGH_TOP + 1, vz1 - .6, vz1)
    both(CURB[0], CURB[1], 0, CURB[4], CURB[2], POST[2])
    both(POST[0], POST[1], 0, POST[4], POST[2], POST[3])
    # The sun that comes up over the gate.
    add(-4.3, 4.3, GATE_TOP + 1.3, GATE_TOP + 1.85, FACE - .8, FACE + .2)
    add(-4.6, 4.6, GATE_TOP + 1.85, GATE_TOP + 3.4, FACE - .6, FACE)
    add(-2.6, 2.6, GATE_TOP + 3.4, GATE_TOP + 5, FACE - .6, FACE)
    return out


def boxes():
    """The same as centers and half sizes, the way the game wants them."""
    r = lambda v: int(v) if round(v, 3) == int(v) else round(v, 3)
    return [
        [r((x0 + x1) / 2), r((y0 + y1) / 2), r((z0 + z1) / 2), r((x1 - x0) / 2), r((y1 - y0) / 2), r((z1 - z0) / 2)]
        for x0, x1, y0, y1, z0, z1 in solids()
    ]


# How far off each is drawn in full and at all, how big it is, and what of it is solid.
PROPS = {
    'obelisk': ([60, 420], 5, [[0, .35, 0, 1.2, .35, 1.2], [0, 4.9, 0, .72, 4.2, .72]]),
    'brazier': ([40, 220], 1, [[0, .75, 0, .46, .75, .46]]),
    'firebowl': ([45, 300], 2, [[0, .75, 0, .72, .75, .72]]),
    'guardian': ([70, 380], 4, [[0, .45, 0, 1.4, .45, 1.9], [0, 1.6, .1, 1.05, 1.1, 1.5], [0, 3.6, -.9, 1.05, .9, .7], [0, 5.4, -.8, .5, .9, .5]]),
    'sunlion': ([55, 320], 2, [[0, .3, 0, .75, .3, 1.7], [0, 1.0, -.35, .5, .4, 1.1], [0, 1.75, .75, .6, .9, .6]]),
    'sunmast': ([70, 600], 9, [[0, .3, 0, .4, .3, .4], [0, 8.5, 0, .16, 8.5, .16]]),
    'urn': ([40, 200], 1, [[0, .65, 0, .42, .65, .42]]),
    'lowjar': ([30, 90], 1, [[0, .32, 0, .3, .32, .3]]),
    'offering': ([35, 90], 1, [[0, .5, 0, .87, .5, .5]]),
    'coffer': ([35, 90], 1, [[0, .42, 0, .62, .42, .42]]),
    'hoard': ([35, 90], 2, [[0, .17, 0, 1.2, .17, .8], [0, .45, 0, .75, .2, .5]]),
    'sunlamp': ([40, 110], 2, []),
    'sunlampLong': ([40, 110], 6, []),
}


def beams():
    """Where the sun comes in through the roof, as it falls at the temple: x0, x1, height, z0, z1, and how far it goes. The roof
    is thick, and the sun comes from the low corner, so each opening lets less through than it is wide."""
    out = []
    for (x0, x1, z0, z1), low, thick, long in ((OCULUS, HIGH, HIGH_TOP - HIGH, 25), (MOON, HIGH, HIGH_TOP - HIGH, 11), (SKYLIGHT, CELL, CELL_TOP - CELL, 10)):
        out.append([round(x0 + thick * 1.42, 2), x1, low, round(z0 + thick * .99, 2), z1, long])
    return out


def seen():
    """What of the outside can be seen from the rooms: the way in, and every opening in the roof and the high walls."""
    out = [[-3.7, 3.7, 0, 7.4, HALL[3] - .1, PORTAL[2]]]
    for (x0, x1, z0, z1), low, high in ((OCULUS, HIGH, HIGH_TOP + 1), (MOON, HIGH, HIGH_TOP + 1), (SKYLIGHT, CELL, CELL_TOP + .4)): out.append([x0 - .3, x1 + .3, low, high, z0 - .3, z1 + .3])
    for s in (-1, 1): out += [[*sorted((s * NAVE_IN, s * (NAVE_OUT + .2))), WINDOW[0] - .2, WINDOW[1] + .2, a - .2, b + .2] for a, b in WINDOWS]
    return [[round(v, 2) for v in b] for b in out]


def data():
    """What the game is told. The outside and the rooms are two models at the same place: the rooms are drawn in full only from
    near by, and the outside only from afar while somebody is deep indoors and none of it is in view."""
    x0, x1, y0, y1, z0, z1 = HALL[0], VAULT[1], 0, HIGH, VAULT[2], HALL[3]
    sites = {
        'temple': {'draw': [230, 700], 'size': 30, 'blocks': boxes(), 'within': {'box': [x0, x1, y0, y1, z0, 6], 'seen': seen()}},
        'templeInside': {'draw': [30, 400], 'size': 30, 'blocks': [], 'box': [x0, x1, y0, y1, z0, z1]},
    }
    for name, (draw, size, blocks) in PROPS.items(): sites[name] = {'draw': draw, 'size': size, 'blocks': blocks}
    lit = lambda site, name: {'site': site, 'map': [f'{name}-map', f'{name}-map-half'], 'points': f'{name}-points'}
    return {
        'pack': 'temple',
        'sites': sites,
        'finds': ['tablet'],
        'doors': {'templeDoor': {'size': [3.5, 5, .5], 'sinks': 4.9}},
        'light': {'at': 'sunstone-temple', 'of': [lit('temple', 'temple'), lit('templeInside', 'temple-inside')], 'air': 'temple-air', 'beams': beams()},
    }


def write(path):
    """Plain JSON with two spaces, and each block on a line of its own, as Prettier leaves them."""
    import json, os, re
    text = json.dumps(data(), indent=2)
    text = re.sub(r'\[\s+(-?[\d.]+(?:,\s+-?[\d.]+)*)\s+\]', lambda m: '[' + re.sub(r',\s+', ', ', m[1]) + ']', text)
    text = re.sub(r'\[\s+(\[[^\[\]]*\])\s+\]', r'[\1]', text)
    text = re.sub(r'\[\s+("[^"]*"(?:,\s+"[^"]*")*)\s+\]', lambda m: '[' + re.sub(r',\s+', ', ', m[1]) + ']', text)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as f: f.write(text + '\n')
