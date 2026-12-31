"""Original music and shore sounds for Green Isle. Uses ElevenLabs credits. Existing takes are kept.
Set ELEVENLABS_TOKEN_FILE to a file outside the project. Pass song ids to record a subset.
"""
import argparse
import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from desert import HERE, post

QUIET = (
    " Original ambient chamber music beneath exploration on a green island. Intimate, organic, airy stereo. "
    "Play pianissimo throughout. Stay in a single very quiet, spacious texture from first note to last, "
    "same instrumentation and volume, the quality of light changing in a still room. No build or crescendo "
    "anywhere. No pulse, no drums, no guitar, no ostinato, no arpeggios, no vocals, no sound effects. "
    "Let the last sound slowly disappear into the distance."
)

BED = (" Original instrumental music for building and exploring sunlit islands at sea. Warm, spacious acoustic and orchestral "
       "recording. Soft enough for a long session. The first few seconds are the whole texture. Never increase density or "
       "intensity. No buildup, no crescendos, no sudden loud hits or grand ending. No drum kit, no kick, no beat, no "
       "handclaps, no ukulele, no glockenspiel, no voices or sound effects. Start softly within two seconds and fade gently.")

# Keep the in-game ids and old recordings when a new take replaces a song.
TAKES = {"first-light": "sunlit-wood", "still-water": "sheltered-cove", "morning-mist": "sunlit-air"}
LAGOON = (
    "Isolated quiet water lapping at the edge of a tiny sheltered tidal lagoon. A few very small, slow, clear "
    "wavelets lap and recede in the sand, then calm, then a little more lapping. Occasional light breeze in reeds. "
    "Intimate stereo nature ambience recorded at sunrise, uninhabited island. Tranquil, sparse, soft. "
    "No people, voices, boats, music, white noise, large waves or crashing surf."
)
GRASS = (
    "Gentle airy breeze through a meadow of tall green grass. Stereo field recording "
    "beside the blades of grass. Small dry rustling sounds, a soft ripple of grass brushing together "
    "from left to right, then moments of near stillness. "
    "Grass and mild breeze alone. No wildlife, birds, water, ocean, surf, rain, insects, strong gusts, "
    "rumbling wind, microphone buffeting, background hiss, traffic, humans, speech, or music."
)
RUSTLE = (
    "An isolated foley sound in a silent studio. Soft blades of tall wild grass lightly brushing together, "
    "a delicate leafy rustle, several seconds of silence, another little soft rustle of grass receding. "
    "Gently wavering organic texture, tender and peaceful. Absolutely quiet between movements. "
    "No white noise, wind noise, forest ambience, creatures, voices, music, footsteps or water."
)
GULL = (
    "One solitary seagull making two short, soft calls far away over open water, with a long pause between calls. "
    "Quiet remote background bird, natural outdoor perspective. Isolated sound effect, silence around the calls. "
    "No other birds, waves, voices or music."
)
SWELL = (
    "Distant rolling ocean waves heard from the soft grass thirty meters above an empty sandy beach. "
    "Deeply relaxing gentle swells softly rise, fold onto the sand and fade away leaving still quiet pauses. "
    "Very gentle and spacious. Field recording, natural wide stereo. Only the soft rhythm of the tide. "
    "No nearby bubbling, splashes, harsh hiss, wind rumble, birds, human activity, speech or music."
)
SOUNDS = {"sunny-shore": (30, LAGOON), "meadow-grass": (30, GRASS),
          "grass-rustle": (12, RUSTLE), "sea-swell": (30, SWELL), "distant-gull": (6, GULL)}
# Still Water has two performances. Keep the original woodwind recording
# as the second layer. Check the harmony by ear if either is re-recorded.
FLUTE = (134,
        "Pale blue reflections on the quiet inlet, serene weightless instrumental. A velvet low alto flute "
        "far back in a warm room plays a few soft breath-long notes, separated by long pauses. Beneath it "
        "a translucent held harmony of muted violas, already there, barely moving. The flute melts into "
        "the violas. Wide suspended chords in D flat major. No piano. Never bright, no chirping, trills or runs." + QUIET)
