"""What the hall and the dock of the Cinder Forge sound like, laid together from its takes. audio/forge.py writes the files.
The hall is tuned to A and the dock opens on D, so that whatever overlaps in the game is in tune. Nothing that goes on for as
long as somebody is there has a note in it: audio/measure.mjs --loops says so of each.
"""
from array import array

from record_forge import TAKES
from temple_rooms import at, centered, ends, lay, ring, seamless, shaped, soft, tones, turned
from temple_rooms import take as any_take
from temple_wall import mono, wide
from tides import SR

A1, A2 = 55, 110


def take(name, semitones=0, filters='highpass=f=28'):
    return any_take(name, semitones, filters, TAKES)


def part(a, start, end=1e9):
    return a[int(start * SR) * 2:int(min(end * SR, len(a) / 2)) * 2]


def bell(semitones):
    """The one great bell. It has an E and the A over it, so an octave down it is still in the chord, and strikes twice as softly."""
    return take('bell-b-1', semitones, 'highpass=f=30')


def iron():
    """A nearer one, rough and dark. Its overtones are no chord at all, and they are what makes the great bell iron."""
    return take('bell-a-2', -17.46, 'highpass=f=150,treble=g=-4:f=2500')


def fifth(first=6.4):
    """Trombones and horns on a bare fifth, A and E, brought down until they are as large as the hall."""
    return part(take('brass-d-2', -7, 'highpass=f=60,treble=g=4:f=600'), first)


def sparks():
    return take('sparks-c-2', filters='highpass=f=900,treble=g=-5:f=5000,lowpass=f=9000')


def enter():
    """Coming in: iron struck once, the furnace breathing in under it, a bare fifth of low brass, and sparks a long way up."""
    deep = at(bell(-11.9), -21)
    glow = shaped(at(bell(.1), -22), [(0, -3), (.3, 0), (5, 0), (9, 3)])
    near = shaped(at(iron(), -23), [(0, -2), (.4, 0), (4, 1), (8, 3)])
    breath = shaped(at(take('breath-a-1', filters='highpass=f=55'), -26), [(0, 0), (4, 0), (7, -5)])
    fire = at(take('breath-b-1', -2, 'highpass=f=120,lowpass=f=6000'), -24)
    low = shaped(at(take('brass-c-2', 2.02, 'highpass=f=45'), -23), [(0, 0), (4, 0), (7, -6), (10, -18)])
    horns = shaped(at(fifth(), -17), [(0, 0), (3.4, 0), (5, -4), (7.4, -14)])
    ground = shaped(at(tones(13, ((A1, 1, .13), (A1 * 1.5, .3, .19), (A2, .3, .23))), -25), [(0, -60), (.3, -16), (2, 0), (5, -5), (12.9, -40)])
    dry = lay(13, (deep, .02), (glow, .03), (near, .02), (breath, .15), (fire, .3), (low, .1), (horns, .1), (at(sparks(), -32), .5), (ground, 0))
    # The end is held up a little, or the last third would be too quiet to be heard over a game.
    whole = shaped(ring(dry, .9), [(0, 0), (4, 0), (5, 1), (7, 2), (10, 5)])
    return soft(at(ends(centered(whole)[:int(13 * SR) * 2], .006, 3.2), -16.5))


def air():
    """The hall itself: warm air on its way to the roof."""
    return turned(at(centered(seamless(take('air-b-1', filters='highpass=f=70,highpass=f=70'), 28, 1.6)), -40))


def small(name, loud, filters, most=.2, length=28.2, semitones=0):
    """Something that goes on in one place. The game plays it for each of them, begun somewhere else in it."""
    return turned(wide(mono(seamless(soft(at(take(name, semitones, filters), loud), most), length, 1.4))))


def lap():
    return small('lap-a-1', -34, 'highpass=f=110,treble=g=-6:f=4000,lowpass=f=9000', .12)


def lava():
    """The fall of lava: thick, slowed a little, and without its hiss."""
    return small('lava-c-1', -31, 'highpass=f=60,treble=g=-7:f=3500,lowpass=f=8000', .2, semitones=-4)


def hearth():
    return small('hearth-a-1', -33, 'highpass=f=130,treble=g=-3:f=6500', .16)


def far(a, loud, length, wet=1.0, dry=.25, fall=2.5, most=.07, rise=.02):
    """Something at the other end of the hall."""
    return soft(at(ends(centered(ring(a, wet, dry))[:int(length * SR) * 2], rise, fall), loud), most)


def distant(name, loud, length, highpass, rise):
    """Recorded far off, at its own pitch: all it needs is the echo of this hall, and an edge that is softer still."""
    a = take(name, 0, f'highpass=f={highpass},treble=g=-7:f=4500,lowpass=f=8000')
    whole = ring(ends(a, rise, .8), 1, .05)
    # Whatever is struck in it swells up over 60 ms: how loud it may be follows how loud it has been.
    step, k, out = SR // 500, 0, array('f')
    peaks = [max(map(abs, whole[i:i + step * 2])) for i in range(0, len(whole), step * 2)]
    for i, now in enumerate(peaks):
        k = max(now * .001, k + (now - k) * (.045 if now > k else .5))
        out.extend(x * min(1, k / max(now, 1e-9)) for x in whole[i * step * 2:(i + 1) * step * 2])
    return soft(at(ends(centered(out)[:int(length * SR) * 2], rise, 3), loud), .06)


