"""Gliders, held overhead by a bar at the hands, and the winch launchers for riding hoopworms. How each glider flies
is in src/core/glider.ts.
"""
from kit import *
from parts import at, rot
from figure_body import BAR, grip
from wardrobe_shapes import item, sides, sweep, soften, plate, arc, smooth_path

WING = 2.3  # it sits clear of the tallest hats
FLAT = rot('X', -90)  # turns a plate's outline to (across, forwards), facing up


def hand_bar(m, r, mat):
    """The hand bar. Between the hands it goes down before the chest, so that nobody has it in front of the eyes."""
    y, z = BAR
    m.rod((-.52, y, z), (-.29, y, z), r, mat)
    m.rod((.29, y, z), (.52, y, z), r, mat)
    path = [(.3, y, z), (.284, y - .02, z - .006), (.262, y - .1, z - .024), (.225, y - .25, z - .06), (.19, y - .325, z - .076), (.13, y - .345, z - .08), (0, y - .345, z - .08)]
    sweep(m, [(-a, b, c) for a, b, c in path] + path[-2::-1], [r, r], 10, mat, n=3)


def frame(m, wide=.62, front=-.55, rear=.5, up=0):
    """The hand bar and the struts that carry it, up to a wing whose halves rise by `up` degrees. The struts spread outward: the wing
    is turned back against the lean of the pilot, and they still pass outside of horns and broad brims."""
    y = WING + wide * math.tan(math.radians(up))
    hand_bar(m, .021, 'dark')
    m.zone = 'trim'
    for s in (-1, 1):
        m.cyl(.03, -.05, .05, 14, bevel=.006, matrix=at(s * .385, *BAR) @ rot('Z', 90))
        m.ball(.034, 'steel', at(s * .52, *BAR), 12, 8)
        for z in (front, rear):
            m.rod((s * .52, *BAR), (s * wide, y, z), .015, 'steel')


def half(m, s, outline, y, up, t=.03, bevel=.01, back=0):
    """One wing panel: an (across, forwards) outline tilted up toward its tip."""
    plate(m, [(-s * x, f) for x, f in outline], t, matrix=at(0, y, back) @ rot('Z', s * up) @ FLAT, bevel=bevel)


@item('glider/delta', 'glider')
def _(m, _b):
    frame(m, up=7)
    sail = [(0, 1.05), (.12, 1.0), (1.85, -.55), (1.8, -.7), (1.2, -.5), (.62, -.62), (0, -.42)]
    for s in (-1, 1):
        m.zone = 'main'
        half(m, s, sail, WING, 7)
        m.zone = 'trim'
        half(m, s, [(.5, .5), (.85, .2), (.95, -.5), (.66, -.58)], WING + .006, 7, .036)
        half(m, s, [(1.3, -.18), (1.52, -.36), (1.58, -.58), (1.36, -.52)], WING + .006, 7, .036)
        T = at(0, WING, 0) @ rot('Z', s * 7)
        m.rod(T @ Vector((0, .02, -1.05)), T @ Vector((s * 1.86, .02, .56)), .026, 'steel')
        m.rod(T @ Vector((s * .06, -.02, -.1)), T @ Vector((s * 1.25, -.02, -.02)), .017, 'dark')
    m.rod((0, WING, -1.08), (0, WING, .48), .026, 'steel')
    m.zone = 'trim'
    m.ball(.05, matrix=at(0, WING, -1.08))
    m.prism([(.2, WING), (.62, WING), (.7, WING + .4), (.5, WING + .4)], -.014, .014, bevel=.006)


