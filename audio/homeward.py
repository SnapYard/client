"""Cut the takes of going back to the start into the two files the game plays. Offline, needs FFmpeg.
  python3 -B audio/homeward.py          take 1 of each
  python3 -B audio/homeward.py 3 2      take 3 for leaving, take 2 for coming down
"""
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TAKES = HERE / 'takes' / 'homeward'
OUT = HERE.parent / 'public' / 'assets' / 'sounds'
# How loud the loudest moment is, in dB under full, and the longest that either lasts, in seconds.
PEAK, LONGEST, FADE = -9, 1.15, .12
# Without the rumble below, or the silence before it. A pop is no louder than the rest of it by much.
TRIM = ('highpass=f=110,lowpass=f=11000,silenceremove=start_periods=1:start_threshold=-46dB:start_silence=0.01,'
        f'atrim=0:{LONGEST},alimiter=limit=0.5:level=false,asetpts=N/SR/TB')

def ffmpeg(*args):
    return subprocess.run(['ffmpeg', '-hide_banner', '-y', *args], capture_output=True, text=True, check=True).stderr

def cut(name, n):
    take = TAKES / f'{name}-{n}.mp3'
    if not take.exists():
        raise SystemExit(f'No take {take.relative_to(HERE)}')
    said = ffmpeg('-i', str(take), '-af', TRIM + ',volumedetect', '-f', 'null', '-')
    loudest = float(re.search(r'max_volume: (-?[\d.]+) dB', said)[1])
    # Turned around, the end is where a fade begins.
    fade = f'areverse,afade=t=in:d={FADE},areverse,afade=t=in:d=0.008'
    out = OUT / f'homeward-{name}.mp3'
    ffmpeg('-i', str(take), '-af', f'{TRIM},volume={PEAK - loudest:.2f}dB,{fade}', '-ar', '44100', '-b:a', '160k',
           '-map_metadata', '-1', str(out))
    print(f'{out.name} from {take.name}, turned {PEAK - loudest:+.1f} dB')

if __name__ == '__main__':
    chosen = [int(n) for n in sys.argv[1:]] or [1, 1]
    if len(chosen) != 2:
        raise SystemExit('Name two takes: one for leaving and one for coming down')
    OUT.mkdir(parents=True, exist_ok=True)
    for name, n in zip(('go', 'come'), chosen):
        cut(name, n)
