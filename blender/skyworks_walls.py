"""The inside of the hall's walls: pale stone below, windows to the east, drawings to the west, the great portal
to the bay at the back, and the arch of the mouth seen from within."""
from skyworks_kit import *
from skyworks_shell import jambs, rounded
from skyworks_front import line

DADO = FLOOR + 1.35


def bays(c, side):
    """One long wall: a plinth, stone, a girder of blue iron where the vault begins, and a post of open iron at each rib."""
    T = east(HALF) if side > 0 else west(-HALF)  # x is z on the east side, -z on the west
    x0, x1 = (SHUT, 0) if side > 0 else (0, LONG)
    half, sill, spring, head = WINDOW
    mid = lambda k: MIDDLE(k) if side > 0 else -MIDDLE(k)
    holes = [(mid(k) - half, mid(k) + half, sill, head) for k in WINDOWS] if side > 0 else []
    c.stones(T, x0, x1, FLOOR + .5, SPRING - .45, holes, 1.35, .66)
    c.slab(T, x0, x1, FLOOR, FLOOR + .5, -.01, .16, 'slate', .03); c.slab(T, x0, x1, FLOOR + .5, FLOOR + .58, -.01, .2, 'brass', .015)
    c.girder(T, x0, x1, SPRING - .45, .62, .36)
    for k in range(1, BAYS + 1):
        x = -BAY * k if side > 0 else BAY * k
        if k == BAYS: x += .34 * (1 if side > 0 else -1)
        post(c, T, x, side < 0 and k in (4, 5))
    if side > 0:
        for k in WINDOWS:
            x = mid(k)
            rounded(c, T, x, .035, 'ash', 1); c.slab(T, x - half - .3, x + half + .3, sill - .22, sill, -.02, .34, 'step', .04)
            n = 11
            for i in range(n):
                a, b = (math.pi * (i + e) / n for e in (.02, .98)); q = 1.2 if i % 2 == 0 else 1.13
                c.relief(T, [(x + half * r * math.cos(t), spring + (head - spring) * r * math.sin(t)) for r, t in ((1.0, a), (q, a), (q, b), (1.0, b), (1.0, (a + b) / 2))], .11, 'step' if i % 2 == 0 else 'ash4', .02, -.01)


def post(c, T, x, slim=False):
    """It carries a rib: a block of stone, then two rails with crossing bars, in blue and brass. A `slim` one leaves room for what goes up
    beside it: the loads of the test bay."""
    top = SPRING + .05
    w, d = (.2, .1) if slim else (0, 0)
    c.slab(T, x - .62 + w, x + .62 - w, FLOOR, FLOOR + 1.5, 0, RIB + .12 - d, 'ash3', .05); c.slab(T, x - .72 + w, x + .72 - w, FLOOR, FLOOR + .32, 0, RIB + .24 - d, 'slate2', .04); c.slab(T, x - .7 + w, x + .7 - w, FLOOR + 1.5, FLOOR + 1.68, 0, RIB + .2 - d, 'step', .04)
    low = FLOOR + 1.68
    c.slab(T, x - .3, x + .3, low, top, 0, .16, 'blue2', .015); c.slab(T, x - .28, x + .28, low, top, RIB - .14, RIB, 'blue', .02)
    if c.lod: return
    c.slab(T, x - .4, x + .4, low, low + .34, 0, RIB + .06, 'blue3', .03); c.slab(T, x - .42, x + .42, low + .34, low + .4, 0, RIB + .09, 'brass', .01)
    c.slab(T, x - .4, x + .4, top - .5, top - .1, 0, RIB + .06, 'blue3', .03); c.slab(T, x - .42, x + .42, top - .56, top - .5, 0, RIB + .09, 'brass', .01)
    n = 5
    for i in range(n):
        a, b = low + .4 + (top - .96 - low) * i / n, low + .4 + (top - .96 - low) * (i + 1) / n
        for s in (-.18, .18):
            p, q = (T @ Vector((x + s, a, .14)), T @ Vector((x + s, b, RIB - .12))) if i % 2 else (T @ Vector((x + s, b, .14)), T @ Vector((x + s, a, RIB - .12)))
            c.bar([p, q], .05, .09, 'blue3', T.to_3x3() @ Vector((1, 0, 0)), 0)
    for s in (-.2, .2): c.slab(T, x + s - .025, x + s + .025, low + .4, top - .56, RIB, RIB + .03, 'brass', .005)
    c.rivets(T, x, low + .6, x, top - .75, .34, RIB, .045, 'brass')