MUSIC = {
    "first-light": (45,
        "Sunlit Yard. F Lydian. Warm, curious and unhurried. The gentle lilt of 84 BPM felt in half time. "
        "Close, soft fingerpicked nylon-string guitar, little groups of two to four notes and then a generous pause. "
        "A low wooden flute answers now and then, breathy, far in the background. A faint veil of held strings already "
        "there from the start. A little raised fourth hanging over a warm F major chord, that floating color of sunlight "
        "over the bay. No strumming or repeated picking pattern. No percussion. Peaceful and gently playful." + BED),
    "still-water": (43,
        "Sheltered Cove. Peaceful G major with gentle added ninths. A warm, round nylon-string guitar plays a very "
        "slow sequence of soft, spread major chords. Leave their upper notes ringing like sunlight moving in a shallow "
        "pool. A close, mellow wooden flute lightly answers in two or three short notes over the ringing guitar. "
        "Guitar present from the opening to the end, a little louder than the flute. Quiet and contented, a smile in "
        "the harmony. Easy free time with lots of breathing space. No minor key, lonely solo, brass, bass drone, "
        "whistling, vibrato, repeated pattern or strumming. A soft landing on a long warm major chord." + BED),
    "sea-glass": (44,
        "Sea Glass. Delicate Celtic lever harp in its warm middle register, with a tiny answering phrase of breathy "
        "wooden flute and a soft cushion of muted strings present from the start. Luminous F Lydian, major sixths, "
        "a hint of the raised fourth over a sustained major chord. The harp is the center of the whole piece. "
        "Little pairs of plucked notes drift up, pause, then settle home. Sun glinting on a sail in a sheltered bay. "
        "Bright, curious, reassuring, never melancholy. A relaxed 70 bpm felt in half time. No glissandi, quick runs, "
        "high chimes, low brass, dark bass, repeating figures, busy rhythm or accents. Finish very quietly." + BED),
    # Kept in reserve for Volcano Island. Request this take by name only.
    "lamps-at-dusk": (129,
        "Warm amber lights in a little village at twilight. Soft-spoken muted string quartet alone. "
        "A cello in its warm middle register quietly converses with a viola in very long, gentle, connected "
        "notes under held notes from the other two players. Settled B flat major with tender turns into G minor. "
        "Hints of late summer and home. Dreamlike, no tension, no rhythmic bowing, no bass rumble, no high strings." + QUIET),
    "morning-mist": (45,
        "Sunlit Yard. Quiet F Lydian chamber music. Morning light over a little island workshop. A soft felt piano plays "
        "a small wandering tune in gently spaced, uneven phrases. A few notes, then let the room fall quiet. A mellow "
        "pizzicato cello occasionally answers the piano, with a whisper of airy muted violas held underneath. "
        "A soft raised fourth hanging over F major, a little curiosity without urgency. Slow free time, about 68 BPM. "
        "Intimate, sparse and sunny. No repeating pattern, no arpeggios, no high tinkling notes." + BED),
    "low-tide": (136,
        "A quiet little bay at sunset. Warm, dreamy, gently colorful ambient music on a distant, "
        "velvety electric piano with very soft felt attack and long natural reverb. Each slow, floating "
        "major seventh chord with a new bass note is like the reflection of a different cloud, one "
        "every six seconds. Small changes of chord voicing are the melody. No repeated single tone. "
        "A soft wash of strings blends into the keys from the outset. No piano solo, no jazz rhythm, "
        "no beat, no bells, no guitar, no strong bass, no solo lead, no foreground sounds." + QUIET),
}

if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("songs", nargs="*", help="song or sound ids, default all five songs and five sounds")
    default = [n for n in MUSIC if n != "lamps-at-dusk"] + list(SOUNDS)
    names = list(dict.fromkeys(cli.parse_args().songs or default))
    for name in names:
        if name not in MUSIC and name not in SOUNDS:
            cli.error(f"unknown song {name}")
    if "still-water" in names:
        names.append("flute")
    (HERE / "green").mkdir(parents=True, exist_ok=True)
    token = Path(os.environ["ELEVENLABS_TOKEN_FILE"]).expanduser().read_text().strip()

    def record(name):
        if name in SOUNDS:
            length, text = SOUNDS[name]
            body = dict(text=text, duration_seconds=length, loop=length == 30, prompt_influence=0.5,
                        model_id="eleven_text_to_sound_v2")
            return post(name, "sound-generation", body, token, 120)
        length, brief = FLUTE if name == "flute" else MUSIC[name]
        take = "still-water" if name == "flute" else TAKES.get(name, name)
        body = dict(prompt=brief, music_length_ms=length * 1000,
                    model_id="music_v2" if name == "low-tide" else "music_v2_5", force_instrumental=True)
        return post(f"green/{take}", "music", body, token, 540)

    with ThreadPoolExecutor(2) as pool:
        results = []
        for result in pool.map(record, names):
            print(result, flush=True)
            results.append(result)
    raise SystemExit(any(result.startswith("FAILED") for result in results))
