"""Record the Cinder Forge: its hall and dock, the casting floor, the sluice gate, the steamship and Forgemaster Odell.
Uses ElevenLabs credits for missing takes. Set ELEVENLABS_TOKEN_FILE to a key file outside the repo. Name takes, or pass
--all for those that audio/forge.py uses. Each kind has several versions, and each can be recorded again under a number:
bell-a-1, bell-a-2.
"""
import argparse
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from record_emotes import request_take

TAKES = Path(__file__).resolve().parent / 'takes' / 'forge'
# Chuck Miller from ElevenLabs' library of voices: a warm, weathered American with deep gravel. As recorded: he needs no lowering.
VOICE = 'HIGUfNOdjuWQwwapnTRW'
USED = ['air-b-1', 'anvil-echo-1', 'anvil-far-4', 'bar-a-2', 'bar-b-2', 'bell-a-2', 'bell-b-1', 'bow-a-2', 'brass-c-2', 'brass-d-2',
        'breath-a-1', 'breath-b-1', 'cave-a-1', 'chain-1', 'chain-2', 'chord-b-2', 'chuff-1', 'chuff-2', 'chuff-3',
        'chuff-4', 'chuff-5', 'chuff-6', 'cooling-1', 'cooling-2', 'drip-1', 'drip-2', 'exhale-a-1', 'exhale-a-2',
        'exhale-b-2', 'gate-a-2', 'gate-rest-1', 'gate-water-1', 'gate-water-2', 'hearth-a-1', 'horn-a-2', 'hull-b-2',
        'lap-a-1', 'lava-c-1', 'lava-c-2', 'links-1', 'links-2', 'mooring-1', 'mooring-2', 'pour-a-2', 'pour-b-1', 'puff-3',
        'puff-5', 'puff-long-1', 'puff-long-2', 'puff-short-1', 'puff-short-2', 'puff-short-3', 'puff-short-4', 'puff-wet-1',
        'puff-wet-2', 'puff-wet-3', 'puff-wet-4', 'quench-1', 'reveal-c-2', 'reveal-d-2', 'run-b-1', 'sparks-c-2', 'surge-1',
        'valve-1', 'valve-2']
