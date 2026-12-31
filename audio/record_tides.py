"""Record marine effects and Captain Finn. Uses ElevenLabs credits for missing takes.
Set ELEVENLABS_TOKEN_FILE to a key file outside the repo. Name takes or pass --all.
"""
import argparse
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from record_emotes import request_take

TAKES = Path(__file__).resolve().parent / 'takes' / 'tides'
LOOPS = {
    'surf': (12, 'Sea gently lapping on a sunlit island beach, soft rolling fizz of retreating wavelets '
             'over rounded pebbles, calm cove. Natural shore ambience, no animals or people.'),
    'idle': (5, 'A small modern four stroke outboard motor on a boat idling steadily in water. '
             'Soft low puttering burble and gentle bubbling exhaust, constant idle rpm.'),
    'power': (6, 'A small modern four stroke outboard motorboat engine at constant medium cruise rpm '
              'from on deck. Rich warm propeller thrum, low smooth engine growl. No pitch changes, no wind.'),
    'wake': (7, 'Steady hiss of fast water passing beneath the bow of a small speedboat underway at sea, '
             'a fine airy spray and crunchy white foam. Only water, absolutely no motor.'),
    'falls': (8, 'A wide rocky waterfall pouring into a tropical pool, steady low rushing water and soft '
              'sparkling droplets, natural and soothing. Water only.'),
    'crater': (8, 'A distant volcanic vent bubbling with molten rock, continuous subtle sub bass rumble, '
               'occasional soft liquid stone pops. Quiet atmosphere, no eruption or explosions.'),
}
PLUNGE = ('Someone slipping gently into a calm lake from a low bank. One soft rounded plop, a muffled rush of water '
          'closing over, then a few slow bubbles. Mellow and low, no slap, no spray.')
PADDLE = ('A swimmer\'s hand slides gently into calm lake water and pulls back in a slow stroke. A soft low gurgle '
          'and a quiet swirl of water. Mellow and rounded, no slap, no sharp splash.')
SCOOP = ('A hand quietly sweeping through still water just under the surface, a gentle liquid swish and '
         'two or three soft drips. Calm, natural, mellow, no slap.')
SOUNDS = {
    'ignition': (1.45, 'A small marine outboard starter immediately catching, a quick chug and low throaty '
                 'motorboat sputter with one little exhaust burble.'),
    # Swimming. Soft and low: water that is moved, not slapped. Each hand has three, so that no stroke sounds like the last.
    'plunge': (2.0, PLUNGE), 'paddle': (0.9, PADDLE), 'paddle2': (0.9, PADDLE), 'paddle3': (0.9, PADDLE),
    'scoop': (0.9, SCOOP), 'scoop2': (0.9, SCOOP), 'scoop3': (0.9, SCOOP),
    'blow': (2.4, 'One humpback whale exhaling its blowhole with a sudden breathy airy whoosh '
             'and a soft cascade of mist. Just one spout, no whale song.'),
    'breach': (3.2, 'A huge humpback whale lands on the sea with one deep thunderous watery splash, '
               'cascading spray and bubbly foam falling back, no animal calls.'),
    'beacon': (1.6, 'A satisfying chunky mechanical switch click immediately followed by one bright '
               'little brass buoy bell ding with a short sparkling decay. Positive game reward.'),
    'medal': (2.25, 'A jaunty double strike on a warm resonant small bronze ship bell, two quick dings, '
              'then a soft shimmer of little brass coins landing. Tactile game reward.'),
    # Append the four separate whale cues so older games still hear every cut at the same offset.
    'spout': (2.7, 'Wildlife field recording above water at sea. One explosive wet snort of compressed air from paired blowholes. '
              'The air rushes out in a huge low breath, trailing away into a fine mist of droplets. Pure unpitched wet breath, no song, no motor.'),
    'surge': (2.6, 'Close ocean recording of a massive animal surging up through the water surface. A rising deep rush of water '
              'as a great wave lifts, followed by a short curtain of water streaming down. Water only, no animal calls.'),
    'dive': (3.9, 'One enormous heavy ocean splash as a humpback whale dives back into the sea. Immediate deep weighty watery '
             'impact, huge billowing whitewater and cascading spray falling back in waves, decaying to foam. Realistic water, no explosions, no animal calls.'),
    'flukes': (3.3, 'Field recording of seawater pouring off the edge of a small waterfall into a calm pool. A delicate curtain '
               'of little streams and droplets raining down then soft liquid glugs and ripples as the last water drains. No sharp impacts.'),
}
# George, mature friendly harbormaster. Per-interaction takes so players can move at their own pace.
LINES = {
    'ahoy': '[warmly] Ahoy! A squall knocked out three channel lights. Can you help?',
    'castOff': '[encouraging] Sail or swim through all three gold rings. Then come back!',
    'reminder': '[warmly] Look for the gold rings, just off the pier.',
    'thanks': '[delighted] Three lights shining! Welcome to the harbor crew, skipper!',
    'greet': '[cheerfully] Good to see you, skipper!',
}


def record(name, key):
    out = TAKES / (name + '.mp3')
    if out.exists():
        return True, f'have {name}'
    if name in LINES:
        endpoint = 'text-to-speech/JBFqnCBsd6RMkjVDRZzb'
        body = dict(text=LINES[name] + ' [pause]', model_id='eleven_v3', voice_settings={'stability': 0.5})
    else:
        loop = name in LOOPS
        seconds, prompt = (LOOPS if loop else SOUNDS)[name]
        prompt += ' Consistent level and texture throughout.' if loop else ' Close isolated dry foley.'
        endpoint = 'sound-generation'
        body = dict(text=prompt + ' No music or voice.', model_id='eleven_text_to_sound_v3',
                    duration_seconds=seconds, prompt_influence=0.48, loop=loop)
    return request_take(out, key, endpoint, body)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('takes', nargs='*')
    parser.add_argument('--all', action='store_true')
    args = parser.parse_args()
    names = [*LOOPS, *SOUNDS, *LINES]
    if args.all == bool(args.takes) or set(args.takes) - set(names):
        parser.error('Choose --all or takes from ' + ', '.join(names))
    TAKES.mkdir(parents=True, exist_ok=True)
    key = Path(os.environ['ELEVENLABS_TOKEN_FILE']).expanduser().read_text().strip()
    if not key:
        sys.exit('Missing ElevenLabs access')
    with ThreadPoolExecutor(2) as pool:
        jobs = [pool.submit(record, name, key) for name in (names if args.all else dict.fromkeys(args.takes))]
        ok = True
        for job in jobs:
            recorded, message = job.result()
            print(message, flush=True)
            ok &= recorded
        sys.exit(not ok)
