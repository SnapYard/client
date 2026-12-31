"""Record Rivet Works with ElevenLabs Sound Effects. Billable, one call per missing MP3.
Set ELEVENLABS_TOKEN_FILE outside the checkout. Select specific take names or --all.
"""
import argparse
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from record_emotes import request_take

TAKES = Path(__file__).parent / 'takes' / 'works'
LOOPS = {
    'escapement': (10, 'Inside a sunlit old clock tower. Soft, slow alternating ticks of a large brass '
                    'escapement, tiny interlocking gear sounds. Dry measured mechanical clicks with space '
                    'and silence between them. No bells, gong, rumble or hiss.'),
    'hearth': (7, 'Quiet coal forge. Sparse grainy crackles of glowing embers, occasional tiny cinder pop. '
              'Intimate, calm close recording. No roar or rushing air.'),
    'hoist': (4, 'Electric warehouse cargo lift quietly carrying a heavy pallet upward at constant speed. '
              'Restrained warm low motor and a soft moving chain. No alarm or beeps.'),
}
SOUNDS = {
    'windup': (1.4, 'A little mechanical lever pulled into gear, winding brass ratchet spins briefly '
               'then stops with a confident heavy lock-in.'),
    'socket': (.6, 'A small socket wrench pulls a nut tight, two crisp ratchet clicks and a soft clunk.'),
    'fit': (.5, 'Two chunky hollow hard plastic building parts snapping firmly together, a single satisfying clack.'),
    'anvil': (1.8, 'Two distant ball peen hammer taps on warm steel in a spacious engineering shed. '
              'Muted with a short natural echo, not piercing.'),
    'latch': (1.1, 'One large antique brass latch opens with two crisp resonant overlapping clicks.'),
    'landing': (1.2, 'A rally car touches down on four rubber tires, a heavy tight low thud, '
                'suspension compresses then settles with a brief rattle. No engine.'),
    'creak': (1.75, 'An old timber bridge timber creaks and groans low under a heavy load, '
              'slow stressed shifting wood. No footsteps.'),
    'snap': (1.6, 'Heavy wooden beams abruptly split with a deep crack followed by splintering timber, '
             'a quick cascade of broken wood hitting wood.'),
    'canopy': (1.35, 'Thick parachute canopy unfurls snapping open, a single strong canvas flap followed '
               'by light silk rustling to silence.'),
    'bumper': (.93, 'One solid rubber bumper hitting a barricade, weighty dull thump and two soft metal rattles.'),
    'bricks': (1.5, 'A row of toy masonry blocks struck hard and scattered across a racetrack. '
               'Percussive chunky crunch, then distinct small tumbling block impacts settling quickly.'),
    'suspension': (1, 'Pneumatic landing strut compresses with a short cushioned thump and gentle air release.'),
    'lock': (1.6, 'The heavy gears of a canal lock creak open with a chain rolling over a sprocket then stopping.'),
}

def take(name, key):
    out = TAKES / (name + '.mp3')
    if out.exists():
        return True, 'have ' + name
    seconds, text = (LOOPS | SOUNDS)[name]
    text += ' Seamless steady loop.' if name in LOOPS else ' One isolated realistic sound effect starting immediately.'
    text += ' Clean game foley against silence. No water, wind, voices, music or instruments.'
    return request_take(out, key, 'sound-generation', dict(
        text=text, duration_seconds=seconds, prompt_influence=.5, loop=name in LOOPS,
        model_id='eleven_text_to_sound_v3'))

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--all', action='store_true')
    args = parser.parse_args()
    names = [*LOOPS, *SOUNDS]
    if bool(args.names) == args.all or set(args.names) - set(names):
        parser.error('Choose --all or takes from ' + ', '.join(names))
    TAKES.mkdir(parents=True, exist_ok=True)
    key = Path(os.environ['ELEVENLABS_TOKEN_FILE']).expanduser().read_text().strip()
    if not key:
        parser.error('Missing ElevenLabs access')
    with ThreadPoolExecutor(2) as pool:
        ok = True
        for success, msg in pool.map(lambda n: take(n, key), names if args.all else dict.fromkeys(args.names)):
            print(msg, flush=True)
            ok &= success
    raise SystemExit(not ok)
