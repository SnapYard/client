"""Record going back to the start of an island with ElevenLabs Sound Effects. Billable, one call per missing MP3.
Set ELEVENLABS_TOKEN_FILE outside the checkout. Name takes or --all. Then `audio/homeward.py` cuts them for the game.
"""
import argparse
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from record_emotes import request_take

TAKES = Path(__file__).parent / 'takes' / 'homeward'
END = '; quiet, close, dry; no music, no voice, no chime, no echo'
GO = 'a soft airy whoosh rising quickly, with a light sprinkle of tiny plastic bricks, ending in a small soft pop'
COME = ('a soft airy whoosh falling quickly, with a light sprinkle of tiny plastic bricks settling into place, ending '
        'in a small soft tap')
# Three of each to choose from.
SOUNDS = {
    **{f'go-{n}': (1.0, GO) for n in (1, 2, 3)},
    **{f'come-{n}': (.9, COME) for n in (1, 2, 3)},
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