@item('glider/dune', 'glider')
def _(m, _b):
    """A crescent like a wind-blown dune, its steps stacked like the brick sand."""
    frame(m, .4, -.5, .0)
    front = [(0, .8), (.5, .72), (1.05, .42), (1.5, -.08), (1.82, -.95)]
    back = [(1.42, -.42), (1.0, -.12), (.5, .02), (0, .06)]
    for s in (-1, 1):
        T = at(0, WING, 0) @ rot('Z', s * 9)
        f = [(v.x, v.y) for v in smooth_path([(x, y, 0) for x, y in front], 5)]
        r = [(v.x, v.y) for v in smooth_path([(x, y, 0) for x, y in back], 5)]
        for i in range(4):  # each step is a smaller crescent on the last
            k = i * .17
            inner = lambda p, q: (p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k)
            n = len(f)
            near = lambda t: r[round((1 - t) * (len(r) - 1))]
            o = [inner(p, near(a / (n - 1))) for a, p in enumerate(f)]
            e = [inner(q, f[round((1 - a / (len(r) - 1)) * (n - 1))]) for a, q in enumerate(r)]
            m.zone = 'trim' if i % 2 else 'main'
            half(m, s, o + e, WING + i * .03, 9, .034, .008)
        sweep(m, [T @ Vector((s * x, -.012, -y)) for x, y in front], [.03, .034, .03, .024, .012], 10, 'wood')
        m.rod(T @ Vector((s * .02, -.03, -.3)), T @ Vector((s * 1.35, -.03, -.05)), .018, 'wood')
        m.ball(.055, 'glow', T @ at(s * 1.82, 0, .97), 14, 10)
        m.zone = 'trim'
        m.torus(.055, .012, 18, 8, matrix=T @ at(s * 1.82, 0, .97))
        for x, z, l in ((.35, -.02, .9), (.8, .06, .65), (1.25, .3, .45)):
            m.zone = 'main' if x == .8 else 'trim'
            # streamers
            sweep(
                m,
                [
                    T @ Vector((s * x, 0, z)), T @ Vector((s * x, .05, z + l * .35)),
                    T @ Vector((s * (x + .04), -.05, z + l * .7)), T @ Vector((s * x, .03, z + l)),
                ],
                [.05, .045, .035, .004], 8, flat=.2,
            )
    m.zone = 'main'
    m.ball(.085, 'glow', at(0, WING - .02, -.88), 18, 12)
    m.zone = 'trim'
    [m.torus(.088, .014, 22, 8, matrix=at(0, WING - .02, -.88) @ rot('X', a)) for a in (0, 90)]


@item('glider/ray', 'glider')
def _(m, _b):
    frame(m, up=10)
    o = [
        (0, 1.0), (.2, .98), (.42, .74), (.9, .5), (1.4, .1), (1.72, -.5), (1.2, -.3), (.7, -.42), (.3, -.75),
        (0, -.82),
    ]
    for s in (-1, 1):
        edge = [(v.x, v.y) for v in smooth_path([(x, y, 0) for x, y in o], 3)]
        m.zone = 'main'
        half(m, s, edge, WING, 10, .05, .018)
        m.zone = 'trim'
        half(m, s, [(x * .8, y * .84 - .04) for x, y in edge], WING - .022, 10, .03)
        T = at(0, WING, 0) @ rot('Z', s * 10)
        m.zone = 'main'
        # feelers
        sweep(
            m, [T @ Vector(p) for p in ((s * .22, .02, -.92), (s * .3, .0, -1.12), (s * .24, -.05, -1.26))],
            [.06, .045, .02], 10,
        )
        m.ball(.07, 'white', T @ at(s * .4, .05, -.62))
        m.ball(.045, 'dark', T @ at(s * .425, .075, -.655))
        for i in range(3):
            m.zone = 'trim'
            m.cyl(.05 - i * .008, 0, .035, 16, bevel=.006, matrix=T @ at(s * (.75 + i * .24), .016, -.18 + i * .13))
    m.zone = 'main'
    sweep(
        m, [(0, WING, .7), (0, WING + .03, 1.2), (0, WING - .04, 1.75), (0, WING + .06, 2.15)],
        [.07, .04, .025, .008], 10,
    )
    m.zone = 'trim'
    m.prism([(.98, WING), (1.3, WING), (1.4, WING + .26)], -.012, .012, bevel=.005)


