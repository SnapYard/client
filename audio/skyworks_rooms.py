"""What the hall and the dome of the Skyworks sound like, laid together from its takes. audio/skyworks.py writes the files.
Whatever has a note in it is on D, the fifth over it or the chord of D, so that what overlaps in the game is in tune. Nothing that
goes on for as long as somebody is there has a note in it: audio/measure.mjs --loops says so of each.
"""
from forge_rooms import far, part
from record_skyworks import TAKES
from temple_rooms import at, centered, ends, lay, ring, seamless, shaped, soft, turned
from temple_rooms import take as any_take
from temple_wall import mono, wide
from tides import SR

SINKS = 11


def take(name, semitones=0, filters='highpass=f=28'):
    return any_take(name, semitones, filters, TAKES)


def glints(loud):
    """Small brass, high in the roof. As recorded it is E, G and C: two semitones up it is the third, the fifth and the D over them."""
    return at(take('chime-a-1', 2, 'highpass=f=700,lowpass=f=9000'), loud)


def ground():
    """A bare D from basses and cellos, under everything."""
    return take('low-a-1', filters='highpass=f=40')


# ---------------------------------------------------------------- the hall
def enter():
    """Coming in: one great gust that fills the hall from its mouth, the sails overhead taking it one after another, a bare fifth of strings
    and horns that lifts off over it, iron struck once far down the hall, and a few glints up in the roof."""
    gust = shaped(at(take('gust-b-1', filters='highpass=f=70'), -23), [(0, -8), (2.4, 0), (5, -2), (9, -12)])
    under = shaped(at(take('gust-a-1', -3, 'highpass=f=60,lowpass=f=5000'), -27), [(0, -4), (3, 0), (8, -6)])
    sails = at(take('sails-b-1', -2, 'highpass=f=45,treble=g=-3:f=3000'), -26)
    low = shaped(at(ground(), -23), [(0, 0), (5, 0), (8, -5), (11, -16)])
    fifth = shaped(at(take('soar-a-1', filters='highpass=f=80'), -19), [(0, -3), (2, 0), (6, 0), (9, -5), (12, -14)])
    # The same fifth over four octaves, with nobody leading: it is at its width a moment after the first, like wings that open.
    wings = shaped(at(take('soar-c-1', filters='highpass=f=60'), -20), [(0, -10), (1.5, -4), (3.5, 0), (7, -2), (10, -8)])
    # Its loudest ring is an E a little flat. An octave and almost two semitones down that is the D of the strings, and as large as the hall.
    iron = at(take('clang-a-1', -13.72, 'highpass=f=90,treble=g=-4:f=2500'), -28)
    dry = lay(13, (gust, 0), (under, .2), (sails, 1.1), (low, .4), (fifth, .5), (wings, .5), (iron, 5.2), (glints(-34), 6.4))
    # The end is held up a little, or the last third would be too quiet to be heard over a game.
    whole = shaped(ring(dry, .8), [(0, 0), (4, 0), (5, 1), (7, 2), (10, 5)])
    return soft(at(ends(centered(whole)[:int(13 * SR) * 2], .25, 3.4), -16.5))


def air():
    """The hall itself: wind that comes and goes, with nothing in it but air."""
    return turned(at(centered(seamless(take('archwind-a-2', filters='highpass=f=90,highpass=f=90'), 28, 1.6)), -40))


def small(name, loud, filters, most=.2, length=28.2, semitones=0):
    """Something that goes on in one place. The game plays it for each of them, begun somewhere else in it."""
    return turned(wide(mono(seamless(soft(at(take(name, semitones, filters), loud), most), length, 1.4))))


def wind():
    return small('archwind-a-1', -37, 'highpass=f=90,lowpass=f=7000', .12)


def canvas():
    return small('canvas-b-1', -36, 'highpass=f=110,treble=g=-4:f=4000', .12)


def rigging():
    return small('rigging-b-2', -37, 'highpass=f=170,highpass=f=170,treble=g=-5:f=3500,lowpass=f=7000', .1)


