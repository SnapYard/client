"""What the wall of pairs in the Sunstone Temple sounds like. audio/temple.py writes the files.
Each pair has a note of its own, and all of them are overtones of one very deep D: twice it, three times, four, five, six,
nine and twelve. So any of them together are in tune exactly, and all seven are one great chord on that D.
What a pair does comes from one place on the wall and is mono: the echo in the game gives it its width.
"""
import math
from array import array

from temple_rooms import D1, D2, at, centered, ends, lay, ring, seconds, shaped, soft, take, tones
from tides import SR

NOTES = [D2 * n for n in (2, 3, 4, 5, 6, 9, 12)]
# The one clear pitch of each take that is tuned.
BRONZE = 440 * 2 ** (.455 / 12)
# Where the moment is that each leads to, in seconds: the light arrives, all of it is in one place, and it bursts. The game
# begins later into a rise for a short way.
RUN, GATHERS, LEAD = 2.8, 3.2, .5
# How long a rise goes on under the strike.
OVER = .12
_struck = {}


def semitones(f, base):
    return 12 * math.log2(f / base)


def mono(a):
    return array('f', ((a[i] + a[i+1]) / 2 for i in range(0, len(a), 2)))


def wide(a):
    return array('f', (x for x in a for _ in (0, 1)))


