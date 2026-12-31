"""Record the Skyworks on Kestrel Rock: its windy hall, the great shutter, the dome behind it and what goes on in them.
Uses ElevenLabs credits for missing takes. Set ELEVENLABS_TOKEN_FILE to a key file outside the repo. Name takes, or pass
--all for those that audio/skyworks.py uses, the voice of Rigger Wren among them. Each kind has several versions, and each can be recorded again under a number:
gust-a-1, gust-a-2.
"""
import argparse
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from record_emotes import request_take

TAKES = Path(__file__).resolve().parent / 'takes' / 'skyworks'
# Jessica, one of ElevenLabs' own voices: young, playful, bright and warm. As recorded.
VOICE = 'cgSgspJ2msm6clMCkdW9'
USED = ['archwind-a-1', 'archwind-a-2', 'bind-a-1', 'canvas-b-1', 'chain-a-1', 'chain-a-3', 'chime-a-1', 'chime-b-1',
        'clang-a-1', 'cool-a-1', 'cool-b-1', 'gulls-a-1', 'gulls-b-1', 'gust-a-1', 'gust-b-1', 'hoistup-a-1', 'latch-b-1',
        'low-a-1', 'lull-a-1', 'reveal-a-1', 'reveal-b-1', 'reveal-c-1', 'rigging-b-2', 'sails-b-1', 'slats-a-1',
        'slats-b-1', 'soar-a-1', 'soar-c-1', 'stops-b-1', 'strain-b-1', 'surf-a-1', 'tap-a-1', 'tap-b-1', 'thud-a-1',
        'thud-b-1', 'timber-a-1', 'timber-b-1', 'winch-a-1']
