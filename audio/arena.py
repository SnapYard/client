"""Record the sounds of Training Ground and Beacon Keep with ElevenLabs. Uses credits; skips takes that exist.
ELEVENLABS_TOKEN_FILE must name a file holding the API key. Keep it outside the project.
Pass names to record only those. Then run: node audio/arena.mjs
"""
import json, os, sys, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent / "takes" / "arena"
STYLE = (" One single isolated game sound effect that begins immediately. Dry close studio recording, rounded and"
         " pleasant, not harsh. No music, no background, no echo. Then silence.")
VOICE = " Wordless, no words. One voice alone, close and dry, begins immediately. No music, no background, no echo. Then silence."
# name: (seconds, what it is)
TAKES = {
    # Feet and small things
    "step-1": (0.5, "One soft footstep of a small leather boot on dry packed earth with a little grass. Light, quiet, short."),
    "step-2": (0.5, "One light footstep of a leather boot on dusty ground, a tiny crunch of grit. Quiet, short."),
    "step-3": (0.5, "One gentle boot step on firm soil, soft heel and toe, muted."),
    "step-4": (0.5, "One quick running footstep on dry dirt, soft and low."),
    "land": (0.6, "Somebody in light armour lands on their feet on packed earth from a small jump. Soft thump with a faint jingle of buckles."),
    "tick": (0.5, "One tiny soft wooden click, like a small wooden game counter set down on a board. Light and delicate."),
    "deny": (0.5, "One short dull muted knock on a hollow wooden shield, low and soft, meaning no."),
    "cloth": (1.0, "A heavy velvet cloak is swept wide around the shoulders, a full soft billowing rustle of thick fabric, half a second long."),
    "dodge": (0.6, "A fast roll to the side: a quick swish of cloth and leather, with a soft scuff on the ground."),
    # Weapons through the air
    "dagger-1": (0.5, "One very quick light dagger slash through the air, thin fast whoosh with a faint steel shimmer."),
    "dagger-2": (0.5, "One quick knife swipe through the air, short airy swish, light."),
    "axe-1": (0.7, "One broad swing of a huge two handed battle axe through the air. Deep, heavy, slow whoosh."),
    "axe-2": (0.7, "One powerful low whoosh of a great axe swung sideways, weighty and wide."),
    "axe-heavy": (0.9, "One enormous overhead swing of a great axe, a long rising heavy whoosh of air."),
    "sword": (0.6, "One clean swing of a short sword through the air, crisp whoosh."),
    "club": (1.0, "A giant swings a tree trunk club through the air. Very deep, slow, massive whoosh."),
    "draw": (0.8, "A wooden longbow being drawn back: a soft creak of wood and string tension."),
    "bow-1": (0.6, "One arrow released from a longbow: a soft deep string twang and a quick airy whistle."),
    "bow-2": (0.6, "One wooden bow shot, plucked bowstring thump, arrow flying away."),
    "dart": (0.5, "One small crude short bow shot from some way off. Thin twang, light."),
    "bolt-1": (0.7, "One small magic missile cast from a staff: a soft bright shimmering puff of energy whooshing away."),
    "bolt-2": (0.7, "One light arcane spark shot forward, airy glassy whoosh, warm and soft."),
    "hex": (0.8, "One dark shaman curse thrown: a low murky wobbling whoosh of magic, soft."),
    # Blows landing
    "hit-1": (0.5, "One solid melee blow landing on a wooden toy warrior. Punchy knock with a small crunch, satisfying."),
    "hit-2": (0.5, "One axe blow biting into hard wood and leather, short meaty thunk."),
    "hit-3": (0.5, "One sharp weapon hit on a sturdy plastic and wood figure, tight clack with body."),
    "heavy-1": (0.7, "One huge crushing weapon impact, deep punch and splintering crack, very satisfying."),
    "heavy-2": (0.7, "One mighty hammer blow landing, low thump with crunching wood."),
    "critical": (0.7, "One perfect dagger strike: a sharp sliced hit with a short bright ringing steel accent."),
    "hurt-1": (0.6, "Somebody in armour is struck: a dull body thump and a rattle of buckles."),
    "hurt-2": (0.6, "A blow lands on a leather breastplate, muffled heavy thud."),
    "block-1": (0.6, "One weapon hit stopped by a wood and iron shield. Solid clunk with a short metal ring."),
    "block-2": (0.6, "One sword blocked by an axe handle, firm clack and brief steel scrape."),
    "stone": (0.6, "One weapon bouncing off solid rock. Hard stony clink with a little falling grit."),
    "warded": (0.7, "One blow absorbed by a magic barrier, a soft muted glassy hum and thud."),
    "parry": (0.9, "One perfect parry: a clear bright ringing clash of steel, beautiful short ring."),
    "guard-break": (0.9, "A shield is smashed aside: cracking wood, bent metal, a heavy knock."),
    "crack": (1.2, "A thick stone breastplate cracks apart and chunks of rock fall to the ground."),
    # Foes and heroes falling
    "scatter-1": (0.8, "A small toy brick figure bursts into pieces that scatter over the ground, a handful of light plastic clatters."),
    "scatter-2": (0.8, "A small pile of plastic building bricks breaks apart and tumbles, short light rattle."),
    "scatter-3": (0.8, "Several little plastic bricks drop and bounce on hard earth, quick and soft."),
    "collapse": (2.0, "A giant made of toy bricks collapses: a deep ground shaking thud and a long clattering avalanche of plastic bricks."),
    "down": (1.4, "A warrior falls: a short tired grunt, then armour and a weapon drop onto the earth."),
    "rise": (1.4, "A fallen warrior is pulled back to their feet: armour rattles, a deep relieved breath, a soft warm shimmer."),
    # Big blows
    "slam-1": (1.2, "An ogre slams a club into the ground. Deep earthy boom and falling dirt."),
    "slam-2": (1.2, "A massive fist pounds the earth, low powerful thud with rumbling stones."),
    "bomb": (1.8, "A barrel of gunpowder explodes nearby. Deep round boom, flying dirt and wood, not harsh."),
    # Skills
    "vanish": (1.0, "A rogue vanishes: a soft inward whoosh and a puff of smoke, mysterious and quiet."),
    "grapple": (1.0, "A grappling hook is fired: a sprung metal launch, then a rope whizzing out."),
    "smoke": (1.2, "A smoke bomb pops softly and hisses as thick smoke pours out."),
    "leap": (0.9, "A heavy warrior leaps high into the air: a push off the ground and a rising whoosh of cloth and armour."),
    "volley": (1.5, "Dozens of arrows are loosed into the sky at once: many bowstrings and a sweep of whistling shafts."),
    "snare": (0.9, "An iron hunting trap is set down and its jaws ratchet open with a click."),
    "hawkeye": (1.1, "A ranger focuses: a short distant hawk cry over a soft rising breath of wind."),
    "wave": (1.2, "A ring of magical force bursts outward: a deep airy whump and a rushing gust."),
    "dome": (1.5, "A protective magic dome forms: a warm glassy swell that settles into a gentle hum."),
    "shield": (0.9, "A magic shield flicks up: a quick soft crystalline shimmer with a low warm hum."),
    "meteor": (1.6, "A flaming meteor roars down from the sky, a growing fiery rush."),
    # Signals
    "horn": (3.0, "One long low blast of an old war horn from a castle wall, noble and warning, warm and distant."),
    "gate": (2.0, "A heavy iron portcullis is winched up: clanking chain and grinding iron, slow."),
    "beaten": (2.2, "A small band of warriors gives a short cheer of relief after a fight and bangs weapons on shields."),
    "lost": (3.0, "One slow deep war drum beat, then a low mournful horn note dying away."),
    # The castle
    "built": (1.3, "Three quick firm mallet blows on thick oak timber, then a wooden peg knocked home. A sturdy thing has been built."),
    "ladder": (1.2, "A long heavy wooden siege ladder falls against a stone wall: a deep woody clack and a short rattle of rungs."),
    "ballista": (1.0, "A giant ballista fires: a massive wooden arm snaps forward, a thick rope twangs low, and a heavy bolt whooshes away."),
    "fire-pour": (2.0, "A cauldron of burning oil is tipped over a wall: a thick splash and a big soft roaring rush of flame that dies down."),
    "gate-hit-1": (0.8, "One heavy club blow on a huge closed oak castle gate, a deep hollow boom of thick wood with a faint rattle of iron."),
    "gate-hit-2": (0.8, "One hard thump on a massive wooden castle door, low and hollow, the bar jumping in its iron brackets."),
    "gate-down": (2.4, "A huge oak castle gate is smashed open: beams split with a deep crack, then heavy timbers and iron crash onto stone."),
    "beacon-hit": (1.0, "A blow on a tall stone beacon with a fire inside: a deep stone knock and a brief flutter of flames, a warning."),
}
MUSIC = {
    "won": (6, "Triumphant victory fanfare for a fantasy adventure. Heroic french horns and trumpets rise in a bold short melody over rolling"
               " timpani, a warm choir swells, and it all lands on one grand bright major chord with a cymbal crash that rings away."
               " Cinematic orchestra, warm and glorious. Begins immediately, then silence."),
}
VOICES = {
    "taunt": (1.6, "A huge friendly viking warrior bellows a fierce challenge at his enemies, a deep rough war cry."),
    "rage": (1.6, "A burly berserker works himself into a fury, a low growl rising to a powerful roar."),
}
LOOPS = {
    "wind": (22, "Calm outdoor ambience on an open grassy field: a light steady breeze moving through grass. Even and quiet, no birds, no voices, no music."),
    "sea": (22, "Gentle sea waves lapping on a sandy shore, slow and even, heard from a little way off. No birds, no voices, no music."),
}