def bowl(f):
    """A bronze bowl touched with wool, tuned to f, over a pure tone that keeps the pitch exact and the tail long."""
    if f in _struck: return _struck[f]
    # The second partial of a bowl is no overtone, so most of it is taken off.
    raw = take('bowl-bronze-1', semitones(f, BRONZE), f'highpass=f={max(40, f * .6):.0f},lowpass=f={f * 1.9:.0f}')
    a = array('f', raw[:int(6.5 * SR) * 2])
    top = max(map(abs, a))
    long = min(6.2, 5.2 * (440 / f) ** .22)
    out = array('f', bytes(8 * int(long * SR)))
    for h, k, fall in ((1, .5, .9), (2, .16, .5), (3, .05, .3)):
        w, tau = 2 * math.pi * f * h / SR, fall * long * .36
        # It sets off in step with the bronze, or for a moment they would cancel.
        early = range(SR // 20, SR * 2 // 5)
        step = math.atan2(sum(a[2*i] * math.cos(w * i) for i in early), sum(a[2*i] * math.sin(w * i) for i in early))
        for i in range(len(out) // 2):
            out[2*i] += k * math.sin(w * i + step) * math.exp(-i / SR / tau)
    for i in range(len(out) // 2):
        # The bronze gives the touch and the first glow, and is gone before the two could beat.
        body = a[2*i] / top * .55 * math.exp(-(i / SR / .75) ** 2) if 2 * i < len(a) else 0
        soft_start = min(1, i / (.022 * SR))
        out[2*i] = out[2*i+1] = (out[2*i] + body) * soft_start * soft_start * (3 - 2 * soft_start)
    _struck[f] = ends(at(out, -20), .001, 1.8)
    return _struck[f]


def backwards(a):
    return array('f', reversed(a))


def ladder(top, steps):
    """Notes of the chord that climb to `top`, the last."""
    all_ = sorted(D2 * n * 2 ** o for n in (1, 9 / 8, 5 / 4, 3 / 2) for o in range(6))
    i = min(range(len(all_)), key=lambda j: abs(all_[j] - top))
    return all_[max(0, i - steps + 1):i + 1]


_glints = {}


def glint(f):
    """A speck of light: the same bowl, tiny and brief."""
    if f not in _glints:
        n = int(.55 * SR) * 2
        _glints[f] = ends(array('f', (x * math.exp(-i / 2 / SR / .13) for i, x in enumerate(bowl(f)[:n]))), .006, .2)
    return _glints[f]


def rise(f):
    """Light on its way: the note itself swelling in from nothing, and specks that climb the chord. It ends where the bowl is struck."""
    top = f
    while top < 650: top *= 2
    climb = ladder(top, 15)
    swelling = shaped(backwards(bowl(f)[:int(RUN * SR) * 2]), [(0, -30), (RUN - 1.6, -17), (RUN - .1, -7)])
    specks = [(shaped(glint(g), [(0, -15 + 7 * i / len(climb))]), RUN - .13 - .175 * (len(climb) - 1 - i))
              for i, g in enumerate(climb)]
    dust = take('glimmer-a-2', 0, 'highpass=f=1500,lowpass=f=5000')
    dust = shaped(at(dust[:int(1.4 * SR) * 2], -45), [(0, 0)])
    whole = lay(RUN + OVER, (swelling, 0), (ends(dust, .7, .5), RUN - 1.45), *[(g, max(0, t)) for g, t in specks])
    return ends(whole, .05, .14)


def sigh(f):
    """The note let go: it sinks by a little more than a tone as it fades, with some breath in it."""
    n, out, phase, low, breath, seed = int(1.3 * SR), array('f'), 0., 0., 0., 1
    k = 1 - math.exp(-2 * math.pi * min(1400, f * 2) / SR)
    for i in range(n):
        t = i / n
        phase += 2 * math.pi * f * 2 ** (-2.6 / 12 * t ** 1.6) / SR
        seed = seed * 48271 % 2147483647
        low += k * (seed / 1073741823.5 - 1 - low)
        breath += k * (low - breath)
        g = math.sin(math.pi / 2 * min(1, t / .09)) ** 2 * (1 - t) ** 1.7
        x = g * (math.sin(phase) + .18 * math.sin(2 * phase) + .35 * breath * (1 - .5 * t))
        out.append(x)
        out.append(x)
    return at(out, -27)


def gather():
    """All seven paths give up their light: the bowls backwards, one after another, and specks that climb quicker and quicker."""
    layers = []
    for i, f in enumerate(NOTES):
        b = backwards(bowl(f)[:int((GATHERS - .25 * i) * SR) * 2])
        layers.append((shaped(ends(b, .4, .02), [(0, -8), (seconds(b), -6)]), .25 * i))
    climb = ladder(NOTES[-1] * 4 / 3, 13) + ladder(NOTES[-1] * 4 / 3, 7)
    t = .7
    for i, g in enumerate(climb):
        layers.append((shaped(glint(g), [(0, -20 + 9 * i / len(climb))]), t))
        t += .16 - .07 * i / len(climb)
    air = at(take('gather-a-2', .07, 'highpass=f=300,lowpass=f=6000')[:int(2.3 * SR) * 2], -27)
    whole = ring(lay(GATHERS, *layers, (ends(air, .3, .2), GATHERS - 2.3)), .5)[:int((GATHERS + .5) * SR) * 2]
    return soft(at(ends(centered(whole), .2, .5), -23))


def bloom():
    """The whole chord opens, with its D an octave and two octaves under it, and is a long time going."""
    bowls = [(shaped(bowl(f), [(0, -3 - .6 * i)]), LEAD + .03 * i) for i, f in enumerate(NOTES)]
    choir = at(take('bloom-b-2', filters='highpass=f=130'), -18)
    horns = at(take('bloom-a-2', filters='highpass=f=60,lowpass=f=3500'), -20)
    bronze = at(take('gong-a-2', -10.8)[int(.17 * SR) * 2:], -24)
    halo = at(take('air-b-1', .6, 'highpass=f=700,treble=g=-4:f=7000'), -31)
    ground = shaped(at(tones(13, ((D1, .5, .11), (D2, 1, .17), (2 * D2, .35, .13))), -21),
                    [(0, -50), (LEAD - .1, -16), (LEAD + .8, 0), (6, -5), (12.9, -34)])
    dry = lay(13.5, (choir, 0), (horns, .05), (bronze, LEAD), (halo, .3), (ground, 0), *bowls)
    # It sinks a little as it glows, for the stone door to be heard: that comes to rest four seconds after the burst.
    whole = shaped(ring(dry, .9), [(0, -5), (LEAD + .5, 0), (LEAD + 1.5, -1), (LEAD + 3.2, -5), (LEAD + 4.6, -5), (9, 1), (14, 5)])
    return soft(at(ends(centered(whole)[:int(13.5 * SR) * 2], .25, 4.5), -17))


def singles():
    """Everything that one pair does. Each kind has a cut for each note, the lowest first."""
    for i, f in enumerate(NOTES): yield f'rise{i}', mono(rise(f))
    for i, f in enumerate(NOTES): yield f'note{i}', mono(bowl(f))
    for i, f in enumerate(NOTES): yield f'sigh{i}', mono(sigh(f))