def clink1():
    """One link of a slack chain against the next, far down the hall. As a loop the take rang: one touch of it does not."""
    return far(part(take('chain-a-1', -5, 'highpass=f=200,treble=g=-6:f=3000,lowpass=f=4500'), 2.5, 3.6), -44, 6, .7, .5, most=.05, rise=.003)


def clink2():
    return far(part(take('chain-a-3', -7, 'highpass=f=180,treble=g=-6:f=2800,lowpass=f=4000'), 8.9, 10), -45, 6, .7, .5, most=.05, rise=.003)


def gull1():
    return far(take('gulls-a-1', 0, 'highpass=f=500,treble=g=-5:f=4000,lowpass=f=6000'), -41, 8, .6, .5, rise=.2)


def gull2():
    return far(take('gulls-b-1', -2, 'highpass=f=500,treble=g=-6:f=3500,lowpass=f=5500'), -43, 8.5, .7, .4, rise=.2)


def wave():
    """A wave on the rock, a long way under the hall."""
    return far(take('surf-a-1', -3, 'highpass=f=60,lowpass=f=1800'), -38, 12, .5, .6, 3, rise=1)


def tap1():
    return far(take('tap-a-1', -2, 'highpass=f=200,treble=g=-4:f=3500,lowpass=f=6000'), -41, 6.5, .7, .5, most=.06, rise=.004)


def tap2():
    return far(take('tap-b-1', -4, 'highpass=f=150,lowpass=f=4000'), -42, 6.5, .7, .5, most=.06, rise=.004)


def creak1():
    return far(take('timber-a-1', -3, 'highpass=f=70,lowpass=f=1800'), -39, 8, .6, .6, rise=.3)


def creak2():
    return far(take('timber-b-1', -2, 'highpass=f=60,lowpass=f=1200'), -40, 8, .6, .6, rise=.3)


def gust():
    """The wind leaning on the roof for a moment, and letting go."""
    return far(take('lull-a-1', -2, 'highpass=f=80,lowpass=f=5000'), -37, 12, .5, .7, 3, rise=1.5)


NOW = [gull1, creak1, tap1, gust, clink1, gull2, creak2, tap2, wave, clink2]


# ---------------------------------------------------------------- the shutter
def shutter():
    """Seventeen meters of riveted iron going down into the floor: the latch, two winches taking the strain, slat after slat past its
    guides, and the floor taking the weight."""
    latch = ends(at(take('latch-b-1', -4, 'highpass=f=50,treble=g=-5:f=2500,lowpass=f=3000'), -30), .02, 1)
    winch = shaped(at(part(take('winch-a-1', -5, 'highpass=f=60,treble=g=-6:f=2500,lowpass=f=5000'), .3), -25),
                   [(0, -8), (1, 0), (SINKS - 1.2, 0), (SINKS - .2, -24)])
    rumble = shaped(at(take('slats-b-1', -3, 'highpass=f=35,lowpass=f=900'), -22), [(0, -10), (1.2, 0), (SINKS - .8, 0), (SINKS, -30)])
    # It only gets going after some seconds, so it is taken from there.
    slats = shaped(at(part(take('slats-a-1', -4, 'highpass=f=120,treble=g=-5:f=2500,lowpass=f=5000'), 3), -28),
                   [(0, -6), (2, 0), (SINKS - .8, 0), (SINKS, -30)])
    # Only the depth of the last touch, and a little of its knock.
    rest = ends(at(take('thud-b-1', -4, 'highpass=f=30,lowpass=f=400'), -23), .03, 1.2)
    knock = ends(at(take('thud-a-1', -3, 'highpass=f=40,lowpass=f=1500'), -28), .01, 1)
    out = lay(SINKS + 2.6, (latch, 0), (winch, .5), (rumble, .5), (slats, .6), (rest, SINKS - .45), (knock, SINKS - .4))
    return at(soft(ends(out, .05, 1.5), .5), -19)


