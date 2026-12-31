"""Brick-built nature. Everything is laid out in studs, with studs only where nothing sits on top."""
import random
from kit import *
from parts import at, rot

GREENS = {'pine': (0x1E5B34, 0x2A6F3E, 0x174A2C), 'oak': (0x5E9C27, 0x74AF2E, 0x4B8522), 'birch': (0xA9BF35, 0xC2C93F, 0x8FAE2D), 'bush': (0x4C8F2B, 0x66A534)}

class Bricks:
    """x, z in studs (left/back corner), y and h in plates."""
    def __init__(self): self.list, self.full, self.solid = [], set(), set()
    def add(self, x, z, y, w, d, h, color, round_=False, stud=True):
        self.list.append((x, z, y, w, d, h, color, round_, stud))
        for i in range(w):
            for k in range(d):
                for j in range(h):
                    cell = (round(x + i, 1), round(z + k, 1), y + j)
                    self.full.add(cell)
                    if not round_: self.solid.add(cell)
    def exposed_faces(self, x, z, y, w, d, h, ground_bottom=True):
        S = self.solid
        faces = []
        if not all((round(x - 1, 1), round(z + k, 1), y + j) in S for k in range(d) for j in range(h)): faces.append('-x')
        if not all((round(x + w, 1), round(z + k, 1), y + j) in S for k in range(d) for j in range(h)): faces.append('+x')
        if not all((round(x + i, 1), round(z - 1, 1), y + j) in S for i in range(w) for j in range(h)): faces.append('-z')
        if not all((round(x + i, 1), round(z + d, 1), y + j) in S for i in range(w) for j in range(h)): faces.append('+z')
        if not ((ground_bottom and y == 0) or all((round(x + i, 1), round(z + k, 1), y - 1) in S for i in range(w) for k in range(d))): faces.append('-y')
        if not all((round(x + i, 1), round(z + k, 1), y + h) in S for i in range(w) for k in range(d)): faces.append('+y')
        return faces
    def draw(self, m, lod, ground_bottom=True):
        for x, z, y, w, d, h, color, r, stud in self.list:
            m.tint = srgb(color); cx, cz = (x + w / 2) * STUD, (z + d / 2) * STUD
            if r:
                m.cyl(w * STUD / 2 - .003, y * PLATE, (y + h) * PLATE, 16 if not lod else 8, bevel=.012 if not lod else 0.0, matrix=at(cx, 0, cz), bottom=not lod)
            else:
                faces = self.exposed_faces(x, z, y, w, d, h, ground_bottom)
                if not faces: continue
                if lod:
                    m.box_faces(x * STUD, (x + w) * STUD, y * PLATE, (y + h) * PLATE, z * STUD, (z + d) * STUD, faces)
                else:
                    m.box(x * STUD + .002, (x + w) * STUD - .002, y * PLATE, (y + h) * PLATE, z * STUD + .002, (z + d) * STUD - .002, bevel=.012, seg=1, no_bottom=('-y' not in faces))
            if stud and not lod:
                sseg = 6 if y >= 12 else 8
                for i in range(w):
                    for k in range(d):
                        if (round(x + i, 1), round(z + k, 1), y + h) in self.full or r and w > 2 and math.hypot(i + .5 - w / 2, k + .5 - d / 2) > w / 2 - .3: continue
                        m.stud((x + i + .5) * STUD, (y + h) * PLATE, (z + k + .5) * STUD, sseg)

def emit(name, bricks, extra=None, reach=.9, lods=(0, 1), ground_bottom=True):
    for lod in lods:
        m = Mesh(); bricks.draw(m, lod, ground_bottom=ground_bottom)
        if extra: extra(m, lod)
        m.finish(f'{name}@{lod}', tinted=True, samples=20 if not lod else 14, reach=reach, ground=ground_bottom)

def disc(b, y, radius, h, colors, rnd, jitter=.35):
    """A ragged layer of leaves from 2x2 and 1x1 bricks."""
    n = math.ceil(radius)
    for i in range(-n, n, 2):
        for k in range(-n, n, 2):
            r = math.hypot(i + 1, k + 1)
            if r < radius - .4 + rnd.random() * jitter: b.add(i, k, y, 2, 2, h, rnd.choice(colors))
            elif r < radius + .9:
                for a in (0, 1):
                    for c in (0, 1):
                        if math.hypot(i + a + .5, k + c + .5) < radius - .1 + rnd.random() * jitter: b.add(i + a, k + c, y, 1, 1, h, rnd.choice(colors))

