"""What is heard in the great hall of the Sunstone Temple once the moment of coming in is over. audio/temple.py writes it.
Nothing that goes on has a note in it: there is air, and there are fires. Everything else is one thing far off, once.
"""
from temple_rooms import at, centered, ends, ring, seamless, soft, take, turned
from temple_wall import bowl, mono, wide
from tides import SR


def hush():
    """The air of a big room, very low and as broad as breath."""
    return turned(at(centered(seamless(take('hush-d-1', filters='highpass=f=70,highpass=f=70'), 28, 1.6)), -42))


def fire():
    """One bowl from close by. The game plays it for each of them, begun somewhere else in it. It has no roar, which would be a hum."""
    a = take('fire-c-2', filters='highpass=f=170,treble=g=-5:f=6500')
    return turned(wide(mono(seamless(soft(at(a, -35), .14), 28.2, 1.2))))


def far(a, loud, length, wet=1.0, dry=.25, fall=2.5, most=.7):
    """Something small at the other end of the hall."""
    return soft(at(ends(centered(ring(a, wet, dry))[:int(length * SR) * 2], .02, fall), loud), most)


def sand1():
    return far(take('sand-3', filters='highpass=f=250,lowpass=f=5000'), -39, 7, most=.07)


def sand2():
    return far(take('sand-1', -2, 'highpass=f=250,lowpass=f=4200'), -40, 7, most=.07)


def breath1():
    return far(take('breath-1', filters='highpass=f=120,lowpass=f=2600'), -37, 11, .7, .6)


def breath2():
    return far(take('breath-2', -3, 'highpass=f=120,lowpass=f=1800'), -38, 12, .7, .6)


def stone1():
    return far(take('stone-1', -3, 'highpass=f=45,lowpass=f=2200'), -38, 7)


def stone2():
    return far(take('stone-3', -6, 'highpass=f=45,lowpass=f=1800'), -39, 7.5)


def bowl1():
    """The bowl of the wall of pairs, touched once a long way off."""
    return far(bowl(146.832), -37, 10, 1, .1, 5)


def bowl2():
    return far(bowl(110), -36, 10.5, 1, .1, 5)


FAR = [bowl1, sand1, breath1, stone1, bowl2, sand2, breath2, stone2]
