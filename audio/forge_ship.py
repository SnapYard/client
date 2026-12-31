"""What a steamship sounds like: her horn, and her engine and her bow as she goes. audio/forge.py writes the file.
Her engine is no motor. It is single breaths of steam, sixteen of them and no two alike, which src/audio/steam.ts lays one after
another as her screws turn. So nothing hums, nothing repeats, and she can go faster without her steam going up in pitch.
"""
from forge_rooms import part, take
from temple_rooms import at, centered, ends, lay, ring, seamless, shaped, soft, turned
from temple_wall import mono, wide
from tides import SR


def horn():
    """Blown once in the dock. It opens like breath, and goes around the rock."""
    a = part(take('horn-a-2', .37, 'highpass=f=50,treble=g=-5:f=1800,lowpass=f=4000'), 0)
    a = shaped(a, [(0, -30), (.35, -15), (1.1, -3), (1.8, 0), (3, 0)])
    return soft(at(ends(centered(ring(a, .6, .8))[:int(11.5 * SR) * 2], .12, 4), -19))


# What each breath is made of: the weight, the steam over it, semitones, seconds, how much louder the steam is than the weight
# in dB, and how loud all of it is. A real engine never lets go of its steam in the same way twice.
BREATHS = [('chuff-1', 'puff-3', 0, 1.15, 2, 0), ('chuff-4', 'puff-5', 1.2, .95, 4, -1.5), ('puff-short-4', 'puff-long-1', -1, 1.5, 5, -1),
           ('chuff-5', 'puff-wet-3', -.6, 1.05, 1, .5), ('puff-wet-1', 'puff-long-2', 1.8, .85, 5, -2.5), ('chuff-2', 'puff-short-1', .5, 1.35, 6, -.5),
           ('puff-short-1', 'puff-5', -1.6, 1.2, 0, 0), ('chuff-6', 'puff-3', 2.2, .9, 3, -1), ('chuff-3', 'puff-long-2', -2, 1.65, 4, -2),
           ('puff-short-2', 'puff-short-1', .3, 1, 2.5, .5), ('puff-wet-2', 'puff-wet-1', -1.2, 1.25, 3, -1.5), ('chuff-4', 'puff-long-1', 2.6, 1.1, 6, -2),
           ('chuff-1', 'puff-wet-1', -2.4, 1.3, 1, .5), ('puff-short-3', 'puff-long-1', .4, .8, 4, -1), ('puff-wet-4', 'puff-3', -1.3, 1.45, 3.5, -1),
           ('chuff-5', 'puff-5', 1.5, .95, 2, -.5)]


def begins(a):
    """Seconds into a take at which it has come up to a fifth of what it gets to: some wait a moment, and all have to be in time."""
    step = SR // 100
    peaks = [max(map(abs, a[i * step * 2:(i + 1) * step * 2])) for i in range(len(a) // 2 // step)]
    return next(i for i, k in enumerate(peaks) if k > max(peaks) * .2) / 100


def breath(low, high, semitones, long, airy, loud):
    """One breath: a round weight of steam under a wide soft one."""
    weight = take(low, semitones, 'highpass=f=85,highpass=f=70,bass=g=-3:f=90,lowpass=f=500')
    air = take(high, semitones - 2, 'highpass=f=130,lowpass=f=3000,lowpass=f=3400,lowpass=f=3400')
    weight, air = (part(a, max(0, begins(a) - .06), begins(a) - .06 + long) for a in (weight, air))
    weight, air = ends(weight, .05, long * .7), ends(air, .07, long * .75)
    whole = lay(long, (at(weight, -22), 0), (at(air, -22 + airy), .015))
    return mono(at(shaped(whole, [(0, 0), (long * .35, 0), (long, -12)]), -21.5 + loud))


def breaths():
    for i, spec in enumerate(BREATHS): yield f'breath{i}', breath(*spec)


def wash():
    """Her bow, and all that it turns over."""
    a = take('bow-a-2', -3, 'highpass=f=70,treble=g=-5:f=4000,lowpass=f=9000')
    return turned(wide(mono(seamless(soft(at(a, -19), .5), 20, 1.6))))


def steam():
    """The valve that opens as somebody takes her wheel."""
    a = take('exhale-a-2', 0, 'highpass=f=110,treble=g=-6:f=2500,lowpass=f=5000')
    return at(ends(part(a, .2, 3.2), .25, 1.8), -25)
