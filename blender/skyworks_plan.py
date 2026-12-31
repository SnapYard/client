"""The Skyworks' measurements, in meters: +x east, +y up from the sea's level, +z south, out of the hall's mouth and down the runway. The
hall's middle line is x = 0 and its mouth z = 0. The walls that are drawn and the boxes that are bumped into both come from here, so they
cannot disagree. Nothing here needs Blender. The rock around it is in skyworks_rock.py."""
import math

GROUND, FLOOR = 5.6, 5.74  # the foot of the walls, and the hall's floor: the land itself, forty-one plates up from behind the turntable to the sea
LAID = FLOOR + .018  # what is drawn of the floor, all of it in one plane: over the land, and too little for feet or skids to sink in
HALF, WALL = 13.0, 14.4  # to the inside and the outside of the long walls
BAY, BAYS = 7.7, 7  # a rib stands at the end of each bay
LONG = BAY * BAYS  # 53.9
SPRING, CROWN = FLOOR + 7, FLOOR + 19  # where the vault begins, and the height of its middle
OFF = 2.0  # how far the middle of each side's arc lies over the middle line: the vault is a little pointed
ROUND = HALF + OFF
TALL = (CROWN - SPRING) / math.sqrt(ROUND ** 2 - OFF ** 2)
THICK = 1.1  # of the roof
RIB = .95  # how far a rib comes out from the vault
FRONT = 1.6  # how far the front stands out from the first rib
MOUTH = (11.0, FLOOR + 6.6, FLOOR + 17.2)  # half its width, where its arch springs and how high that goes
PIERS = (10.9, 18.4)  # the towers beside the mouth, from x to x
PIER_TOP = 28.6
GABLE = 31.2

# The windows of the east wall: which bays, how far each side of a bay's middle, the sill and where its arch springs and ends.
WINDOWS = (1, 2, 3, 4, 5)
WINDOW = (2.35, FLOOR + 1.7, FLOOR + 4.6, FLOOR + 6.2)
# The slots in the roof on the side of the sun: which bays, how far each side of the middle, and from where to where around the arc (0 is
# where the vault begins and 1 its middle).
SLOTS = (1, 3, 5)
SLOT = (2.5, .42, .66)

# The shutter between the hall and the bay behind it.
SHUT = -LONG  # the hall's side of that wall
BACK = SHUT - 1.3  # and the bay's
GATE = (21.2, 8.9, .55)  # the shutter: width, height, thickness
GATE_AT = SHUT - .75
OPENING = 10.45, FLOOR + 8.7  # half the width and the top of the hole in the wall
# The bay where the reward stands: half its width, where its round end has its middle, how far it goes back, where its roof begins and ends.
APSE = (11.6, -67.4, -79.0)
APSE_SPRING, APSE_TOP = FLOOR + 7.2, FLOOR + 17.0
APSE_WALL = 1.4
TURN = (0, -65.4, 8.6)  # the turntable: x, z and radius
CRAFT = (9.2, 8.35)  # half the width and half the length around its middle in which nothing stands: the aircraft's, and a stride more

POSTS = tuple((11.0 * math.cos(math.radians(d)), APSE[1] - 11.0 * math.sin(math.radians(d))) for d in (8, 41, 74, 106, 139, 172))  # the lamps along the wall behind it

ROSE = (0, -3.5 * BAY, 5.7)  # the compass rose in the floor
CLEAR = 10.35  # up to eight meters over the floor nothing comes nearer to the middle line than this, for wings go out this way
# The riggers' test bay in the fifth bay of the west side: what of it is solid. Its tray under the crate is too low to stop anybody.
TESTBAY = (
    *((-12.5, -12.3, FLOOR, FLOOR + 4.05, z - .1, z + .1) for z in (-31.58, -34.22)), *((-12.62, -12.44, FLOOR, FLOOR + 4.05, z - .09, z + .09) for z in (-35.4, -37.4)),
    (-13, -12.25, FLOOR + 4.02, FLOOR + 4.54, -37.65, -31.22), *((-12.35, -11.75, FLOOR, FLOOR + h, z - .12, z + .12) for z, h in ((-35.04, .69), (-37.73, .81))),
    (-12.72, -12.12, FLOOR, FLOOR + .6, -30.65, -29.54),
)
# The arms that carry the shutter's rail go up through slots in the wall over its opening: the middle of each, half its width and its top.
ARMS = (-1.405, 2.455), .25, OPENING[1] + 1.5

CENTER = (0, -38)  # where the models have their origin
AT = (10.5, -7.0)  # the hall's own 0, 0 in the destination's meters
MIDDLE = lambda bay: -BAY * (bay + .5)