def build():
    rnd = random.Random(4)
    for v, (tall, wide) in enumerate(((10, 5.2), (13, 6.0), (7, 4.2))):
        b = Bricks(); b.add(-1, -1, 0, 2, 2, 6, 0x5E3218, True)
        y = 6
        for i in range(tall):
            r = wide * (1 - i / tall) ** .85 + .8
            disc(b, y, r, 3, GREENS['pine'], rnd); y += 3
            if i % 2 == 0 and i < tall - 1: disc(b, y, max(1, r - 1.4), 1, GREENS['pine'], rnd); y += 1
        b.add(-1, -1, y, 2, 2, 3, GREENS['pine'][1], True); b.add(-.5, -.5, y + 3, 1, 1, 3, GREENS['pine'][1], True)
        emit(f'pine{v}', b)
    for kind, trunk, specs in (('oak', 0x6E4322, ((12, 9, 5.6), (15, 11, 6.6), (9, 7, 4.6))), ('birch', 0xE8E6DC, ((15, 10, 3.6), (21, 11, 3.9), (12, 8, 3.1)))):
        for v, (base, layers, wide) in enumerate(specs):
            b = Bricks()
            for j in range(base // 3): b.add(-1, -1, j * 3, 2, 2, 3, trunk if kind == 'oak' or j % 2 else 0xCFCdC2, True)
            for i in range(layers):
                t = (i + .5) / layers; disc(b, base + i * 3, wide * math.sin(math.pi * (.14 + t * .74)) ** .7, 3, GREENS[kind], rnd, 1.3)
            emit(f'{kind}{v}', b)
    for v in range(3):
        b = Bricks(); disc(b, 0, 2.2 + v * .4, 3, GREENS['bush'], rnd, .8); disc(b, 3, 1.3 + v * .3, 2 + v % 2, GREENS['bush'], rnd, .8); emit(f'bush{v}', b, reach=.5)
        grays = (0x8B8F92, 0x74787C, 0x9EA3A6)
        b = Bricks(); disc(b, 0, 1.6 + v * .3, 2, grays, rnd, .8); b.add(-1, -1 + v % 2, 2, 2, 1, 2, grays[v]); emit(f'rock{v}', b, reach=.5)
        b = Bricks(); disc(b, 0, 3.6 + v * .5, 3, grays, rnd, 1); disc(b, 3, 2.7 + v * .4, 3, grays, rnd, 1); disc(b, 6, 1.5 + v * .4, 3, grays, rnd, 1); emit(f'boulder{v}', b)
        petal = (0xF2F1EC, 0xE2231A, 0xF9BD04)[v]
        def flower(m, lod, petal=petal, v=v):
            r = random.Random(v)
            for _ in range(3):
                x, z, h = (r.random() - .5) * .5, (r.random() - .5) * .5, .2 + r.random() * .16
                m.tint = srgb(0x3C8A2E); m.cyl(.018, 0, h, 6 if not lod else 4, bevel=.002, matrix=at(x, 0, z), bottom=False)
                if not lod: m.ball(.045, matrix=at(x + .05, .07, z) @ Matrix.Diagonal((1.3, .35, .7, 1)), seg=8, rings=4)
                m.tint = srgb(petal)
                if lod: m.cyl(.085, h, h + .03, 6, bevel=.004, matrix=at(x, 0, z)); continue
                for a in range(5): m.cyl(.042, 0, .028, 10, bevel=.006, matrix=at(x + .06 * math.cos(a * math.tau / 5), h, z + .06 * math.sin(a * math.tau / 5)))
                m.tint = srgb(0xF9BD04 if v != 2 else 0xF07008); m.cyl(.036, h + .01, h + .05, 12, bevel=.008, matrix=at(x, 0, z))
        emit(f'flower{v}', Bricks(), flower, .25)
        def reed(m, lod, v=v):
            r = random.Random(v + 9)
            for _ in range(5):
                x, z, h = (r.random() - .5) * .5, (r.random() - .5) * .5, .55 + r.random() * .5; T = at(x, 0, z) @ rot('Z', (r.random() - .5) * 16)
                m.tint = srgb(0x6E8F32); m.cyl(.022, 0, h, 6, bevel=.002, matrix=T, bottom=False); m.tint = srgb(0x5E3218); m.cyl(.04, h, h + .2, 10 if not lod else 5, bevel=.012, matrix=T)
        emit(f'reed{v}', Bricks(), reed, .3)
        # Clouds: big stacked white bricks, scaled up in the game (only @1 is used).
        b = Bricks(); w = 7 + v * 2
        for i in range(-w, w, 2):
            for k in range(-4, 4, 2):
                t = 1 - (i / w) ** 2 - ((k + 1) / 5) ** 2
                for j in range(6):
                    if t > .08 + abs(j - 1) * .15 + rnd.random() * .22: b.add(i, k, j * 3, 2, 2, 3, 0xFFFFFF)
        emit(f'cloud{v}', b, reach=1.2, lods=(1,), ground_bottom=False)
    # Lighthouse, a landmark visible from anywhere on the island.
    b = Bricks()
    for i in range(3): b.add(-7, -7, i * 3, 14, 14, 3, (0x74787C, 0x8B8F92)[i % 2], True)
    def tower(m, lod):
        n = 48 if not lod else 16; y = 9 * PLATE
        for i in range(12):
            r = 1.95 - i * .075; m.tint = srgb(0xC4120A if (i // 2) % 2 else 0xF2F1EC); m.cyl(r, y, y + .8, n, bevel=.02); y += .8
        m.tint = srgb(0x565B60); m.cyl(1.55, y, y + .16, n, bevel=.02); y += .16
        for a in range(16):
            x, z = 1.45 * math.cos(a * math.tau / 16), 1.45 * math.sin(a * math.tau / 16); m.cyl(.03, y, y + .6, 8, bevel=.004, matrix=at(x, 0, z))
        m.torus(1.45, .035, n, 6, matrix=at(0, y + .6, 0)); m.tint = srgb(0xFFE9A8); m.cyl(.62, y, y + 1.3, n, 'glow', .02)
        m.tint = srgb(0x565B60)
        for a in range(8): m.cyl(.04, y, y + 1.4, 8, bevel=.004, matrix=at(.85 * math.cos(a * math.tau / 8), 0, .85 * math.sin(a * math.tau / 8)))
        m.tint = srgb(0xC4120A); m.cyl(1.08, y + 1.4, y + 2.2, n, bevel=.02, r1=.2); m.ball(.17, matrix=at(0, y + 2.32, 0))
        m.tint = srgb(0x5E3218); m.box(-.42, .42, 9 * PLATE, 9 * PLATE + 1.7, -2.02, -1.8, bevel=.02); m.tint = srgb(0x17181A)
        for i in (4, 7, 10): m.box(-.2, .2, 9 * PLATE + i * .8, 9 * PLATE + i * .8 + .55, -2.02 + i * .075, -1.5, bevel=.02)
    emit('lighthouse0', b, tower, 1.4)
