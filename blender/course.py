"""Rings, arches and the scoreboard for timed runs. The insides must match RING in src/core/course.ts."""
from kit import *
from parts import at, rot
from scenery import Bricks, emit

R, THICK = 13.0, 1.5
GOLD = (0xFFC20E, 0xF59A0C); SAND = (0xE8552F, 0xF6E3BC); CHECK = (0x17181A, 0xF4F2EC); DARK = 0x3B2413; BLUE = 0x14509F

def block(m, a, step, colors, i, check):
    """One brick of a hoop, its outer face studded."""
    half = (R + THICK) * math.tan(math.radians(step / 2)) - .02; T = rot('Z', a)
    for k, (z0, z1) in enumerate(((-.8, 0), (0, .8)) if check else ((-.8, .8),)):
        m.tint = srgb(colors[(i + k) % 2])
        # Narrower inside than outside, so that neighbors meet.
        inner = half * R / (R + THICK); m.prism([(z0 + .01, 0), (z1 - .01, 0), (z1 - .01, THICK), (z0 + .01, THICK)], -inner, inner, bevel=.05, seg=2, matrix=T @ at(0, R, 0))
        for x in (-inner * .5, inner * .5): m.cyl(.27, 0, .2, 14, bevel=.04, matrix=T @ at(x, R + THICK, (z0 + z1) / 2))
def ring(colors, check=False):
    def f(m, lod):
        for i in range(40): block(m, i * 9, 9, colors, i, check)
    return f
def arch(colors, check=False):
    def f(m, lod):
        lift = 8.0
        for i in range(20): block(m, -85.5 + i * 9, 9, colors, i, check)
        for v in m.bm.verts: v.co.y += lift
        for s in (-1, 1):
            for j in range(11):  # posts, sunk deep enough for the lowest dune
                y = lift - (j + 1) * 1.4
                for k, (z0, z1) in enumerate(((-.8, 0), (0, .8)) if check else ((-.8, .8),)):
                    m.tint = srgb(colors[(j + k) % 2]); m.box(s * R if s > 0 else -R - THICK, R + THICK if s > 0 else -R, y + .012, y + 1.388, z0 + .01, z1 - .01, bevel=.05, seg=2)
            m.tint = srgb(DARK); m.box(s * (R + THICK / 2) - 1.4, s * (R + THICK / 2) + 1.4, -7.4, .5, -1.5, 1.5, bevel=.08, seg=2)
    return f
def board(m, lod):
    for s in (-1, 1):
        for j in range(4): m.tint = srgb(DARK if j % 2 else 0x4A2E1A); m.box(s * 2.9 - .22, s * 2.9 + .22, j * .42 - .1, j * .42 + .31, -.22, .22, bevel=.02)
    m.tint = srgb(BLUE); m.box(-3.35, 3.35, 1.2, 5.7, -.2, .1, bevel=.03)
    for i in range(16):
        m.tint = srgb(GOLD[i % 2]); x = -3.36 + i * .42
        for y in (1.12, 5.52): m.box(x + .005, x + .415, y, y + .28, -.26, .24, bevel=.02); 
        m.stud(x + .21, 5.8, 0, 14)
    for j in range(10):
        for s in (-1, 1): m.tint = srgb(GOLD[j % 2]); m.box(s * 3.5 - .14, s * 3.5 + .14, 1.4 + j * .412, 1.4 + j * .412 + .405, -.26, .24, bevel=.02)

def build():
    for name, f in (('ring', ring(GOLD)), ('ring-check', ring(CHECK, True)), ('arch', arch(SAND)), ('arch-check', arch(CHECK, True)), ('board', board)): emit(f'course-{name}', Bricks(), f, 1.2, lods=(0,), ground_bottom=False)
