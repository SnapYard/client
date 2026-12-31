"""The figure's hands: work gloves with a cuff, a palm, four fingers and a thumb. Each hand comes in two shapes on the same joint,
handL~open and handL~closed, and the game shows one of them: closed around whatever is held, open otherwise. The rule for that is
in src/render/figure/hands.ts. What they hold runs along the grip, the x axis of grip() in figure_body.py."""
from kit import *
from parts_shared import at, rot
from figure_body import CURL, grip
from figure_shapes import OCTAGON, digit, facet

# An octagon with even sides, which is nearly as wide across its corners.
EVEN = [(.42, -1), (1, -.42), (1, .42), (.42, 1), (-.42, 1), (-1, .42), (-1, -.42), (-.42, -1)]
FINGERS = (-.0525, -.0175, .0175, .0525)


def fingers(s):
    """Where the four fingers are, each with its number: 0 is the first finger, on the outer side by the thumb."""
    return [(x, 3 - i if s > 0 else i) for i, x in enumerate(FINGERS)]


def cuff(m, M):
    """A ball in the socket of the sleeve: all of it stays within .093 of the wrist, which is as wide as the sleeve's edge is on the
    slimmest arm. So however far the wrist bends and turns, no part of it comes out through the sleeve or a band around it."""
    W = M @ at(0, 0, .01)
    rows = [
        (.068, .0715, .0725), (.085, .078, .079), (.105, .082, .083), (.122, .0825, .0835), (.14, .0795, .0805), (.16, .072, .073),
        (.18, .058, .059),
    ]
    facet(m, rows, EVEN, .005, matrix=W)
    band = [(.13, .078, .079), (.133, .0845, .0855), (.149, .0815, .0825), (.152, .0745, .0755)]
    facet(m, band, EVEN, .004, 'hand-seam', W)


def closed(m, s):
    """Around the grip, with the thumb laid over the fingers. The palm fills the hollow, so that no hole shows from the side:
    handles simply run through it. Up to .041 thick, they stay inside the fingers."""
    M = grip(s)
    m.zone = 'hand'
    cuff(m, M)
    back = [(-.03, .066, .026, .062), (-.014, .072, .03, .062), (.04, .073, .034, .058), (.066, .066, .05, .03), (.085, .06, .06, .01)]
    facet(m, back, OCTAGON, .012, matrix=M)
    facet(m, [(.036, .058, .03, .014), (.05, .067, .054, .004), (.085, .066, .064, 0)], OCTAGON, .01, matrix=M)
    for z, half in ((.012, .05), (-.012, .044)):
        m.cyl(.06, -half, half, 20, bevel=.012, matrix=M @ at(0, .004, z) @ rot('Z', 90))

    def round_grip(x, turn, r):
        """A point at a finger's place around the grip: 0 is in front of it, 90 below, 180 behind."""
        a = math.radians(turn)
        return x, -math.sin(a) * r, -math.cos(a) * r

    for x, k in fingers(s):
        end = (44, 30, 20, 12)[k]
        way = [(180, .066), (146, .074), (106, .078), (end + 14, .078), (end, .074)]
        digit(m, M, [round_grip(x, *p) for p in way], .0188, .0215)
    thumb = [(.05, .074, -.02), (.064, .046, -.072), (.044, .012, -.1), (.008, -.008, -.104)]
    digit(m, M, [(s * x, y, z) for x, y, z in thumb], .0245, .023, taper=.93, tip=.022)


def opened(m, s):
    """Empty: a slightly cupped palm, the fingers together with a soft curl, and the thumb apart."""
    A = grip(s)
    m.zone = 'hand'
    cuff(m, A)
    M = A @ at(0, 0, .018)
    palm = [(-.05, .066, .027, .008), (-.036, .074, .032, .006), (.02, .075, .038, 0), (.06, .067, .048, -.01), (.085, .058, .056, -.018)]
    facet(m, palm, OCTAGON, .012, matrix=M)
    ball = [(-.036, .02, .012), (-.022, .031, .023), (.03, .033, .027), (.052, .022, .016)]
    facet(m, ball, OCTAGON, .011, matrix=M @ at(s * .038, .014, -.026) @ rot('Z', s * 20))
    for x, k in fingers(s):
        long, y = (.088, .102, .096, .076)[k], (-.046, -.05, -.049, -.044)[k]
        line, z, turn = [(x, -.02, .008), (x, y, .004)], .004, 0
        # Each joint bends a little more than the one before.
        for part, by in ((.45, 15.5), (.39, 20.5)):
            turn += math.radians(by + CURL / 2)
            y -= math.cos(turn) * long * part
            z -= math.sin(turn) * long * part
            line.append((x * (1 - .015 * (len(line) - 1)), y, z))
        digit(m, M, line, .019, .0215, taper=.95)
    thumb = [(.036, .05, -.022), (.074, .018, -.042), (.1, -.022, -.056), (.112, -.05, -.062)]
    digit(m, M, [(s * x, y, z) for x, y, z in thumb], .0235, .0235, wide=(.6, .8, 0), taper=.93, tip=.022)


HANDS = dict(open=opened, closed=closed)
