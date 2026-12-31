"""What several kinds of clothes are built on. It lies here and not with one of them, so that a change to that one leaves the
others' models alone.
"""
from wardrobe_shapes import *


def cuirass(m, grow=.02, top=1.165, low=.74, mat='plastic', belly=.0):
    d = 1.165 - .7
    f = lambda y: (.255 - .055 * (y - .7) / .47 + grow, .135 - .02 * (y - .7) / .47 + grow)
    ys = [low, low + .05, .88, .98, 1.08, top - .02, top]
    loft(
        m,
        [
            (
                y, f(y)[0] - (.012 if y == top else 0),
                f(y)[1] + belly * math.sin(max(0, min(1, (y - .74) / .4)) * math.pi) - (.012 if y == top else 0),
            )
            for y in ys
        ],
        6, 48, mat, bevel=.006,
    )


def lock(m, a0, a1, y0, y1, r=.206, flare=.0, t=.03):
    arc(
        m, [(r - .012 + flare, y0), (r + .006 + flare * .5, y0 + .03), (r, (y0 + y1) / 2), (r, y1)], a0, a1, t,
        bevel=.009,
    )


# The names below say `dummy` because they are places on the tailor's dummy. An item with fit='own' is drawn on the figure itself and
# takes `arm` and `grip` from figure_body.py: with these it would come out beside the figure's hand.

def mount():
    """Where a tall shield hangs on the dummy's left arm."""
    # The blade is on the right. Mount the shield toward the left elbow so its rim
    # clears the helmet and covers the torso when the arm comes across to block.
    return dummy_arm(-1) @ at(-.123, -.369, -.031) @ rot('X', -55) @ rot('Y', 59) @ scale(1.14, 1.14, 1.14)


def dummy_grip(s):
    return dummy_arm(s) @ at(0, -.52, -.01)


DUMMY_RIGHT = dummy_grip(1) @ rot('Z', -90)  # y runs out of the front of the closed hand