@item('glider/kite', 'glider')
def _(m, _b):
    frame(m, front=-.6)
    W, H, t = 1.05, .62, .02
    for z0, z1, zones in ((-.95, -.3, ('main', 'trim')), (.3, .95, ('trim', 'main'))):
        m.zone = zones[0]
        m.box(-W, W, WING - t, WING + t, z0, z1, bevel=.008)
        m.box(-W, W, WING + H - t, WING + H + t, z0, z1, bevel=.008)
        m.zone = zones[1]
        for x in (-W, -W / 3, W / 3, W):
            m.box(x - t, x + t, WING + t, WING + H - t, z0, z1, bevel=.008)
    for x in (-W, W):
        for y in (WING, WING + H):
            m.rod((x, y, -1.02), (x, y, 1.02), .026, 'wood')
            [m.ball(.036, 'gold', at(x, y, s * 1.03), 12, 8) for s in (-1, 1)]
    m.zone = 'main'
    for i in range(5):
        z = 1.15 + i * .2
        m.prism([(z - .07, WING - .07), (z, WING), (z - .07, WING + .07)], -.012, .012, bevel=.004)
        m.prism([(z + .07, WING - .07), (z, WING), (z + .07, WING + .07)], -.012, .012, bevel=.004)
    m.rod((0, WING, .95), (0, WING, 2.05), .007, 'white')


@item('glider/parasol', 'glider')
def _(m, _b):
    hand_bar(m, .021, 'dark')
    m.zone = 'trim'
    [m.cyl(.03, -.05, .05, 14, bevel=.006, matrix=at(s * .385, *BAR) @ rot('Z', 90)) for s in (-1, 1)]
    top = 2.95
    T = at(0, 0, -.1)
    [m.rod((s * .52, *BAR), (s * .64, 2.845, -.1), .014, 'wood') for s in (-1, 1)]  # outside of any hat
    m.rod((0, 2.36, -.1), (0, top + .16, -.1), .024, 'wood')
    m.ball(.036, 'gold', at(0, 2.36, -.1), 12, 8)
    m.ball(.05, 'gold', at(0, top + .18, -.1), 14, 10)
    prof = [(1.36 * math.sin(a), top - 1.0 * (1 - math.cos(a)) * .82) for a in (1.35, 1.15, .9, .6, .3, .02)]
    for i in range(12):
        m.zone = 'main' if i % 2 else 'trim'
        arc(m, prof, i * 30, i * 30 + 30, .018, 4, matrix=T, bevel=0)
        a = math.radians(i * 30)
        r, y = prof[0]
        m.rod(
            (.02 * math.sin(a), 2.5, -.1), (r * .62 * math.sin(a), top - .17, -.1 - r * .62 * math.cos(a)), .008,
            'gold',
        )
        m.ball(.028, 'gold', T @ at(r * math.sin(a), y, -r * math.cos(a)), 10, 8)


@item('glider/leaf', 'glider')
def _(m, _b):
    frame(m, front=-.6, rear=.6, up=15)
    o = [(0, 1.5), (.14, 1.22), (.5, .92), (.88, .42), (1.02, -.1), (.86, -.62), (.45, -1.0), (0, -1.12)]
    edge = [(v.x, v.y) for v in smooth_path([(x, y, 0) for x, y in o], 4)]
    for s in (-1, 1):
        m.zone = 'main'
        half(m, s, edge, WING, 15, .035, .012)
        m.zone = 'trim'
        T = at(0, WING + .022, 0) @ rot('Z', s * 15)
        for f, x, g in ((.78, .5, 1.02), (.4, .82, .72), (0, .94, .3), (-.38, .84, -.1), (-.72, .52, -.5)):
            sweep(
                m,
                [
                    T @ Vector((0, 0, -f + .1)), T @ Vector((s * x * .5, .004, -(f + g) / 2 + .05)),
                    T @ Vector((s * x, 0, -g)),
                ],
                [.024, .017, .006], 8,
            )
    m.zone = 'trim'
    sweep(
        m, [(0, WING + .01, -1.48), (0, WING + .03, -.2), (0, WING + .02, 1.1), (0, WING + .12, 1.55)],
        [.012, .034, .042, .05], 10,
    )
    m.zone = 'main'
    m.ball(.075, 'gold', at(.34, WING + .19, -.38))
    [m.ball(.05, 'dark', at(.34, WING + .2, -.47)) for _ in (0,)]  # a passenger


