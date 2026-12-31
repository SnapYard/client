"""Sunlight through both clerestories, pools of light on the tools and radiant heat at the two crucibles."""
ROOMS = [(-6.6, 6.6, 0, 12.9, -7.6, 8.8)]
SAMPLES = {'sky': 192, 'sun': 192, 'fire': 96, 'stone': 96}
BOUNCES = {'fire': 2, 'stone': 3}
MIX = {'sky': (.9, 1.04, 1.35), 'sun': (1, 1, 1), 'fire': (.96, .84, .73), 'stone': (.54, .8, 1.68)}
LIFT = {'sky': (16, .03), 'sun': (1.5, .03)}
DEEPEN = {'sky': (.5, .8), 'fire': (1.35, .25), 'stone': (.6, .06)}
FILL = (.005, .008, .017)
LOW, HIGH, CELLS = (-19, 0, -11), (19, 22, 22), (1, 1, 1)
FLAMES = {}
LAMPS = [
    ((s * 3.64, 2.53, -4.38), .24, (1, .43, .14), 178) for s in (-1, 1)
]
LAMPS += [((s * 2.62, 4.24, z), .18, (1, .65, .32), 46) for s in (-1, 1) for z in (-.963, 6.4)]
LAMPS += [((0, 9.21, z), .25, (1, .7, .33), 61) for z in (-4.8, -2.36, .07, 2.5, 4.85)]
LAMPS += [((s * 5.42, 4.12, z), .17, (1, .69, .37), 35) for s in (-1, 1) for z in (-5.8, -1.3, 3.2)]
LAMPS += [((s * 6.38, 4.63, 9.21), .25, (1, .68, .39), 47) for s in (-1, 1)]
LAMPS += [((.0, 3.73, -2.44), .82, (.34, .68, 1), 113), ((.0, 7.57, -5.1), .5, (.51, .76, 1), 100)]
STRONGER = []
LEAVE_OUT = ()
# Don't leak light through the cast-iron engine houses or the solid back wall when the probes are filtered.
WALLS = [(6.61, 15.2, .12, 8.46, -7, 7.4), (-15.2, -6.61, .12, 8.46, -7, 7.4), (-6.85, 6.85, .04, 10.1, -7.92, -7.32)]
OPENINGS = []