QUIET = ' No speech, no words, no drums, no rhythm, no melody.'
AIRY = ' Noise only, no hum, no drone, no tone, no pitch, no music, no events. Constant level.'
ALONE = ' Only this one sound, then silence. No music, no voices.'
# Seconds, whether it repeats, and the prompt.
SOUNDS = {
    # ---- Coming into the hall: struck iron, the breath of the furnace, low brass and sparks, to lay over one another.
    'bell-a': (14, False, 'One colossal forged iron bell struck once, softly, by a padded wooden beam inside a vast iron foundry hall. Dark, '
               'deep and warm, blooming slowly after the strike, with a very long smooth resonant tail that fades to silence.' + QUIET),
    'bell-b': (14, False, 'A single soft low strike on a giant hanging iron plate, felt mallet, no sharp attack. An enormous mellow anvil-gong, low A '
               'note, blooming wide with slow beating overtones, fading over twelve seconds in a huge hall.' + QUIET),
    'breath-a': (9, False, 'The breath of an enormous blast furnace: one deep soft rush of hot air that opens slowly, swells wide and warm for '
                 'three seconds, then sinks away to nothing. Airy, no roar, no whistle, no explosion.' + QUIET),
    'breath-b': (9, False, 'A giant leather bellows breathing out once, very slowly, into a bed of glowing coals: a wide warm low whoosh of fire that '
                 'rises gently and dies away.' + QUIET),
    'brass-a': (13, False, 'Cinematic low brass swell in A: tubas, bass trombones and bowed double basses on one held open fifth, rising smoothly from '
                'silence within two seconds, broad and noble, then slowly dying away for ten seconds in a vast iron hall. Warm, soft edges.' + QUIET),
    'brass-b': (13, False, 'Epic arrival chord: distant french horns and deep contrabass trombones holding an open fifth on low A and E, '
                'swelling gently and majestically, then a very long slow fade into huge reverb. Awe, warmth, no harshness.' + QUIET),
    'brass-c': (13, False, 'Two notes only, a bare open fifth on very low A: contrabass tubas, cimbasso and bowed basses swell up together from silence within two '
                'seconds like a mountain waking, dark, wide and warm, then sink slowly away for ten seconds in a gigantic iron hall. No third, no '
                'chord change, soft edges.' + QUIET),
    'brass-d': (13, False, 'Eight noble trombones and horns with a golden burnished edge hold one wide open fifth, A and E, opening from a whisper to a broad '
                'glowing swell in two seconds, then thinning out for ten seconds in an immense hall of iron. Rich overtones, majestic, no '
                'percussion, never blaring.' + QUIET),
    'sparks-a': (9, False, 'A high soft shimmer of metal sparks: tiny glowing flecks of steel drifting down like golden dust, delicate airy bright '
                 'metallic glitter swelling gently then thinning out into long reverb. Not piercing.' + QUIET),
    'sparks-b': (9, False, 'Bowed cymbal and fine steel chimes shimmering quietly, a warm golden metallic halo that opens slowly and dissolves into a '
                 'long reverb.' + QUIET),
    'sparks-c': (9, False, 'A soft cloud of tiny steel chimes and glowing embers, warm golden glitter falling slowly and thinning out into a long dark '
                 'reverb. Delicate, mellow, airy, never piercing, no buzz.' + QUIET),
    'enter-a': (14, False, 'Cinematic reveal of a gigantic volcanic forge: one soft colossal iron bell strike, a breath of furnace air opening under '
                'it, low brass and basses swelling on an open fifth, a high shimmer of sparks, then a very long reverberant decay to silence. '
                'Epic, warm, awe, never harsh.' + QUIET),
    # ---- The hall while you are in it: air, water, and what burns and pours.
    'air-a': (30, True, 'Room tone of an immense stone and iron foundry hall: only broad soft warm air moving slowly, like far-off breath through a '
              'wide chimney.' + AIRY),
    'air-b': (30, True, 'The faint even rush of hot air rising through a huge empty hall, broad, soft and dark like distant wind behind thick walls.' + AIRY),
    'air-c': (30, True, 'Broad soft rush of warm air through a huge open building, like a slow far-off wind in a tall chimney heard from below, gentle, dark, '
              'breathing very slightly.' + AIRY),
    'lap-a': (30, True, 'Calm sea water in a narrow stone channel indoors, small slow waves lapping irregularly against a stone quay, soft gentle slaps '
              'and trickles with quiet between them. Close, natural. No hum, no tone, no music, no birds, no wind.'),
    'lap-b': (30, True, 'Gentle harbour water moving under a covered stone dock, irregular soft slosh and lap against the wall, never the same twice, calm. '
              'No hum, no tone, no music, no gulls, no motor.'),
    'lava-a': (30, True, 'A thick stream of molten lava falling into a basin: heavy, slow, viscous pouring with soft low blubs, glowing crackle and a '
               'gentle sizzle. Warm, dense, natural. No hum, no tone, no roar, no explosion, no music.'),
    'lava-b': (30, True, 'Close recording of slow liquid rock oozing and pouring over a stone lip, wet heavy plops, crusts cracking softly, quiet hiss of '
               'heat. Irregular. No hum, no drone, no music.'),
    'lava-c': (30, True, 'Thick mud-like molten rock pouring steadily from a ledge into a deep pool, dense soft splatter and heavy bubbling, broad warm '
               'natural noise like a slow heavy waterfall of porridge. No hum, no tone, no drone, no rumble, no music.'),
    'hearth-a': (30, True, 'A big coal furnace burning behind a brick mouth: broad soft flutter of flame, coals shifting and ticking, warm and close, '
                 'irregular, calm. No hum, no drone, no tone, no loud pops, no music.'),
    'hearth-b': (30, True, 'Glowing coals in an iron bowl, soft irregular crackles, little ticks and sighs of flame with quiet gaps. Gentle, warm, close. '
                 'No roar, no hum, no loud pops.'),
    # ---- Now and then, far off.
    'hammer': (6, False, 'Far away at the other end of a huge iron hall, one single soft stroke of a hammer on an anvil: mellow, rounded, distant, with a long '
               'gentle echo dying away.' + ALONE),
    'chain': (6, False, 'A heavy iron chain hanging high in a great hall shifts once by itself: a few slow soft low links settling, distant, gentle, with '
              'long echo.' + ALONE),
    'chain-low': (6, False, 'Three or four huge rusty chain links rolling slowly over each other, dull heavy muffled low clunks, far off in a vast hall, unhurried. '
                  'No bright jingle, no rattle.' + ALONE),
    # These two are far away by nature: turned down in pitch a near one is only a thud.
    'anvil-far': (7, False, 'Heard from the far end of an enormous stone and iron hall, sixty metres away: a blacksmith strikes an anvil once. The clear ringing note '
                  'arrives soft and rounded, already blended with the echo of the hall, and rings on for four seconds. Distant microphone, no close '
                  'impact, one stroke only.' + ALONE),
    'anvil-echo': (7, False, 'One lone hammer stroke on an anvil somewhere deep inside a gigantic foundry, very distant, mostly echo: a gentle silvery iron ring '
                   'that blooms in the reverb and fades slowly. No loud attack, one stroke only.' + ALONE),
    'links': (7, False, 'Far off and high up in a huge iron hall a heavy chain shifts: several iron links slide and clink softly against one another, unevenly, then '
              'hang still. Real iron, distant microphone, long hall echo, quiet.' + ALONE),
    'links-slack': (7, False, 'The slack of a big crane chain settling in a distant part of a great foundry: a slow loose clinking of thick iron links, five or six soft '
                    'uneven touches, wide echo. Not a rattle, not a thud, natural and far away.' + ALONE),
    'valve': (7, False, 'One long soft sigh of steam let go from an old brass valve far across a large hall: a gentle airy hiss that opens slowly and fades '
              'away. Not sharp, no whistle.' + ALONE),
    'cooling': (7, False, 'A thick slab of hot iron ticking softly as it cools: a few tiny uneven dull metal ticks slowing down over five seconds in a quiet '
                'hall. Delicate, soft.' + ALONE),
    # ---- The casting floor. The bar is tuned to several notes afterwards, so what matters is one clear pitch and a long tail.
    'pour-a': (4, False, 'Molten bronze poured smoothly from a crucible into a sand mould: a thick soft liquid stream, warm low gurgle that fills up and '
               'comes to rest, with a faint gentle sizzle. Close, dry. No clang, no splash, no music.'),
    'pour-b': (4, False, 'Heavy liquid metal flowing from a ladle and spreading into a shallow mould, silky, dense and glowing, soft low glug, then a '
               'quiet settling hiss. Close, dry. No clang, no music.'),
    'bar-a': (9, False, 'A single soft felt mallet strike on one thick cast iron bar. One pure warm low clear note, mellow and round, no clang, no click, '
              'then a long smooth even ring fading for eight seconds. Dry, close.'),
    'bar-b': (9, False, 'One large steel tongue drum note played once with a soft rubber mallet: deep, warm, clear single pitch, gentle attack, long '
              'smooth sustain fading slowly to silence. Dry, close.'),
    'bar-c': (9, False, 'One gentle touch of a wool mallet on a heavy hanging iron bell plate. A single deep mellow note with a dark warm glow and a very '
              'long tail. No clang, no harsh overtones. Dry, close.'),
    'quench': (4, False, 'Hot metal going dark: a small soft hiss of cooling iron sinking away, a gentle falling sigh of steam. Quiet, close, dull. No clang, '
               'no loud burst, no whistle.' + ALONE),
    # The whole floor.
    'run-a': (6, False, 'Streams of molten metal running together along stone channels: thick bright liquid rushing gently, growing steadily for four '
              'seconds, warm glowing flow with a low rumble under it. No impact, no clang, no music.'),
    'run-b': (6, False, 'A river of liquid iron begins to flow: dense, smooth, silky pouring that swells and gathers for four seconds, soft crackle of '
              'heat, full of anticipation. No impact, no explosion, no music.'),
    'exhale-a': (9, False, 'One enormous soft exhale of steam in a vast hall: a wide warm low rush that opens gently, fills the whole space and drifts '
                 'slowly away for seven seconds. Relief and calm. No whistle, no sharp hiss, no burst.' + ALONE),
    'exhale-b': (9, False, 'A giant steam engine lets out one long deep relaxed breath, broad and soft like a whale, clouds of steam rolling away into '
                 'a large echoing hall. No whistle, no sharp hiss.' + ALONE),
    'chord-a': (14, False, 'A vast deep warm chord of great iron bells and bell plates struck together with soft mallets in A major, tubas and low horns '
                'glowing underneath, golden metal shimmer above, then a long slow fade for ten seconds in an immense hall. Triumph and '
                'tenderness. No crash, no boom.' + QUIET),
    'chord-b': (14, False, 'The triumphant heart of an epic: low brass, basses and horns open together into one radiant broad A major chord, noble and '
                'warm like molten gold, held, then slowly dissolving into long reverb. Gentle attack, no percussion.' + QUIET),
    # ---- The sluice gate. Seven seconds down, and then at rest.
    'gate-a': (10, False, 'A colossal iron sluice gate sinking slowly straight down on heavy oiled chains into deep water: low smooth rumble of iron '
               'sliding in stone guides, slow big chain links rolling over a wheel, even and unhurried for eight seconds. No screech, no crash.' + ALONE),
    'gate-b': (10, False, 'Heavy dock machinery lowering an enormous steel door: deep smooth steady grinding rumble with slow soft low chain clunks, '
               'even, massive, calm, for eight seconds. No squeal, no bang.' + ALONE),
    'gate-water': (10, False, 'A huge flat iron wall sinking slowly into a deep channel of sea water: heavy smooth swirl, broad gurgling water rising '
                   'and closing over it, soft waves rolling away. Eight seconds. No splash, no crash.' + ALONE),
    'gate-rest': (4, False, 'An enormous iron gate coming gently to rest on the stone bed under water: one very deep soft muffled thud with a warm low rumble '
                  'fading. No clang, no crash.' + ALONE),
    # ---- The dock.
    'cave-a': (30, True, 'Inside a big hollow sea cave: broad soft dark air, the far breath of the sea coming and going slowly through rock.' + AIRY),
    'cave-b': (30, True, 'Room tone of a wide still rock cavern by the sea, hollow, dark, very soft moving air like a held breath.' + AIRY),
    'hull-a': (30, True, 'Calm water in a rocky sea cave lapping against the side of a large moored iron ship and against rock: soft hollow slow slaps, gurgles '
               'and trickles, irregular, echoing a little. No hum, no tone, no engine, no music.'),
    'hull-b': (30, True, 'Small slow waves under the bow of a heavy ship at rest in a cave, deep hollow glugs and gentle wash on stone, uneven, quiet. '
               'No hum, no engine, no birds, no music.'),
    'drip': (6, False, 'One or two single drops of water falling from a high cave roof into still water, clear, small and round, with a long soft echo.' + ALONE),
    'mooring': (7, False, 'A thick wet mooring rope slowly taking the weight of a great ship: one long soft low wooden and hemp creak that rises and eases, in '
                'an echoing cave. Gentle, not squeaky.' + ALONE),
    'reveal-a': (14, False, 'Cinematic reveal of a legendary iron warship asleep in a hidden sea cave: deep basses and low horns swell slowly from silence on a '
                 'wide open chord in A, a soft dark iron bell, sea air opening, then a golden warm glow and long fade. Wonder, majesty, '
                 'never loud or harsh.' + QUIET),
    'reveal-b': (14, False, 'A noble sleeping giant discovered: solo distant french horns over warm low strings opening on one broad radiant chord in A major, slow, '
                 'tender, immense, with a long cathedral-like sea cave reverb. No percussion.' + QUIET),
    'reveal-c': (14, False, 'Twelve low brass and string players breathe as one body: one broad radiant D major chord rises from silence so slowly that no instrument '
                 'stands out, reaches its full warm width after four seconds like a great curtain going up, then sinks away for eight seconds in an '
                 'immense stone cavern. Blended, seamless, no solo, no melody, no percussion.' + QUIET),
    'reveal-d': (14, False, 'A wide choir of soft trombones, tubas, horns and basses, perfectly blended, swelling together on a single sustained low D major chord. '
                 'Slow bloom over four seconds, golden and deep, no leading voice, no moving notes, then a very long gentle fade in cathedral reverb.' + QUIET),
    'surge': (9, False, 'One long slow sea swell rolling into a great cave: deep soft wash of water rising, spreading over rock and drawing back with a '
              'gentle hollow sigh.' + ALONE),
    # ---- The ship.
    'horn-a': (11, False, 'A great old steamship horn sounded once in a huge sea cave: very deep, warm and round, beginning softly and swelling, held three '
               'seconds, then let go, its echo rolling round the rock and dying away.' + ALONE),
    'horn-b': (11, False, 'One long low mellow ocean liner steam whistle, bass, soft at its start, noble, not harsh, blown for three seconds in a vast '
               'cavern with a long rolling echo.' + ALONE),
    'chuff': (3, False, 'One single slow soft chuff of a big old marine steam engine: a deep round puff of exhaust steam, whoomph, with a short airy tail. '
              'Close, dry.' + ALONE),
    'puff': (3, False, 'One slow heavy breath of exhaust steam from the funnel of a great old ship: a wide soft airy hooosh with a round low start, dying away '
             'gently. Dry, close, only one.' + ALONE),
    'puff-long': (4, False, 'One long tired breath of steam from the tall funnel of a big old ship: broad, low and soft, opening slowly and trailing off for two seconds. '
                  'Outdoors, dry, only one.' + ALONE),
    'puff-short': (3, False, 'One short round soft puff of steam from the exhaust of an old marine engine, woolly and low, gone in half a second. Dry, close, only one, '
                   'no hiss at the end.' + ALONE),
    'puff-wet': (3, False, 'One heavy damp chuff of a ship steam engine, with a little loose steam and water in it, uneven, low and soft. Dry, close, only one.' + ALONE),
    'engine-a': (20, True, 'A big slow triple expansion marine steam engine heard from the deck of a ship: soft deep steady puffs of steam breathing in and out, '
                 'gentle clank of rods far below. No hum, no whine, no electric motor, no music.'),
    'engine-b': (20, True, 'Slow heavy steam engine at an easy pace, broad soft airy chuffs of steam with quiet between them, warm, muffled, no whistle, no '
                 'hum, no motor drone, no music.'),
    'bow-a': (20, True, 'The bow of a heavy iron ship pushing steadily through the sea: broad deep rushing wash, foam rolling away along the hull. Natural, '
              'continuous. No engine, no hum, no gulls, no music, no wind whistle.'),
    'bow-b': (20, True, 'Heard at the rail of a large slow ship under way: thick white water folding off the bow, low rolling surge and long hissing foam. '
              'No engine, no hum, no music.'),
}
# Forgemaster Odell: a master founder past fifty who has shouted over furnaces all his life and no longer needs to. The words match
# what the island's file says in writing: tests/forge-sound.test.ts compares them. Takes are called odell-offer-1 and so on.
LINES = {
    'offer': '[low, warm, unhurried] Each crucible pours as many plates as its number, in one rectangle. [inviting] Will you pour them?',
    'taken': '[calm and sure] One crucible to a mold, and every mold a rectangle. [quietly] Leave no stud bare.',
    # Without the number of studs that the written one ends with.
    'helping': '[calm, patient] One crucible to a mold, every mold a rectangle, no stud left bare.',
    'stuck': '[low, thoughtful] No stud is bare, yet the metal will not run. [gently] Count each mold against its crucible.',
    # Across the hall, once the floor is whole. She is the metal.
    'call': '[deep and sure, with quiet pride] She runs! The gate goes down. [warmly] Come here to me, sailor.',
    'ready': '[low, with quiet pride] The gate is down. [warmly, slowly] Go and see what the mountain has been keeping.',
    'greet': '[low, warm, unhurried] Mind the sparks, sailor.',
}
# The take of each line that is used.
SAID = {'offer': 'odell-offer-2', 'taken': 'odell-taken-2', 'helping': 'odell-helping-3', 'stuck': 'odell-stuck-4', 'call': 'odell-call-4',
        'ready': 'odell-ready-1', 'greet': 'odell-greet-2'}


