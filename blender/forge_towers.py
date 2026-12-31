"""What stands over the forge and is seen first from out at sea: a blast furnace on either side of the water gate, the hoists that feed
them, the four chimneys, and the flues that go to them over the roof."""
from forge_kit import *
from forge_plan import *
from forge_front import big_lamp
from forge_furnace import skip
from forge_walls import belt, fire_window, rail, round_head, stones

DECK = 25.5


def tower(c, z0, z1):
    """A furnace on a plinth of basalt: a shell of riveted plate in rings, banded with iron and brass, in a frame of steel, with fire
    at its top."""
    x0, x1 = TOWER
    cx, cz, out = (x0 + x1) / 2, (z0 + z1) / 2, 1 if z0 > 0 else -1
    c.box(x0, x1, -6.6, 9.4, z0, z1, 'mortar', 0)
    F, S = west(x1), north(z1) if out > 0 else south(z0)
    fa, fb = -z1, -z0
    sa, sb = (x0, x1) if out > 0 else (-x1, -x0)
    mid = (fa + fb) / 2
    foot, spring, half = 3.2, 5.5, 1.15
    for T, a, b, holes in ((F, fa, fb, [(mid - half - .32, mid + half + .32, foot - .02, spring + half + .34)]), (S, sa, sb, [])):
        stones(c, T, a, b, .5, 8.7, holes, 1.5, .82)
        c.sheet(T, [(a, -6.6), (b, -6.6), (b, .5), (a, .5)], .02, 'basalt3')
        c.slab(T, a, b, .32, .62, 0, .16, 'verdi2', .04); c.slab(T, a, b, -.4, .32, 0, .12, 'moss', .03); c.slab(T, a - .05, b + .05, 1.35, 1.7, 0, .24, 'coping2', .06)
        belt(c, T, a, b + (.3 if T is F else 0), (8.66, 9.4))
        for u in (a, b):  # pale corners, long and short
            s = 1 if u == a else -1
            for k in range(7 if not c.lod else 0):
                y = 1.72 + k * .99; w = 1.05 if k % 2 else .62
                c.slab(T, *sorted((u, u + s * w)), y + .015, y + .975, 0, .13, ('coping2', 'coping')[k % 2], .04)
    # Where it is tapped: a mouth with bars, a hood of copper, and a lamp to either side.
    round_head(c, F, mid, half, spring, spring + half + .34, .02, 'basalt3', 6)
    for s in (-1, 1): c.sheet(F, [(mid + s * half, foot), (mid + s * (half + .34), foot), (mid + s * (half + .34), spring + half + .34), (mid + s * half, spring + half + .34)][::s], .02, 'basalt3')
    fire_window(c, F, mid, half, foot, spring, .4, 'ember', .43)
    c.slab(F, mid - half - .7, mid + half + .7, foot - .3, foot - .02, 0, .62, 'coping', .05)
    k = 6 if not c.lod else 3
    head = [(mid + (half + .62) * math.cos(t), spring + (half + .62) * math.sin(t)) for t in (math.pi * i / k for i in range(k + 1))]
    for p, q in zip(head, head[1:]): c.skin([[(*p, .05), (p[0], p[1] + .1, .05), (p[0], p[1] - .12, .95), (p[0], p[1] - .22, .95)], [(*q, .05), (q[0], q[1] + .1, .05), (q[0], q[1] - .12, .95), (q[0], q[1] - .22, .95)]], 'verdi2', False, F)
    c.bar([(*p[:1], p[1] - .17, .97) for p in head], .08, .12, 'brass', (0, 0, 1), .2, F)
    big_lamp(c, F @ at(mid + (2.45 if out < 0 else -2.45), 4.9, .1), .5, .7)
    for u in (sa + 1.6, sb - 1.6): c.slab(S, u - .3, u + .3, 1.7, 8.66, 0, .2, 'iron2', .03); c.slab(S, u - .06, u + .06, 1.7, 8.66, .2, .27, 'brass', .01)
    if not c.lod:
        for u in (sa + 1.6, sb - 1.6): c.rivets(S, u - .18, 2.0, u - .18, 8.4, .55, .2, .055); c.rivets(S, u + .18, 2.0, u + .18, 8.4, .55, .2, .055)
    # The shell.
    P = at(cx, 0, cz)
    c.box(cx - 3.1, cx + 3.1, 9.4, 9.75, cz - 3.1, cz + 3.1, 'coping2', .06)
    marks = (9.7, 11.6, 13.4, 15.2, 17.0, 18.8, 20.6, 22.4, 24.7)
    for k, (a, b) in enumerate(zip(marks, marks[1:])): c.turned(P, [(tower_radius(a), a), (tower_radius(b), b)], 24, ('red', 'red2')[k % 2])
    for y in marks[1:-1]:
        q = tower_radius(y)
        c.turned(P, [(q, y - .24), (q + .17, y - .22), (q + .17, y + .22), (q, y + .24)], 24, 'iron2', False); c.turned(P, [(q + .17, y - .06), (q + .22, y - .05), (q + .22, y + .05), (q + .17, y + .06)], 24, 'brass', False) if not c.lod else None
        for i in range(16 if not c.lod else 0): t = i * math.tau / 16; c.ball(at(cx + (q + .17) * math.cos(t), y + .14, cz + (q + .17) * math.sin(t)), .06, 'steel', 6)
    # The main that blows it, all around, with a pipe down to each blast hole.
    c.m.torus(3.0, .34, 24 if not c.lod else 10, 10 if not c.lod else 5, c.use('copper'), at(cx, 10.6, cz))
    for i in range(8):
        t = (i + .5) * math.tau / 8; d = Vector((math.cos(t), 0, math.sin(t))); m = Vector((cx, 10.6, cz))
        if c.lod or d.x < -.5: continue
        c.pipe([m + d * 3.0, m + d * 3.35 + Vector((0, -.5, 0)), m + d * 2.7 + Vector((0, -1.0, 0))], .14, 'copper', 8, .25, 'brass', 2)
    for y in (12.5, 16.1, 19.7):  # windows of mica in the shell, that glow
        for t in (0, out * 1.2):
            q = tower_radius(y); R = at(cx, y, cz) @ rot('Y', 90 - math.degrees(t)) @ at(0, 0, q - .03)
            c.relief(R, disc(.52, 12), .1, 'iron2', .02); c.relief(R, disc(.38, 12), .13, 'ember')
            if not c.lod: c.slab(R, -.38, .38, -.04, .04, .13, .18, 'soot', 0); c.slab(R, -.04, .04, -.38, .38, .13, .18, 'soot', 0); c.ring(R @ at(0, 0, .12), .46, .06, .06, 'brass', 12)
    frame(c, cx, cz, out)
    charging_deck(c, cx, cz)


