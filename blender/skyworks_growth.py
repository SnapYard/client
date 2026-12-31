"""What lives on Kestrel Rock: sea birds on the narrow ledges, turf and thrift on the wide ones, green that hangs over the edges, and pines
that the wind has bent. Each is made in few sizes and put down in quarter turns, so the file holds it once."""
from skyworks_kit import *
from skyworks_rock import ceiling, hash2, tilt
from skyworks_strata import near

FINISH.update({'foam': ('plastic', 0xF6FBFA), 'weed': ('plastic', 0x34481F), 'lichen': ('plastic', 0x9C9464), 'rust': ('plastic', 0x8C6444), 'thrift': ('plastic', 0xE58AA8), 'thrift2': ('plastic', 0xF0B7C6), 'pine': ('plastic', 0x2C5530), 'pine2': ('plastic', 0x3C6B38), 'bark': ('plastic', 0x5E3D28), 'vine': ('plastic', 0x44752C), 'vine2': ('plastic', 0x5C8C35)})


def bird(c):
    """A gull at rest, larger than life so that it can be seen from the quay. It looks along +z."""
    c.turned(at(0, .2, 0) @ rot('X', 78), [(0, -.42), (.09, -.34), (.17, -.1), (.18, .1), (.1, .28), (0, .34)], 6, 'guano')
    for s in (-1, 1): c.skin([[(s * .1, .34, .12), (s * .2, .22, .12), (s * .17, .16, .1)], [(s * .06, .3, -.44), (s * .1, .22, -.42), (s * .08, .2, -.4)]], 'lead3', False)
    c.turned(at(0, .46, .26), [(0, -.12), (.09, -.05), (.1, .03), (.05, .1), (0, .12)], 6, 'guano')
    c.skin([[(-.03, .47, .34), (.03, .47, .34), (0, .43, .34)], [(-.005, .44, .5), (.005, .44, .5), (0, .43, .5)]], 'sunny', False)


def tuft(c):
    """Long grass that leans with the wind, to the east."""
    for k in range(9):
        a, r, h = k * 2.4, .1 + .09 * (k % 4), .5 + .22 * (k % 3)
        x, z = r * math.cos(a), r * math.sin(a); u, v = .07 * math.sin(a), -.07 * math.cos(a)
        for way in (1, -1): c.flat([(x - u, 0, z - v), (x + u, 0, z + v), (x + .22 + .1 * (k % 2), h, z)], ('turf2', 'turf3', 'vine')[k % 3], (way * v, .1, -way * u))


def thrift(c):
    """A cushion of sea pinks."""
    c.turned(Matrix(), [(.42, 0), (.36, .16), (.16, .27), (0, .3)], 7, 'vine', False)
    for k in range(8): a, r = k * 2.4, .1 + .035 * k; c.turned(at(r * math.cos(a), .27 - r * r * .9, r * math.sin(a)), [(.09, 0), (.08, .09), (0, .13)], 5, 'thrift' if k % 3 else 'thrift2', False)


def hanging(c, long=1):
    """Green that spills over an edge, all around, so that it hangs well from any."""
    c.turned(Matrix(), [(.6, -.05), (.5, .16), (.2, .26), (0, .28)], 7, 'vine', False)
    for k in range(9):
        a = k * math.tau / 9; h = (1.3, .7, 1.9, 1.0, 1.5)[k % 5] * long
        u, v = math.cos(a), math.sin(a); p = Vector((-v * .13, 0, u * .13))
        rows = [Vector((u * r, y, v * r)) for r, y in ((.5, .08), (.72, -.1), (.74, -.1 - h * .5), (.68, -.1 - h))]
        for i, w in enumerate((1, 1.15, .8)):
            for way in (1, -1): c.flat([rows[i] - p * w, rows[i] + p * w, rows[i + 1] + p * (1.15, .8, .1)[i], rows[i + 1] - p * (1.15, .8, .1)[i]], 'vine2' if (k + i) % 2 else 'vine', (way * u, .1 * way, way * v))


def pine(c, tall=1):
    """A pine that has stood in the west wind all its life."""
    path = [(0, -.4, 0), (.1, .9, .05), (.5, 2.0, 0), (1.2, 3.0, -.1), (2.1, 3.7, 0)]
    c.bar(path, [.34, .28, .22, .16, .08], [.34, .28, .22, .16, .08], 'bark', (0, 0, 1), .3)
    for a, b, w in (((.5, 2.0, 0), (1.5, 2.3, .9), .12), ((.9, 2.6, 0), (1.8, 2.9, -1.0), .12)): c.bar([a, b], [w, .05], [w, .05], 'bark', (0, 1, 0), 0)
    for k, (x, y, z, r) in enumerate(((2.3, 3.75, 0, 1.25), (1.2, 3.2, .3, .95), (1.7, 2.35, 1.0, .85), (2.0, 2.95, -1.1, .9), (3.1, 3.5, .35, .7))):
        c.turned(at(x, y, z) @ Matrix.Diagonal((1.25, 1, .9, 1)), [(0, -.12), (r * .7, -.1), (r, .06), (r * .72, .3), (r * .3, .46), (0, .5)], 8, ('pine', 'pine2')[k % 2], False)


