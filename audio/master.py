"""Levels the recordings from `audio/takes` into public/assets/sounds: songs leveled by ear and loudness, ambience cut into seamless loops. Green Isle plays 13 dB lower in the game. Name some to do only those. Needs ffmpeg."""
import re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from green import MUSIC as GREEN, TAKES as GREEN_TAKES

HERE = Path(__file__).resolve().parent; TAKES, OUT = HERE / "takes", HERE.parent / "public/assets/sounds"
def ffmpeg(name, graph, rate): subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(TAKES / f"{name}.mp3"), "-filter_complex", graph, "-map", "[out]", "-c:a", "aac", "-b:a", rate, "-movflags", "+faststart", str(OUT / f"{name}.m4a")], check=True)
def song(n):
    trim = "silenceremove=start_periods=1:start_threshold=-55dB,areverse"
    # One gain for the whole song keeps its quiet and loud parts as they were played.
    said = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(TAKES / f"{n}.mp3"), "-af", f"{trim},{trim},ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    gain = -19 - float(re.findall(r"I:\s+(-[\d.]+) LUFS", said)[-1])
    ffmpeg(n, f"[0]{trim},{trim},volume={gain}dB,alimiter=limit=0.84:level=false,aresample=44100[out]", "144k")

# Keep the opening guitar, harp and felt piano performances whole.
# Low Tide takes the closing phrase, including the natural decay of the last note.
# Each entry gives a title, integrated LUFS and filters for that recording.
VIGNETTES = {
    "first-light": ("Sunlit Yard • A Nylon guitar", -22,
        "highpass=f=46,highshelf=f=1900:g=-2,volume='1-0.1*clip((t-11)/5,0,1)':eval=frame"),
    "still-water": ("Still Water", -22.0,
        "highpass=f=40,highshelf=f=2000:g=-2.6"),
    "sea-glass": ("Sea Glass", -23,
        "highpass=f=50,lowshelf=f=135:g=-1,highshelf=f=2200:g=-2,afade=t=in:d=0.42,"
        "volume='1-0.11*clip((t-12)/3,0,1)':eval=frame"),
    "lamps-at-dusk": ("Lamps at Dusk", -22.5,
        "atrim=start=87.1,asetpts=PTS-STARTPTS,afade=t=in:d=1.45,asetrate=37084,aresample=44100,"
        "highpass=f=35,highshelf=f=1350:g=-6.5,acompressor=threshold=0.09:ratio=1.6:attack=120:release=880"),
    "morning-mist": ("Morning Mist", -22,
        "highpass=f=35,lowshelf=f=135:g=-1,volume='1-0.26*clip((t-21)/5,0,1)':eval=frame,"
        "acompressor=threshold=0.07:ratio=2:attack=15:release=350"),
    "low-tide": ("Low Tide", -22,
        "atrim=start=90.2,asetpts=PTS-STARTPTS,afade=t=in:d=1.7,highpass=f=35,lowshelf=f=140:g=-2"),
}

