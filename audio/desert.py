"""Record Amber Reach's music and desert sounds with ElevenLabs. Uses credits; skips takes that exist.
ELEVENLABS_TOKEN_FILE must name a file holding the API key. Keep it outside the project. `audio/master.py` then levels them for the game.
"""
import json, os, sys, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent / "takes"
SCORE = (" Original cinematic desert science-fiction score for exploring and building in a video game. Instrumental, wide and spacious, high-end film-score production."
         " It sits behind play: no sudden loud hits, no jump scares, no spoken words. Starts softly within two seconds and ends with a gentle fade.")
# The account allows two recordings at a time.
MUSIC = {
    "amber-dawn": (150, "Slow and vast, 60 bpm, D phrygian. A lone duduk melody over warm low string drones and soft bowed metal, distant frame drum pulses like a heartbeat, a wordless female voice far away in the last third. Sunrise over endless dunes, awe and calm."),
    "long-shadows": (150, "Brooding, hypnotic and majestic, 80 bpm, D phrygian. Deep slow frame drums and low taiko in a patient rolling pulse, dark warm analog synth bass, sustained low strings and cello swelling in long waves, a haunting wordless female voice with long reverb carrying the melody, distant duduk answers. Crossing immense dunes at dusk, ancient and powerful. No plucked strings, no folk dance rhythm, no tambourine, nothing cheerful."),
    "riding-the-hoop": (150, "Driving and exhilarating, 116 bpm, E phrygian dominant. Layered taiko and tribal hand drums, gritty pulsing synth bass, soaring strings, wordless chanting choir as texture, metallic scrapes used as rhythm. Riding a colossal creature over the dunes, heroic but not aggressive."),
    "blue-hour": (150, "Very sparse night ambience, 50 bpm, no drums. Glassy synth pads, soft hammered dulcimer notes with long echoes, breathy low flute, gentle sub drone, faint shimmering textures. Cool desert night under many stars, mysterious and peaceful."),
}
# Sung, in made-up syllables, so it is not held to instruments alone.
CHANTS = {
    "chant-of-the-sands": (180, "Epic original desert ritual chant for a science-fiction film score, 76 bpm, D phrygian. Opens with a single low throat-singing drone and wind-like breath, then a deep massed male choir chanting short percussive phrases in an invented language, call and response, stamping on the beat. Colossal war drums, frame drums and taiko in slow heavy patterns, distorted sub-bass swells, grinding bowed metal. A lone woman's powerful raw ululating wail soars over the choir with long reverb. It builds in waves over three minutes to an overwhelming full choir, drums and low brass climax, then falls away to the lone voice and the drone. Ancient, sacred, monumental. Entirely original melody. Invented syllables only, no English and no real words, no guitar, no pop drums, no dubstep."),
}
SOUNDS = {
    "dunes": (30, "Open desert ambience: soft steady warm wind over sand dunes with slow gentle swells, fine dry sand grains hissing lightly along the ground. Calm, wide, natural field recording. No thunder, no rumble, no animals, no voices, no music."),
    "oasis": (30, "Small desert oasis ambience: palm fronds rustling in a light breeze, a little trickling spring water, a few quiet crickets and an occasional soft distant bird. Calm natural field recording. No voices, no music, no wind rumble."),
}

def post(name, path, body, key, wait):
    out = HERE / f"{name}.mp3"
    if out.exists(): return f"have {name}"
    request = urllib.request.Request(f"https://api.elevenlabs.io/v1/{path}?output_format=mp3_44100_192", data=json.dumps(body).encode(), headers={"xi-api-key": key, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=wait) as r: out.write_bytes(r.read()); return f"recorded {name}, credits {r.headers.get('character-cost')}"
    except urllib.error.HTTPError as e: return f"FAILED {name}: HTTP {e.code} " + e.read().decode(errors="replace").replace(key, "[key]")[:300]
    except OSError as e: return f"FAILED {name}: {e}"

if __name__ == "__main__":
    token = Path(os.environ["ELEVENLABS_TOKEN_FILE"]).expanduser().read_text().strip(); HERE.mkdir(exist_ok=True)
    jobs = [(n, "music", dict(prompt=p + SCORE, music_length_ms=s * 1000, model_id=os.environ.get("MUSIC_MODEL", "music_v2"), force_instrumental=True), token, 420) for n, (s, p) in MUSIC.items()]
    jobs += [(n, "music", dict(prompt=p, music_length_ms=s * 1000, model_id="music_v2_5"), token, 420) for n, (s, p) in CHANTS.items()]
    jobs += [(n, "sound-generation", dict(text=p, duration_seconds=s, loop=True, prompt_influence=0.5, model_id="eleven_text_to_sound_v2"), token, 120) for n, (s, p) in SOUNDS.items()]
    with ThreadPoolExecutor(2) as pool: said = [print(m, flush=True) or m for m in pool.map(lambda j: post(*j), jobs)]
    sys.exit(any(m.startswith("FAILED") for m in said))
