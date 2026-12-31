"""The Skyworks' riggers: their colors, and the parts that are used all over the hall. A `Rigger` is the forge's `Smith` (rivets, girders,
pipes, wheels, dials, chains) with pale stone, honey-colored timber, blue iron, canvas and brass in place of basalt and soot."""
from forge_kit import *
from skyworks_plan import *

FINISH.update({
    # The rock's own beds, and what grows and sits on them.
    'bed0': ('plastic', 0xBE9D66), 'bed1': ('plastic', 0xA68756), 'bed2': ('plastic', 0xB58550), 'bed3': ('plastic', 0xDAB981), 'bed4': ('plastic', 0x957750),
    'guano': ('plastic', 0xF4F0E4), 'turf': ('plastic', 0x5F8C33), 'turf2': ('plastic', 0x4F7B2D), 'turf3': ('plastic', 0x789C3D), 'wet': ('plastic', 0x3B352E),
    # Dressed stone of the same kind.
    'ash': ('plastic', 0xE4D2AF), 'ash2': ('plastic', 0xD8C39C), 'ash3': ('plastic', 0xEDDFC1), 'ash4': ('plastic', 0xCDB68E), 'joint2': ('plastic', 0x9C8762), 'pavé': ('plastic', 0xD3C4A6),
    'step': ('plastic', 0xF0E5CB), 'slate': ('plastic', 0x5C6B78), 'slate2': ('plastic', 0x6A7A87), 'slate3': ('plastic', 0x50606D),
    # Timber: the vault's boards, beams, and the planks of the floor, bleached where people walk.
    'oak': ('plastic', 0xB97F48), 'oak2': ('plastic', 0xC68D54), 'oak3': ('plastic', 0xAB7340), 'oak4': ('plastic', 0xD29C62), 'beam': ('plastic', 0x8A5630), 'beam2': ('plastic', 0x77482A),
    'deck': ('plastic', 0xC09A6B), 'deck2': ('plastic', 0xCDA97A), 'deck3': ('plastic', 0xB38C5E), 'deck4': ('plastic', 0xD8B789), 'spruce': ('plastic', 0xE6C590), 'spruce2': ('plastic', 0xD9B37A),
    # Iron, painted blue; and the reds and creams of what flies.
    'blue': ('plastic', 0x2C5F7C), 'blue2': ('plastic', 0x3A7391), 'blue3': ('plastic', 0x234C65), 'night': ('plastic', 0x173249), 'night2': ('plastic', 0x1E3F5B),
    'lead': ('plastic', 0x7C96A0), 'lead2': ('plastic', 0x6E8993), 'lead3': ('plastic', 0x8AA3AB), 'signal': ('plastic', 0xD8502B), 'signal2': ('plastic', 0xB83E22), 'cream': ('plastic', 0xF3E6C8), 'aqua': ('plastic', 0x4FB3B8), 'sunny': ('plastic', 0xF0B63C),
    'canvas': ('plastic', 0xEFE0BE), 'canvas2': ('plastic', 0xE5D2A8), 'blueprint': ('plastic', 0x1F5E9C), 'chalk': ('plastic', 0xE9F4FF), 'tar': ('plastic', 0x4B4036),
    # Canvas that moves, and flags.
    'sail': ('cloth', 0xF2E4C4), 'sailred': ('cloth', 0xD8502B), 'sailblue': ('cloth', 0x2F7F9E), 'sailsun': ('cloth', 0xF0B63C), 'sailnight': ('cloth', 0x1D466A),
    'flagred': ('flag', 0xD8502B), 'flagcream': ('flag', 0xF5E9CC), 'flagblue': ('flag', 0x2F7F9E), 'flagsun': ('flag', 0xF0B63C),
    'star': ('hot', 0xFFE3A6), 'lit': ('hot', 0xFFD48A), 'sky2': ('hot', 0xA9D4EE),
})
ASH = ('ash', 'ash2', 'ash', 'ash3', 'ash4', 'ash')
OAK = ('oak', 'oak2', 'oak', 'oak3', 'oak4', 'oak2')
DECK = ('deck', 'deck2', 'deck', 'deck3', 'deck4', 'deck2')