def drawings(c):
    """The second bay of the west wall: a board as wide as the bay with drawings pinned to it, and a rack of rolled plans beside it."""
    x = -MIDDLE(1)
    T = west(-HALF) @ at(x, 0, .07)
    y0, y1, w = FLOOR + 1.75, FLOOR + 5.9, 2.95
    c.slab(T, -w - .16, w + .16, y0 - .16, y1 + .16, 0, .14, 'beam', .03); c.boards(T, -w, w, y0, y1, .5, (), .13, ('oak3', 'oak'), 'x')
    if c.lod: return
    def sheet(cx, cy, hw, hh, col, turn=0):
        S = T @ at(cx, cy, .18) @ rot('Z', turn)
        c.slab(S, -hw, hw, -hh, hh, 0, .012, col, 0)
        for u, v in ((-1, 1), (1, 1), (-1, -1), (1, -1)): c.turned(S @ at(u * (hw - .05), v * (hh - .05), .012) @ rot('X', 90), [(.028, 0), (0, .025)], 6, 'brass')
        return S @ at(0, 0, .014)
    ink = lambda S, pts, wide=.022, col='chalk': c.ribbon(S, pts, wide, .003, col)
    m = (y0 + y1) / 2
    # The great one in the middle: the aircraft from above, on blue paper, with its measures.
    S = sheet(0, m + .15, 1.55, 1.5, 'blueprint')
    for u in range(-7, 8): ink(S, [(u * .2, -1.42), (u * .2, 1.42)], .006, 'blue2')
    for v in range(-7, 8): ink(S, [(-1.48, v * .19), (1.48, v * .19)], .006, 'blue2')
    for s in (-1, 1):
        wing = [(s * .09, .42), (s * .5, .55), (s * 1.0, .5), (s * 1.3, .22), (s * 1.05, .12), (s * .55, .06), (s * .1, -.05)]
        ink(S, wing, .03); [ink(S, [(s * a, .06 + .02 * a), (s * a, .52 - .05 * a)], .014) for a in (.3, .5, .7, .9, 1.08)]
        ink(S, [(s * .07, -.62), (s * .42, -.86), (s * .36, -.98), (0, -.86)], .026)
    ink(S, [(0, .95), (.12, .75), (.13, .2), (.06, -.8), (0, -1.0), (-.06, -.8), (-.13, .2), (-.12, .75), (0, .95)], .03); ink(S, [(-.36, .98), (.36, .98)], .03)
    ink(S, [(-1.3, -1.2), (1.3, -1.2)], .012); [ink(S, [(u, -1.26), (u, -1.14)], .012) for u in (-1.3, 0, 1.3)]
    ink(S, [(1.05 + .2 * math.cos(t), -.75 + .2 * math.sin(t)) for t in (k * math.tau / 14 for k in range(15))], .016); ink(S, [(1.05, -1.0), (1.05, -.5)], .01); ink(S, [(.8, -.75), (1.3, -.75)], .01)
    # Round it: a gull's wing, a propeller, a kite, a study of wind over a curve.
    A = sheet(-2.25, y1 - .85, .55, .68, 'cream', 2.5)
    for s in (-1, 1): ink(A, [(0, 0), (s * .16, .16), (s * .34, .08), (s * .46, -.12)], .03, 'ink')
    ink(A, [(0, .1), (.04, 0), (0, -.24), (-.04, 0), (0, .1)], .02, 'ink'); [ink(A, [(-.4, -.38 - k * .07), (.38 - k * .1, -.38 - k * .07)], .012, 'ink') for k in range(3)]
    B = sheet(-2.2, y0 + 1.05, .6, .82, 'canvas', -1.5)
    for s in (-1, 1): c.relief(B @ at(0, .12, 0) @ rot('Z', 90 - s * 90), [(0, -.03), (.2, -.09), (.45, -.05), (.48, .02), (.2, .05), (0, .03)], .004, 'signal2')
    ink(B, [(.52 * math.cos(t), .12 + .52 * math.sin(t)) for t in (k * math.tau / 20 for k in range(21))], .012, 'ink'); ink(B, [(-.45, -.6), (.45, -.6)], .02, 'ink')
    C = sheet(2.25, y1 - .8, .55, .62, 'blueprint', -2)
    for k in range(5): ink(C, [(-.45, .26 - k * .13), (-.2, .28 - k * .13), (.05, .36 - k * .1), (.45, .2 - k * .13)], .012)
    c.relief(C, [(-.25, -.02), (-.1, .07), (.12, .06), (.34, -.05), (0, -.03)], .006, 'chalk')
    D = sheet(2.2, y0 + 1.0, .58, .78, 'cream', 1.2)
    ink(D, [(0, .6), (.3, .2), (0, -.35), (-.3, .2), (0, .6)], .03, 'signal'); ink(D, [(0, .6), (0, -.35)], .016, 'ink'); ink(D, [(-.3, .2), (.3, .2)], .016, 'ink'); ink(D, [(0, -.35), (.08, -.48), (-.06, -.58), (.06, -.68)], .016, 'ink')
    E = sheet(0, y0 + .36, 1.5, .26, 'canvas', 0); [ink(E, [(-1.4 + k * .28, -.18), (-1.4 + k * .28, -.05 + .1 * (k % 5 == 0))], .012, 'ink') for k in range(11)]; ink(E, [(-1.4, -.18), (1.4, -.18)], .016, 'ink')
    # A brass lamp over it, and plans rolled up in pigeon holes above.
    for u in (-1.6, 1.6): c.bar([T @ Vector((u, y1 + .3, 0)), T @ Vector((u, y1 + .55, .35)), T @ Vector((u, y1 + .42, .62))], .05, .06, 'brass', T.to_3x3() @ Vector((1, 0, 0))); c.bowl(T @ at(u, y1 + .42, .62), .26, 'signal')


