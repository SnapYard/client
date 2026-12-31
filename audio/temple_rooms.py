"""What the rooms of the Sunstone Temple sound like, laid together from its takes. audio/temple.py writes the files.
Everything is tuned to D, so that whatever overlaps in the game is one chord. Sound here is stereo: left, right, left…
"""
import math
import random
import subprocess
import tempfile
from array import array
from pathlib import Path

from record_temple import TAKES
from tides import FF, SR

WIDE = ['-ar', str(SR), '-ac', '2', '-f', 'f32le']


def take(name, semitones=0, filters='highpass=f=28', takes=TAKES):
    """A take, slowed or quickened like tape until it is in tune."""
    speed = f'aresample={SR},asetrate={SR * 2 ** (semitones / 12):.4f},aresample={SR},' if semitones else ''
    return array('f', subprocess.check_output([*FF, '-i', str(takes / (name + '.mp3')), '-af', speed + filters, *WIDE, '-']))


def seconds(a):
    return len(a) / 2 / SR


def loudest(a, window=1.0):
    """The RMS of the loudest second."""
    step, n = SR // 5 * 2, int(window * 5)
    parts = [sum(x * x for x in a[i:i+step]) for i in range(0, len(a) - step + 1, step)]
    return math.sqrt(max(sum(parts[i:i+n]) for i in range(max(1, len(parts) - n + 1))) / (n * step))


def at(a, decibels):
    """Set so that its loudest second is this loud."""
    gain = 10 ** (decibels / 20) / loudest(a)
    return array('f', (x * gain for x in a))


def lay(length, *layers):
    """Layers over one another, each with the second it starts at."""
    out = array('f', bytes(8 * int(length * SR)))
    for a, start in layers:
        o = int(start * SR) * 2
        for i in range(min(len(a), len(out) - o)):
            out[o+i] += a[i]
    return out


def shaped(a, points):
    """Its level drawn through points of (second, decibels)."""
    out, n = array('f'), len(a) // 2
    for (t0, d0), (t1, d1) in zip(points, [*points[1:], (1e9, points[-1][1])]):
        for i in range(int(t0 * SR), min(n, int(t1 * SR))):
            k = (i / SR - t0) / (t1 - t0)
            g = 10 ** ((d0 + (d1 - d0) * k) / 20)
            out.append(a[2*i] * g)
            out.append(a[2*i+1] * g)
    return out


def ends(a, rise, fall):
    r, f, n = int(rise * SR), int(fall * SR), len(a) // 2
    for i in range(r):
        g = math.sin(math.pi / 2 * i / r) ** 2
        a[2*i] *= g
        a[2*i+1] *= g
    for i in range(f):
        g = math.sin(math.pi / 2 * i / f) ** 2
        a[2*(n-1-i)] *= g
        a[2*(n-1-i)+1] *= g
    return a


def tones(length, partials):
    """Steady low tones, each with a twin a little off for a slow beat. A whole number of waves, so that they repeat."""
    out = array('f', bytes(8 * int(length * SR)))
    for hertz, level, beat in partials:
        for side in (0, 1):
            for f, k in ((hertz, .6), (hertz + beat * (1 if side else -1), .4)):
                w = 2 * math.pi * round(f * length) / length / SR
                # A resonator is much quicker than a sine for each sample.
                y1, y0, c = 0., math.sin(w) * level * k, 2 * math.cos(w)
                for i in range(side, len(out), 2):
                    out[i] += y1
                    y1, y0 = y0, c * y0 - y1
    return out


def room(length=5, low=4.6, high=1.5, seed=7):
    """The answer of an enormous stone room: noise that dies away, its top sooner than its depth."""
    rnd, left = random.Random(seed), []
    for _ in range(2):
        dark, slow, side = 0., 0., array('f')
        for i in range(int(length * SR)):
            t = i / SR
            x = rnd.gauss(0, 1) * min(1, t / .06)
            dark += .09 * (x - dark)
            slow += .012 * (dark - slow)
            side.append((dark - slow) * 10 ** (-3 * t / low) + .16 * (x - dark) * 10 ** (-3 * t / high))
        # As in src/audio/echo.ts: what is played there comes back about as loud as it went.
        k = math.sqrt(5300 / SR / sum(x * x for x in side))
        left.append(array('f', (x * k for x in side)))
    return array('f', (x for pair in zip(*left) for x in pair))


