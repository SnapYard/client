# Islands

The opening screen shows up to six **Popular Islands** ranked by the number of people playing in public games.
Ties keep the order of the island list.
On phones the pictures wrap into two columns.
Scroll down or press **Browse all** to search by name or activity and filter by category.
Selecting a card, including with the arrow keys, previews a picture and description.
**Controls** explains that island.
**Discord**, beside it and at the foot of the page, opens the project's server in a new tab; its address is `discord` in `package.json`, and inside the Discord Activity neither link is shown.
A link with `?island=blitz-bay` opens the corresponding preview once.
An invite goes straight to the shared island.
Your world stays open until you press **Start**.
To switch islands the game saves, reloads and uses a one-time flag in this tab to start the chosen island.
A host gets a warning before anyone is disconnected.
**Resume** continues the current game.

`src/ui/islands.ts` uses the island list and the categories in `src/ui/kinds.ts`.
For each new island the usual `assets/ui/world-<id>.jpg` works by itself.
For sharper previews put `hero-<id>.webp`, `tall-<id>.webp` and `thumb-<id>.webp` in `src/ui/previews/`.
The browser loads the large picture for the selected island in the appropriate orientation.
The other cards use small pictures.

The catalog groups islands by what you do there, with six kinds of play including exploring and building, engineering (`engineering`), sports (`football`), fort battles (a `match` in the file), player against player (a `battle` with a `contest`) and hero battles (any other `battle`).
Each building island keeps its own builds.
Each is a file in `islands/` that says what the land, ground, plants, buildings, sky and sounds are; `src/core/land.ts` and `terrain.ts` build it, and [the guide](../adding-an-island.md) explains the file.
`blender/scenery.py` and `blender/desert.py` model what stands on them.
`src/core/worms.ts` moves the hoopworms: they stay on deep, loose sand, come to look at running feet and driven wheels, and take turns plowing along the surface and sinking back under.

**Settings** holds graphics, sound and any music and crash options for this island.
Previewing another island does not change which island those settings affect.
For a building island you own, the actions below its name can add vehicles, clear loose pieces or start over.
Starting over asks for confirmation.
[Back to the start](back-to-the-start.md) is there for visitors too, and only moves the player.