class Rigger(Smith):
    def stones(self, T, x0, x1, y0, y1, holes=(), long=1.5, tall=.74, z=0, cols=ASH, joint='joint2', out=(.02, .035, .05)):
        """Dressed stone in courses before a sheet of mortar."""
        for a, b, p, q in minus((x0, x1, y0, y1), holes): self.sheet(T, [(a, p), (b, p), (b, q), (a, q)], z - .015 if not self.lod else z + .02, joint if not self.lod else cols[0])
        if self.lod: return
        gap, rows = .013, max(1, round((y1 - y0) / tall))
        for r in range(rows):
            a, b = y0 + (y1 - y0) * r / rows, y0 + (y1 - y0) * (r + 1) / rows
            n = max(1, round((x1 - x0) / long))
            edges = [x0] + [x0 + (x1 - x0) * (i + (.5 if r % 2 else 0)) / n + self.rnd.uniform(-.1, .1) for i in range(0 if r % 2 else 1, n)] + [x1]
            for p, q in zip(edges, edges[1:]):
                col, up = self.rnd.choice(cols), self.rnd.choice(out)
                for u0, u1, v0, v1 in minus((p, q, a, b), holes):
                    if u1 - u0 > .06 and v1 - v0 > .06: self.slab(T, u0 + gap, u1 - gap, v0 + gap, v1 - gap, z - .015, z + up, col, .02)

    def boards(self, T, x0, x1, y0, y1, wide=.42, holes=(), z=0, cols=OAK, along='y', back='beam2'):
        """Planks side by side, standing or lying."""
        for a, b, p, q in minus((x0, x1, y0, y1), holes): self.sheet(T, [(a, p), (b, p), (b, q), (a, q)], z if not self.lod else z + .03, back if not self.lod else cols[0])
        if self.lod: return
        u0, u1 = (x0, x1) if along == 'y' else (y0, y1)
        n = max(1, round((u1 - u0) / wide))
        for i in range(n):
            a, b = u0 + (u1 - u0) * i / n + .008, u0 + (u1 - u0) * (i + 1) / n - .008
            box = (a, b, y0, y1) if along == 'y' else (x0, x1, a, b)
            for p, q, r, s in minus(box, holes):
                if q - p > .05 and s - r > .05: self.slab(T, p, q, r, s, z, z + .04, cols[(i * 5 + int(abs(x0) * 3)) % len(cols)], .01)

    def board(self, T, x0, x1, y0, y1, z, col, joint, gap=.014):
        """A board or a flag with its joints on two sides, all in one plane: so a whole floor of them is one piece of the light's picture."""
        u, v = x1 - gap, y1 - gap
        for (a, b, p, q), k in (((x0, u, y0, v), col), ((u, x1, y0, y1), joint), ((x0, u, v, y1), joint)): self.sheet(T, [(a, p), (b, p), (b, q), (a, q)], z, k)

    def girder(self, T, x0, x1, y, high=.5, out=.3, col='blue', edge='brass'):
        """A riveted beam on a wall, with brass along both its edges."""
        self.slab(T, x0, x1, y, y + high, 0, out * .6, col, 0)
        for a in (y, y + high - .1): self.slab(T, x0, x1, a, a + .1, 0, out, 'blue2', .02)
        self.slab(T, x0, x1, y + high, y + high + .05, 0, out * .8, edge, .01); self.slab(T, x0, x1, y - .05, y, 0, out * .8, edge, .01)
        if not self.lod: self.rivets(T, x0 + .15, y + high / 2, x1 - .15, y + high / 2, .4, out * .6, .045, 'brass')

    def kestrel(self, T, s=1.0, z=0, body='brass', wing='brass', edge='bronze2', thick=1.0):
        """The sign of the place: a hovering kestrel seen from below, wings spread and tail fanned, 2.4 s from tip to tip."""
        k = thick
        for m in (-1, 1):
            fly = [(0, .30), (.34, .46), (.62, .40), (.92, .50), (1.20, .28), (1.06, .20), (1.10, .06), (.93, .08), (.93, -.07), (.76, .0), (.70, -.14), (.52, -.03), (.30, -.10), (0, -.10)]
            self.relief(T, [(m * x * s, y * s) for x, y in fly], z + .06 * k, edge, .015 * k, z)
            self.relief(T, [(m * x * s * .97, (y * .84 + .035) * s) for x, y in [(0, .28), (.34, .43), (.62, .37), (.90, .45), (1.10, .28), (.92, .16), (.72, .11), (.5, .08), (.28, .02), (0, .02)]], z + .1 * k, wing, .015 * k, z + .06 * k)
            if not self.lod:
                for i, (x, y) in enumerate(((.36, .16), (.5, .19), (.64, .2), (.78, .24), (.92, .29))): self.relief(T @ at(m * x * s, y * s, 0) @ rot('Z', m * (14 + i * 9)), [(-.024 * s, -.2 * s), (.024 * s, -.2 * s), (.03 * s, .1 * s), (-.03 * s, .1 * s)], z + .125 * k, edge, 0, z + .1 * k)
        for i in range(5):
            a = (i - 2) * 13
            self.relief(T @ at(0, -.12 * s, 0) @ rot('Z', a), [(-.03 * s, 0), (.03 * s, 0), (.085 * s, -.62 * s), (0, -.68 * s), (-.085 * s, -.62 * s)], z + (.07 + .012 * (i % 2)) * k, (wing, edge)[i % 2], .01 * k, z)
        self.relief(T, [(-.1 * s, -.2 * s), (.1 * s, -.2 * s), (.15 * s, .08 * s), (.12 * s, .36 * s), (.09 * s, .52 * s), (0, .6 * s), (-.09 * s, .52 * s), (-.12 * s, .36 * s), (-.15 * s, .08 * s)], z + .16 * k, body, .03 * k, z)
        self.relief(T, [(-.055 * s, .5 * s), (.055 * s, .5 * s), (.0, .7 * s)], z + .13 * k, edge, .01, z)

    def rose(self, T, r, z=0, colors=('night', 'aqua', 'cream', 'signal'), points=16, inlay=.0, step=.012):
        """A wind rose: rings and long points, half of each in the light and half in the shade. It lies on what is at `z`."""
        up = lambda k: z + step * (k + 1) + inlay
        n = 48 if not self.lod else 20
        night, aqua, cream, signal = colors
        for k, (q, col) in enumerate(((1.0, 'brass'), (.965, night), (.80, 'brass'), (.785, cream))): self.relief(T, disc(r * q, n), up(k), col, 0, z)
        if self.lod: 
            for i in range(8): self.relief(T @ rot('Z', i * 45), [(-.1 * r, .12 * r), (0, .95 * r if i % 2 == 0 else .62 * r), (.1 * r, .12 * r)], up(4), signal if i % 2 == 0 else aqua, 0, z)
            return
        for i in range(32):
            R = T @ rot('Z', i * 360 / 32)
            self.relief(R, [(-.012 * r, .82 * r), (.012 * r, .82 * r), (.012 * r, (.9 if i % 2 else .945) * r), (-.012 * r, (.9 if i % 2 else .945) * r)], up(2), 'brass', 0, up(1))
        def point(a, long, wide, light, dark, k):
            R = T @ rot('Z', a)
            self.relief(R, [(0, 0), (-wide * r, wide * r * 1.15), (0, long * r)], up(k), light, 0, z); self.relief(R, [(0, 0), (0, long * r), (wide * r, wide * r * 1.15)], up(k), dark, 0, z)
        if points > 8:
            for i in range(8): point(22.5 + i * 45, .62, .05, 'slate', 'slate3', 4)
        for i in range(4): point(45 + i * 90, .74, .10, aqua, 'blue', 5)
        for i in range(4): point(i * 90, .96, .125, signal, 'signal2', 6)
        for k, (q, col) in enumerate(((.17, 'brass'), (.145, night), (.075, 'brass'))): self.relief(T, disc(r * q, 24), up(7 + k), col, 0, z)

    def prop(self, T, r, blades=2, col='spruce', tip='signal', hub='brass', twist=1):
        """A propeller about the axis z of its frame, carved from the wood, with painted tips."""
        for b in range(blades):
            R = T @ rot('Z', b * 360 / blades)
            rows, n = [], 7 if not self.lod else 3
            for i in range(n + 1):
                f = i / n; y = r * (.1 + .9 * f)
                w = r * (.045 + .1 * math.sin(math.pi * min(1, .15 + f * .8)) * (1 - .3 * f)); a = math.radians((38 - 30 * f) * twist); h = r * .028 * (1.25 - f)
                rows.append([(w * math.cos(a) * u + h * math.sin(a) * v, y, w * math.sin(a) * u * -1 + h * math.cos(a) * v) for u, v in ((-1, 0), (0, -1), (1, 0), (0, 1))])
            cut = n - 1
            self.skin(rows[:cut + 1], col, True, R); self.skin(rows[cut:], tip, True, R)
        self.hub(T, r * .12, r * .13, hub)

    def fan(self, T, r, a0, a1, n, col, z=0, high=.05, inner=.0):
        """Rays between two angles, every other one, on a wall."""
        for i in range(n):
            if i % 2: continue
            p, q = (math.radians(a0 + (a1 - a0) * (i + e) / n) for e in (0, 1))
            self.relief(T, [(inner * math.cos(p), inner * math.sin(p)), (r * math.cos(p), r * math.sin(p)), (r * math.cos(q), r * math.sin(q)), (inner * math.cos(q), inner * math.sin(q))] if inner else [(0, 0), (r * math.cos(p), r * math.sin(p)), (r * math.cos(q), r * math.sin(q))], z + high, col, 0, z)

    def streamer(self, p, long, wide, col, sway=.25, turn=0, n=8):
        """A ribbon of cloth that hangs from a place."""
        x, y, z = p
        c, s = math.cos(turn), math.sin(turn)
        def face(u, v):
            a = (v - .5) * wide * (1 - .55 * u); b = sway * math.sin(u * 5.1 + x) * u
            return x + a * c - b * s, y - long * u, z + a * s + b * c
        self.cloth(face, n, 1, col, .012)

    def bowl(self, T, r=.42, col='blue'):
        """A lamp under a wide enameled shade, hanging by its top at the origin of its frame."""
        self.turned(T, [(r, -.62 * r), (r * .94, -.46 * r), (r * .42, -.08 * r), (r * .16, .1 * r), (0, .14 * r)], 18, col); self.turned(T, [(0, -.1 * r), (r * .4, -.16 * r), (r * .9, -.5 * r), (r * .96, -.62 * r)], 18, 'cream')
        self.turned(T, [(0, -.72 * r), (r * .26, -.6 * r), (r * .3, -.36 * r), (r * .14, -.12 * r)], 10, 'glow'); self.turned(T, [(r * .95, -.66 * r), (r * 1.05, -.66 * r), (r * 1.05, -.54 * r), (r * .95, -.54 * r)], 18, 'brass', False)


def flat_at(y): return at(0, y, 0) @ rot('X', -90)  # a frame that lies on the floor: x east, y north, z up


def vaulted(u, out=0):
    """A frame on the inside of the vault: x along the hall to the north or south, y up the arc, z into the hall."""
    x, y = arc(u, out)
    e = 1e-3
    (a, b), (c, d) = arc(max(-1, u - e), out), arc(min(1, u + e), out)
    along = Vector((c - a, d - b, 0)).normalized()
    if u > 0: along = -along
    up = along
    normal = Vector((-up.y, up.x, 0)) if u > 0 else Vector((up.y, -up.x, 0))
    if normal.dot(Vector((-x, SPRING - y, 0))) < 0: normal = -normal
    right = up.cross(normal)
    M = Matrix((right, up, normal)).transposed().to_4x4(); M.translation = Vector((x, y, 0))
    return M
