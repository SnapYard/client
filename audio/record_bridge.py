"""Record a bridge at Rivet Works giving way with ElevenLabs Sound Effects. Billable, one call per missing MP3.
Set ELEVENLABS_TOKEN_FILE outside the checkout. Name takes or --all.
"""
import argparse
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from record_emotes import request_take

TAKES = Path(__file__).parent / 'takes' / 'bridge'
END = ' Close isolated dry foley. No music, no voice, no explosion, no glass, no echo.'
BREAK = ('One heavy wooden bridge span snapping in two, right away. A single sharp thick timber crack with a deep low '
         'thump of weight giving way under it, and a few splinters. Big, chunky, solid.')
FALL = ('Heavy wooden planks, steel girders and big chunky toy blocks tumbling down a rocky gorge, knocking and '
        'clattering against each other and the walls, hollow wooden clonks and dull metal clunks, spaced out and '
        'getting further below. Playful and weighty.')
SPLASH = ('A heavy truck dropped from a great height plunges into deep water, right away. One huge deep booming '
          'ker-plunk with a big low whoomp of water, then a tall splash of spray raining back down onto the surface.')
AFTER = ('A few pieces of wood plopping one after another into deep water, then two or three soft low bubbles rising '
         'and a last single drip. Gentle, funny, quiet.')
# The first break in the game is the body of take 1 under the crack of take 2, the second is take 3. The others are take 1.
SOUNDS = {
    **{f'break-{n}': (1.2, BREAK) for n in (1, 2, 3)},
    'fall-1': (3, FALL),
    'splash-1': (3, SPLASH),
    'after-1': (2, AFTER),
}

def take(name, key):
    out = TAKES / (name + '.mp3')
    if out.exists():
        return True, 'have ' + name
    seconds, text = SOUNDS[name]
    return request_take(out, key, 'sound-generation', dict(
        text=text + END, duration_seconds=seconds, prompt_influence=.5, loop=False,
        model_id='eleven_text_to_sound_v3'))

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--all', action='store_true')
    args = parser.parse_args()
    if bool(args.names) == args.all or set(args.names) - set(SOUNDS):
        parser.error('Choose --all or takes from ' + ', '.join(SOUNDS))
    TAKES.mkdir(parents=True, exist_ok=True)
    key = Path(os.environ['ELEVENLABS_TOKEN_FILE']).expanduser().read_text().strip()
    if not key:
        parser.error('Missing ElevenLabs access')
    with ThreadPoolExecutor(2) as pool:
        ok = True
        for success, msg in pool.map(lambda n: take(n, key), SOUNDS if args.all else dict.fromkeys(args.names)):
            print(msg, flush=True)
            ok &= success
    raise SystemExit(not ok)
