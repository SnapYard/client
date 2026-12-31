"""Record Priestess Sahra, the vault door, the rooms and the wall of pairs of the Sunstone Temple. Uses ElevenLabs credits for missing takes.
Set ELEVENLABS_TOKEN_FILE to a key file outside the repo. Name takes, or pass --all for the door and the voice.
"""
import argparse
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from record_emotes import request_take

TAKES = Path(__file__).resolve().parent / 'takes' / 'temple'
SOUNDS = {
    'door': (5, 'A heavy stone slab door slowly sliding straight down into the floor of a quiet temple. '
             'Low, smooth, even stone on stone grind, soft and deep, that starts gently and keeps going for four '
             'seconds, then one soft deep settle as it comes to rest. Calm. No crash, no rubble, no screeching.'),
    # The slab's own take fades out without coming to rest, so the cutter puts this at its end.
    'settle': (1.5, 'One very heavy stone slab gently coming to rest on stone. A single soft deep low thud, '
               'rounded and muffled, with a short warm rumble fading away. Calm. No crash, no debris, no ringing.'),
    'whole': (2.4, 'A short warm chime for a puzzle finished: three soft bronze temple bells struck gently one '
              'after another, rising, mellow and round, with a smooth golden shimmer fading away. '
              'Quiet positive game reward, nothing sharp or piercing.'),
}
# What the rooms themselves sound like: seconds, whether it repeats, and the prompt. Each has several versions to choose
# from, and each version can be recorded again under a number: gong-a-1, gong-a-2. audio/temple.py says which are used.
QUIET = ' No speech, no words, no drums, no rhythm, no melody.'
ROOMS = {
    # Stepping in from the desert. A struck bronze, a low swell and a high air, to lay over one another.
    'gong-a': (14, False, 'One huge ancient bronze temple gong struck once, softly, with a padded mallet, in a vast stone hall. '
               'Deep, dark and warm, blooming slowly after the strike, with a very long smooth resonant tail that rings '
               'and fades to silence.'),
    'gong-b': (14, False, 'A single deep strike on an enormous bronze bell bowl, low D note, felt mallet, no sharp attack. '
               'Majestic hum with slow beating overtones, in a cathedral of stone, fading away over twelve seconds.'),
    'gong-c': (14, False, 'Cinematic low gong bloom: soft mallet on a giant tam-tam, a deep sub swell opening into a wide warm '
               'bronze shimmer, then a long natural decay in a huge reverberant temple.'),
    'rise-a': (12, False, 'Cinematic low swell in D: bowed double basses and distant low horns on one held open fifth, rising '
               'smoothly within two seconds, then slowly dying away for ten seconds in an enormous stone hall. '
               'Noble, warm, awe-inspiring.'),
    'rise-b': (12, False, 'Deep sustained ancient long horns and sub bass breathing in together on one low D, swelling quickly '
               'and gently, then fading very slowly into huge cathedral reverb. Solemn and grand, soft edges.'),
    'air-a': (12, False, 'Ethereal wordless choir pad, airy female and male voices on a soft open chord in D, blooming in two '
              'seconds then fading slowly into an immense cathedral reverb. Breathy, distant, sacred, luminous.'),
    'air-b': (12, False, 'A high shimmering halo of glass harmonica, bowed cymbal and distant wordless choir on an open fifth, '
              'swelling gently then dissolving into a very long bright reverb. Wonder, sunlight falling into a dark temple.'),
    'whole-a': (14, False, 'Cinematic reveal of a vast ancient temple interior: one soft deep bronze gong strike, low warm brass '
                'and basses swelling beneath it, an airy wordless choir opening above, a high golden shimmer, then a very '
                'long reverberant decay to silence. Epic, awe, sacred, never harsh.'),
    'whole-b': (14, False, 'Epic discovery moment in an open-world adventure: a giant temple bell blooms, low horns hold an open '
                'fifth in D, a distant wordless choir breathes in over it, all in an enormous stone hall, then everything '
                'fades slowly for ten seconds. Grand but gentle.'),
    # The hall while you are in it.
    'hush-a': (30, True, 'Inside an immense empty stone temple: a deep quiet room tone, faint slow air moving through high '
               'openings, and a very low steady drone, almost felt more than heard. Dark, calm, constant.'),
    'hush-b': (30, True, 'Very low soft sustained drone on D in a cavernous ancient hall, sub bass hum with a gentle slow '
               'breathing movement, distant hollow reverberant air. Smooth, dark and constant, no events.'),
    'hush-c': (30, True, 'Ambience of a huge cool stone chamber out of the desert sun: hollow hushed air, long dark '
               'reverberation, a barely audible deep hum. Still, vast, constant level, no events.'),
    'drone-a': (30, True, 'One single unmoving very low D held forever by bowed basses and a huge bronze bowl, soft, dark and warm, '
                'with a slow gentle beating. The pitch never changes. Constant level, seamless.'),
    'drone-b': (30, True, 'Deep steady organ-like pedal note on low D with a faint open fifth above it, breathing very slowly in a vast '
                'stone hall. Extremely soft, still, warm. No change of note, no events.'),
    'pad-a': (30, True, 'Very sparse slow ambient pad in D: soft bowed metal and distant airy strings swelling in and out one '
              'at a time with long silences between, drenched in cathedral reverb. Moody, cinematic, extremely soft, '
              'never building.'),
    'pad-b': (30, True, 'A quiet sacred atmosphere: a faint wordless choir and glass tones holding one open fifth in D, drifting '
              'slowly in and out like breath, far away in an enormous stone hall. Static harmony, very soft and sparse.'),
    'pad-c': (30, True, 'Dark ambient underscore for exploring an ancient temple: warm low strings and a distant hum on a single '
              'suspended chord in D minor, slow gentle waves, spacious and restrained, never swelling loud.'),
    'fire-a': (15, True, 'A small bronze brazier fire burning quietly: soft low flame flutter with gentle sparse crackles, warm and '
               'close, no loud pops, steady.'),
    'fire-b': (15, True, 'Gentle steady crackle of a small oil and wood fire in a metal bowl indoors, soft warm rumble of flame, '
               'tiny delicate ticks, calm, no loud snaps.'),
    # What is left of that once the moment of coming in is over: air, fires, and now and then something far off. No steady notes.
    'hush-d': (30, True, 'Recorded room tone of a huge empty stone hall at night: only the faintest soft air, broad and '
               'even like a held breath. Nearly silent. No hum, no drone, no tone, no pitch, no rumble, no events.'),
    'fire-c': (30, True, 'Close recording of one small wood fire in a bronze bowl: soft irregular crackles, little ticks and '
               'sighs of flame with quiet gaps between them, never the same twice, warm, gentle. No roar, no loud pops, no hum.'),
    'sand': (6, False, 'A thin trickle of dry sand running down an old stone wall for three seconds in a quiet stone hall, then '
             'a few last grains, then silence. Very soft, delicate, close detail. No footsteps, no hum.'),
    'breath': (9, False, 'One slow soft breath of desert wind drifting in through a distant stone doorway, rising gently and '
               'dying away again to silence. Airy, wide, no whistle, no howl, no pitch.'),
    'stone': (4, False, 'Far away in a huge old stone hall one heavy block settles by a hair: a single soft muffled low knock '
              'with a faint grit of stone, then a long quiet echo. Very gentle, no crash, no rubble.'),
    'gleam': (7, False, 'One single tiny touch of a fingertip on a thin crystal glass, far off in a small stone chamber: a soft clear '
              'high glint that fades to nothing over four seconds. Only one, delicate, no chord, no shimmer pad.'),
    # The room behind the door.
    'jewel-a': (6, False, 'A magical treasure reveal: bright delicate cascade of crystal chimes and tiny golden bells opening '
                'upward, soft attack, sparkling shimmer, long glittering reverb tail. Precious, warm, rewarding.'),
    'jewel-b': (6, False, 'Sunlight striking a jewel: a soft glass harmonica swell with a shimmer of small high bells, luminous '
                'and gentle, in D major, fading in a stone chamber.'),
    'jewel-c': (6, False, 'Gentle rising harp and celesta glimmer with bowed crystal glass, ancient golden treasure discovered, '
                'round and sweet, not piercing, with long airy reverb.'),
    'glass-a': (24, True, 'A soft high glassy drone: bowed wine glasses and singing crystal on a quiet open fifth in D, slowly '
                'shimmering, smooth, airy, constant and very gentle.'),
    'glass-b': (24, True, 'Delicate ethereal shimmer bed: faint crystal resonance and airy high overtones drifting slowly, '
                'luminous, peaceful, constant level, no bells struck.'),
    # The wall of pairs. Each bowl is tuned to several notes afterwards, so what matters is one clear pitch and a long tail.
    'bowl-low': (9, False, 'A single soft felt mallet strike on one very large deep crystal singing bowl. One pure low clear note, '
                 'warm and round, no metallic clang, soft attack, then a long smooth even ring fading for eight seconds. Dry, close.'),
    'bowl-mid': (8, False, 'A single gentle strike on a thick glass bowl with a soft padded mallet. One pure clear middle note, warm, '
                 'mellow and round, no clang, no click, then a long smooth ring fading slowly to silence. Dry, close.'),
    'bowl-high': (6, False, 'A single delicate soft strike on a small fine crystal bowl. One pure sweet high note, gentle and '
                  'rounded, not piercing, no click, ringing on smoothly and fading slowly. Dry, close.'),
    'bowl-bronze': (9, False, 'One warm bronze temple bowl touched once with a soft wool mallet. A single deep mellow note with a golden '
                    'hum and a very long smooth tail. No clang, no harsh overtones. Dry, close.'),
    'glimmer-a': (4, False, 'A soft magical shimmer of light travelling: tiny glass sparkles and airy crystal tones rising smoothly '
                  'and growing for three seconds, then stopping gently. Delicate, warm, no bells, no impact, no whoosh.'),
    'glimmer-b': (4, False, 'Gentle rising ribbon of sound: bowed crystal glass swelling upward with fine sparkling dust of light, '
                  'smooth, silky, growing steadily, no impact at the end.'),
    'gather-a': (5, False, 'Light gathering before a wonder: a slow swelling shimmer of glass, airy voices and bowed cymbal in D major, '
                 'drawing in and rising steadily for four seconds, full of anticipation, warm and gentle, no impact, no boom.'),
    'gather-b': (5, False, 'Soft reversed crystal bowls and breathy choir swelling smoothly upward together on a D major chord, '
                 'growing for four seconds to a warm glow. No hit, no riser noise, no whoosh.'),
    'bloom-a': (14, False, 'A vast warm bloom of light and joy: full wordless choir and low horns opening together on a D major chord, soft '
                'edges, deep organ-like D underneath, golden shimmering glass above, then a long slow glowing fade for ten '
                'seconds in an immense stone temple. Awe and tenderness. No boom, no crash.'),
    'bloom-b': (14, False, 'The emotional peak of a quiet epic: strings, wordless choir and distant horns swell gently into one '
                'radiant open D major chord, like sunrise in a cathedral, held and slowly dissolving into long reverb. '
                'Breathtaking, warm, gentle attack, no percussion.'),
}
# Lily, a velvety, warm British actress. Each line can be recorded again under a number, as the sounds are. The words match what the temple's file has her say in writing.
# The rules were said without the groove at first: takes 1 to 3 of taken, helping and stuck have those older words.
LINES = {
    'offer': '[warmly] Join each pair of sun-stones with a path of its own color. [gently] Will you wake our sun wall?',
    'taken': '[calmly] One tile wide, and never crossing. [softly] Let each groove run unbroken, from stone to stone.',
    # Without the number of studs that the written one ends with.
    'helping': '[calmly] One tile wide, never crossing, each groove unbroken, stone to stone.',
    'stuck': '[thoughtfully] No stud is dark, yet the wall sleeps. [gently] Look for a strayed color, or a broken groove.',
    # Across the hall, once the wall is whole.
    'call': '[calling out warmly across a great hall] The sun has risen! [warmly, inviting] Come back to me, traveler.',
    'ready': '[with quiet joy] It shines again, and the vault is open. '
             '[solemnly] Take what sleeps there, and wear the sun.',
    'greet': '[warmly] The sun keeps its secrets, traveler.',
}
# The take of each line that is used, where it is a numbered one.
SAID = {'offer': 'offer-1', 'taken': 'taken-5', 'helping': 'helping-5', 'stuck': 'stuck-4', 'call': 'call-2'}


