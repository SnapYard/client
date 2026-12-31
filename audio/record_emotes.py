"""Record Snapyard's emotes with ElevenLabs. This uses credits. Takes already on disk are skipped.
ELEVENLABS_TOKEN_FILE should point to a key file outside the project. Pass move names to limit a run.
"""
import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

TAKES = Path(__file__).resolve().parent / "takes" / "emotes" / "elevenlabs"
GROOVE = (
    "Original character dance emote loop for a playful toy-building game. Punchy and instantly danceable "
    "funky electro disco at a rock steady 120 BPM, straight 4/4. Start on beat one in full groove. "
    "A buoyant syncopated slap bass riff, dry tight four-on-the-floor kick, wide claps on two and four, "
    "crisp hi-hats, short clipped rhythm guitar, a cheeky bright synth brass hook. Confident funky strut. "
    "Give the dancer very clear accents: a short call and answer, a syncopated variation halfway through, "
    "then a snappy drum fill leading back into the hook. Distinct gestures every two bars over one repeated "
    "eight-bar cycle. Continue through the last beat in the groove for seamless looping. "
    "Modern polished game production with warmth and space. No intro, no outro, no fade, no words or vocals."
)
DRY = " Close dry studio sound, isolated against silence. No other sounds, no music, no background or echo."
EFFECTS = {
    "wave": (2.4, "Quick light airy swishes of a small toy arm waving. Three separate short, soft, silky "
             "hand swishes, alternating directions with clean silent gaps. Gentle, friendly, light as a feather."),
    "cheer": (2.4, "A single joyful wordless victory whoop by a playful, animated game character, then a shorter "
              "second whoop. Warm human-sounding woo-hoo, big rising smile and genuine delight. One voice on its "
              "own, medium pitch, no shrieking, no other words, no audience."),
    "clap": (3.0, "One person clapping their hands in appreciation. Six individual sharp but full handclaps "
             "with slightly different natural tones. Very distinct palm impacts, evenly spaced, short tails. "
             "No crowd or voices."),
    "bow": (2.6, "A dramatic but soft sweep of a heavy silk cape as a little magician bows, a short pause, "
            "then the rustle of it settling back. Rich fabric movement, delicate detail. No footfalls or voices."),
    "laugh": (2.5, "One friendly, medium pitched cartoon adventurer bursting into a contagious belly laugh. "
              "Four distinct bright chuckles in quick succession tapering to an amused breath. Spontaneous, "
              "genuine, good-natured and playful. One voice only, no words, no audience."),
    "shrug": (1.9, "One very short and cute questioning closed-mouth human hum, a puzzled rising 'hmm?' sound "
              "as a playful character shrugs, then a little breath. Mid-pitched, expressive, slightly funny "
              "and quizzical. Nonverbal, no words."),
    "point": (1.9, "A very short whip through the air followed immediately by a satisfying bright plastic "
              "snap as a toy locks into place. A pause, then a slightly smaller crisp click. Tactile and clean, "
              "single actions with quiet after each, no voice."),
}