def green(n):
    source = TAKES / "green" / f"{GREEN_TAKES.get(n, n)}.mp3"
    duration = subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                        "-of", "csv=p=0", str(source)], text=True)
    if abs(float(duration) - GREEN[n][0]) > 2:
        raise ValueError(f"Check the length and edits for {source.name} before replacing the song.")
    title, target, cut = VIGNETTES[n]
    cmd = ["ffmpeg", "-nostdin", "-hide_banner", "-i", str(source)]
    if n == "still-water":
        # Original flute and muted strings, set just behind the new guitar.
        cmd.extend(["-i", str(TAKES / "green" / "still-water.mp3")])
        cut = (f"[0:a]{cut},aresample=48000[wood];"
               "[1:a]atrim=start=82.5,asetpts=PTS-STARTPTS,afade=t=in:d=3,highpass=f=90,"
               "stereotools=mlev=0.62:slev=1.1,highshelf=f=1500:g=-4,"
               "acompressor=threshold=0.055:ratio=2.2:attack=90:release=690:link=average,"
               "aresample=48000,volume=-5dB,afade=t=out:st=34:d=7[flute];"
               "[wood][flute]amix=inputs=2:duration=first:normalize=0")
    said = subprocess.run(cmd + ["-filter_complex", f"{cut},ebur128[out]", "-map", "[out]", "-f", "null", "-"],
                          capture_output=True, text=True, check=True).stderr
    gain = target - float(re.findall(r"I:\s+(-[\d.]+) LUFS", said)[-1])
    mix = f"{cut},volume={gain}dB,alimiter=limit=0.83:level=false:latency=true,aresample=48000"
    subprocess.run(cmd + ["-loglevel", "error", "-y", "-filter_complex", f"{mix}[out]", "-map", "[out]",
                          "-map_metadata", "-1", "-metadata", "artist=Snapyard", "-metadata", f"title={title}",
                          "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(OUT / f"{n}.m4a")], check=True)

def shore(n):
    """Three loops of different lengths plus a separate distant call. Times in src/audio/tides.ts."""
    def wrap(label, length):
        # Cross the end into the beginning. Repeat one second for the
        # internal loop point, clear of AAC padding and the next sound.
        return (f"[{label}]asplit[a][b];[a]atrim={length}:30,asetpts=N/SR/TB[end];"
                f"[b]atrim=0:{length},asetpts=N/SR/TB[body];"
                f"[end][body]acrossfade=d={30-length}:c1=qsin:c2=qsin,asplit[c][d];"
                f"[d]atrim=0:1[again];[c][again]concat=n=2:v=0:a=1[{label}loop];")
    # Use just the two stretches of meadow with no calls. Bring the grass
    # briefly forward in the breeze. The sea has its own two loops.
    graph = ("[0:a]highpass=f=85,highshelf=f=2600:g=-4,acompressor=threshold=0.022:ratio=3:attack=5:release=420,"
             "loudnorm=I=-27:TP=-8:LRA=7,aresample=44100[laps];"
             "[1:a]asplit[head][tail];[head]atrim=0:7.5,asetpts=N/SR/TB[open];"
             "[tail]atrim=16:28.5,asetpts=N/SR/TB[rest];"
             "[open][rest]acrossfade=d=1:c1=qsin:c2=qsin,asetrate=27930,aresample=44100,"
             "highpass=f=100,highshelf=f=2000:g=-5,lowpass=f=5800,"
             "volume='0.17+0.47*exp(-pow((t-7)/3,2))+0.31*exp(-pow((t-15)/2.5,2))"
             "+0.44*exp(-pow((t-24)/4,2))':eval=frame[wind];"
             "[4:a]asetrate=30000,aresample=44100,highpass=f=200,lowpass=f=3800,volume=-1dB,"
             "asplit[first][last];[first]atrim=0.75:4.65,asetpts=N/SR/TB,afade=t=in:d=1.2,"
             "afade=t=out:st=2.3:d=1.6,adelay=7800:all=1[one];"
             "[last]atrim=10.4:17,asetpts=N/SR/TB,afade=t=in:d=1.7,afade=t=out:st=4.6:d=2,"
             "adelay=19500:all=1[two];"
             "[wind][one][two]amix=inputs=3:duration=first:normalize=0[breeze];"
             "[2:a]highpass=f=155,highshelf=f=1350:g=-15,equalizer=f=3230:t=q:w=2:g=-10,volume=24dB[distance];"
             + wrap("laps", 28) + wrap("breeze", 27) + wrap("distance", 26) +
             "[3:a]atrim=1.99:5.4,asetpts=PTS-STARTPTS,asetrate=38700,aresample=44100,"
             "highpass=f=640,lowpass=f=2600,volume=-25dB,"
             "aecho=0.8:0.8:123|238:0.18|0.08,apad,atrim=0:4[gull];"
             "[lapsloop][breezeloop][distanceloop][gull]concat=n=4:v=0:a=1[out]")
    cmd = ["ffmpeg", "-nostdin", "-loglevel", "error", "-y"]
    for name in (n, "meadow-grass", "sea-swell", "distant-gull", "grass-rustle"):
        cmd.extend(["-i", str(TAKES / f"{name}.mp3")])
    subprocess.run(cmd + ["-filter_complex", graph, "-map", "[out]", "-c:a", "aac", "-b:a", "144k",
                          "-movflags", "+faststart", str(OUT / f"{n}.m4a")], check=True)

def loop(n):
    """The last two seconds are faded into the start, making 28 that repeat, then the first second again: the game loops inside the file, clear of the padding."""
    ffmpeg(n, "[0]highpass=f=60,loudnorm=I=-26:TP=-3:LRA=7,aresample=44100,asplit[a][b];[a]atrim=28:30,asetpts=N/SR/TB[tail];[b]atrim=0:28,asetpts=N/SR/TB[body];"
              "[tail][body]acrossfade=d=2:c1=qsin:c2=qsin,asplit[c][d];[d]atrim=0:1[again];[c][again]concat=n=2:v=0:a=1[out]", "112k")
JOBS = [(song, n) for n in ("amber-dawn", "long-shadows", "riding-the-hoop", "blue-hour", "chant-of-the-sands", "hold-the-wall", "the-last-beacon")]
JOBS += [(green, n) for n in GREEN if n != "lamps-at-dusk" or n in sys.argv[1:]]
JOBS += [(loop, n) for n in ("dunes", "oasis")] + [(shore, "sunny-shore")]
with ThreadPoolExecutor(3) as pool: list(pool.map(lambda j: j[0](j[1]), [j for j in JOBS if not sys.argv[1:] or j[1] in sys.argv[1:]]))