QUIET = ' No speech, no words, no drums, no rhythm, no melody.'
AIRY = ' Noise only, no hum, no drone, no tone, no pitch, no music, no events. Constant level.'
ALONE = ' Only this one sound, then silence. No music, no voices.'
# Seconds, whether it repeats, and the prompt.
SOUNDS = {
    # ---- Coming into the hall: a gust that fills it, sails taking the wind one after another, far iron, and a fifth that lifts off.
    'gust-a': (10, False, 'One great soft gust of sea wind sweeping into an enormous open-ended hangar: it rises slowly over two seconds, rolls '
               'broad and airy down the whole length of the hall and dies away to stillness. Smooth, wide, no whistle, no howl, no storm.' + QUIET),
    'gust-b': (10, False, 'A single huge slow breath of wind filling a vast timber and iron hall from its open mouth to the far end, swelling '
               'gently, then sinking away. A deep airy whoosh with soft edges, no whistle, no rumble.' + QUIET),
    'sails-a': (9, False, 'Three big canvas sails hung high in a great hall catch a gust one after another: heavy cloth bellies out with soft deep '
                'thumps, ropes draw tight with a low creak, then everything slackens. Unhurried, natural, close. No snapping flag, no storm.' + ALONE),
    'sails-b': (9, False, 'A very large heavy canvas sail filling slowly with wind: one deep soft whump of cloth, a long low creak of taut rope, then '
                'a second sail further off doing the same, softer. Calm and big. No flapping, no snapping.' + ALONE),
    'clang-a': (10, False, 'One single far-off iron clang at the far end of a gigantic hangar: a hanging iron hook knocks once against a girder, soft '
                'and rounded, and rings away through the hall for eight seconds. Distant microphone, long echo, one stroke only.' + ALONE),
    'clang-b': (10, False, 'A single distant strike of iron on iron far away in an immense hall of iron ribs, arriving soft and already blended with '
                'the echo, ringing on warm and low for seven seconds. No close impact, one stroke only.' + ALONE),
    'soar-a': (13, False, 'Cinematic swell of wonder: high violins and french horns on one held open fifth, D and A, rising from silence over three '
               'seconds like a great bird lifting off, bright, wide and airy, then thinning away for nine seconds into the reverb of a long hall. '
               'Hopeful, majestic, soft edges, no chord change.' + QUIET),
    'soar-b': (13, False, 'Epic arrival chord for a hall of flying machines: warm french horns and shimmering high strings hold a bare open fifth on '
               'D, opening from a whisper to a broad glowing swell in three seconds, then a very long slow fade. Awe, open sky, lightness. No '
               'percussion, never blaring.' + QUIET),
    'soar-c': (13, False, 'A wide string orchestra and four horns breathe in together on a bare open fifth, D and A, across four octaves: nothing '
               'leads, the sound reaches its full width after three seconds like wings opening, then drifts away for nine seconds in a huge airy '
               'hall. Blended, seamless, no solo, no moving notes, no percussion.' + QUIET),
    'low-a': (13, False, 'Two notes only, a bare open fifth on low D: bowed double basses and cellos swell up softly from silence within three '
              'seconds, wide and warm, then sink slowly away for nine seconds in a huge hall. No third, no chord change, soft edges.' + QUIET),
    'low-b': (13, False, 'Bass trombones, tuba and bowed basses hold a bare fifth on very low D, rising gently from nothing, dark, round and noble, '
              'then fading for ten seconds in an immense hall. No third, no movement, never loud.' + QUIET),
    'glint-a': (9, False, 'A few small brass wind chimes and tiny bells stirred once by a draught high up in a roof: delicate bright golden notes '
                'that scatter and fade into a long reverb. Sparse, airy, mellow, not piercing.' + QUIET),
    'glint-b': (9, False, 'A soft halo of tiny brass chimes high overhead, touched by moving air: a handful of gentle golden glints, further and '
                'further apart, dissolving into a long airy reverb. Delicate, never shrill.' + QUIET),
    # ---- The hall while you are in it.
    'hall-air-a': (30, True, 'Room tone inside an immense open-ended timber hangar by the sea: only broad soft air moving slowly, like wind a long '
                   'way overhead.' + AIRY),
    'hall-air-b': (30, True, 'The empty air of a very long, tall wooden hall with one end open to the sky: a soft wide breath of moving air, '
                   'rising and falling very slightly.' + AIRY),
    # ---- Now and then, far off.
    'gulls-a': (8, False, 'Two or three seagulls calling a long way off over the sea, heard faintly from inside a big hall with a soft echo. '
                'Distant, gentle, a few calls only.' + ALONE),
    'gulls-b': (8, False, 'One seagull crying twice far away outside, small and faint, heard through the open end of a large hall.' + ALONE),
    'surf-a': (12, False, 'One distant wave breaking on rocks far below and washing out again, heard faintly from inside a large hall on a cliff. '
               'Soft, low, far away, slow.' + ALONE),
    'tap-a': (6, False, 'A loose rope end taps three or four times against a wooden post in a draught, unevenly, in a large quiet hall. Soft, '
              'woody, with a little echo.' + ALONE),
    'tap-b': (6, False, 'A small wooden block on a slack rope knocks gently twice against a timber mast, then hangs still. Quiet hall, soft echo.' + ALONE),
    'timber-a': (7, False, 'A great timber roof beam creaks once, slow and low, as the wind leans on a wooden hall. One long woody creak, then '
                 'quiet. Not squeaky.' + ALONE),
    'timber-b': (7, False, 'Old ship timbers settling: one slow deep groan of wood under strain in a big echoing hall, gentle, then silence.' + ALONE),
    'lull-a': (11, False, 'A slow passing swell of wind over the roof of a big wooden hall: it comes up softly, leans on the roof for a few seconds '
               'and drifts off. Broad, airy, gentle, no whistle.' + ALONE),
    # ---- What goes on in one place.
    'engine-a': (22, True, 'A small seven-cylinder radial aircraft engine from the 1920s idling slowly on a test stand, close by: an uneven, '
                 'friendly popping putter, each cylinder a soft dry pop from open exhaust stacks, lumpy and irregular. Slow idle. No drone, no '
                 'hum, no whine, no propeller roar, no music.'),
    'engine-b': (22, True, 'An old rotary aero engine ticking over lazily on a wooden bench with no propeller: soft irregular pops and puffs from '
                 'short open pipes, a little valve clatter, missing a beat now and then. Gentle, close. No drone, no hum, no roar, no music.'),
    'archwind-a': (30, True, 'Sea wind leaning in through a tall archway in slow uneven gusts, soft and broad, air only. No whistle, no howl, no '
                   'hum, no birds, no music.'),
    'archwind-b': (30, True, 'A light sea breeze coming and going at the open mouth of a huge hangar: soft wide gusts with lulls between them. '
                   'No whistle, no rumble, no hum, no waves, no music.'),
    'canvas-a': (30, True, 'Large canvas sails hanging high up that belly, slacken and flap softly in a light draught: slow heavy cloth movement, '
                 'soft rustle and gentle thumps, irregular, with quiet between. Close. No wind noise, no hum, no music.'),
    'canvas-b': (30, True, 'Heavy sailcloth hung from a roof stirring in moving air: slow soft folds, a gentle billow now and then, a lazy flap. '
                 'Natural, irregular, calm. No wind noise, no hum, no snapping, no music.'),
    'rigging-a': (30, True, 'Hemp ropes and a wooden pulley block creaking slowly under a heavy hanging load that sways a little: low woody '
                  'creaks with quiet between them, irregular. No squeak, no hum, no water, no music.'),
    'rigging-b': (30, True, 'Thick rope stretched taut over a timber beam, creaking gently as a hanging weight swings very slowly. Sparse, low, '
                  'natural. No squeak, no hum, no music.'),
    'clockwork-a': (30, True, 'A bench of small brass weather instruments close by: fine clockwork ticking softly, a pen needle scratching faintly '
                    'on paper, a dial that clicks round now and then. Delicate, dry, irregular details. No hum, no bell, no chime, no music.'),
    'clockwork-b': (30, True, 'Several tiny brass mechanisms running quietly on a wooden bench: soft uneven ticking, a faint paper scratch, a small '
                    'ratchet click every few seconds. Close and dry. No hum, no alarm, no bell, no music.'),
    'chain-a': (30, True, 'A slack iron chain hanging in a draught: one link clinks softly every few seconds, uneven, with quiet between. Close, '
                'dry. No rattle, no hum, no music.'),
    'chain-b': (30, True, 'A heavy chain hanging loose from a roof, swaying a little: a soft dull clink of two links now and then, far apart, '
                'irregular. No rattle, no hum, no music.'),
    # ---- The great shutter. Eleven seconds down, and then at rest.
    'latch-a': (3, False, 'A heavy iron latch thrown back on a huge door: one deep solid clack with a short low ring. Close, dry.' + ALONE),
    'latch-b': (3, False, 'A big iron locking bar drawn out of its socket with one heavy clunk. Deep, solid, close.' + ALONE),
    'winch-a': (12, False, 'Two big hand-built iron winches lowering a very heavy load steadily for eleven seconds: thick chain running over '
                'iron wheels, slow gears ticking round, deep and even. No screech, no squeal, no motor, no crash.' + ALONE),
    'winch-b': (12, False, 'A massive chain hoist paying out slowly and evenly: heavy links rolling over a wheel, a pawl ticking, low and '
                'unhurried for eleven seconds. No squeal, no bang, no electric motor.' + ALONE),
    'slats-a': (12, False, 'A gigantic shutter of riveted iron slats sinking slowly into the floor: slat after slat rumbles past its guides with '
                'a low rolling clatter, steady for ten seconds. Heavy, deep and slow, not a garage door, no screech.' + ALONE),
    'slats-b': (12, False, 'A wall of heavy iron plates lowering on guide rails: a deep even rumble with soft knocks as each plate passes, slow '
                'and massive, for ten seconds. No squeal, no crash.' + ALONE),
    'thud-a': (4, False, 'An enormous iron shutter comes to rest on padded timber: one deep soft heavy thud and a low boom that dies away in a '
               'big hall. No clang, no crash.' + ALONE),
    'thud-b': (4, False, 'Something of many tons settling gently into a stone floor: one low padded thump, felt more than heard, with a short '
               'hall echo. No clang.' + ALONE),
    # ---- The dome, and what stands in it.
    'reveal-a': (13, False, 'Cinematic reveal of a beautiful flying machine under a dome: shimmering high strings, soft horns and a halo of tiny '
                 'brass chimes open like a curtain on a wide chord in D, reaching their full glow after four seconds, then a long tender fade in '
                 'a round echoing dome. Wonder, lightness, open sky. No percussion.' + QUIET),
    'reveal-b': (13, False, 'A wide slow chord of strings, horns and soft high woodwinds on D major with no third in the bass, blooming over four '
                 'seconds, golden and weightless, no leading voice, no moving notes, then a very long gentle fade in the reverb of a dome.' + QUIET),
    'reveal-c': (13, False, 'The moment of seeing something wonderful: a warm orchestral swell on a wide open chord in D, strings high and airy, '
                 'horns underneath, opening slowly like dawn, holding, and dissolving for eight seconds. Tender and immense. No percussion, no solo.' + QUIET),
    'dome-air-a': (30, True, 'Room tone of a closed round metal dome: a very faint draught at a slot high in the roof, close and still.' + AIRY),
    'cool-a': (6, False, 'A single small tick of cooling metal in a quiet dome, then another a moment later. Tiny, dry, with a short round echo.' + ALONE),
    'cool-b': (6, False, 'Thin sheet metal settling as it cools: two soft separate ticks a few seconds apart in a quiet round room.' + ALONE),
    'chime-a': (7, False, 'Two or three tiny brass chimes touched by a faint draught high up in a quiet dome: delicate, sparse, fading slowly. '
                'Mellow, not shrill.' + ALONE),
    'chime-b': (7, False, 'One small brass bell-chime rings once, very softly, high in a round dome, and fades for five seconds.' + ALONE),
    # ---- The hoists: what a pull of the lever does when it does not raise the thing, and a small load going up.
    'strain-a': (3, False, 'A heavy crate on chains is strained for a moment and does not lift: chains draw taut with a low creak of rope and '
                 'timber, a soft groan, then everything slackens with one small dull knock. Close, dry, gentle.' + ALONE),
    'strain-b': (3, False, 'Lifting tackle takes up the weight of something too heavy: a slow creak of taut rope and a low wooden groan for a '
                 'second, then it eases back. Soft, close, no clang.' + ALONE),
    'stops-a': (3, False, 'A heavy iron-bound crate hops up a hand\'s breadth and knocks against padded iron stops: one firm dull clunk, a brief '
                'rattle of chain, then it is let down again with a soft thump. Not loud, no crash, no ringing.' + ALONE),
    'stops-b': (3, False, 'Something heavy rises too fast in its guides and is checked by a buffer: a short dull knock of timber on padded '
                'iron, two links of chain clink, and it settles with a low thud. Rounded and soft.' + ALONE),
    'bind-a': (3, False, 'A long heavy beam is lifted at one end only and jams in its guides: a short low scrape of iron on iron, a wooden '
               'creak as it tilts, then it drops back level with a soft knock. Close, dry, no squeal.' + ALONE),
    'bind-b': (3, False, 'A heavy shutter lifts crooked and binds: a brief dull grind of metal in a rail, a strained creak, then it settles '
               'back with one low thump. No screech, no clang.' + ALONE),
    'hoistup-a': (5, False, 'A heavy crate is raised smoothly on a hand hoist for four seconds: a pawl ticks softly, rope creaks low and even, '
                  'then a latch catches with one small solid clack. Calm, close, no motor, no squeal.' + ALONE),
    'hoistup-b': (5, False, 'Rigging tackle raising a load steadily: blocks turning with a low even creak and a soft tick of a ratchet for four '
                  'seconds, ending in a single gentle click as it locks. No motor, no clang.' + ALONE),
}
# Rigger Wren: young, quick and glad of company, with a voice that is used to carrying across a windy hall. The words match what
# the rock's file says in writing: tests/skyworks-sound.test.ts compares them. Takes are called wren-offer-1 and so on. Takes 1 to 3
# of offer, taken, helping and stuck are of the wall of winds that stood where the hoists do now: 4 to 6 are of the hoists.
LINES = {
    'offer': '[bright, brisk, friendly] That shutter weighs near two tons. Hang lift on its rail and pull the lever. [eager] Will you try?',
    'taken': '[cheerful and sure] Enough lift, not too much, and its middle over the weight. [lightly] Then pull the lever.',
    'helping': '[friendly, patient] Enough lift, not too much, and its middle over the weight. Then pull the lever.',
    'stuck': '[kindly, thinking it through] It strains: add lift. It jumps: take some off. It tips: shift lift to the low side.',
    # Across the hall, once the shutter is on its way.
    'call': '[delighted, calling across a big hall] The shutter is open! [laughing warmly] Come over here, quick!',
    'ready': '[proud, a little breathless] There it stands: the Windhover. [warmly] Take it out of the big door, and mind the gulls!',
    'greet': '[bright, friendly, a little raised over the wind] Mind the wind! It comes in here as if it owned the place.',
}
# The take of each line that is used.
SAID = {'offer': 'wren-offer-5', 'taken': 'wren-taken-4', 'helping': 'wren-helping-6', 'stuck': 'wren-stuck-4', 'call': 'wren-call-6',
        'ready': 'wren-ready-2', 'greet': 'wren-greet-3'}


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
        body = dict(text=LINES[kind.removeprefix('wren-')] + ' [pause]', model_id='eleven_v3', voice_settings={'stability': 0.5})
    return request_take(out, key, endpoint, body)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('takes', nargs='*')
    parser.add_argument('--all', action='store_true')
    args = parser.parse_args()
    names = [f'{kind}-{n}' for kind in [*SOUNDS, *(f'wren-{line}' for line in LINES)] for n in range(1, 7)]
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