def hammer1():
    return distant('anvil-echo-1', -39, 6.5, 520, .03)


def hammer2():
    return distant('anvil-far-4', -40, 6, 300, .03)


def chain1():
    return distant('links-1', -40, 8, 200, .05)


def chain2():
    return distant('links-2', -41, 8, 200, .05)


def steam1():
    return far(take('valve-1', -4, 'highpass=f=140,treble=g=-6:f=2500,lowpass=f=5000'), -38, 9, .7, .5, rise=.3)


def steam2():
    return far(take('valve-2', -7, 'highpass=f=120,treble=g=-6:f=2200,lowpass=f=4200'), -39, 10, .7, .5, rise=.3)


def ticks(name, semitones, loud, when):
    """Hot iron that cools. It was recorded as even as a clock, so its ticks are taken one by one and dealt out unevenly, further and further apart."""
    a = take(name, semitones, 'highpass=f=250,lowpass=f=3000')
    step = SR // 50
    peaks = [max(map(abs, a[i * step * 2:(i + 1) * step * 2])) for i in range(len(a) // 2 // step)]
    least, starts = max(peaks) * .3, []
    for i, k in enumerate(peaks):
        if k > least and (not starts or i - starts[-1] > 15): starts.append(i)
    one = [ends(part(a, max(0, i * step / SR - .02), i * step / SR + .32), .008, .22) for i in starts]
    dry = lay(when[-1] + .5, *[(shaped(one[n % len(one)], [(0, -1.6 * n)]), t) for n, t in enumerate(when)])
    return far(dry, loud, when[-1] + 3, .8, .5, most=.05)


def tick1():
    return ticks('cooling-1', -5, -43, (.1, .62, 1.9, 2.5, 4.6))


def tick2():
    return ticks('cooling-2', -8, -43, (.1, 1.15, 1.6, 3.4, 5.7))


NOW = [hammer1, steam1, chain1, tick1, hammer2, steam2, chain2, tick2]


# ---------------------------------------------------------------- the dock
def reveal():
    """The ship: brass and strings that open on her like a curtain, all as one, with the sea drawing breath underneath and the great bell, far down."""
    # Three takes in which nobody leads, each at its height a moment after the one before, and none before the third second.
    first = shaped(at(take('reveal-d-2', 0, 'highpass=f=60'), -19), [(0, 0), (6, 0), (9, 4)])
    opening = shaped(at(take('chord-b-2', -.97, 'highpass=f=38,treble=g=-2:f=900'), -19), [(0, -26), (1.2, -14), (3, -2), (4, 0), (6, -1), (9, -5)])
    second = shaped(at(part(take('reveal-c-2', 0, 'highpass=f=60'), 1.2), -20), [(0, 0), (6, 0), (9, 5)])
    sea = shaped(at(take('surge-1', -3, 'highpass=f=45,lowpass=f=5000'), -25), [(0, -8), (3, 0), (7, -4)])
    deep = shaped(at(bell(-6.95), -23), [(0, -16), (1.5, -7), (3.5, 0), (7, 0)])
    embers = shaped(at(sparks(), -34), [(0, -3), (3, 0)])
    ground = shaped(at(tones(13.5, ((73.416, 1, .15), (A2, .4, .21))), -25), [(0, -40), (1.6, -8), (3.6, 0), (7, -4), (13.4, -34)])
    dry = lay(13.5, (sea, 0), (deep, .3), (first, 0), (opening, 0), (second, 0), (embers, 1.8), (ground, 0))
    whole = shaped(ring(dry, .8), [(0, -7), (1.5, -3), (3.6, 0), (6, 0), (9, 2), (13, 7)])
    return soft(at(ends(centered(whole)[:int(13.5 * SR) * 2], .15, 3.6), -17.5))


def cave():
    """Hollow air, with the sea a long way behind it."""
    return turned(at(centered(seamless(take('cave-a-1', filters='highpass=f=65,highpass=f=65,lowpass=f=6000'), 28, 1.6)), -39))


def hull():
    return small('hull-b-2', -33, 'highpass=f=90,treble=g=-5:f=4000,lowpass=f=8000', .12)


def drop(name, semitones, loud):
    return far(take(name, semitones, 'highpass=f=250,treble=g=-6:f=3500,lowpass=f=5000'), loud, 6.5, .9, .5, most=.09, rise=.004)


def drip1():
    return drop('drip-1', -3, -39)


def drip2():
    return drop('drip-2', -6, -40)


def drip3():
    return drop('drip-1', -9, -41)


def creak(name, semitones, loud):
    return far(take(name, semitones, 'highpass=f=70,lowpass=f=1300'), loud, 9.5, .7, .6, rise=.4)


def creak1():
    return creak('mooring-1', -5, -38)


def creak2():
    return creak('mooring-2', -8, -39)


def swell():
    """The sea, coming in a long way off and going out again."""
    return far(take('surge-1', -5, 'highpass=f=60,lowpass=f=1600'), -37, 12, .6, .6, 3, rise=1)


DOCK = [drip1, creak1, drip2, swell, drip3, creak2]