def arm_slot(c, T, x, half, foot, top, deep):
    """A slot in the lintel for one of the arms that carry the shutter's rail: lined with iron, with an edge of brass no
    deeper than a finger: a whole side of it would glare in the light of the lamps."""
    for s in (-1, 1): c.flat([(x + s * half, y, z) for y, z in ((foot, deep), (top, deep), (top, SHUT + .02), (foot, SHUT + .02))], 'blue3', (-s, 0, 0))
    c.flat([(x + s * half, y, deep) for s, y in ((-1, foot), (1, foot), (1, top), (-1, top))], 'night', (0, 0, 1)); c.flat([(x + s * half, top, z) for s, z in ((-1, deep), (1, deep), (1, SHUT + .02), (-1, SHUT + .02))], 'night', (0, -1, 0))
    for a, b, p, q in ((x - half - .07, x - half, foot, top + .07), (x + half, x + half + .07, foot, top + .07), (x - half, x + half, top, top + .07)): c.slab(T, a, b, p, q, -.02, .5, 'blue3', 0); c.slab(T, a, b, p, q, .5, .56, 'brass', .012)


def portal(c):
    """The wall at the back. Its opening has a frame of iron as deep as a man is tall, and over it hang the wind's dial and the works."""
    T = at(0, 0, SHUT)
    w, top = OPENING
    n = 22
    # The stone, to the vault, around the opening.
    mid, half, slot = ARMS
    slots = [(x - half, x + half, 0, slot) for x in mid]
    solid = lambda *box: list(minus(box, slots))  # what is left of a piece of the lintel beside the slots
    pts = sorted([arc(1 - 2 * i / 32, .0) for i in range(33)] + [(w, vault_over(w)), (-w, vault_over(w))] + [(x, vault_over(x)) for s in slots for x in s[:2]], reverse=True)
    for (a, p), (b, q) in zip(pts, pts[1:]):
        low = top if (abs(a) + abs(b)) / 2 < w else None
        if low is None: continue
        if any(s[0] < (a + b) / 2 < s[1] for s in slots): low = slot
        c.sheet(T, [(b, low), (a, low), (a, p), (b, q)], -.02, 'ash2')
    for s in (-1, 1): c.stones(T, *sorted((s * w, s * HALF)), FLOOR, SPRING, (), 1.3, .66); c.sheet(T, [(s * HALF, SPRING), (s * w, SPRING), (s * w, vault_over(w))] + [p for p in (pts if s > 0 else pts[::-1]) if abs(p[0]) > w and p[1] > SPRING][::-1], -.02, 'ash2')
    if not c.lod:
        y = SPRING
        while y < CROWN - .4:
            wide = [x for x, v in pts if v > y + .66]
            if wide:
                x1 = max(wide); m = max(2, round(2 * x1 / 1.35)); off = .5 * (round(y / .66) % 2)
                for i in range(m + 1):
                    a, b = max(-x1, -x1 + 2 * x1 * (i - off) / m), min(x1, -x1 + 2 * x1 * (i + 1 - off) / m)
                    for u0, u1, v0, v1 in minus((a, b, y, y + .66), [(-w, w, 0, top)] + slots):
                        if u1 - u0 > .1 and v1 - v0 > .1: c.slab(T, u0 + .013, u1 - .013, v0 + .013, v1 - .013, -.03, c.rnd.choice((.02, .035, .05)), c.rnd.choice(ASH), .02)
            y += .66
    # The frame, right through the wall.
    for s in (-1, 1):
        c.slab(T, *sorted((s * w, s * (w + 1.1))), FLOOR, top + 1.1, -.02, .5, 'blue', .04); c.slab(T, *sorted((s * w, s * (w + .16))), FLOOR, top + .16, -.02, .62, 'brass', .02); c.slab(T, *sorted((s * (w + 1.1), s * (w + 1.2))), FLOOR, top + 1.2, -.02, .56, 'brass', .02)
        c.flat([(s * w, y, z) for y, z in ((FLOOR, BACK), (top, BACK), (top, SHUT), (FLOOR, SHUT))], 'blue3', (-s, 0, 0))
        c.rivets(T, s * (w + .4), FLOOR + .4, s * (w + .4), top + .5, .55, .5, .08, 'brass'); c.rivets(T, s * (w + .9), FLOOR + .4, s * (w + .9), top + .9, .55, .5, .06, 'steel')
    for a, b, p, q in solid(-w, w, top, top + 1.1): c.slab(T, a, b, p, q, -.02, .5, 'blue', .04 if b - a > 1 else 0); c.rivets(T, a + .2, top + .45, b - .2, top + .45, .55, .5, .08, 'brass'); c.rivets(T, a + .2, top + .9, b - .2, top + .9, .55, .5, .06, 'steel')
    for a, b, p, q in solid(-w, w, top, top + .16): c.slab(T, a, b, p, q, -.02, .62, 'brass', .02)
    for a, b, p, q in solid(-w - 1.2, w + 1.2, top + 1.1, top + 1.2): c.slab(T, a, b, p, q, -.02, .58, 'brass', .02)
    front = GATE_AT + GATE[2] / 2 - .02
    for a, b, p, q in minus((-w, w, BACK, SHUT), [(x - half, x + half, front, SHUT + 1) for x in mid]): c.flat([(x, top, z) for x, z in ((a, p), (b, p), (b, q), (a, q))], 'blue3', (0, -1, 0))
    for x in mid: arm_slot(c, T, x, half, top, slot, front)
    # Where the shutter's rail comes to rest: a plate of dark iron on the pale stone behind it, so that it is seen from the floor.
    if not c.lod:
        a, b, p, q = mid[0] - .85, mid[1] + 1.5, top + 1.2, top + 3.5
        c.slab(T, a, b, p, q, .0, .06, 'night', 0); c.rivets(T, a + .16, p + .16, b - .16, p + .16, .4, .06, .035, 'brass'); c.rivets(T, a + .14, p + .4, a + .14, q - .2, .4, .06, .035, 'brass'); c.rivets(T, b - .14, p + .4, b - .14, q - .2, .4, .06, .035, 'brass')
        for u0, u1, v0, v1 in ((a - .07, a, p, q + .07), (b, b + .07, p, q + .07), (a, b, q, q + .07)): c.slab(T, u0, u1, v0, v1, .0, .12, 'brass', .012)
    # The threshold.
    from skyworks_floor import level, taxi_line
    c.flat([(x, LAID, z) for x, z in ((-w, BACK), (w, BACK), (w, SHUT), (-w, SHUT))], 'slate', (0, 1, 0)); taxi_line(c, flat_at(LAID), -SHUT, -BACK)
    if not c.lod:
        level(c, BACK - .1, SHUT)
    # A dial of the winds over it, four meters across, held by the wings of a kestrel eleven meters wide. Its tail ends over the
    # lintel: a longer one would run down inside it, and shine through the slots of the arms.
    D = T @ at(0, top + 4.5, .06)
    c.kestrel(D @ at(0, .45, 0), 4.6, .02, 'copper', 'brass', 'bronze2', 2.4)
    c.relief(D, disc(2.15, 40), .5, 'brass', .05, .1); c.relief(D, disc(1.98, 40), .54, 'night', 0, .4); c.relief(D, disc(1.85, 40), .56, 'cream', 0, .5)
    if not c.lod:
        for i in range(32): c.relief(D @ rot('Z', i * 11.25), [(-.02 - .02 * (i % 4 == 0), 1.45 if i % 4 else 1.25), (.02 + .02 * (i % 4 == 0), 1.45 if i % 4 else 1.25), (.02 + .02 * (i % 4 == 0), 1.75), (-.02 - .02 * (i % 4 == 0), 1.75)], .575, 'night' if i % 4 else 'signal', 0, .55)
        c.rose(D, 1.15, .57)
        c.relief(D @ rot('Z', -38), [(-.09, -.5), (.09, -.5), (.05, 1.2), (.16, 1.2), (0, 1.62), (-.16, 1.2), (-.05, 1.2)], .76, 'signal', .02, .7); c.turned(D @ at(0, 0, .7) @ rot('X', 90), [(.2, 0), (.2, .12), (.1, .2), (0, .22)], 16, 'brass')
        for i in range(20): a = i * math.tau / 20; c.rivet(D, 2.07 * math.cos(a), 2.07 * math.sin(a), .5, .05, 'steel')


