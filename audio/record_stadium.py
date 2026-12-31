"""Original stadium field effects. Billable ElevenLabs Sound Effects calls, one per missing take.
Set ELEVENLABS_TOKEN_FILE to your private key file outside the checkout. Pass take names or --all.
"""
import argparse
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from record_emotes import request_take

ROOT = Path(__file__).resolve().parent / "takes" / "football"
FIELD = (" Live stereo sideline microphone at a large outdoor American football stadium. "
         "Distant wordless fans only, no announcer, no understandable words, no music or instruments.")
LOOPS = {
    "warm": (13, "Warm layered stadium murmur before kickoff. A big relaxed football audience chatting. "
             "Small scattered distant reactions. No individual voices or cheers stand out."),
    "early": (14, "Tens of thousands of spectators making a soft steady undulating crowd wash between plays. "
              "Some upper deck applause swells gently, airy spacious ambience."),
    "hush": (11, "The huge crowd holding its breath, a low nervous expectant hum, intimate and hushed. "
             "Occasional quiet rustles from distant seats."),
    "charge": (12, "Loud and energetic third down defensive stand. A thick rolling ocean of stadium noise, "
               "unison clapping in parts of the stands, excited wordless yelling rising above it."),
    "stand": (11, "Decisive fourth down. Sustained thunderous intimidating roar and mass stamping feet, "
              "the entire packed stadium on its feet to force a stop. Urgent wordless cheering."),
}
PLAYS = {
    "claps": (2.8, "A short modest ripple of warm applause from one section of the stands, easing off."),
    "gain": (3.2, "Brief approving crowd swell as a football catch is made, a burst of distant happy shouts and hands clapping."),
    "chains": (4.1, "A solid first down gets a clear surging rush of applause and whoops, quickly settling into a satisfied murmur."),
    "break": (4.4, "Long completion. A collective rising intake turns into a happy ragged wave of stadium cheering, with claps at the tail."),
    "flight": (3.4, "Long ball in flight. A rising excited anticipatory collective oooh from fans that stops short of cheering."),
    "miss": (3.5, "A unified crest of disappointed groans after a dropped pass, sighs dying back into a low stadium rumble."),
    "denied": (2.9, "A sharp collective gasp from the crowd then a quick falling murmur, a missed opportunity."),
    "hit": (3.6, "A sack. A huge sudden crowd exclamation followed by emphatic staccato claps and excited distant roars."),
    "stop": (4.8, "Fourth down stop. A forceful triumphant roar of relieved defensive supporters with scattered shrill fan whistles and applause."),
    "pick": (5.1, "A surprise interception shocks a stadium, a stunned collective gasp explodes into a very loud raucous cheer."),
    "convert": (5.5, "Deafening third and long conversion. A massive abrupt surge of cheering rolls all the way around the stadium with spotty clapping."),
    "score": (6.7, "Touchdown! Sudden full, deep stadium eruption, jubilant sustained roaring with hundreds of distant whoops slowly receding."),
    "paydirt": (6.8, "Many thousands of spectators spring to their feet at once. Exuberant eruption of cheering, handclaps and wild whistles for a touchdown."),
    "winner": (8.4, "Championship winning touchdown, the entire stadium instantly erupts into deafening joy, waves of roaring and celebratory screams crest twice then trail away."),
    "overtime": (8.1, "Game winner in overtime. Explosive standing ovation and delirious sustained cheering in a packed stadium, massive low end shouts and shimmering applause."),
}
FOLEY = {
    "snap": (.7, "Single firm dry hollow pop and squeeze of a spinning leather football striking gloved palms."),
    "pads": (1.1, "One solid double hit of shoulder pads at the scrimmage line. Leather thunk and short plastic clack, punchy."),
    "scrum": (1.35, "Close flurry of three muffled heavy football pads bumping with cleats scraping grass. Short close scuffle."),
    "catch": (.65, "Quick satisfying padded slap of a leather football caught firmly in both gloved hands."),
    "drive": (.85, "A compact tackle landing on grass. One deep soft heavy thud with a little football pad rattle."),
    "whistle": (1.1, "A referee gives a single short peal on a sports whistle in an open field, moderate pitch with a soft natural tail."),
    "cut": (.65, "A fast pair of cleats digging in, cutting abruptly on a patch of grass. Light ticks and scuff."),
    "placekick": (1.1, "Hard place kick in American football. A cleat thumping an inflated leather ball off a short tee. "
                      "One sharply defined low leather pop with a tiny turf scuff, field-level, no echo."),
    "punt-laces": (1.0, "American football punt, isolated real field recording. One explosive, tight leather "
                        "smack as the top of a cleat catches a fully inflated football cleanly on the way "
                        "down. Sharp crack and powerful hollow low-mid thump are simultaneous, with a very "
                        "short natural outdoor decay. Dry close microphone. Just the single boot impact. No "
                        "footsteps, scuff, crowd, whoosh, hiss, music or voice."),
    "punt-boom": (1.0, "One huge resonant boot-to-ball impact from a professional American football punter. A "
                       "single round punchy deep hollow THWONK of an inflated leather football kicked midair, "
                       "a crisp sharp attack, low taut rubber bladder resonance that rings out for a fraction "
                       "of a second. Real sports broadcast field mic, open air. Isolated kick. No ambience, "
                       "spectators, hiss, voice, swish, bounce, or music."),
    "upright": (2.2, "A single inflated football hits a large hollow painted steel goalpost hard. Low metallic resonant "
                     "doink with a brief rubbery knock at the start and a clean metallic decay into silence."),
    "swat": (.8, "Single sharp glancing deflection of a fast airborne leather football off the fingertips of a padded "
                 "sports glove, a crisp light slap of rubber on leather with a tiny swish."),
    "pancake": (1.4, "A large American football lineman in protective pads lands flat on his back on short grass. "
                     "One deep heavy whump, brief rattling shoulder pads and a grassy scuff. No vocals."),
    "release": (.85, "Short airy swoosh of an American football thrown in a tight spiral. Natural leather air movement tapering away."),
}
def take(name, key):
    out = ROOT / (name + ".mp3")
    if out.exists():
        return True, f"have {name}"
    seconds, text = (LOOPS | PLAYS | FOLEY)[name]
    if name in LOOPS:
        text += " Continuous bed with even energy throughout, seamless looping."
    if name not in FOLEY:
        text += FIELD
    elif not name.startswith("punt-"):
        text += " Starts immediately, isolated realistic foley. No crowd, speech or music."
    body = dict(text=text, duration_seconds=seconds, prompt_influence=.48, loop=name in LOOPS, model_id="eleven_text_to_sound_v3")
    return request_take(out, key, 'sound-generation', body)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("names", nargs="*")
    parser.add_argument("--all", action="store_true")
    args = parser.parse_args()
    names = [*LOOPS, *PLAYS, *FOLEY]
    if bool(args.names) == args.all or set(args.names) - set(names):
        parser.error('Choose --all or takes from ' + ', '.join(names))
    ROOT.mkdir(parents=True, exist_ok=True)
    key = Path(os.environ['ELEVENLABS_TOKEN_FILE']).expanduser().read_text().strip()
    if not key:
        sys.exit('Missing ElevenLabs access')
    with ThreadPoolExecutor(2) as pool:
        jobs = [pool.submit(take, name, key) for name in (names if args.all else dict.fromkeys(args.names))]
        ok = True
        for job in jobs:
            recorded,message=job.result()
            print(message,flush=True)
            ok &= recorded
        sys.exit(not ok)
