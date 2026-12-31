"""How the forge hall and the dock behind it are lit. This is the one place to change its light: bake.py reads everything here and says what each name
means. All places are written in the hall's meters (forge_plan.py) and handed on in its model's own, whose origin is CENTER."""
import math
from forge_dock_plan import DECKS, FALLS, HOODS, LAMPS as POSTS, STAGE, STAGINGS, STANDS, VEINS
from forge_plan import BASKETS, BAYS, BASIN, CENTER, CHIMNEYS, DOLPHINS, DOCK, DOOR, FACE, FLOOR, FURNACE, GATE_LAMPS, HALL, HANGING, HIGH_LAMPS, LANTERNS, LIGHTS, NICHE, NORTH, OPENING, OUTDOORS, PORCH, PORTAL, PORTAL_OUT, QUAY, RADIUS, RING, RING_LAMPS, SOUTH, STAIRS, SPRING, TOWER, WEST, ceiling, rocks

here = lambda x0, x1, y0, y1, z0, z1: (x0 - CENTER[0], x1 - CENTER[0], y0, y1, z0 - CENTER[1], z1 - CENTER[1])
lamp = lambda x, y, z, size, color, watts: ((x - CENTER[0], y, z - CENTER[1]), size, color, watts)
def between(x, y, z, size, color, watts):
    """A lamp half way between the places where the air's light is measured, as near as may be to where it is asked for."""
    return (round(x - CENTER[0]), round(y), round(z - CENTER[1] - .5) + .5), size, color, watts