# Each direction is used for all three gestures to keep that player's character consistent.
CAST = {
    "builder": ("friendly young adult man, warm clear midrange", "easy going, hearty ha ha ha"),
    "knight": ("gallant baritone knight, slightly muffled by a closed helmet", "galloping rich chortle"),
    "samurai": ("older man, low steady resonant voice, dignified", "two restrained knowing chuckles, then one deep one"),
    "viking": ("big burly man with a deep rough warm bass", "huge rollicking belly laugh, ho ho ho"),
    "space-captain": ("confident woman, smooth mid register through a crackly space helmet radio", "buoyant laugh, short radio squelch"),
    "wizard": ("elderly grandfatherly wizard, warm breathy quavering male voice", "merry, wheezy ho ho ho, catching his breath"),
    "hero": ("big smiling adult superhero, clear heroic male tenor", "bold confident ringing laughter"),
    "pirate": ("raspy old pirate captain, very gravelly male voice", "raucous rolling har har har, a pirate's hearty guffaw"),
    "ninja": ("quiet, masked agile adult woman, muted and breathy", "mischievous suppressed snickering under her breath"),
    "racer": ("exuberant young woman race driver, lively clear bright pitch", "a burst of genuine delighted laughter"),
    "champion": ("a powerful adult warrior, low resonant female contralto", "triumphant and booming with a quick second chuckle"),
    "dragon-rider": ("feisty young woman dragon rider with a husky midrange", "wild throaty laugh with a little snort at the end"),
    "robot": ("a friendly mechanical robot, clearly synthesized robotic vocoder voice", "three clipped electronic HA HA HA pulses with a metallic warble"),
    "powered-suit": ("adult male superhero heard through a futuristic helmet intercom", "satisfied quick electronic chuckle"),
    "monarch": ("regal queen with a poised adult female voice, refined alto", "a graceful theatrical oh ho ho"),
    "fairy": ("tiny high and airy fairy sprite with a sweet soft voice", "quick rippling giggles that trail away"),
    "skeleton": ("a rattling bony skeleton, hollow dry croaky voice", "playfully sinister cackling with a little teeth rattle"),
    "pumpkin-king": ("a goofy pumpkin monster with a deep hollow booming voice", "a wicked theatrical mwah ha ha, mischievous Halloween villain"),
    "chef": ("a cheerful round-bellied middle-aged man, warm nasal male voice", "comical snort, then a bouncing belly laugh"),
    "cowhand": ("a lively western cowgirl, rich female voice with a twang", "a rowdy whooping laugh, free and easy"),
    "sand-runner": ("a young athletic man, slightly breathless high tenor", "a couple of delighted breathy chuckles"),
    "sand-scout": ("a curious scout, light female voice behind a fabric face mask", "soft muffled giddy giggles"),
    "worm-watcher": ("an excitable adventurer, slightly squeaky nasal male voice", "a surprised rapid snicker with a hiccup"),
    "sun-guard": ("stern woman palace guard, full-bodied firm deep voice", "short amused laugh breaking through her composure"),
    "dew-farmer": ("old weathered male farmer, deep gravelly gentle drawl", "very relaxed low rumbling chuckle ending with a breath"),
    "caravan-trader": ("outgoing middle-aged woman, warm mellow alto", "hearty infectious peals of laughter"),
    "scrap-raider": ("a scrappy rowdy young man, rough scratchy tenor", "quick raspy impish cackling through a dust mask"),
    "amber-regent": ("a commanding older queen, velvety deep female contralto", "dramatic rich regal laugh, slow and proud"),
    "rogue": ("a sly adult trickster, nimble slightly hoarse female voice", "hushed mischievous heh heh heh then a snort"),
    "berserker": ("a huge barbarian warrior, extremely deep gravelly masculine growl", "boisterous full-throated guffaw, almost a roar"),
    "ranger": ("a quiet bearded woodsman, natural mellow male voice", "an understated friendly chuckle deep in his chest"),
    "blue": ("a stoic blue-armoured champion with a resonant warm baritone", "a smooth confident two-part chuckle"),
    "red": ("a fierce red-armoured fighter with a gritty punchy alto", "short fearless burst of triumphant laughter"),
    "green": ("a playful green-armoured fighter, agile light male voice", "a cheeky laugh that builds to a joyful snort"),
    "yellow": ("a sunny yellow-armoured champion with a clear warm mezzo voice", "bubbly laughter with an upwards lilt"),
}
# Reuse the first pass where the performance matched one of the cast.
ORIGINAL = {"fairy-laugh": "laugh", "racer-cheer": "cheer", "builder-shrug": "shrug"}
for actor, (voice, delivery) in CAST.items():
    for gesture, seconds, direction in [
        ("laugh", 2.15, f"One character laughing, {delivery}. Several distinct chuckles, genuine and funny."),
        ("cheer", 1.75, "One delighted victory whoop, a quick rising woo-hoo! Two jubilant pulses, then quiet."),
        ("shrug", 1.2, "A short puzzled questioning hum, hmm? Closed mouth. A curious rising tone, then quiet."),
    ]:
        name = f"{actor}-{gesture}"
        if name in ORIGINAL:
            continue
        # Early tests established the cast. Lead with the voice for the remaining takes.
        pilot = actor in ("builder", "wizard", "robot", "pumpkin-king") or name == "pirate-laugh"
        take = f"{direction} Voice of {voice}." if pilot else f"Voice of {voice}. {direction}"
        EFFECTS[name] = (seconds, take + " Solo game character vocalization. No words, no crowd.")