def record(name, key):
    out = TAKES / (name + '.mp3')
    if out.exists():
        return True, f'have {name}'
    kind = name.rpartition('-')[0]
    if kind in ROOMS:
        seconds, loop, prompt = ROOMS[kind]
        endpoint = 'sound-generation'
        body = dict(text=prompt + QUIET, model_id='eleven_text_to_sound_v3', duration_seconds=seconds,
                    prompt_influence=0.5, loop=loop)
    elif (line := name.partition('-')[0]) in LINES:
        endpoint = 'text-to-speech/pFZP5JQG7iQjIQuC4Bku'
        body = dict(text=LINES[line] + ' [pause]', model_id='eleven_v3', voice_settings={'stability': 0.5})
    else:
        seconds, prompt = SOUNDS[name]
        endpoint = 'sound-generation'
        body = dict(text=prompt + ' No music or voice.', model_id='eleven_text_to_sound_v3',
                    duration_seconds=seconds, prompt_influence=0.48, loop=False)
    return request_take(out, key, endpoint, body)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('takes', nargs='*')
    parser.add_argument('--all', action='store_true')
    args = parser.parse_args()
    names = [*SOUNDS, *LINES, *(f'{kind}-{n}' for kind in [*ROOMS, *LINES] for n in range(1, 10))]
    if args.all == bool(args.takes) or set(args.takes) - set(names):
        parser.error('Choose --all or takes from ' + ', '.join(names))
    TAKES.mkdir(parents=True, exist_ok=True)
    key = Path(os.environ['ELEVENLABS_TOKEN_FILE']).expanduser().read_text().strip()
    if not key:
        sys.exit('Missing ElevenLabs access')
    with ThreadPoolExecutor(2) as pool:
        jobs = [pool.submit(record, name, key) for name in ([*SOUNDS, *(SAID.get(l, l) for l in LINES)] if args.all else dict.fromkeys(args.takes))]
        ok = True
        for job in jobs:
            recorded, message = job.result()
            print(message, flush=True)
            ok &= recorded
        sys.exit(not ok)