def arc(u, out=0):
    """A place on the vault as x, y: u goes from -1, the foot on the west side, over 0, the crown, to 1. `out` is meters outwards."""
    s, k = (1 if u >= 0 else -1), 1 - abs(u)
    a = k * math.acos(OFF / ROUND)
    x, y = -OFF + ROUND * math.cos(a), SPRING + TALL * ROUND * math.sin(a)
    if out:
        n = (math.cos(a) * TALL, math.sin(a)); d = math.hypot(*n)
        x += n[0] / d * out; y += n[1] / d * out
        if x < 0: x = 0
    return s * x, y


def vault_over(x, out=0):
    """How high the vault is at x: its underside, or `out` meters over that."""
    x = min(abs(x), HALF + out)
    r = ROUND + out
    return SPRING + (TALL * math.sqrt(max(0, r * r - (x + OFF) ** 2))) + (out * .1 if out else 0)


def mouth(n=24):
    """The line of the hall's mouth from its east foot over the top to the west one, as x, y."""
    h, spring, top = MOUTH
    return [(h * math.cos(t), spring + (top - spring) * math.sin(t) ** .92) for t in (math.pi * i / n for i in range(n + 1))]


def apse(n=18, r=APSE[0]):
    """The wall of the bay from its south-east corner around the back to the south-west one, as x, z."""
    cz = APSE[1]
    return [(r, BACK)] + [(r * math.cos(t), cz - r * math.sin(t)) for t in (math.pi * i / n for i in range(n + 1))] + [(-r, BACK)]


def dome(x, z, out=0):
    """The height of the bay's roof there: a barrel that ends in half a dome."""
    r = APSE[0] + out
    d = math.hypot(x, min(0, z - APSE[1]))
    return APSE_SPRING + (APSE_TOP + out - APSE_SPRING) * math.sqrt(max(0, 1 - (min(d, r) / r) ** 2)) ** .9


# ---------------------------------------------------------------- what stands about
# Name, x, z, how far it is turned, what it is made with, and its solid boxes as (x0, x1, height, z0, z1). None is in the way of wings.
STANDS = (
    ('crates', -11.45, -2.9, 90, {}, ((-13, -11.2, 2.3, -5.5, -.9),)),
    ('drums', -11.85, -6.4, 0, {}, ((-13, -10.55, 1.3, -7.6, -5.5),)),
    ('table', -12.0, -11.6, 90, {}, ((-13, -11.1, 1.35, -13.2, -10.0),)),
    ('dope', -11.5, -15.4, 20, {}, ((-11.9, -11.1, .9, -15.8, -15.0),)),
    ('wing', -11.3, -22.4, 0, {}, ((-12.6, -10.4, 3.1, -28.6, -16.3),)),
    ('instruments', -11.6, -42.4, 90, {}, ((-12.8, -10.9, 1.6, -45.6, -39.2),)),
    ('globe', -11.4, -46.6, 0, {}, ((-12.0, -10.8, 1.7, -47.2, -46.0),)),
    ('weights', -11.95, -50.4, 0, {'s': -1}, ((-13, -10.9, 4.6, -51.9, -48.9),)),
    ('weights', 11.95, -50.4, 0, {'s': 1}, ((10.9, 13, 4.6, -51.9, -48.9),)),
    ('kites', 12.2, -4.0, -90, {}, ((11.2, 13.0, 2.2, -6.6, -1.4),)),
    ('sandbags', 11.9, -7.7, 0, {}, ((11.0, 12.8, .7, -8.4, -7.0),)),
    ('props', 11.7, -11.6, -90, {}, ((10.6, 13.0, 1.7, -14.3, -8.8),)),
    ('hull', 11.7, -19.4, 0, {'scale': .85}, ((10.45, 13.0, 2.1, -22.2, -16.4),)),
    ('engine', 11.62, -28.4, -90, {'scale': .96}, ((10.4, 13.0, 3.2, -30.6, -25.2),)),
    ('bench', 12.0, -34.9, -90, {}, ((11.0, 13.0, 1.0, -37.7, -32.1),)),
    ('bolts', 11.7, -42.2, -90, {}, ((10.6, 13.0, 1.5, -45.0, -39.4),)),
)
WINCH = 8.35, OPENING[1] + 1.4, SHUT + 1.75  # the works of the shutter stand on balconies over it: x on both sides, y and z
# Lamps on brackets, one on each side of every rib but the first: z. And lamps that hang from the crown of the vault.
BRACKETS = tuple(-BAY * k for k in range(1, 7))
BRACKET_Y = FLOOR + 5.0
PENDANTS = tuple(MIDDLE(k) for k in (0, 2, 4, 6))
PENDANT_Y = FLOOR + 12.2
RAIL_Y = FLOOR + 8.6  # how high the crane runs
CRANE_Z = MIDDLE(4) + 1.2
FLAMES_AT = ((11.38, FLOOR + 2.95, -27.05), (11.38, FLOOR + 2.95, -28.0), (11.38, FLOOR + 2.95, -28.95))  # the engine's three burning stacks
BOWLS = ((-13.9, 4.4), (13.9, 4.4))  # the fires before the front: x and z
BOWL_Y = FLOOR + 2.6