def record(name, key):
    out = TAKES / (name + '.mp3')
    if out.exists():
        return True, f'have {name}'
    kind = name.rpartition('-')[0]
    if kind in SOUNDS:
        seconds, loop, prompt = SOUNDS[kind]
        endpoint = 'sound-generation'
        body = dict(text=prompt, model_id='eleven_text_to_sound_v3', duration_seconds=seconds, prompt_influence=0.5, loop=loop)
    else:
        endpoint = 'text-to-speech/' + VOICE
        body = dict(text=LINES[kind.removeprefix('odell-')] + ' [pause]', model_id='eleven_v3', voice_settings={'stability': 0.5})
    return request_take(out, key, endpoint, body)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('takes', nargs='*')
    parser.add_argument('--all', action='store_true')
    args = parser.parse_args()
    names = [f'{kind}-{n}' for kind in [*SOUNDS, *(f'odell-{line}' for line in LINES)] for n in range(1, 7)]
    if args.all == bool(args.takes) or set(args.takes) - set(names):
        parser.error('Choose --all or takes from ' + ', '.join(names))
    TAKES.mkdir(parents=True, exist_ok=True)
    key = Path(os.environ['ELEVENLABS_TOKEN_FILE']).expanduser().read_text().strip()
    if not key:
        sys.exit('Missing ElevenLabs access')
    with ThreadPoolExecutor(3) as pool:
        jobs = [pool.submit(record, name, key) for name in ([*USED, *SAID.values()] if args.all else dict.fromkeys(args.takes))]
        ok = True
        for job in jobs:
            recorded, message = job.result()
            print(message, flush=True)
            ok &= recorded
        sys.exit(not ok)