def frame(c, cx, cz, out):
    leg = lambda y: 3.05 - (y - 9.4) / 15.6 * .35
    for u in (-1, 1):
        for v in (-1, 1):
            a, b = Vector((cx + u * leg(9.4), 9.4, cz + v * leg(9.4))), Vector((cx + u * leg(25), 25, cz + v * leg(25)))
            c.bar([a, b], .4, .4, 'iron2', (1, 0, 0), .15); c.bar([a + Vector((u * .21, 0, 0)), b + Vector((u * .21, 0, 0))], .1, .05, 'gun', (0, 0, 1), 0)
            c.box(a.x - .34, a.x + .34, 9.4, 10.0, a.z - .34, a.z + .34, 'iron', .05)
    faces = [(west(cx), 1, -cz), (north(cz) if out > 0 else south(cz), 1, cx if out > 0 else -cx)]
    for T, _, m in faces:
        for i, (lo, hi) in enumerate(((9.6, 14.6), (14.6, 19.8), (19.8, 25))):
            p, q = leg(lo), leg(hi)
            for s in (-1, 1): c.bar([(m - s * p, lo, p + .05 * s), (m + s * q, hi, q + .05 * s)], .22, .1, 'iron2', (0, 0, 1), 0, T)
            c.bar([(m - q, hi - .16, q), (m + q, hi - .16, q)], .3, .34, 'iron2', (0, 0, 1), .15, T); c.bar([(m - q, hi - .16, q + .17), (m + q, hi - .16, q + .17)], .05, .08, 'brass', (0, 0, 1), 0, T)
            if c.lod: continue
            y = (lo + hi) / 2; R = T @ at(m, y, leg(y) + .06); c.relief(R, disc(.4, 8, a0=.39), .1, 'gun', .02); c.hub(R @ at(0, 0, .12), .16, .1, 'brass')
            for s in (-1, 1): G = T @ at(m + s * (q - .1), hi - .3, q + .04); c.relief(G, [(0, 0), (-s * .95, 0), (0, -.95)][::1], .07, 'gun', .012); c.rivet(G, -s * .22, -.2, .07, .06, 'brass')


