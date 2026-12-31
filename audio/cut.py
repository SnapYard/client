"""Turn the chosen take into the placing sound: one short, quiet, rounded tick. Offline, needs FFmpeg."""
import array, subprocess, wave
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "public" / "assets" / "sounds"
RATE, TAKE, SECONDS, PEAK = 44100, "soft-3", 0.07, 0.16
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(HERE / "takes" / f"{TAKE}.mp3"), "-af", "highpass=f=250,lowpass=f=3800", "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True, check=True).stdout
s = array.array("f", raw)
top = max(map(abs, s))
start = max(0, next(i for i, v in enumerate(s) if abs(v) > top * 0.12) - 88)
s = s[start:start + int(SECONDS * RATE)]
n, gain = len(s), PEAK / max(map(abs, s))
data = array.array("h", (int(32767 * v * gain * min(1, i / 88) * min(1, (n - i) / (n * 0.6))) for i, v in enumerate(s)))
OUT.mkdir(parents=True, exist_ok=True)
with wave.open(str(OUT / "place.wav"), "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(data.tobytes())
