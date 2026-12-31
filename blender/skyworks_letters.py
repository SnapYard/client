"""Letters and figures as riggers cut them in a sheet of tin to paint through: strokes of one width with bridges between them. Drawn here from
lines, so that no typeface is needed."""
from skyworks_kit import *

# Each sign in a box one high: how wide it is, and its strokes. A stroke ends where the tin has a bridge.
L, M, R, TOP, LOW = .09, .3, .51, .91, .09
SIGNS = {
    '0': (.6, [[(.25, LOW), (L, .23), (L, .77), (.25, TOP)], [(.35, LOW), (R, .23), (R, .77), (.35, TOP)]]),
    '1': (.4, [[(.07, .74), (.2, .885)], [(.255, 0), (.255, 1)]]),
    '2': (.6, [[(L, .72), (L, .78), (.22, TOP), (.38, TOP), (R, .78), (R, .62), (.15, .2)], [(L - .06, LOW), (R + .07, LOW)]]),
    '3': (.6, [[(.07, TOP), (.38, TOP), (R, .79), (R, .65), (.4, .53)], [(.2, .5), (.33, .5)], [(.4, .47), (R, .36), (R, .22), (.38, LOW), (.07, LOW)]]),
    '5': (.6, [[(.17, TOP), (R + .03, TOP)], [(L, 1), (L, .55)], [(.17, .555), (.36, .555), (R, .43), (R, .22), (.36, LOW), (.06, LOW)]]),
    '7': (.58, [[(.03, TOP), (.55, TOP)], [(.47, .78), (.22, 0)]]),
    '9': (.6, [[(.25, .45), (L, .57), (L, .79), (.25, TOP)], [(.35, TOP), (R, .79), (R, .23), (.36, LOW), (.1, LOW)], [(.25, .45), (.4, .45)]]),
    ',': (.24, [[(.13, .13), (.07, -.13)]]),
    'k': (.56, [[(L, 0), (L, 1)], [(.21, .33), (.47, .68)], [(.3, .36), (.5, 0)]]),
    'g': (.58, [[(.24, .06), (L, .19), (L, .5), (.24, .63)], [(.34, .63), (.49, .63), (.49, -.12), (.36, -.27), (.1, -.27)], [(.24, .06), (.38, .06)]]),
    'A': (.62, [[(.05, 0), (.25, .98)], [(.37, .98), (.57, 0)], [(.24, .3), (.38, .3)]]),
    'B': (.6, [[(L, 0), (L, 1)], [(.2, TOP), (.38, TOP), (R - .02, .8), (R - .02, .65), (.38, .53), (.2, .53)], [(.38, .47), (R, .36), (R, .21), (.38, LOW), (.2, LOW)]]),
    'E': (.54, [[(L, 0), (L, 1)], [(.2, TOP), (.52, TOP)], [(.2, .5), (.45, .5)], [(.2, LOW), (.52, LOW)]]),
    'S': (.6, [[(R + .02, TOP), (.23, TOP), (L, .79), (L, .65), (.22, .53)], [(.26, .5), (.34, .5)], [(.38, .47), (R, .36), (R, .21), (.37, LOW), (.07, LOW)]]),
    'T': (.56, [[(.02, TOP), (.54, TOP)], [(.28, .8), (.28, 0)]]),
    'Y': (.6, [[(.06, 1), (.27, .5)], [(.54, 1), (.33, .5)], [(.3, .43), (.3, 0)]]),
    ' ': (.3, []),
}
GAP = .11


def wide(text):
    """How wide a line of them is, for a height of 1."""
    return sum(SIGNS[s][0] for s in text) + GAP * (len(text) - 1)


def letters(c, T, text, tall, base, high, col, stroke=.17):
    """A line of them on a wall, its middle at the origin of the frame. They stand out from `base` to `high`."""
    x = -wide(text) / 2
    for s in text:
        for line in SIGNS[s][1]: c.ribbon(T, [((x + u) * tall, (v - .5) * tall) for u, v in line], stroke * tall, high, col, base)
        x += SIGNS[s][0] + GAP


def chalked(c, T, text, tall, x=0, y=0, col='chalk', stroke=.075):
    """The same as somebody writes them with chalk: thin, and a little crooked."""
    x = -wide(text) / 2 * tall + x
    for i, s in enumerate(text):
        w = c.rnd.uniform(-.02, .02)
        for line in SIGNS[s][1]: c.ribbon(T, [(x + (u + w * v) * tall, y + (v - .5 + w) * tall) for u, v in line], stroke * tall, .004, col)
        x += (SIGNS[s][0] + GAP) * tall