def inner_front(c):
    """The mouth from within: a ring of iron around the light."""
    T = south(-.02)
    n = 28 if not c.lod else 12
    pts = [arc(1 - 2 * i / n, 0) for i in range(n + 1)]
    a, b = line(-.02, n), line(.9, n)
    for i in range(n):
        c.flat([(*a[i], -.05), (*a[i + 1], -.05), (*pts[i + 1], -.05), (*pts[i], -.05)], 'ash2', (0, 0, -1))
        c.relief(T, [(-x, y) for x, y in (a[i], b[i], b[i + 1], a[i + 1])], .3, 'blue', 0, .0)
    for s in (-1, 1):
        c.flat([(s * x, y, -.05) for x, y in ((H_, FLOOR), (HALF, FLOOR), (HALF, max(SPRING, FOOT_)), (H_, max(SPRING, FOOT_)))], 'ash2', (0, 0, -1)); c.slab(T, *sorted((s * H_, s * (H_ + .92))), FLOOR, FOOT_, .0, .3, 'blue', .02)
        if not c.lod: c.stones(T, *sorted((s * (H_ + .92), s * HALF)), FLOOR, SPRING, (), 1.2, .66, .04)
    if not c.lod:
        for x, y in line(.45, 40): c.rivet(T, -x, y, .3, .07, 'brass')


