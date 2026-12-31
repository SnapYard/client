"""The measurements of the figure: where it bends and how big each part of it is, in meters, standing on the ground, with y up
and -z forward. Everything that has to fit it asks here: figure.py, which models it, fitting.py, which makes clothes fit it, and
the gliders, whose bar it holds. The game has the same numbers in BODY and BONES in src/render/body.ts: tests/body.test.ts
compares the two, so change both.
"""
import math
from mathutils import Vector
from parts_shared import at, rot

# Arms: where they turn, how many degrees they lean out, how far down the grip is, and how far down the wrist turns.
SHOULDER, SPLAY, REACH, WRIST = (.305, 1.0), 10, .47, .35
# Each hand has two shapes in figure_hands.py, on the same joint and around the same grip: `handL~closed` holds something,
# `handL~open` does not. The middle of the open palm's surface, from the wrist down the arm and forward, and how many degrees its
# fingers curl more than a flat hand's would. PALM is BODY.palm in the game.
PALM, CURL = (.125, .026), 8
# Legs: where they turn, and the half width and depth of a thigh.
HIP, THIGH = (.108, .6), (.084, .094)
# The head from chin to crown, and where the flats under the jaw begin.
CHIN, JAW, CROWN = 1.112, 1.158, 1.535
# Half its width and depth at the middle, how square it is seen from above, and how much broader the brow is than that.
HEAD, SQUARE, BROW = (.222, .196), 4.6, .18
# The chest: half widths and depths by height. Its corners are cut, so that the front is flat to FLAT of the width and the sides
# to SIDE of the depth.
WIDTH = [(.745, .166), (.79, .172), (.985, .234), (1.035, .226), (1.09, .15)]
DEPTH = [(.745, .126), (.79, .13), (.985, .157), (1.035, .15), (1.09, .115)]
FLAT, SIDE = .7, .54
# The pelvis, from its lowest to the belt's upper edge, and half its width and depth.
HIPS, PELVIS = (.6, .745), (.196, .152)
# The bar of a glider, in both hands: how high, and how far in front.
BAR = (1.4, -.25)


def arm(s):
    """A frame at the shoulder that leans with the arm: `s` is -1 for the left and 1 for the right."""
    return at(s * SHOULDER[0], SHOULDER[1], 0) @ rot('Z', s * SPLAY)


def grip(s):
    """The middle of the closed hand. What it holds runs along x, and the palm faces -z."""
    return arm(s) @ at(0, -REACH, -.01)


PIVOT = dict(
    hips=(0, .6, 0),
    legL=(-HIP[0], HIP[1], 0),
    legR=(HIP[0], HIP[1], 0),
    torso=(0, .745, 0),
    head=(0, 1.13, 0),
    armL=(-SHOULDER[0], SHOULDER[1], 0),
    armR=(SHOULDER[0], SHOULDER[1], 0),
    handL=tuple(arm(-1) @ Vector((0, -WRIST, 0))),
    handR=tuple(arm(1) @ Vector((0, -WRIST, 0))),
    wingL=(-.06, .97, .165),
    wingR=(.06, .97, .165),
    key=(0, .9, .155),
    glider=(0, *BAR),
    gear=(0, 0, 0),
)


def between(table, y):
    """The value at a height, on straight lines between the ones given."""
    if y <= table[0][0]: return table[0][1]
    for (a, u), (b, v) in zip(table, table[1:]):
        if y <= b: return u + (v - u) * (y - a) / (b - a)
    return table[-1][1]


def brow(y):
    """How much broader the head is at a height than at its middle."""
    return 1 + BROW * max(-1, min(1, (y - 1.315) / .22))


def around(a, y):
    """How far the side of the head is from its middle, `a` from the front, before its crown and jaw round off."""
    w, d = HEAD
    n = SQUARE
    out = (abs(math.sin(a) / w) ** n + abs(math.cos(a) / d) ** n) ** (-1 / n)
    # The sides open upwards more than the face does.
    side = math.sin(a) ** 2
    return out * (1 + (brow(y) - 1) * (.6 + .4 * side))


def rounding(y):
    """What the round of the crown and of the jaw leaves of the head's width at a height."""
    t = min(1, abs(y - 1.3115) / .2235)
    return max(.012, (1 - t ** 3.4) ** (1 / 3.4))


def front(x, y):
    """How far forward the chest reaches, `x` from its middle."""
    u = min(1, abs(x) / between(WIDTH, y))
    return between(DEPTH, y) * (1 if u < FLAT else 1 - (1 - SIDE) * (u - FLAT) / (1 - FLAT))
