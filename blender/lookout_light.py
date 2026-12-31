"""Sun through the timber braces, reflected sand under the canopy and one lamp at each turn of the stairs."""
ROOMS = [(-7, 7, k * 5.04, (k + 1) * 5.04, -7, 7) for k in range(5)]
ROOMS += [(1, 9, 0, 6.5, -12, -7), (-3, 3, 19.5, 22, 7, 14)]
SAMPLES = {'sky': 160, 'sun': 128, 'fire': 80, 'stone': 64}
BOUNCES = {'fire': 2, 'stone': 2}
MIX = {'sky': (.95, 1.04, 1.28), 'sun': (.94, .96, 1), 'fire': (1, .92, .87), 'stone': (.72, .78, .89)}
LIFT = {'sky': (3, .035), 'sun': (1.25, .03)}
DEEPEN = {'sky': (.64, .84), 'fire': (1.32, .24), 'stone': (.9, .06)}
FILL = (.006, .009, .018)
LOW, HIGH, CELLS = (-10, 0, -14), (12, 30, 16), (1, 1, 1)
FLAMES = {}
# A little below each hanging lamp and a little in front of the stonework at the arch.
LAMPS = [
    ((x, j * 2.52 + 1.96, z), .19, (1, .59, .24), 49)
    for j, (x, z) in enumerate([(4.1, -4.037), (4.037, 4.1), (-4.1, 4.037), (-4.037, -4.1)] * 2)
]
LAMPS += [((5.25 + s * 3.887, 2.89, -11.48), .25, (1, .62, .32), 48) for s in (-1, 1)]
LAMPS += [((-5 + s * 1.85, 2.41, 8.16), .21, (1, .59, .25), 36) for s in (-1, 1)]
STRONGER = []
LEAVE_OUT = ()
WALLS = [(-3.33, 3.33, -.6, 19.92, -3.33, 3.33)]
OPENINGS = []