def record(name, seconds, prompt, key, loop=False):
    out = HERE / f"{name}.mp3"
    if out.exists():
        return
    body = dict(text=prompt, model_id="eleven_text_to_sound_v3", duration_seconds=seconds, loop=loop, prompt_influence=0.5)
    request = urllib.request.Request("https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_192",
                                     data=json.dumps(body).encode(), headers={"xi-api-key": key, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=100) as r:
            out.write_bytes(r.read())
            print("recorded", name, "credits", r.headers.get("character-cost"), flush=True)
    except urllib.error.HTTPError as e:
        print(f"{name}: HTTP {e.code} " + e.read().decode(errors="replace").replace(key, "[key]")[:240], flush=True)

if __name__ == "__main__":
    token = Path(os.environ["ELEVENLABS_TOKEN_FILE"]).expanduser().read_text().strip()
    HERE.mkdir(parents=True, exist_ok=True)
    jobs = ([(n, s, p + STYLE, False) for n, (s, p) in TAKES.items()] + [(n, s, p + VOICE, False) for n, (s, p) in VOICES.items()]
            + [(n, s, p, False) for n, (s, p) in MUSIC.items()]
            + [(n, s, p, True) for n, (s, p) in LOOPS.items()])
    jobs = [j for j in jobs if len(sys.argv) < 2 or j[0] in sys.argv[1:]]
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda j: record(j[0], j[1], j[2], token, j[3]), jobs))