# ---------------------------------------------------------------- the hoists
# What a pull of the lever does, heard from beside it. All of it is short, close and soft: it is tried many times over. Each is
# set to its level first and has its peaks rounded off after, so that no knock or latch stands far out of it.
def strain():
    """Too little lift: the tackle takes the weight, and gives it back."""
    return soft(at(ends(part(take('strain-b-1', -2, 'highpass=f=60,lowpass=f=5000'), .45), .04, .5), -25), .3)


def stops():
    """Too much: up into its stops, and let down again."""
    return soft(at(ends(take('stops-b-1', -3, 'highpass=f=45,treble=g=-4:f=3000,lowpass=f=4500'), .005, .6), -24), .3)


def bind():
    """Enough, but out of level: one end comes up, it binds in its guides, and comes back down."""
    return soft(at(ends(part(take('bind-a-1', -3, 'highpass=f=60,treble=g=-4:f=3000,lowpass=f=4000'), .2), .04, .5), -25), .3)


def lifts():
    """Enough and level: canvas and rope take the weight, for the moment before it goes."""
    return soft(at(ends(part(take('sails-b-1', -2, 'highpass=f=45,treble=g=-3:f=3000'), .35, 2.9), .03, 1), -27), .3)


def rise():
    """A small load going up on its lifters: a ratchet, rope, and at the end the latch that holds it."""
    return soft(at(ends(take('hoistup-a-1', -2, 'highpass=f=60,treble=g=-3:f=3500'), .06, .4), -24), .35)


# ---------------------------------------------------------------- the dome
def reveal():
    """The Windhover: strings and horns that open on her like a sky clearing, all as one, with a breath of air under them and small brass
    over them."""
    # Three takes in which nobody leads, each at its height a moment after the one before, and none before the third second.
    first = shaped(at(take('reveal-b-1', filters='highpass=f=60'), -19), [(0, -18), (1.5, -6), (3, 0), (6, 0), (9, 4)])
    opening = shaped(at(take('reveal-c-1', filters='highpass=f=45,treble=g=-2:f=900'), -19),
                     [(0, -26), (1.2, -14), (3, -2), (4, 0), (6, -1), (9, -5)])
    second = shaped(at(part(take('reveal-a-1', filters='highpass=f=60'), 1.2), -21), [(0, -8), (2, 0), (6, 0), (9, 5)])
    deep = shaped(at(ground(), -24), [(0, -16), (1.5, -7), (3.5, 0), (7, 0)])
    breath = shaped(at(take('gust-a-1', -5, 'highpass=f=60,lowpass=f=4000'), -29), [(0, -8), (3, 0), (7, -6)])
    halo = shaped(glints(-32), [(0, -3), (3, 0)])
    dry = lay(13.5, (breath, 0), (deep, .3), (first, 0), (opening, 0), (second, 0), (halo, 2.2))
    whole = shaped(ring(dry, .8), [(0, -7), (1.5, -3), (3.6, 0), (6, 0), (9, 2), (13, 7)])
    return soft(at(ends(centered(whole)[:int(13.5 * SR) * 2], .15, 3.6), -17.5))


def tick(name, semitones, loud):
    return far(take(name, semitones, 'highpass=f=300,treble=g=-5:f=4000,lowpass=f=7000'), loud, 6.5, .8, .5, most=.05, rise=.003)


def tick1():
    return tick('cool-a-1', -3, -44)


def tick2():
    return tick('cool-b-1', -5, -45)


def chime1():
    return far(glints(-30), -41, 9, .9, .4, 3)


def chime2():
    """One alone. It is a B and something as recorded: a little down it is the A over the dome's D."""
    return far(take('chime-b-1', -2.41, 'highpass=f=700,treble=g=-6:f=5000,lowpass=f=8000'), -43, 8, .9, .4, 3)


def draft():
    """Air at the slot in the roof, once in a while: the dome has none of its own."""
    return far(take('lull-a-1', 2, 'highpass=f=300,lowpass=f=5000'), -42, 9, .4, .6, 3, rise=1.5)


DOME = [tick1, chime1, draft, tick2, chime2]
