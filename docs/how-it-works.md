# How each feature works

What every part of the game does, and where its code is.
Each feature has a file of its own in [features](features/), so two people who change two features never meet in one file.
For the overall layout see [AGENTS.md](../AGENTS.md).
A new island or destination is described in a file of its own too, in [places](places/README.md).

**If you changed how a feature works, change its file.**
Write each sentence on a line of its own: then a pull request shows which sentence changed.
On the page they still run together into a paragraph.
A new feature gets a new file, named in plain words, and a line in the list below.

[How the game layer is put together](changing-the-engine.md#how-the-game-layer-is-put-together) says how `src/game/` is joined, and how a new feature gets what it needs.

## Islands and getting about

- [Islands](features/islands.md): the opening screen, choosing an island, and what an island's file makes
- [Pausing on an island](features/pausing.md): the menu over a paused game, and the way back
- [Back to the start](features/back-to-the-start.md): the button and the keys that take a player to where they began
- [Map](features/map.md): what the map shows, and what draws it
- [Gliding and riding](features/gliding-and-riding.md): gliders, Hoopworm Lookout and the giant eagle
- [Timed runs](features/timed-runs.md): Ring Flight and Hoopworm Run, their gates and best times
- [Stairs](features/stairs.md): how the stair pieces rise and join, and how high a step anybody climbs

## Destinations

- [Sailing to Volcano Island](features/sailing-to-volcano-island.md): piers, boats, swimming, the beacons and the discoveries
- [Riding to the Sunstone Temple](features/riding-to-the-sunstone-temple.md): the open sand, its landing, and how the sand is drawn
- [The wall of pairs](features/wall-of-pairs.md): the temple's puzzle, its light and its door, and the code that every puzzle and hoist shares
- [The casting floor](features/casting-floor.md): the puzzle of the Cinder Forge
- [What it sounds like inside](features/sound-indoors.md): rooms, echoes, the notes of a puzzle and the engine of a steam ship
- [Who sees into a room](features/who-sees-into-a-room.md): when somebody's name shows through a doorway
- [Water in a room](features/water-in-a-room.md): still water under a roof, and what it reflects
- [The helm of a ship](features/helm-of-a-ship.md): the view from the bridge
- [What a destination loads, and when](features/loading-destinations.md): far models first, the rest on the way there

## Building

- [Picking pieces](features/picking-pieces.md): the pieces window, its search, the slots and the figures on the shelf
- [Where a piece goes](features/placing-pieces.md): what pointing at something means, and why a ghost is red
- [Centering and nudging](features/centering-and-nudging.md): the right click, the arrows, and the row of keys along the bottom
- [Saved builds](features/saved-builds.md): saving and placing a build, and the 3D garage
- [Taking buildings apart, and flying to build](features/taking-buildings-apart.md): an island's own buildings and bushes as real pieces, and flying in building mode
- [Hooks for puzzles](features/hooks-for-puzzles.md): the rules and events of building that a puzzle can use

## Machines

- [Garages](features/garages.md): the bays, the lift, repairs and shutters
- [Suspension](features/suspension.md): axles and mounts with springs
- [Channels](features/channels.md): number keys, flying keys, the starting vehicles, and no lift under a roof
- [Balloons](features/balloons.md): lift that folds away
- [Antigravity](features/antigravity.md): lift from a core
- [Hover pads](features/hover-pads.md): the cushion, rising ground, drag and standing still

## The figure

[The figure](the-figure.md) says what everybody in the game is made of, where its measurements are and how to add a person.
[How it walks](the-figure.md#how-it-walks) is there too: the boots, the knees, stairs and footsteps, and how to give somebody new the same walk.

- [Dressing up](features/dressing-up.md): the wardrobe
- [Character emotes](features/emotes.md): the wheel, who a gesture is aimed at, dancing together and their sounds

## Matches, battles and jobs

- [Match lobbies](features/match-lobbies.md): what is chosen before a game begins
- [Matches](features/matches.md): four plots, the same money, and the siege
- [Kept forts](features/kept-forts.md): three forts that you can bring back in any siege
- [Battles](features/battles.md): heroes, the horde, finding the way, and capture the flag
- [Reading the game screen](features/reading-the-screen.md): what a battle shows on the screen
- [Football](features/football.md): Blitz Bay's rules, players, clock, replays and crowd
- [The Lost Heart](places/lost-heart.md) covers the route from Green Isle, the shared workbench and how a party crosses together.
- [The companion on Green Isle](features/green-companion.md) covers Pip's behavior, homes and saved bodies after the last lift.
- [Fig learns](features/fig.md) is a small, standalone example of teaching a neural network in the browser.
- [Engineering challenges](features/engineering-challenges.md): the jobs of Rivet Works, their tests and their replays

## Playing with others

- [Playing together](features/playing-together.md): who works out what, the checks on what arrives, public games, and the tests of all that
- [Friends](features/friends.md): accounts, and who is online
- [Parties](features/parties.md): staying together from game to game
- [Discord](features/discord.md): the bots, the game inside Discord, and links from it
- [The relay](features/relay.md): what it does and where to change it, its daily limit, its dashboard, and several at once
- [Worlds and saving](features/worlds-and-saving.md): a player's worlds, what the browser keeps of them, and copies
- [Bug reports](features/bug-reports.md): what is sent, and where it is kept

## The screen and sound

- [Playing with fingers](features/playing-with-fingers.md): phones and tablets
- [Full screen](features/full-screen.md): the button and the key, and how it lasts from one island to the next
- [First steps](features/first-steps.md): the box that shows a new player how to get going
- [Messages on the screen](features/messages-on-the-screen.md): where a message goes, and when it waits
- [Sound](features/sound.md): the buttons, vehicles and riding

## Drawing and loading

- [Models](features/models.md): how they are packed
- [Baked light](features/baked-light.md): light worked out beforehand, on walls, ornament and in the air
- [Fire and cloth](features/fire-and-cloth.md): what makes them move
- [What the browser keeps](features/kept-files.md): names with a mark, the game's own store, and files that travel squeezed