@item('glider/flyer', 'glider')
def _(m, _b):
    frame(m, front=-.42, rear=.34)
    S = .175

    def slab(x0, x1, z0, z1, y, zone, h=.07):
        m.zone = zone
        m.box(x0 * S + .003, x1 * S - .003, y, y + h, z0 * S + .003, z1 * S - .003, bevel=.008)
        for i in range(x0, x1):
            for k in range(z0, z1):
                m.cyl(S * .3, y + h, y + h + .032, 12, bevel=.004, matrix=at((i + .5) * S, 0, (k + .5) * S))

    for x0, x1, z in (((-11), -5, 0), (-5, 0, 0), (0, 5, 0), (5, 11, 0)):
        slab(x0, x1, -3, 2, WING + (.07 if abs(x0) > 5 or abs(x1) > 5 else 0), 'main')
    for s in (-1, 1):
        a, b = sorted((s * 9, s * 11))
        slab(a, b, -3, 2, WING + .14, 'trim')
    slab(-1, 1, -8, 8, WING - .075, 'trim', .07)
    slab(-3, 3, 6, 8, WING, 'main')
    m.zone = 'trim'
    m.box(-.03, .03, WING + .07, WING + .46, 6 * S, 8 * S, bevel=.012)
    m.zone = 'trim'
    m.cyl(.1, 0, .12, 20, bevel=.02, matrix=at(0, WING - .04, -8 * S) @ rot('X', -90))
    m.zone = 'main'
    [
        m.box(
            -.045, .045, .06, .46, -.012, .012, bevel=.01,
            matrix=at(0, WING - .04, -8 * S - .1) @ rot('Z', a) @ rot('Y', 18),
        )
        for a in (30, 150, 270)
    ]
    m.ball(.055, 'gold', at(0, WING - .04, -8 * S - .13))


# ---------------------------------------------------------------- riding gear: a brick winch for each hand, and what
# it fires

@item('gear/winch', 'handL', 'handR')
@sides
def _(m, s):
    T = grip(s) @ at(0, -.03, 0) @ rot('X', 180)  # y runs on past the fist, along the arm
    m.zone = 'main'
    m.box(-.05, .05, -.02, .2, -.055, .055, bevel=.014, seg=3, matrix=T)
    m.cyl(.036, .19, .31, 18, 'steel', .008, T)
    m.torus(.037, .009, 20, 8, 'glow', T @ at(0, .3, 0))
    m.zone = 'trim'
    m.cyl(.085, -.02, .0, 24, bevel=.005, matrix=T @ at(s * .055, .08, 0) @ rot('Z', -s * 90))
    m.cyl(.085, .075, .095, 24, bevel=.005, matrix=T @ at(s * .055, .08, 0) @ rot('Z', -s * 90))
    m.zone = 'rope'
    [m.torus(.055, .013, 22, 8, matrix=T @ at(s * (.07 + i * .02), .08, 0) @ rot('Z', 90)) for i in range(4)]
    for y in (.03, .13):
        m.zone = 'main'
        m.cyl(.022, .05, .075, 12, bevel=.004, matrix=T @ at(0, y, 0) @ rot('X', -90))


@item('gear/harpoon', 'gear')
def _(m, _b):
    """Points along -z, with its rope tied on at the origin."""
    F = rot('X', -90)
    m.cyl(.045, .0, .62, 16, 'steel', .01, F)
    m.zone = 'main'
    m.cyl(.085, .1, .22, 18, bevel=.012, matrix=F)
    m.cyl(.075, .5, .6, 18, bevel=.012, matrix=F)
    m.lathe([(.12, .6), (.13, .63), (.02, .98), (0, 1.0)], 4, 'steel', F)
    for a in range(3):
        m.prism(
            [(-.86, .05), (-.6, .06), (-.46, .24), (-.56, .23)], -.022, .022, bevel=.008, matrix=rot('Z', a * 120)
        )
    m.torus(.06, .016, 20, 8, 'gold', rot('X', 0) @ at(0, 0, .02) @ rot('X', 90))