def ring(a, wet, dry=1.0, repeats=False):
    """Heard in that room. Something that repeats is played twice, and the second time has the first one's echo."""
    n = len(a)
    with tempfile.TemporaryDirectory() as d:
        answer = Path(d) / 'room.wav'
        subprocess.run([*FF, *WIDE, '-i', '-', '-c:a', 'pcm_f32le', str(answer)], input=room().tobytes(), check=True)
        out = array('f', subprocess.check_output(
            [*FF, *WIDE, '-i', '-', '-i', str(answer), '-filter_complex', '[0][1]afir=irnorm=-1:irlink=0:maxir=8', *WIDE, '-'],
            input=(a + a if repeats else a + array('f', bytes(8 * 4 * SR))).tobytes()))
    out = out[n:2*n] if repeats else out
    return array('f', (wet * y + (dry * a[i] if i < n else 0) for i, y in enumerate(out)))


def seamless(a, length, over=1.5):
    """Cut to a length and joined to its own start. The end is moved by up to 30 ms to where the two waves agree best."""
    n, o = int(length * SR), int(over * SR)
    mono = lambda i: a[2*i] + a[2*i+1]
    head = [mono(i) for i in range(0, o, 24)]
    best = max(range(0, SR * 30 // 1000, 6), key=lambda s: sum(h * mono(n + s + 24 * k) for k, h in enumerate(head)))
    n += best
    out = array('f', a[:2*n])
    for i in range(o):
        t = math.pi / 2 * i / o
        for c in (0, 1):
            out[2*i+c] = math.sin(t) * a[2*i+c] + math.cos(t) * a[2*(n+i)+c]
    return out


def turned(a):
    """A loop begun half way around, so that its join is not where the file has it."""
    mid = len(a) // 4 * 2
    return a[mid:] + a[:mid]


def centered(a, below=120):
    """Its depth the same on both sides, as loudspeakers need."""
    k, low = 1 - math.exp(-2 * math.pi * below / SR), 0.
    out = array('f', a)
    for i in range(0, len(a), 2):
        side = (a[i] - a[i+1]) / 2
        low += k * (side - low)
        out[i] -= low
        out[i+1] += low
    return out


def soft(a, most=.7):
    """Peaks rounded off. Nothing below half of `most` is touched."""
    knee = most / 2
    bend = lambda x: x if x < knee else knee + (most - knee) * math.tanh((x - knee) / (most - knee))
    return array('f', (bend(x) if x >= 0 else -bend(-x) for x in a))


D1, D2 = 36.708, 73.416


def swell():
    """Stepping in: bronze struck once, low horns and voices opening over it, and a long way down into silence."""
    # Slowed by nearly half, so that its three partials are D, A and E.
    bronze = at(take('gong-a-2', -10.8)[int(.17 * SR) * 2:], -19)
    horns = shaped(at(take('rise-b-1', filters='highpass=f=40'), -18), [(0, -3), (.8, 0), (2.6, 0), (6, -7), (11, -16)])
    voices = shaped(at(take('air-a-3', filters='highpass=f=180'), -22), [(0, 2), (2, 0), (6, 0)])
    halo = at(take('air-b-1', .6, 'highpass=f=700,treble=g=-4:f=7000'), -28)
    ground = shaped(at(tones(12, ((D1, .5, .11), (D2, 1, .17))), -23), [(0, -60), (.25, -14), (1.5, 0), (4, -5), (11.9, -40)])
    dry = lay(12, (bronze, .02), (horns, .1), (voices, .35), (halo, .5), (ground, 0))
    # The end is held up a little, or the last third would be too quiet to be heard over a game.
    whole = shaped(ring(dry, 1), [(0, 0), (4, 0), (5, 2), (6, 0), (7, 2), (10, 9)])
    return soft(at(ends(centered(whole)[:int(12.5 * SR) * 2], .004, 3), -17))


def jewel():
    """Stepping up to the treasure: a soft harp, and small bells opening over it."""
    harp = at(take('jewel-c-1', -3.03, 'highpass=f=120'), -24)
    bells = at(take('jewel-a-2', .87, 'highpass=f=200,treble=g=-7:f=5000,lowpass=f=9000'), -20)
    dry = lay(6.5, (harp, 0), (bells, .25))
    return soft(at(ends(ring(dry, .8)[:int(6.5 * SR) * 2], .02, 2.6), -21))


def gleam(name, semitones, until, loud):
    """Glass touched once, somewhere among the treasure. A take goes on to other touches, and only its first is kept."""
    a = take(name, semitones, 'highpass=f=400,treble=g=-4:f=5000,lowpass=f=8000')
    one = ends(a[:int(until * SR) * 2], .012, min(1.2, until * .7))
    return soft(at(ends(ring(one, .9, .8)[:int(5.5 * SR) * 2], .004, 2.5), loud))


def gleam1():
    return gleam('gleam-1', 3.51, 3, -33)


def gleam2():
    return gleam('gleam-2', 1.37, 1.5, -34)


def gleam3():
    return gleam('gleam-3', 5.5, 1.15, -36)


def gleam4():
    return gleam('gleam-4', 7.32, .95, -37)