EFFECTS.update({
    "bot-chirp": (1.1, "Two short inquisitive retro robot bleeps. Low chirp then short higher chirp. Like a friendly digital pet. Simple, soft and cute. No speech, no language, no voice."),
    "bones-cackle": (2.2, "A mischievous old man's laughter hee hee hee ha ha, a dry bony raspy Halloween cackle. Distinct human laugh, funny cartoon spooky villain."),
    "bones-celebrate": (1.6, "A scratchy, creaky, nasal male voice, cartoon ghost. A raspy and joyous Wooo hoooo! Spiralling upwards, spooky and funny. Wordless."),
    "bones-hum": (1.15, "A raspy old male cartoon ghost humming a curious questioning hmmm? Very nasal and dry. No words."),
    "rattle": (1.65, "A short comical cascade of three little dry wooden clacks, like a loose pile of cartoon bones clicking together. Close tactile foley."),
    "champ-warcry": (1.6, "A single deep voiced male knight in shining armor lets out a jubilant resonant triumphant Huzzah! Very low spirited baritone, from inside a metal helmet, no crowd."),
    "viking-roar": (1.7, "A jubilant triumphant bellow of a big man with a giant booming bass voice, victory growl into a big joyful triumphant Yaaah! Alone, deep and masculine."),
    "ranger-whoop": (1.55, "A single low warm male baritone voice, outdoorsman with a gruff weathered voice, gives an understated short victorious whoop of delight. Low pitch, masculine, reserved and genuine."),
    "red-unsure": (1.25, "A feisty woman with slightly raspy alto voice makes a sharp quizzical questioning Huh? A short doubting breathy sound."),
    "brick-cheer": (1.65, "A cheerful young adult male celebrating, gives a very enthusiastic and natural double fist pump wooh hoo! A joyful rising mid-pitched male voice."),
    "metal-hands": (2.25, "Three distinct light metal clinks. The padded metal hands of a cute toy robot clapping together, mechanical tactile clicks like a tiny lever. Short metallic ping, softly rounded clinks. No gunshots."),
    "robot-beam": (1.65, "A small happy retro robot making a rising electronic WOO HOO through a buzzy robotic vocoder. Two very distinct synthetic squeaky pulses. Machine only, no human."),
    "robot-question": (1.1, "An inquisitive robot asking a question with two short fuzzy electronic chirps which rise in pitch. Robot language. Short, quizzical, cute. No human voice."),
    "king-whoop": (1.8, "An enormous cartoon pumpkin monster, very low male bass voice, deep and booming. One deep joyful victorious bellow, woo-hoo-hoo! Very resonant rumble."),
    "king-unsure": (1.25, "A very deep male cartoon Halloween monster, a single low growling resonant hmmmm? Inquisitive comical disbelieving upward inflection."),
    "wave-air": (1.6, "One light, airy swoosh of a thin silk sleeve swiping quickly through the air. Smooth real soft cloth foley movement. No impact, no pop or whistle."),
    "bow-silk": (1.9, "A rich soft rustle of velvet fabric, a magician sweeping a long cape in a graceful arc as he bows. Natural delicate fabric foley only. No impacts."),
    "clap-steel": (2.25, "A pair of padded metal armour gauntlets clapping, three distinct little metallic clanks with a soft dull palm impact. Dry delicate armour foley."),
    "salute-servo": (1.65, "A small motorized toy robot arm rising and stopping. Two soft tactile camera lens motor servo sounds, short, light and playful."),
})


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def record(name, key):
    out = TAKES / (name + ".mp3")
    if out.exists():
        return True, f"have {name}"
    if name == "dance":
        endpoint = "music"
        # Two bars of handles surround the eight-bar in-game loop.
        body = dict(prompt=GROOVE, music_length_ms=20000, force_instrumental=True)
    else:
        seconds, prompt = EFFECTS[name]
        endpoint = "sound-generation"
        body = dict(text=prompt + DRY, duration_seconds=seconds, model_id="eleven_text_to_sound_v3",
                    loop=False, prompt_influence=0.48)
    return request_take(out, key, endpoint, body)


def request_take(out, key, endpoint, body):
    name = out.stem
    url = "https://api.elevenlabs.io/v1/" + endpoint + "?output_format=mp3_44100_192"
    request = urllib.request.Request(url, data=json.dumps(body).encode(), headers={
        "xi-api-key": key, "Content-Type": "application/json"
    })
    try:
        with urllib.request.build_opener(NoRedirect()).open(request, timeout=300) as response:
            data = response.read()
            cost = response.headers.get("character-cost") or "unreported"
            if response.status != 200 or not response.headers.get_content_type().startswith("audio/") or len(data)<2048:
                return False, f"{name} did not return a recording"
        with out.open("xb") as dest:
            dest.write(data)
        return True, f"{name} saved {len(data)} bytes, credits {cost}"
    except urllib.error.HTTPError as e:
        try:
            detail = json.loads(e.read()).get("detail", {})
            message = str(detail.get("message", "") if isinstance(detail, dict) else "").replace(key, "[redacted]")
        except (ValueError, AttributeError):
            message = ""
        return False, f"{name} HTTP {e.code} {message[:170]}"
    except OSError as e:
        return False, f"{name} transfer failed ({type(e).__name__})"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("moves", nargs="*", help="Names of the takes to record")
    parser.add_argument("--all", action="store_true", help="Record all missing takes, including the cast (uses credits)")
    args = parser.parse_args()
    if args.all == bool(args.moves):
        parser.error("Choose specific takes or --all")
    names = list(dict.fromkeys(["dance", *EFFECTS] if args.all else args.moves))
    for name in names:
        if name not in EFFECTS and name != "dance":
            parser.error(f"Unknown take {name}")
    TAKES.mkdir(parents=True, exist_ok=True)
    key = Path(os.environ["ELEVENLABS_TOKEN_FILE"]).expanduser().read_text().strip()
    if not key:
        sys.exit("Missing ElevenLabs access")
    with ThreadPoolExecutor(2) as pool:
        jobs = [pool.submit(record, name, key) for name in names]
        ok = True
        for job in jobs:
            recorded, message = job.result()
            print(message, flush=True)
            ok &= recorded
    sys.exit(not ok)
