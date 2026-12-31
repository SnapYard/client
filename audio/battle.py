"""Record the music of Beacon Keep with ElevenLabs. Uses credits; skips takes that exist. See `desert.py`, whose rules apply here too."""
import os, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from desert import HERE, post

MUSIC = {
    "hold-the-wall": (150, "Epic orchestral battle music for defending a great white mountain castle against a vast horde. Driving low strings ostinato, thundering taiko and war drums, bold heroic French horns and trombones, a wordless male and female choir rising in waves, dark and tense minor key with a noble soaring brass theme. Cinematic, moody, relentless, 120 bpm, seamless energy throughout, no vocals with words."),
    "the-last-beacon": (140, "Moody cinematic orchestral music before a battle at dusk in a white mountain castle. A lone low whistle and solo cello over soft sustained strings, distant war drums, a quiet wordless choir, slowly building noble horns, solemn and hopeful, epic fantasy film score, minor key, 78 bpm, instrumental."),
}
if __name__ == "__main__":
    token = Path(os.environ["ELEVENLABS_TOKEN_FILE"]).expanduser().read_text().strip(); HERE.mkdir(exist_ok=True)
    with ThreadPoolExecutor(2) as pool: said = [print(m, flush=True) or m for m in pool.map(lambda j: post(j[0], "music", dict(prompt=j[1][1], music_length_ms=j[1][0] * 1000, force_instrumental=True), token, 420), MUSIC.items())]
    sys.exit(any(m.startswith("FAILED") for m in said))