H_, FOOT_, _ = MOUTH


def hung_up(c):
    """What the riggers have on the west wall besides: the sign of the works, two wings that have flown their last, and a chart of flags."""
    W = west(-HALF)
    A = W @ at(-MIDDLE(0) + .2, FLOOR + 4.1, .06)
    c.relief(A, disc(1.75, 36), .14, 'brass', .03); c.relief(A, disc(1.6, 36), .17, 'signal', 0, .1); c.relief(A, disc(1.25, 36), .185, 'cream', 0, .1); c.relief(A, disc(1.0, 36), .2, 'night', 0, .1); c.kestrel(A @ at(0, -.04, 0), .82, .2)
    B = W @ at(-MIDDLE(2), FLOOR + 4.35, .1)
    for k, (y, turn, cols) in enumerate(((.62, 0, ('signal', 'cream')), (-.72, 180, ('aqua', 'cream')))):
        F = B @ at(0, y, 0) @ rot('Z', turn)
        n = 8
        edge = lambda f: (.46 * (1 - .55 * f ** 2.5) + .03, -.5 * (1 - .7 * f ** 2.5))
        for i in range(n):
            f, g = i / n, (i + 1) / n
            (a, b), (p, q) = edge(f), edge(g)
            c.relief(F, [(-2.8 + 5.6 * f + .01, b), (-2.8 + 5.6 * g - .01, q), (-2.8 + 5.6 * g - .01, p), (-2.8 + 5.6 * f + .01, a)], .13, cols[i % 2 if i > 3 else 1], .02)
        c.relief(F @ at(-1.5, -.02, 0), disc(.4, 24), .15, 'night', 0, .1); c.relief(F @ at(-1.5, -.02, 0), disc(.28, 24), .165, 'sunny', 0, .1); c.relief(F @ at(-1.5, -.02, 0), disc(.14, 16), .18, 'signal', 0, .1)
        if not c.lod:
            for u in (-2.2, .4, 2.0): c.slab(F, u - .05, u + .05, -.6, .55, 0, .2, 'brass', .01)
    C = W @ at(-MIDDLE(3), FLOOR + 4.3, .05)
    c.slab(C, -2.45, 2.45, -1.5, 1.5, 0, .1, 'beam', .03); c.slab(C, -2.33, 2.33, -1.38, 1.38, 0, .12, 'canvas', 0)
    if c.lod: return
    looks = ('halves', 'cross', 'disc', 'bars', 'corner', 'quarters', 'border', 'swallow', 'saltire', 'half', 'stripe', 'lozenge')
    pairs = (('signal', 'cream'), ('blue', 'cream'), ('sunny', 'night'), ('cream', 'signal'), ('aqua', 'sunny'), ('night', 'cream'))
    for i, look in enumerate(looks):
        F = C @ at(-1.72 + (i % 4) * 1.15, .88 - (i // 4) * .88, 0); a, b = pairs[(i * 5 + i // 4) % 6]
        w, h = .46, .32
        c.slab(F, -w, w, -h, h, .12, .145, a, 0)
        put = lambda pts: c.relief(F, pts, .16, b, 0, .14)
        if look == 'halves': put([(0, -h), (w, -h), (w, h), (0, h)])
        elif look == 'half': put([(-w, -h), (w, -h), (w, 0), (-w, 0)])
        elif look == 'cross': put([(-.09, -h), (.09, -h), (.09, h), (-.09, h)]); c.relief(F, [(-w, -.09), (w, -.09), (w, .09), (-w, .09)], .17, b, 0, .14)
        elif look == 'disc': put(disc(.2, 18))
        elif look == 'bars': [put([(x - .08, -h), (x + .08, -h), (x + .08, h), (x - .08, h)]) for x in (-.3, .0, .3)]
        elif look == 'corner': put([(-w, -h), (w, -h), (-w, h)])
        elif look == 'quarters': put([(-w, 0), (0, 0), (0, h), (-w, h)]); put([(0, -h), (w, -h), (w, 0), (0, 0)])
        elif look == 'border': put([(-w * .55, -h * .5), (w * .55, -h * .5), (w * .55, h * .5), (-w * .55, h * .5)])
        elif look == 'swallow': put([(-w, -h), (0, 0), (-w, h)])
        elif look == 'saltire': put([(-w, -h), (-w + .12, -h), (w, h), (w - .12, h)]); c.relief(F, [(w, -h), (w - .12, -h), (-w, h), (-w + .12, h)], .17, b, 0, .14)
        elif look == 'stripe': put([(-w, -.1), (w, -.1), (w, .1), (-w, .1)])
        else: put([(0, -h), (w, 0), (0, h), (-w, 0)])


def walls(c):
    bays(c, -1); bays(c, 1); portal(c); inner_front(c); drawings(c); hung_up(c)
