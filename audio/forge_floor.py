"""What the casting floor of the Cinder Forge sounds like, and the sluice gate that it opens. audio/forge.py writes the files.
Each mold has a note of its own, struck on iron, and all nine are overtones of one very deep A: so any of them together are in
tune exactly. What a mold does comes from one place on the floor and is mono: the echo in the game gives it its width.
"""
import math
from array import array

from forge_rooms import A1, A2, bell, part, sparks, take
from forge_rooms import iron as rough
from temple_rooms import at, centered, ends, lay, ring, seconds, shaped, soft, tones
from temple_wall import mono, semitones, sigh, wide
from tides import SR

NOTES = [A1 * n for n in (2, 3, 4, 5, 6, 8, 9, 10, 12)]
# When the note of a mold is struck in the sound of its metal, as src/render/world/molds/timing.ts has it, when all the metal
# has run together, and when the chord opens.
FULL, GATHERS, LEAD = .5, 3.2, .5
# Seconds that the gate takes to sink.
SINKS = 7
_struck = {}


def iron(f):
    """A bar of iron touched with felt. A bar has a second partial at 2.76 times its note and a third at 5.4, and they are what
    makes it iron and not a bowl: here they are only a color of the first moment, and the note itself is pure."""
    if f in _struck: return _struck[f]
    name, base = ('bar-a-2', 187.6) if f < 230 else ('bar-b-2', 261.5)
    raw = take(name, semitones(f, base), f'highpass=f={max(40, f * .6):.0f},lowpass=f={min(2600, f * 4):.0f}')
    a = part(raw, 0, 3)
    top = max(map(abs, a))
    long = min(6, 5 * (440 / f) ** .22)
    out = array('f', bytes(8 * int(long * SR)))
    for h, k, fall in ((1, .5, long * .32), (2.003, .1, long * .12), (2.756, .13, .7), (5.404, .03, .2)):
        w = 2 * math.pi * f * h / SR
        early = range(SR // 20, SR * 2 // 5)
        step = math.atan2(sum(a[2*i] * math.cos(w * i) for i in early), sum(a[2*i] * math.sin(w * i) for i in early)) if h == 1 else 0
        for i in range(len(out) // 2): out[2*i] += k * math.sin(w * i + step) * math.exp(-i / SR / fall)
    for i in range(len(out) // 2):
        body = a[2*i] / top * .4 * math.exp(-(i / SR / .6) ** 2) if 2 * i < len(a) else 0
        s = min(1, i / (.03 * SR))
        out[2*i] = out[2*i+1] = (out[2*i] + body) * s * s * (3 - 2 * s)
    _struck[f] = ends(at(out, -20), .001, 1.8)
    return _struck[f]


def pour(i):
    """Metal running out of its crucible and coming to rest. The larger the mold, the deeper and the longer."""
    k = i / (len(NOTES) - 1)
    thick = part(take('pour-b-1', -5 + 7 * k, 'highpass=f=110,lowpass=f=3200'), .1)
    silk = part(take('pour-a-2', -8 + 6 * k, 'highpass=f=250,treble=g=-8:f=3000,lowpass=f=5000'), .15)
    long = 1.6 - .53 * k
    whole = lay(long, (at(thick, -27), 0), (at(silk, -33), 0))
    # Its second gulp comes too late to belong to this mold.
    return ends(at(shaped(whole, [(0, -5), (FULL - .1, 0), (FULL + .3, -3), (FULL + .65 - .2 * k, -16), (long, -30)]), -27.5), .14, .4)


def cold(i):
    """A mold that is broken up again: its note sinks away, and the metal goes dark with a breath of steam."""
    steam = part(take('quench-1', -6, 'highpass=f=200,treble=g=-8:f=2500,lowpass=f=4000'), 0, 1.5)
    return ends(lay(1.6, (sigh(NOTES[i]), 0), (at(steam, -33), .02)), .03, .5)


def run():
    """All the metal of the floor runs together, and its molds are heard one after another as they flare."""
    river = shaped(at(take('lava-c-2', -2, 'highpass=f=70,treble=g=-5:f=4000')[:int(4 * SR) * 2], -24), [(0, -20), (1.6, -8), (3.1, 0), (3.6, -9)])
    silk = shaped(at(take('run-b-1', -3, 'highpass=f=200,lowpass=f=5000'), -29), [(0, -8), (3, 0)])
    breath = shaped(at(take('breath-a-1', filters='highpass=f=45')[:int(3.7 * SR) * 2], -26), [(0, -24), (3.1, 0), (3.6, -10)])
    # In step with src/render/world/molds/timing.ts, for a floor of nine.
    notes = [(shaped(iron(f), [(0, -13 + .6 * i)]), .15 + .281 * i) for i, f in enumerate(NOTES)]
    whole = ring(lay(GATHERS + .5, (river, 0), (silk, 0), (breath, 0), *notes), .5)[:int((GATHERS + .5) * SR) * 2]
    return soft(at(ends(centered(whole), .3, .5), -23))


def whole():
    """The gate is free: every note at once on great iron, low brass opening under them, and the forge lets go its breath."""
    bars = [(shaped(iron(f), [(0, -5 - .7 * i)]), LEAD + .035 * i) for i, f in enumerate(NOTES)]
    brass = shaped(at(take('chord-b-2', -5.95, 'highpass=f=38'), -18), [(0, -9), (LEAD + .4, 0), (4, -1), (8, -8), (13, -22)])
    # The same brass an octave up, for its edge.
    edge = shaped(at(take('chord-b-2', 6.05, 'highpass=f=250,lowpass=f=6000'), -23), [(0, -10), (LEAD + .3, 0), (3, 0), (5.5, -8)])
    deep = at(bell(-11.9), -22)
    glow = at(bell(.1), -24)
    near = at(rough(), -26)
    steam = shaped(at(take('exhale-a-1', -3, 'highpass=f=120,treble=g=-6:f=3500,lowpass=f=6500'), -23), [(0, 0), (5, 0), (9, -5)])
    sighing = at(take('exhale-b-2', filters='highpass=f=70'), -25)
    ground = shaped(at(tones(13.5, ((A1, 1, .13), (A2, .4, .21))), -22), [(0, -50), (LEAD - .1, -16), (LEAD + .9, 0), (6, -5), (13.4, -34)])
    dry = lay(13.5, (brass, 0), (edge, .05), (deep, LEAD), (glow, LEAD), (near, LEAD), (steam, LEAD - .3), (sighing, LEAD), (at(sparks(), -33), .6), (ground, 0), *bars)
    # It sinks as it glows, for the gate to be heard: that is on its way for seven seconds from the moment that this opens.
    all_ = shaped(ring(dry, .8), [(0, -4), (LEAD + .4, 0), (LEAD + 2, 0), (LEAD + 4, -5), (LEAD + 8, -6), (11, -2), (13.5, 3)])
    return soft(at(ends(centered(all_)[:int(13.5 * SR) * 2], .25, 4.2), -16.5))


def gate():
    """Iron as tall as a house going down on its chains into the sea, coming to rest, and the water closing over it."""
    slab = at(part(take('gate-a-2', -2, 'highpass=f=40,treble=g=-4:f=2000,lowpass=f=5000'), .5), -20)
    slab = shaped(slab, [(0, -5), (1.2, -1), (3, 0), (6, 1), (SINKS - .2, 0), (SINKS + .5, -30)])
    links = shaped(at(take('chain-1', -19, 'highpass=f=60,lowpass=f=600,lowpass=f=700'), -29), [(0, 0), (5, 0)])
    more = at(take('chain-2', -21, 'highpass=f=60,lowpass=f=600,lowpass=f=600'), -30)
    swirl = shaped(at(take('gate-water-1', -4, 'highpass=f=60,treble=g=-5:f=2500,lowpass=f=5000'), -26), [(0, -4), (1.5, 0)])
    closing = shaped(at(take('gate-water-2', -5, 'highpass=f=50,treble=g=-6:f=2500,lowpass=f=4500'), -23), [(0, -12), (1.2, 0), (3, -4)])
    # Only the depth of the last touch, without its knock.
    rest = ends(at(take('gate-rest-1', -5, 'highpass=f=32,lowpass=f=260'), -23), .03, .8)
    out = lay(SINKS + 2.4, (slab, 0), (links, .4), (more, 3.6), (swirl, .2), (closing, SINKS - 1.6), (rest, SINKS - .04))
    return at(soft(ends(out, .35, 1.5), .6), -19)


def singles():
    """Everything that one mold does. Each kind has a cut for each note, the lowest first."""
    for i in range(len(NOTES)): yield f'pour{i}', mono(pour(i))
    for i, f in enumerate(NOTES): yield f'note{i}', mono(iron(f))
    for i in range(len(NOTES)): yield f'cold{i}', mono(cold(i))