X0, X1, Z0, Z1 = HALL
ROOMS = [here(X0, X1, FLOOR - .6, 25, Z0, Z1 + 2.5), here(DOCK[0] - 2, WEST, FLOOR - 1.8, 19, DOCK[2], DOCK[3] + .6)]
SAMPLES = {'sky': 192, 'sun': 192, 'fire': 128, 'stone': 128}
BOUNCES = {'fire': 3, 'stone': 3}
# The stone and the iron are dark and take most of what falls on them, so the fires are strong. What runs and what glows in the model
# itself (the fall, the runners, the lamps) is the layer `stone`.
MIX = {'sky': (1.6, 1.62, 1.72), 'sun': (1.0, 1.0, 1.05), 'fire': (.8, .69, .64), 'stone': (.55, .48, .43)}
LIFT = {'fire': (1.2, .05)}
DEEPEN = {'sky': (.5, .9), 'fire': (1.3, .3), 'stone': (1.3, .3)}
MOST = 40
FILL = (.004, .007, .015)
# Lamps are kept half way between the places where the air's light is measured: beside one, a place would be as bright as the lamp.
LOW, HIGH, CELLS = (-39, -3, -17.5), (14, 33, 17.5), (1, 1, 1)
FLAMES = {}
EMBER, FIRE, GOLD, SKY = (1, .36, .09), (1, .5, .17), (1, .66, .33), (.42, .7, 1)
WHITE = (.8, .923, 1)
MID = (FURNACE[0] + FURNACE[1]) / 2
LAMPS = [
    # The mouth of the furnace: one lamp in it, and one that throws its light over the casting floor.
    lamp(MID, 4.3, FURNACE[3] - .5, .35, FIRE, 45), *(lamp(MID + u, 7.0, -19.4, .4, FIRE, 130) for u in (-3, 3)), *(lamp(x, 5.0, z, .5, FIRE, 210) for x, z in ()),
    lamp(MID, 2.4, FURNACE[3] + .7, .15, FIRE, 90),
    # The fall, which is bright enough itself, and what it throws up out of its basin.
    *(lamp(x, 3.0, 4.1, .4, EMBER, 280) for x in (8.6, 9.6, 10.6)), lamp(20.6, 4.0, 4.1, .5, EMBER, 120),
    # Behind the bars of the south wall, and the fire doors of the stoves.
    *(lamp(x, 4.0, Z1 + .55, .3, EMBER, 210) for x, _ in BAYS), *(lamp(x, 7.6, Z1 + .5, .3, EMBER, 90) for x, _ in BAYS),
    *(lamp(4.15, FLOOR + 1.35, z, .15, FIRE, 50) for z in (-21.0, -17.3, -13.6)),
    # The gate stands in no bake, for it moves; what runs in its channels lights the wall and the water before it.
    lamp(2.6, 6.8, -2.1, .8, FIRE, 110), lamp(1.2, 3.0, -8.9, .3, FIRE, 60), lamp(1.2, 3.0, 4.6, .3, FIRE, 60),
    # Baskets of fire.
    lamp(6.7, FLOOR + 1.75, -7.75, .2, FIRE, 150), lamp(24.4, 3.0, -7.6, .2, FIRE, 150),
    # Lamps along the edge of the quay.
    *(lamp(x, FLOOR + 1.65, -5.93, .12, GOLD, 75) for x in LANTERNS),
    # Embers under the grates.
    *(lamp(x, FLOOR + .12, z, .1, EMBER, 26) for x, z in ((8.6, -20.8), (9.6, -20.8), (15.6, -20.8), (16.6, -20.8), (2.7, -8), (3.6, -8), (22.8, -19.6), (23.9, -19.6), (22.6, -11.9), (23.6, -11.9))),
    # The ring over the casting floor, white after MIX has had its say, for the colors of the metals must read true.
    *(lamp(RING[0] + RING[3] * math.cos(a), RING[2] - .22, RING[1] + RING[3] * math.sin(a), .1, WHITE, 450) for a in (k * math.tau / RING_LAMPS for k in range(RING_LAMPS))),
    # The lanterns on the trusses, one behind the flywheel, one at the head of the water stairs.
    *(lamp(x, 14.0, z, .2, GOLD, 60) for x, z in HIGH_LAMPS), lamp(2.6, 9.0, -21.4, .15, GOLD, 150), lamp(STAIRS[0] - .3, FLOOR + 2.45, QUAY + .1, .1, GOLD, 60),
    # Lamps under shades, and the one on the keeper's desk.
    *(lamp(x, y - .95, z, .16, GOLD, watts) for x, z, y, watts in HANGING),
    lamp(15.69, FLOOR + 1.62, -8.3, .06, GOLD, 26),
    # Fire in the gable over the gate, and up in the windows.
    lamp(1.5, 21.0, .1, .4, EMBER, 160), lamp(X1 - 1.2, 20.3, 0, .4, EMBER, 130), lamp(3.6, 11.4, Z0 + .5, .2, EMBER, 60), lamp(21.9, 11.4, Z0 + .5, .2, EMBER, 60),
    # The day that gathers under the ridge, stronger than it is, so that the roof's iron stands out from its plates.
    *(lamp((a + b) / 2, 21.6, 2.1, .7, SKY, 150) for a, b in LIGHTS), lamp(9.5, 17.6, -16, .7, SKY, 60), lamp(20.5, 17.4, -9, .7, SKY, 60),
    # Lanterns under the arch of the water gate.
    *(lamp(28.1, SPRING - .9, z, .12, GOLD, 120) for z in (-5.0, 5.0)),
    # The trough over the hall lights the trusses that it hangs from.
    *(lamp(6.3, 13.7, z, .3, EMBER, 75) for z in (3, -3, -9, -15)),
]
LAVA = (1, .3, .06)
# The dock. No day comes in: the gate is shut when this is worked out. Under the veins of the vault, one lamp for each few meters.
LAMPS += [between(x, min(ceiling(x, z), 13) - 2.4, z, .5, LAVA, 65) for line in VEINS for (a, c), (b, d) in zip(line, line[1:]) for x, z in (((a + b) / 2, (c + d) / 2),) if abs(z) < 7 or z < -7]
LAMPS += [
    # Where it falls, and behind the bars astern.
    *(between(x, y + .95, z + (-1.1 if z > 0 else 1.2), .3, LAVA, 75) for x, z, _, y, _ in FALLS), *(between(DOCK[0] + .75, y, z, .3, LAVA, 30) for y in (2.7, 5.2) for z in (-2.6, .9)),
    *(lamp(x, y - .95, z, .16, GOLD, watts) for x, z, y, watts in HOODS),
    # The coals of the forges, and the hot iron under the hammer.
    *(between(x, FLOOR + 1.95, z + .5, .15, FIRE, 130) for what, x, z, *_ in STANDS if what == 'hearth'), lamp(-5.4, FLOOR + 1.45, -18.2, .12, FIRE, 60),
    # Lamps along the water, on the stage, on the stagings, and by the way in.
    *(lamp(x, FLOOR + 3.06, BASIN[1] - .55 + s * .68, .12, GOLD, 55) for x in POSTS for s in (-1, 1)),
    *(lamp(x, 4.46, STAGE[2] - .6, .12, GOLD, 50) for x in (STAGE[0] + .1, STAGE[1] - .1)), *(lamp(x, 4.3, STAGE[3] - 1.2, .12, GOLD, 45) for x in (-12.2, -9.8)),
    *(lamp(a + (b - a) * t, DECKS[k] - 1.35, 7.1, .1, GOLD, 45) for a, b in STAGINGS for t, k in ((.3, 1), (.8, 2), (.62, 0))),
    *(lamp(WEST - 2.1, 11.45, z, .16, GOLD, 300) for z in GATE_LAMPS), *(lamp(WEST - 2.3, 4.0, z, .3, EMBER, 45) for z in (-5.5, 2.0)),
    *(lamp(WEST - .72, 7.95, z, .1, GOLD, 24) for z in (-19.7, -17.3, -14.9)),
    lamp(WEST - 1.7, 4.6, -11.2, .12, GOLD, 60), lamp(WEST - 1.7, 7.3, -11.2, .12, GOLD, 60),
]
# Outside, by day: what burns or glows lights the stone beside it, and the inside of the way in. The sun and the sky do the rest.
CX = sum(TOWER) / 2
LAMPS += [
    *(lamp(CX, 30.0, z, .6, FIRE, 700) for z in (-9.45, 9.45)), *(lamp(33.75, 4.4, z, .35, EMBER, 130) for z in (-9.45, 9.45)),
    *(lamp(33.75, 4.9, z, .12, GOLD, 60) for z in (-7.0, 7.0)), *(lamp(FACE + 1.55, 5.5, z, .12, GOLD, 80) for z in (-17.6, -12.5)),
    *(lamp(x, 6.3, z, .3, FIRE, 240) for x, z in BASKETS), *(lamp((PORTAL[0] + PORTAL[1]) / 2 + u, 7.7, PORTAL_OUT - .75, .12, GOLD, 90) for u in (-2.75, 2.75)),
    *(lamp((PORTAL[0] + PORTAL[1]) / 2, 6.7, z, .15, GOLD, 70) for z in (-28.6, -26.4)), *(lamp(x + u, 6.3, z, .12, GOLD, 40) for what, x, z, *_ in OUTDOORS if what == 'post' for u in (-.68, .68)),
    *(lamp(MID + u, 6.6, FURNACE[2] - .7, .2, EMBER, 60) for u in (-2.4, 0, 2.4)), *(lamp(PORCH + .3, 17.6, z, .12, GOLD, 90) for z in (-3.65, 3.65)),
    *(lamp(x, high + .4, z, r, EMBER, 160) for x, z, _, r, _, high in CHIMNEYS), *(lamp(x, 3.0, z, .12, GOLD, 40) for x, z in DOLPHINS),
]
STRONGER = []
LEAVE_OUT = ()
WALLS = [here(*b) for b in (
    (-.95, -.5, -3, OPENING[2] + .5, OPENING[0] - .3, OPENING[1] + .3),  # the gate, which is a door and in no bake
    *((x0, x1, max(foot, ceiling((x0 + x1) / 2, (z0 + z1) / 2) + 1.6), top, z0, z1) for x0, x1, foot, top, z0, z1 in (b for _, solid, _ in rocks() for b in solid if b[1] - b[0] > 1.7) if x1 < WEST + .1 and foot > 2 and x0 > DOCK[0] - .1),
    (WEST, FACE, -3, 15.5, NORTH, Z0 + .02), (WEST, FACE, -6.6, 15.5, Z1 - .02, SOUTH), (X1 - .02, FACE, -3, 15.5, NORTH, SOUTH), (WEST, X0 + .02, -3, 15.5, NORTH, SOUTH),
)]
OPENINGS = [here(*b) for b in (
    (PORTAL[0] - .1, PORTAL[1] + .1, FLOOR - .1, PORTAL[3] + .1, NORTH - 1, Z0 + 1), (20.6, 23.2, 9.5, 14.2, Z0 - .6, Z0 + 1), (2.6, 4.6, 9.5, 14.2, Z0 - .6, Z0 + 1),
    *((x - h - .1, x + h + .1, 1.8, 9.5, Z1 - 1, NICHE[3] + .05) for x, h in BAYS), (NICHE[0] - .1, NICHE[1] + .1, -1, 14.4, Z1 - 1, NICHE[3] + .1),
    *((x - .65, x + .65, 11.7, 14.2, Z1 - 1, Z1 + .5) for x in (4.3, 14.6, 17.0, 21.7)),
    (X1 - 1, FACE + 1, -4, SPRING + RADIUS + .1, -RADIUS - .1, RADIUS + .1), (X1 - 1, FACE + 1, FLOOR - .1, DOOR[2] + .1, DOOR[0] - .1, DOOR[1] + .1), (X1 - 1, FACE + 1, 8.4, 13.8, -22.2, -13.1),
    *((a, b, -4, OPENING[2] + .1, OPENING[0] - .1, OPENING[1] + 5) for a, b in ((WEST - 1, -.96), (-.49, X0 + 1))),
)]
