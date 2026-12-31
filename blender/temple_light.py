"""How the temple is lit. This is the one place to change its light: bake.py reads everything here and says what each name
means. All places are in the temple's own meters."""
from temple_plan import CELL, ENTRY, FACE, FLOOR, HALL, HIGH, NAVE_IN, NAVE_OUT, NICHE_BACK, SKYLIGHT, VAULT, WINDOW, WINDOWS, solids

ROOMS = [
    (*HALL[:2], FLOOR, HIGH, NICHE_BACK, HALL[3]),
    (*VAULT[:2], FLOOR, CELL, VAULT[2], NICHE_BACK),
    (*ENTRY[:2], FLOOR, ENTRY[3], HALL[3], FACE),
]
SAMPLES = {'sky': 192, 'sun': 192, 'fire': 96, 'stone': 96}
BOUNCES = {'fire': 2, 'stone': 3}
MIX = {'sky': (.9, 1.04, 1.35), 'sun': (1, 1, 1), 'fire': (.95, .84, .8), 'stone': (.4, .62, 1.9)}
# The hall is pale stone that throws light about, and left to itself is as bright in its corners as by its fires. So firelight is
# deepened into pools, and a little blue in the darkest corner makes the shadows cool. The sky is deepened too: the front of the
# temple stands in the shade, and only hollows a little darker than ridges give its carving form. What little of the sky finds its
# way inside is given back by LIFT.
LIFT = {'sky': (16, .03), 'sun': (1.5, .03)}
DEEPEN = {'sky': (.5, .8), 'fire': (1.35, .25), 'stone': (.6, .06)}
FILL = (.004, .007, .016)
LOW, HIGH, CELLS = (-20, 0, -25), (20, 20, 27), (1, 1, 1)
# A little over the tips of the flames, or the bowl would keep the light off the floor.
FLAMES = {
    'brazier': (2.05, .15, (1, .56, .22), 110),
    'firebowl': (2.5, .25, (1, .52, .18), 170),
    # These hang from the ceiling, so their light is under where they stand.
    'sunlamp': (-1.25, .1, (1, .68, .34), 30),
    'sunlampLong': (-5.5, .1, (1, .68, .34), 60),
}
# The sky over the vault, gathered in its shaft: really there would be less, but then nobody would see the blue.
LAMPS = [
    (((SKYLIGHT[0] + SKYLIGHT[1]) / 2, 6.9, (SKYLIGHT[2] + SKYLIGHT[3]) / 2), 1.1, (.42, .6, .7), 130),
]
STRONGER = []
LEAVE_OUT = ()


def openings():
    """Holes through the solid walls: the windows that let the sky in."""
    return [(*sorted((s * (NAVE_IN - .1), s * (NAVE_OUT + .1))), *WINDOW, *z) for s in (-1, 1) for z in WINDOWS]


WALLS, OPENINGS = solids(False), openings()