def charging_deck(c, cx, cz):
    y = DECK
    c.box(cx - 3.3, cx + 3.3, y - .5, y - .1, cz - 3.3, cz + 3.3, 'iron2', .04); c.box(cx - 3.45, cx + 3.45, y - .12, y, cz - 3.45, cz + 3.45, 'iron', .02); c.box(cx - 3.5, cx + 3.5, y - .3, y - .2, cz - 3.5, cz + 3.5, 'brass', .02)
    e = 3.35
    for a, b in (((cx + e, cz - e), (cx + e, cz + e)), ((cx - e, cz - e), (cx - e, cz + e)), ((cx - e, cz - e), (cx + e, cz - e)), ((cx - e, cz + e), (cx + e, cz + e))):
        if c.lod: c.bar([(a[0], y + 1.05, a[1]), (b[0], y + 1.05, b[1])], .1, .1, 'gun', (0, 1, 0), 0); continue
        rail(c, a, b, y, step=1.35)
    if not c.lod:
        for u in (-1, 1):
            for v in (-1, 1): c.bar([(cx + u * 2.6, y - 1.7, cz + v * 2.62), (cx + u * 3.2, y - .5, cz + v * 3.2)], .16, .16, 'iron2', (0, 1, 0), .2); c.lamp(at(cx + u * e, y + 1.05, cz + v * e), .36)
    # The bell, like a crown, and the fire in it.
    P = at(cx, 0, cz)
    c.turned(P, [(1.5, y), (1.5, y + .25), (1.25, y + .4), (1.2, y + .95), (2.0, y + 2.7), (2.12, y + 3.35), (1.9, y + 3.4), (1.7, y + 2.9), (0, y + 2.8)], 20, 'iron2')
    for h, q in ((y + .35, 1.42), (y + 2.55, 2.0), (y + 3.15, 2.14)): c.turned(P, [(q - .06, h - .1), (q + .09, h - .08), (q + .09, h + .08), (q - .06, h + .1)], 20, 'brass', False)
    n = 12
    for k in range(n if not c.lod else 0):  # its points
        t = k * math.tau / n; R = at(cx, y + 3.3, cz) @ rot('Y', math.degrees(t)) @ at(0, 0, 2.06)
        c.relief(R @ rot('X', 12), [(-.3, -.1), (.3, -.1), (.16, .35), (0, .78), (-.16, .35)], .07, 'brass' if k % 2 else 'copper', .012, -.03)
        c.relief(R @ at(0, -.55, -.03) @ rot('X', 8), [(-.12, -.42), (.12, -.42), (.12, .1), (-.12, .1)], .05, 'ember')
    c.turned(P, [(1.72, y + 2.92), (0, y + 3.0)], 14, 'ember'); c.flame(at(cx, y + 2.85, cz), 4.4)


