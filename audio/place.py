"""Record the sound of a piece snapping on, with ElevenLabs. Uses credits; skips takes that exist.
ELEVENLABS_TOKEN_FILE must name a file holding the API key. Keep it outside the project.
"""
import json, os, urllib.error, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent / "takes"
STYLE = " Authentic foley, recorded with a close studio microphone. Dry isolated sound, no room noise, no music, no voices."
TAKES = {
    "soft-1": "A very gentle, quiet, tiny plastic click. Two small smooth toy bricks eased together slowly with the fingertips. One delicate soft tick, light and close, no thud, no bang, no bass. Then silence.",
    "soft-2": "One soft, small, muted click of a pen cap being closed gently. Quiet, light, delicate, rounded, soothing. No impact, no thud, no echo. Then silence.",
    "soft-3": "A single light fingertip tap on a small smooth plastic button, barely audible soft tick, delicate and pleasant, calm interface sound. No bass, no snap, no echo. Then silence.",
}

def record(name, prompt, key):
    out = HERE / f"{name}.mp3"
    if out.exists():
        return print("have", name)
    body = dict(text=prompt + STYLE, model_id="eleven_text_to_sound_v3", duration_seconds=0.7, loop=False, prompt_influence=0.5)
    request = urllib.request.Request("https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_192",
                                     data=json.dumps(body).encode(), headers={"xi-api-key": key, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=60) as r:
            out.write_bytes(r.read())
            print("recorded", name, "credits", r.headers.get("character-cost"))
    except urllib.error.HTTPError as e:
        raise SystemExit(f"{name}: HTTP {e.code} " + e.read().decode(errors="replace").replace(key, "[key]")[:240]) from None

if __name__ == "__main__":
    token = Path(os.environ["ELEVENLABS_TOKEN_FILE"]).expanduser().read_text().strip()
    HERE.mkdir(exist_ok=True)
    for name, prompt in TAKES.items():
        record(name, prompt, token)
