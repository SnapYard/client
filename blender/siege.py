"""The catapult of Siege Isles, in two pieces: a frame on the ground and an arm that swings on its axle. The axle must match PIVOT in src/render/siege.ts."""
from kit import *
from parts import at, rot
from scenery import Bricks, emit

WOOD = (0x7A4A24, 0x86532B, 0x6D411E); DARK = 0x3B2413; RED = 0xC4120A; GOLD = 0xF9BD04; IRON = 0x565B60
PIVOT = 1.12

def wheel(m, x, z, r=.36):
    T = at(x, r, z) @ rot('Z', 90)
    m.tint = srgb(DARK); m.cyl(r, -.09, .09, 28, bevel=.025, matrix=T)
    m.tint = srgb(WOOD[1]); m.cyl(r * .74, -.11, .11, 24, bevel=.02, matrix=T)
    m.tint = srgb(GOLD); m.cyl(.09, -.16, .16, 16, bevel=.02, matrix=T)
def base(m, lod):
    for s in (-1, 1):
        for z in (-.86, .86): wheel(m, s * .72, z)
        m.tint = srgb(WOOD[0]); m.box(s * .5 - .11, s * .5 + .11, .3, .54, -1.18, 1.18, bevel=.025)
        # An A of two beams on each side carries the axle.
        for z in (-.62, .62):
            tall = math.hypot(PIVOT - .46, z); m.tint = srgb(WOOD[1])
            m.box(-.085, .085, 0, tall + .06, -.085, .085, bevel=.02, matrix=at(s * .5, .46, z) @ rot('X', math.degrees(math.atan2(-z, PIVOT - .46))))
        m.tint = srgb(GOLD); m.cyl(.17, -.03, .03, 24, bevel=.015, matrix=at(s * .63, PIVOT, 0) @ rot('Z', 90))
    for z in (-1.02, -.1, 1.02): m.tint = srgb(WOOD[2]); m.box(-.44, .44, .32, .5, z - .1, z + .1, bevel=.02)
    for x in (-.5, .5):
        for i in range(6): m.tint = srgb(WOOD[0]); m.stud(x, .54, -1 + i * .4, 14)
    m.tint = srgb(IRON); m.cyl(.06, -.62, .62, 16, bevel=.01, matrix=at(0, PIVOT, 0) @ rot('Z', 90))
    # A padded bar in front stops the arm.
    m.tint = srgb(RED); m.cyl(.1, -.5, .5, 18, bevel=.03, matrix=at(0, 1.55, -.5) @ rot('Z', 90))
    for s in (-1, 1): m.tint = srgb(WOOD[2]); m.box(-.06, .06, 0, 1.12, -.06, .06, bevel=.015, matrix=at(s * .5, .5, -.72) @ rot('X', 11))
def arm(m, lod):
    m.tint = srgb(WOOD[1]); m.box(-.1, .1, -.1, .1, -.62, 1.5, bevel=.028)
    for z in (.35, .8, 1.25): m.tint = srgb(GOLD); m.box(-.115, .115, -.115, .115, z - .04, z + .04, bevel=.012)
    m.tint = srgb(RED); m.box(-.3, .3, -.62, -.02, -.94, -.42, bevel=.035)
    for x in (-.175, .175):
        for z in (-.85, -.51): m.stud(x, -.02, z, 14)
    # The cup
    m.tint = srgb(DARK); m.lathe([(0, -.14), (.24, -.13), (.4, -.02), (.47, .14), (.43, .15), (.35, .03), (.2, -.05), (0, -.06)], 30, matrix=at(0, .02, 1.78))

def build():
    for name, f in (('base', base), ('arm', arm)): emit(f'siege-{name}', Bricks(), f, 1.0, lods=(0,), ground_bottom=False)