# ---------------------------------------------------------------- what is solid
def roof_strips(n=8):
    """The vault in level strips, each as thick as the roof."""
    out = []
    for s in (-1, 1):
        for k in range(n):
            a, b = arc(k / n)[0], arc((k + 1) / n)[0]
            low, high = arc((k + 1) / n)[1], arc((k + .5) / n, THICK)[1]
            out.append((*sorted((s * a, s * b)), low, max(low + .4, high), SHUT, 0))
    return out


def solids():
    """Every box of the building that stops somebody, as (x0, x1, y0, y1, z0, z1)."""
    out = []
    add = lambda *b: out.append(b)
    deep = GROUND - 1
    # There is no box for the floor. The land carries it, for a skid that slides from one box onto the next is thrown up at the joint.
    for s in (-1, 1):
        add(*sorted((s * HALF, s * WALL)), deep, SPRING + .6, SHUT, 0)
        add(*sorted((s * PIERS[0], s * PIERS[1])), deep, PIER_TOP, -1.6, FRONT)  # the towers of the front
        add(*sorted((s * OPENING[0], s * WALL)), FLOOR, SPRING + 7, BACK, SHUT)  # beside the shutter
        add(*sorted((s * APSE[0], s * (APSE[0] + APSE_WALL))), FLOOR, APSE_SPRING + 1, APSE[1], BACK)
        for z in range(1, 8): add(*sorted((s * (HALF - RIB), s * HALF)), FLOOR, SPRING, -BAY * z - .3, -BAY * z + .3)
        add(*sorted((s * 6.2, s * 10.9)), WINCH[1] - .25, WINCH[1] + 3, SHUT, SHUT + 3.4)
    # Over the mouth, in steps under its arch.
    pts = mouth(12)
    for (a, y), (b, w) in zip(pts, pts[1:]): add(b, a, max(y, w) - .1, GABLE - 1.6, 0, FRONT)
    add(-OPENING[0], OPENING[0], OPENING[1], CROWN, BACK, SHUT)
    # The round end of the bay, and its roof.
    ring = apse(24)[1:-1]
    for (a, p), (b, q) in zip(ring, ring[1:]):
        x, z = (a + b) / 2, (p + q) / 2
        d = math.hypot(x, z - APSE[1]); ux, uz = x / d, (z - APSE[1]) / d
        cx, cz = x + ux * 1.0, z + uz * 1.0
        w, t = max(.9, abs(a - b) / 2), max(.9, abs(p - q) / 2)
        add(cx - w, cx + w, FLOOR, APSE_SPRING + 1, cz - t, cz + t)
    for i in range(6):
        for j in range(6):
            x0, x1 = -12 + 4 * i, -8 + 4 * i
            z0, z1 = -79.4 + 4 * j, -75.4 + 4 * j
            y = dome((x0 + x1) / 2, (z0 + z1) / 2)
            add(x0, x1, y + .1, y + 1.4, z0, min(z1, BACK))
    out += roof_strips()
    for *_, own in STANDS:
        for a, b, h, c, d in own: add(a, b, FLOOR, FLOOR + h, c, d)
    out += TESTBAY
    for x, z in BOWLS: add(x - 1, x + 1, deep, BOWL_Y, z - 1, z + 1)
    return out


def boxes(solid, x=CENTER[0], z=CENTER[1]):
    """The same as middles and half sizes from a model's own middle, the way the game wants them."""
    r = lambda v: int(v) if round(v, 3) == int(v) else round(v, 3)
    upright = lambda a, b, c, d, e, f: [r((a + b) / 2 - x), r((c + d) / 2), r((e + f) / 2 - z), r((b - a) / 2), r((d - c) / 2), r((f - e) / 2)]
    # One of eight numbers is a middle and half sizes already, with its turn and its tilt.
    return [[r(b[0] - x), r(b[1]), r(b[2] - z), *map(r, b[3:])] if len(b) == 8 else upright(*b) for b in solid]


def away(x0, x1, y0, y1, z0, z1): return [round(v, 3) for v in (x0 - CENTER[0], x1 - CENTER[0], y0, y1, z0 - CENTER[1], z1 - CENTER[1])]


SUN = (.6408, .5878, .4938)  # from where it shines