def chip(c, own=0):
    """A few flat stones that lie one on the other."""
    for i in range(3):
        r, y = .3 - .07 * i, .1 * i; x, z = .16 * (hash2(i, own, 5) - .5), .16 * (hash2(i, own, 6) - .5)
        ring = lambda h, k: [(x + r * k * (1 + .4 * (hash2(j, i, own) - .5)) * math.cos(j * math.tau / 6), h, z + r * k * (1 + .4 * (hash2(j, i, own + 4) - .5)) * math.sin(j * math.tau / 6)) for j in range(6)]
        c.skin([ring(y, 1), ring(y + .1, .9)], ('bed3', 'bed1', 'bed0')[(i + own) % 3], False)


def growth(c, ledges):
    """Puts them down on the ledges that the rock has: (x, y, z, the way out, room, tall, a number of its own)."""
    ledges = [(x, y + tilt(x, y, z), z, *more) for x, y, z, *more in ledges]
    # Not where a bed ends level with the lawn: things would stand in it up to their necks.
    ledges = [s for s in ledges if not 5 < s[1] < 6.5]
    # Nor just over a room, where what hangs from an edge would come through the ceiling.
    ledges = [s for s in ledges if not (room := ceiling(s[0], s[2])) or s[1] > room[1] + 4]
    seen = []
    def free(x, y, z, r):
        if any(abs(x - a) < r and abs(z - b) < r and abs(y - h) < r for a, h, b in seen): return False
        seen.append((x, y, z)); return True
    quarter = lambda nx, nz: 90 * round(math.degrees(math.atan2(nx, nz)) / 90)
    order = sorted(ledges, key=lambda s: s[7])
    trees = [s for s in order if s[5] >= 3 and 5.5 < s[1] < 60]
    for x, y, z, nx, nz, room, tall, own in trees[:200]:
        if len(seen) >= 22: break
        if free(x, y, z, 7.5): place(c, pine, x - nx * 1.1, y - .1, z - nz * 1.1, 0, (1.35, 1.9)[int(own * 97) % 2])
    if c.lod: return
    seen.clear()
    birds = [s for s in order if s[5] < 3 and s[1] > 9 and int(s[7] * 1000) % 5 < 2]
    n = 0
    for x, y, z, nx, nz, room, tall, own in birds:
        if n >= 85 or not free(x, y, z, .9): continue
        n += 1; place(c, bird, x, y - .03, z, quarter(nx, nz), 1.15)
        # What they leave runs down the face under them.
        w, h, px, pz = .09 + .09 * own, min(tall - .22, .9 + 1.7 * own), x + nx * .585, z + nz * .585
        if y < 15: continue
        for e, k in ((0, 1), (.2, .6)):
            a, b = px - nz * e, pz + nx * e
            c.flat([(a - nz * w, y - .2, b + nx * w), (a + nz * w, y - .2, b - nx * w), (a + nz * w * .6, y - .2 - h * k, b - nx * w * .6), (a - nz * w * .6, y - .2 - h * k, b + nx * w * .6)], 'guano', (nx, 0, nz))
    seen.clear()
    for k, (x, y, z, nx, nz, room, tall, own) in enumerate(s for s in order if s[5] >= 1.2 and 3.4 < s[1] < 62):
        if k >= 420 or not free(x, y, z, 1.5): continue
        what = k % 7
        if what in (0, 3): place(c, hanging, x + nx * .3, y - .04, z + nz * .3, 90 * (k % 4), 1.5, long=(.8, 1.35)[k % 2])
        elif what == 1: place(c, thrift, x, y - .03, z, 90 * (k % 4), (1.3, 1.8)[k % 2])
        else: place(c, tuft, x - nx * .3, y - .05, z - nz * .3, 90 * (k % 4), (1.0, 1.5)[k % 2])
    # Beside the way up every ledge has something on it: grass in the cracks, sea pinks, and stones that have come off the bed above.
    for k, (x, y, z, nx, nz, room, tall, own) in enumerate(s for s in order if near(s[0], s[2], s[1]) > 1):
        if k >= 260 or not free(x, y, z, .8): continue
        what = int(own * 1000) % 9
        if what < 4: place(c, tuft, x + nx * .25, y - .04, z + nz * .25, 90 * (k % 4), .7)
        elif what == 4: place(c, thrift, x, y - .02, z, 90 * (k % 4), .9)
        else: place(c, chip, x + nx * (.1 + .2 * own), y - .03, z + nz * (.1 + .2 * own), 90 * (k % 4), (.7, 1.0, 1.5)[k % 3], own=k % 3)