def hoists(c):
    """The skip that climbs the north tower on rails, the arm that reaches out over the landing ground, and the covered way by which
    ore goes to the hoppers on the roof."""
    cx, cz = sum(TOWER) / 2, sum(TOWERS[0]) / 2
    a, b = Vector((38.0, FLOOR, cz)), Vector((33.5, DECK, cz))
    up = (b - a).cross(Vector((0, 0, 1))).normalized()
    for s in (-1, 1):
        off = Vector((0, 0, s * .95))
        c.lattice(a + off, b + off, .62, .14, 'red2', up, 1.5, .09, 'red'); c.bar([a + off - up * .42, b + off - up * .42], .1, .12, 'steel', (0, 0, 1), 0)
    n = 15 if not c.lod else 5
    for k in range(1, n): p = a.lerp(b, k / n); c.bar([p - Vector((0, 0, .95)), p + Vector((0, 0, .95))], .16, .14, 'iron2', up, .2)
    for t in (.36, .72): p = a.lerp(b, t); c.bar([p, (cx + 2.9, p.y - 1.0, cz)], .24, .24, 'iron2', (0, 0, 1), .2)
    p = a.lerp(b, .47); way = (b - a).normalized()
    T = Matrix((Vector((0, 0, 1)), way, Vector((0, 0, 1)).cross(way))).transposed().to_4x4(); T.translation = p - up * .55
    if T.to_3x3().determinant() < 0: T = T @ Matrix.Scale(-1, 4, (1, 0, 0))
    skip(c, p.x + .75, p.y - .2, cz, 'ember', 1.35)
    c.box(37.0, 39.0, FLOOR, FLOOR + .55, cz - 1.5, cz + 1.5, 'coping2', .06); c.box(37.1, 38.9, FLOOR + .55, FLOOR + .7, cz - 1.3, cz + 1.3, 'iron2', .03)
    c.turned(at(b.x - .3, DECK + 1.6, cz) @ rot('X', 90), [(0, -.2), (.8, -.2), (.7, 0), (.8, .2), (0, .2)], 18, 'iron2')
    # The arm.
    y, z = 20.4, TOWERS[0][0] - .15
    c.lattice((cx - 2.4, y, z), (38.2, y, z), .9, .3, 'red2', (0, 1, 0), 1.15, .11, 'red')
    c.bar([(cx + 2.6, 25, z + .3), (37.6, y + .45, z)], .1, .1, 'steel', (0, 0, 1), 0); c.bar([(cx + 2.9, 15.8, z + .3), (35, y - .45, z)], .3, .3, 'iron2', (0, 0, 1), .3)
    c.box(35.7, 37.1, y - .8, y - .45, z - .5, z + .5, 'iron2', .04); c.turned(at(36.4, y - 1.0, z) @ rot('X', 90), [(0, -.12), (.42, -.12), (.34, 0), (.42, .12), (0, .12)], 14, 'brass')
    c.chain((36.4, y - 1.3, z), (36.4, 11.6, z), .42); c.hook(at(36.4, 11.7, z), .95)
    # The covered way, and the hoppers.
    p, q = Vector((cx - 1.4, 24.9, TOWERS[0][0] + .1)), Vector((24, 23.6, -20.6))
    c.bar([p, q], 1.5, 1.6, 'plate2', (q - p).cross(Vector((0, 1, 0))), 0); c.bar([p + Vector((0, .9, 0)), q + Vector((0, .9, 0))], 1.9, .22, 'verdi2', (q - p).cross(Vector((0, 1, 0))), .2)
    for t in (.2, .4, .6, .8) if not c.lod else (): e = p.lerp(q, t); c.bar([e - Vector((0, .84, 0)), e + Vector((0, .84, 0))], 1.62, .2, 'iron2', (q - p).cross(Vector((0, 1, 0))), 0)
    for x in (24, 17.8):
        for u in (-1.25, 1.25):
            for v in (-1.25, 1.25): c.box(x + u - .15, x + u + .15, 16, 20.6, -22 + v - .15, -22 + v + .15, 'iron2', .02)
        ring = lambda k, h: [(x + s * k, h, -22 + t * k) for s, t in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        c.skin([ring(.45, 17.5), ring(1.75, 20.2), ring(1.75, 22.6)], 'plate2', False); c.skin([ring(1.95, 22.6), ring(1.95, 22.8), ring(.4, 23.9)], 'verdi2', False)
        for h in (20.2, 21.4, 22.5): c.box(x - 1.86, x + 1.86, h, h + .22, -23.86, -20.14, 'iron2', .03)
        if not c.lod: c.box(x - 1.9, x + 1.9, 20.92, 21.0, -23.9, -20.1, 'brass', .01)


# ---------------------------------------------------------------- chimneys
def chimney(c, x, z, r, s, low, high, brick):
    """A stack that tapers from an eight-sided foot of stone: rings of brick or of riveted plate, hoops, a crown that flares, and the
    glow of the fire on the inside of its mouth."""
    P = at(x, 0, z)
    size = lambda y: r + (s - r) * (y - low) / (high - low)
    if r > 2.5: low = 19.2  # the hood of the furnace carries it
    foot = low + (2.6 if r > 2.5 else 5.4 if r > 2 else 6.6)
    wide = r * 1.36 * math.cos(math.pi / 8)
    c.turned(P @ rot('Y', 22.5), [(r * 1.33, low), (r * 1.33, foot)], 8 if not c.lod else 16, 'mortar' if not c.lod else 'basalt', False)
    rows = round((foot - low) / .78) if not c.lod else 0
    for i in range(8 if not c.lod else 0):  # eight sides of dressed stone in courses, with pale corners
        R = P @ rot('Y', i * 45) @ at(0, 0, wide); half = wide * math.tan(math.pi / 8)
        for k in range(rows):
            a, b = low + (foot - low) * k / rows + .014, low + (foot - low) * (k + 1) / rows - .014
            m = (-.22, .22)[(i + k) % 2] * half; e = half * .52
            for p, q in ((-half, m - .014), (m + .014, half)): c.slab(R, p, q, a, b, -.12, .03, c.rnd.choice(STONES), 0)
        c.bar([P @ Vector((r * 1.37 * math.cos((i + .5) * math.pi / 4), y, r * 1.37 * math.sin((i + .5) * math.pi / 4))) for y in (low, foot)], .3, .22, 'coping2', (math.sin((i + .5) * math.pi / 4), 0, -math.cos((i + .5) * math.pi / 4)), .3)
    if 2 < r < 2.5:  # on the north wall it hangs over on corbels
        for i, k in enumerate((.42, .74, 1.05, 1.36)): c.turned(P, [(r * k * .82, low - 2.8 + i * .7), (r * k, low - 2.55 + i * .7), (r * k, low - 2.1 + i * .7)], 8 if not c.lod else 16, ('basalt2', 'coping2')[i % 2], False)
    c.turned(P, [(r * 1.36, foot - .1), (r * 1.5, foot), (r * 1.5, foot + .35), (r * 1.1, foot + .95), (size(foot) * 1.02, foot + 1.0)], 8 if not c.lod else 16, 'coping2', False)
    top = high - 1.7
    n = round((top - foot) / 1.15) if not c.lod else 2
    for i in range(n):
        a, b = foot + .9 + (top - foot - .9) * i / n, foot + .9 + (top - foot - .9) * (i + 1) / n
        c.turned(P, [(size(a), a), (size(b), b)], 20, ('clay3', 'brick2', 'brick3', 'brick2')[i % 4] if brick else ('plate2', 'iron2', 'plate2', 'gun')[i % 4])
    hoops = (6 if brick else 5) if not c.lod else 3
    for i in range(1, hoops + 1):
        y = foot + (top - foot) * i / (hoops + .6); q = size(y)
        c.turned(P, [(q, y - .26), (q + .15, y - .22), (q + .15, y + .22), (q, y + .26)], 20, 'iron2', False)
        if not c.lod:
            c.turned(P, [(q + .15, y - .07), (q + .21, y - .05), (q + .21, y + .05), (q + .15, y + .07)], 20, 'brass', False)
            for t in (0, 90, 180, 270): c.box(-.16, .16, y - .3, y + .3, q + .1, q + .34, 'gun', .03, P @ rot('Y', t + 20))
    # The crown.
    q = size(top)
    c.turned(P, [(q, top - .3), (q + .2, top - .15), (q + .22, top + .15), (q + .12, top + .3), (q + .62, top + 1.25), (q + .72, top + 1.35), (q + .72, high), (q + .3, high), (q + .16, high - .7), (0, high - .8)], 20, 'coping2' if brick else 'iron2')
    c.turned(P, [(q + .72, top + 1.42), (q + .8, top + 1.44), (q + .8, top + 1.6), (q + .72, top + 1.62)], 20, 'brass', False)
    c.turned(P, [(q + .28, high - .02), (q + .15, high - .66), (0, high - .7)], 16, 'ember')
    if c.lod: return
    c.turned(P, [(q + .18, top + .34), (q + .27, top + .5), (q + .54, top + 1.0)], 20, 'ember', False)
    for i in range(10):  # brackets under it, and between them the fire shows
        R = P @ rot('Y', i * 36); c.relief(R @ at(0, 0, q + .1), [(-.09, top + .25), (.09, top + .25), (.09, top + 1.2), (-.09, top + 1.2)], .42, 'iron2' if brick else 'gun', .02)
    ladder_at = at(x, 0, z) @ rot('Y', 35)
    a, b = foot + 1.0, high - 1.2
    for u in (-.24, .24): c.bar([ladder_at @ Vector((u, a, size(a) + .34)), ladder_at @ Vector((u, b, size(b) + .34))], .07, .07, 'gun', (0, 0, 1), 0)
    for i in range(int((b - a) / .8)): y = a + .4 + i * .8; c.bar([ladder_at @ Vector((-.24, y, size(y) + .34)), ladder_at @ Vector((.24, y, size(y) + .34))], .05, .05, 'steel', (0, 0, 1), 0)


STAYS = {0: ((7.4, 18.0, -17.6), (17.6, 18.0, -17.6)), 1: ((25.6, 18.4, -14.2), (18.4, 17.4, -19.5)), 2: ((.6, 17.6, -18.5), (8.6, 17.6, -18.9)), 3: ((9.4, 18.8, 7.6), (.2, 18.8, 7.4))}


def chimneys(c):
    for k, (x, z, r, s, low, high) in enumerate(CHIMNEYS):
        chimney(c, x, z, r, s, low, high, k in (0, 3))
        y = low + (high - low) * .72; q = r + (s - r) * .72
        for end in STAYS[k] if not c.lod else ():  # stays, from a collar down to the roof
            e = Vector(end); d = Vector((e.x - x, 0, e.z - z)).normalized()
            e.y = roof_at(e.z) + THICK + .1
            c.rod(Vector((x, y, z)) + d * q, e, .055, 'steel', 6); c.box(e.x - .3, e.x + .3, e.y - .2, e.y + .25, e.z - .3, e.z + .3, 'iron2', .04)
    # Flues from the roof, and from the tops of the towers.
    for points, r, col in (([(5, 20.3, -9), (5, 25.0, -11), (4.6, 27.4, -19), (3.9, 27.4, -24.4)], .95, 'plate2'), ([(15.4, 20.5, -8), (15.4, 26.0, -10), (14, 29.3, -19), (12.7, 29.3, -26.6)], 1.15, 'copper'),
                           ([(12, 17.5, 6.8), (10.6, 21.6, 8), (5, 21.6, 8.7)], .8, 'plate2'), ([(27.6, 24.2, -11), (25.2, 27.2, -13.2), (21.8, 27.2, -16.4)], .62, 'copper'), ([(27.8, 24.2, 9.6), (22, 27.2, 9.4), (9, 27.2, 8.9), (4.8, 26.2, 8.7)], .62, 'copper')):
        c.pipe(points, r, col, 16, r * 1.8, 'iron2', 3.2)
        e = Vector(points[0]); c.turned(at(e.x, 0, e.z), [(r * 1.7, roof_at(e.z) + THICK - .3), (r * 1.6, roof_at(e.z) + THICK + .35), (r * 1.05, roof_at(e.z) + THICK + .9)], 16, 'iron2') if e.x < 27 else None
    for x, z, y in ((9.6, 9.1, 26.5), (15.5, 9.2, 26.5), (4.9, -14.0, 25.0), (14.8, -13.5, 26.4)):  # trestles that carry them
        f = roof_at(z) + THICK - .2
        for s in (-1, 1): c.bar([(x + s * 1.0, f, z), (x + s * .3, y, z)], .2, .2, 'iron2', (0, 0, 1), .2)
        if not c.lod: c.bar([(x - .7, (f + y) / 2, z), (x + .7, (f + y) / 2, z)], .12, .12, 'iron2', (0, 0, 1), .2)
    x, z, r, *_ = CHIMNEYS[1]
    c.turned(at(x, 0, z), [(r * 1.9, 12.8), (r * 1.95, 13.4), (r * .8, 16.2), (r * .8, 21)], 14, 'iron2')  # the hood that hangs in under it


def towers(c):
    for t in TOWERS: tower(c, *t)
    hoists(c); chimneys(c)
