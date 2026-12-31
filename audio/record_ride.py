"""Record the harpoons and the rumble of riding a worm with ElevenLabs Sound Effects. Billable, one call per missing MP3.
Set ELEVENLABS_TOKEN_FILE outside the checkout. Name takes or --all.
"""
import argparse
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from record_emotes import request_take

TAKES = Path(__file__).parent / 'takes' / 'ride'
HARPOON = ('One dull tight thunk of a heavy blunt iron spike driven into thick leathery hide, then one very short '
           'creak of rope pulling taut. Deep, muffled, close. No metal ring, no whoosh, no echo. Close isolated dry '
           'foley. No music or voice.')
RIDE = ('An enormous heavy weight sliding slowly through deep desert sand. Very low soft rolling rumble, irregular '
        'and natural like far-off earth moving, with a light dry hiss of sand grains on top. Quiet and steady, '
        'consistent level and texture throughout, no events. No roar, no growl, no animal, no voice, no engine, '
        'no hum, no drone, no musical note, no wind whistle, no music.')
# The third harpoon is the one in the game. The rumble has its weight from the first take and its sand from the second.
SOUNDS = {
    **{f'harpoon-{n}': (.5, HARPOON) for n in (1, 2, 3)},
    **{f'ride-{n}': (8, RIDE) for n in (1, 2)},
}

def take(name, key):
    out = TAKES / (name + '.mp3')
    if out.exists():
        return True, 'have ' + name
    seconds, text = SOUNDS[name]
    return request_take(out, key, 'sound-generation', dict(
        text=text, duration_seconds=seconds, prompt_influence=.5, loop=name.startswith('ride'),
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
