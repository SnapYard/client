"""How the Skyworks is lit. This is the one place to change its light: bake.py reads everything here and says what each name means. All
places are written in the hall's meters (skyworks_plan.py) and handed on in its model's own, whose origin is CENTER."""
import math
from skyworks_plan import *

here = lambda x0, x1, y0, y1, z0, z1: (x0 - CENTER[0], x1 - CENTER[0], y0, y1, z0 - CENTER[1], z1 - CENTER[1])
lamp = lambda x, y, z, size, color, watts: ((x - CENTER[0], y, z - CENTER[1]), size, color, watts)

ROOMS = [here(-HALF, HALF, FLOOR - .3, CROWN, SHUT, .2), here(-APSE[0], APSE[0], FLOOR - .3, APSE_TOP, APSE[2], BACK)]
SAMPLES = {'sky': 192, 'sun': 192, 'fire': 128, 'stone': 128}
BOUNCES = {'fire': 3, 'stone': 3}
# A hall of day: the sky through the mouth, the windows and the slots does most, the sun's own bounce warms it, and lamps are for the corners.
MIX = {'sky': (3.5, 3.5, 3.6), 'sun': (2.6, 2.4, 2.1), 'fire': (.95, .86, .76), 'stone': (.8, .74, .66)}
DEEPEN = {'fire': (1.1, .25), 'stone': (1.1, .25)}
MOST = 40
FILL = (.03, .034, .046)
LOW, HIGH, CELLS = (-20, 4, -44), (20, 28, 44), (1, 1, 1)
FLAMES = {}
FIRE, GOLD, BLUE = (1, .5, .17), (1, .68, .36), (.35, .6, 1)
SX, SY, SZ = bay_slot()
LAMPS = [
    *(lamp(s * 3.4, PENDANT_Y - .55, z, .2, GOLD, 260) for z in PENDANTS for s in (-1, 1)),
    *(lamp(s * (HALF - RIB - 1.15), BRACKET_Y - .3, z, .14, GOLD, 70) for z in BRACKETS for s in (-1, 1)),
    # The engine's stacks.
    *(lamp(x - .1, y + .35, z, .2, FIRE, 90) for x, y, z in FLAMES_AT),
    # Over the drawings, the benches and the puzzle.
    *(lamp(-HALF + .95, FLOOR + 6.0, MIDDLE(1) + u, .1, GOLD, 60) for u in (-1.6, 1.6)), *(lamp(HALF - 1.3, FLOOR + 2.4, -34.9 + u, .08, GOLD, 22) for u in (-1.3, 1.3)), *(lamp(-11.5, FLOOR + 1.85, -42.4 + u, .08, GOLD, 30) for u in (-2.7, 2.7)),
    lamp(-HALF + 2.2, FLOOR + 7.0, MIDDLE(4), .2, GOLD, 130), *(lamp(-HALF + 1.0, FLOOR + 6.95, MIDDLE(4) + .1 + u, .12, GOLD, 55) for u in (-1.5, 1.5)),
    # Up at the dial over the shutter, and behind the works.
    *(lamp(s * 6.4, OPENING[1] + 1.8, SHUT + 1.6, .2, GOLD, 120) for s in (-1, 1)),
    # The bay: lamps on posts around the turntable, and a glow from the cornice into the night of its roof.
    *(lamp(x * .985, FLOOR + 2.9, z * .985 + APSE[1] * .015, .12, GOLD, 240) for x, z in POSTS),
    *(lamp(10.4 * math.cos(a), APSE_SPRING + .5, APSE[1] - 10.4 * math.sin(a), .25, BLUE, 260) for a in (math.radians(d) for d in range(8, 180, 27))),
    # And from the crown of the dome down on what stands on the turntable.
    *(lamp(x, FLOOR + 8.5, TURN[1] + z, .35, GOLD, 420) for x, z in ((-3.2, 2.6), (3.2, 2.6), (0, -3.4))),
    # Outside: the bowls, and the lamps beside the mouth.
    *(lamp(x, BOWL_Y + .6, z, .35, FIRE, 260) for x, z in BOWLS), *(lamp(s * (MOUTH[0] + 2.25), GROUND + 4.9, FRONT + 1.6, .12, GOLD, 90) for s in (-1, 1)), lamp(0, MOUTH[2] - 1.2, FRONT + 1.0, .15, GOLD, 80),
]
from skyworks_gallery import lamps
from skyworks_rock import ARCH, BEACON, LOOKOUTS, head
# On the rock: the lamps of the gallery, of the lookouts and of the arch, and the beacon's own glow on the stone under it.
LAMPS += [
    *(lamp(x, y + 2.3, z, .2, GOLD, 170) for x, y, z, *_ in lamps()),
    *(lamp(x + s * 2.3, y + 1.3, z + 2.3, .2, GOLD, 150) for x, y, z in LOOKOUTS for s in (-1, 1)),
    *(lamp(ARCH[0], ARCH[6] - 3.3, ARCH[1] + s, .2, GOLD, 220) for s in (-2, 2)),
    *(lamp(BEACON[0] + 6 * math.cos(a), head() + 12, BEACON[1] + 6 * math.sin(a), .4, GOLD, 800) for a in (0, 1.57, 3.14, 4.71)),
]
STRONGER = []
LEAVE_OUT = ()
half, sill, spring, head = WINDOW
WALLS = [here(*b) for b in (
    (HALF + .06, WALL - .06, GROUND - 1, SPRING + .3, SHUT, 0), (-WALL + .06, -HALF - .06, GROUND - 1, SPRING + .3, SHUT, 0),
    *((a + .1, b - .1, low + .5, max(low + .7, high - .45), z0, z1 - .1) for a, b, low, high, z0, z1 in roof_strips(12)),
)]
OPENINGS = [here(*b) for b in (
    *((HALF - .5, WALL + .6, sill - .05, head + .05, MIDDLE(k) - half - .05, MIDDLE(k) + half + .05) for k in WINDOWS),
    *((arc(1 - SLOT[1])[0] - .9, arc(1 - SLOT[2])[0] + 1.4, arc(1 - SLOT[2])[1] - 1.5, arc(1 - SLOT[1], THICK)[1] + 1.5, MIDDLE(k) - SLOT[0] - .05, MIDDLE(k) + SLOT[0] + .05) for k in SLOTS),
)]