def beams():
    """The openings in the roof that the sun comes through, as level windows at the height of their middles, and how far the light goes."""
    out = []
    half, a, b = SLOT
    for k in SLOTS:
        (x0, y0), (x1, y1) = arc(1 - a, .5), arc(1 - b, .5)
        y = (y0 + y1) / 2
        at = lambda x, h: x + SUN[0] / SUN[1] * (y - h)
        l, r = sorted((at(x0, y0), at(x1, y1)))
        out.append((l + .25, r - .1, y, MIDDLE(k) - half + .2, MIDDLE(k) + half - .2, (y - FLOOR) / SUN[1] + 1))
    # The last one meets the wall over the shutter: it is thin before it gets there, or what hangs there cannot be seen through it.
    out[-1] = (*out[-1][:5], 15)
    x, y, z = bay_slot()
    out.append((x - 1.8, x + 1.8, y, z - 1.8, z + 1.8, (y - FLOOR) / SUN[1] + 1))
    return out


def bay_slot():
    """The middle of the opening in the bay's roof, from which the sun falls on the middle of the turntable."""
    t = 10.2
    return TURN[0] + SUN[0] * t / SUN[1], FLOOR + t, TURN[1] + SUN[2] * t / SUN[1]


def data(drawn):
    """What the game is told. A site's boxes count from its own middle. `drawn` is the rock's triangles."""
    from skyworks_rock import BEACON, head as top_of, rocks
    inside = away(-HALF, HALF, FLOOR - 1, CROWN, -79, -.4)
    h, _, top = MOUTH
    seen = [away(-h, h, FLOOR - 1, top, -.4, 6)]
    half, sill, _, head = WINDOW
    for k in WINDOWS: seen.append(away(HALF, WALL + .3, sill, head, MIDDLE(k) - half, MIDDLE(k) + half))
    for x0, x1, y, z0, z1, _ in beams(): seen.append(away(x0 - 2, x1 + 2, y - 2, y + 2.5, z0 - 1, z1 + 1))
    sites = {
        'skyworks': {'draw': [240, 1500], 'size': 98, 'within': {'box': inside, 'seen': seen}, 'blocks': boxes(solids())},
        'skyworksHall': {'draw': [34, 600], 'size': 34, 'blocks': [], 'box': away(-HALF, HALF, FLOOR - 1, CROWN, SHUT, .5)},
        'skyworksRoof': {'draw': [34, 600], 'size': 34, 'blocks': [], 'box': away(-HALF, HALF, FLOOR - 1, CROWN, SHUT, .5)},
        'skyworksBay': {'draw': [30, 600], 'size': 42, 'blocks': [], 'box': away(-12, 12, FLOOR - 1, APSE_TOP, -79, SHUT)},
    }
    for name, (x, z), size, solid in rocks(drawn): sites[name] = {'draw': [240, 1500], 'size': size, 'blocks': boxes(solid, x, z)}
    sites['skyworks']['beacons'] = [[round(v, 3) for v in (BEACON[0] - CENTER[0], top_of() + 7.4 * 1.9, BEACON[1] - CENTER[1])] + [3]]
    from skyworks_field import FIELD
    from skyworks_land import SOLID
    for name, (draw, size, solid) in {**SOLID, **FIELD}.items(): sites[name] = {'draw': draw, 'size': size, 'blocks': solid}
    w, high, t = GATE
    lit = [{'site': site, 'map': [f'{file}-map', f'{file}-map-half'], 'points': f'{file}-points'} for site, file in (('skyworks', 'skyworks-out'), ('skyworksHall', 'skyworks'), ('skyworksRoof', 'skyworks-roof'), ('skyworksBay', 'skyworks-bay'))]
    light = {'at': 'kestrel-rock', 'of': lit, 'air': 'skyworks-air', 'beams': [[round(v, 3) for v in (a, b, y, c - CENTER[1], d - CENTER[1], n)] for a, b, y, c, d, n in beams()], 'dust': .45}
    from skyworks_rigs_plan import LOADS, STYLE
    return {'pack': 'skyworks', 'sites': sites, 'doors': {'skyworksShutter': {'size': [w, high, t], 'sinks': round(high - (FLOOR - GROUND) + .08, 3)}, **LOADS}, 'rigs': STYLE, 'light': light}


def write(path, drawn):
    """Plain JSON with two spaces, and each block on a line of its own, as Prettier leaves them."""
    import json, re
    text = json.dumps(data(drawn), indent=2)
    text = re.sub(r'\[\s+(-?[\d.]+(?:,\s+-?[\d.]+)*)\s+\]', lambda m: '[' + re.sub(r',\s+', ', ', m[1]) + ']', text)
    text = re.sub(r'\[\s+(\[[^\[\]]*\])\s+\]', r'[\1]', text)
    with open(path, 'w') as f: f.write(text + '\n')
