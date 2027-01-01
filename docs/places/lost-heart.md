# The Lost Heart

## Starting on Green Isle

Open Green Isle and choose **Go to pier** on the map to walk straight to Lighthouse Pier.
Press **F** for **Sail now**. The gold **The Lost Heart** marker is on by default, but somebody new sees only their first steps until those are done or skipped.
Follow it to the mountain with the red and white beacon.
The marker gives way to whatever else the compass has to show, such as the way into a harbor or what there is to find on another island.
`point` in `src/game/voyage.ts` has the whole order.
Sail east and approach the dock from the west.
Step off the boat, walk up to the copper doors and press **F** or the on-screen action.
Somebody who comes swimming walks out of the water on the stone stairs at the left side of the pier, between two lanterns.
The **F** action **Climb onto pier** works from the water all around it.
Somebody who comes by air has a gate of their own on top: the same copper doors between the same two birds, facing the great star in the paving, with a shaft of light over them.
Both gates lead into the same adventure by the same rules, and everybody comes out where they went in, or at the gate nearest to them if a friend took them along.
What they flew there in stays where they left it.
Around the mountain the compass shows **Way in**: the gate on top from anywhere up there and from the air over it, and the pier to whoever swims or stands lower down, by the way around the rocks.
Whoever has just landed is told once to get out, follow the arrow and press **F** or tap **Enter**.
Once they have come out, or have finished the adventure, only the marker on the map still points there.

## One Heart in many bodies

Build on the sleeping Heart and teach Pip by example.
As long as it has no legs, the Heart stands in the room on the same pedestal as in the Build view, and the pedestal sinks into the floor when Pip wakes up with legs.
A scout retrieves the key through the drain, a hauler climbs with the core, and a glider and flyer cross the canyon.
When a gate opens, its card names the new parts and the new size of the next task, and the bench marks them as **New** until that task is done.
Build starts a task on its new size until the player wakes a body there or takes a smaller one: `heart/client/new-parts.mjs`, kept in the save as `sizedAt`.
The last chamber asks how Pip will behave after everything you have taught him.
Use the gate map for practice or to return to the pier.
After the final lift, choose the Heart icon or press **I** on Green Isle to [call your companion](../features/green-companion.md).

## Playing with friends

The Green Isle owner opens the doors and brings the whole crew inside.
The same game and invitation stay open throughout the voyage, including for a friend who arrives late.
**Play together** inside the gate can also open the world to friends.
Up to three visitors can explore, point and watch.
The owner can pass the workbench tools to one visitor, then take them back.
The draft stays at the workbench if the helper leaves.
The owner's saved draft stays as it was while a friend has the tools.
When the tools are back, **Undo** leads through at most the friend's last 20 edits to the owner's own draft, or in one step if the page was closed in between.
A friend can undo only their own edits.
Only the owner can wake Pip, teach, choose a path, manage saved bodies or change the active adventure.
The owner brings everyone back through the gate map.
A visitor can leave independently.

## How the crossing works

Green Isle and the adventure ship in one build.
The game loads `heart.html` inside Green Isle only when the gate opens.
The two scenes have separate physics worlds.
The sea waits while the crew is inside.
The host keeps the Green Isle connection running, admits new visitors and sends poses from the active scene.
If the owner switches tabs while friends are inside, Green Isle’s worker keeps the visit moving without drawing the hidden scene.
The gate passes a communication port to each embedded scene.
Opening the embedded page directly returns the player to Green Isle.
The live site's headers must let the game frame its own page: `frame-ancestors 'self'` in `relay/aws/stack.yaml`.
If a browser refuses the page, or it takes longer than 9 seconds, `src/game/gate-notice.ts` says so and offers the way back to the pier.
A download that brings nothing for 20 seconds is tried again, and after three tries the room offers **Try again** and **Back to the pier**.
A slow one that keeps coming is never cut off.

## Walking, watching and waiting beside Pip

Left and right feet take turns on every body: `heart/sim/stride.mjs` never lifts one while the other is still in the air.
`heart/client/steady.mjs` carries the camera from one way of framing Pip to the next, so only a real cut looks like a cut.
What the player does with the camera is followed at once.
Wings have no weight against a person, so `heart/sim/elbow-room.mjs` says how far to the side a friend stands, and Pip draws the wings in when someone is beside them.

## What the player is told

`heart/client/signposts.mjs` has the lines beside the gate map that say what to do next.

- In the vault, a body too big for the spark's way is told to open **Build**, then **My bodies**, and choose the small body that is saved there. That is the one that fetched the key, by the name the player gave it, or else another one that can fetch the spark.
- Once the ending is over, the island says how to leave: **Esc** or a tap for the map, then **Back to the pier**. A visitor is told of **Leave visit**.
- Back on Green Isle, `src/game/heart-news.ts` says once that **I** or the heart button opens the companion's Heart. Whoever has opened it is not told.

## Landing and the bridge in Sky Canyon

A flyer keeps the heading of its approach as it comes down. If a wing tip or a low brick reaches the ledge first, the body settles level until its feet are down: see `setDown` in `heart/sim/instinct.mjs` and `rest` in `heart/sim/creature.mjs`.
A body whose wings hang below its feet is told so in the jack.
The bridge that comes up afterwards is one even slope. Nobody steps off a ledge while it is still rising: see `slopeAt` and `behindEdge` in `heart/sim/grounds.mjs`.

## The friend in the vault

In the Silent Vault there are two ways to the spark.
The spark's way, on the left, is low and only fits a small body. It is always open.
The keeper's way, on the right, is taller and has a bend. A gate shuts it, and only the keeper of the falling bridge can work the plate beside it.
If your companion once crossed the bridge with the keeper's help, the keeper is their friend.
When such a companion turns to the keeper in the vault, the keeper runs to the plate and jumps on it, and the gate goes down into the floor.
A companion without that friend can still choose the keeper's way. It walks up to the gate, sees that it is shut, and thinks why and what would open it.
Then it takes the spark's way in the same attempt, so nobody fails at the gate itself.
If it is too big for the spark's way, the advice names both remedies: a smaller body, or the keeper's help at the bridge.
The gate is open for everyone in the vault, and stays open until the vault is entered again. The next try with a new body does not have to wait.

`heart/sim/friend-gate.mjs` works out the keeper and the gate from one number: the time at which the keeper was called.
It travels to friends as `friendAsked`, so a friend who arrives halfway sees the same. It is not saved.
The memory is the event `keeper` in the companion's story, which older saves already have.
`heart/sim/friend-route.mjs` is what the companion does at the gate. The gate itself is the group `keeper gate` in `heart/tools/ruins/vault.mjs`.

## The mountain from afar

Its model is over 5 MB, and most players never sail there.
`src/render/far-mountain.ts` builds a plain one out of boxes, with nothing to download.
`src/render/sanctuary.ts` fetches the real one when the camera comes within 450 m, and fades from one to the other.
If the download fails the plain one stays, and the game tries again every 6 seconds.
What is solid does not depend on either.

## Worlds from before the mountain

There was open sea here before, so an older save can have a player or a boat inside the rock.
`src/core/from-the-rock.ts` looks at this once, when such a world is first loaded.
From then on `the-lost-heart/mountain` is among what the save says is `stocked`, and what a player does at the mountain stays where it is.
An older version of the game drops that name when it saves, so the world is looked at again.
A player starts on the pier.
A build that reaches into the rock is put on the water beside the pier in one piece, with whatever touches it.
What is where the turtle comes to rest is set down beside it in the same way, each time the turtle comes.
The save itself is read and never changed; the world is written again only as the game always does while you play.

`src/net/temple.ts` numbers each crossing so an old input cannot arrive in a new visit.
The number is also in the host's welcome snapshot so a friend can miss an entrance or exit and still reconnect in the right place.
The wire identifies the editor and `heart/sim/island.mjs` checks the current workbench ticket before applying changes.
The crew sees the active companion, draft, moving builders and earned echoes.
Both sides render each builder in their equipped Green Isle outfit, even when they arrive during a visit.
`heart/sim/stream.mjs` sends a whole scene every three seconds or when something in it comes or goes, and between them only how far each number has moved.
An edit sends only the workbench, at most ten times a second.
A refused edit is answered only to the visitor who made it, and a visitor who floods the owner is sent away.
Each room has a number that is higher after every reload, so friends always notice a new room.
A friend's page checks everything the owner sends in `heart/client/checked.mjs` and `heart/client/manifest.mjs`.
If the shape of these messages changes, raise `TEMPLE_RULES` in `src/net/temple.ts`: then older pages have to reload before they can join.
The owner's stored designs, examples and personality weights stay in their browser.

## Development

The adventure's code is in `heart/`: the rules in `heart/sim`, the page in `heart/client`, its styles in `heart/style` in the order that `heart/lab.css` lists, and what the main game uses of it in `heart/facade.mjs`.
Its unit tests are in `heart/tests`, and `npm test` and GitHub run them all, as the group `lost-heart` of `tests/groups.mjs`: `npm run test:group -- lost-heart`.
Formatting, the linter and the limit of 600 lines for each file cover `heart/` too.
The limit of 140 lines for each function and the type check do not.

Run the ordinary game with `npm run dev`.
The development-only URL `/?pier` starts a solo walker near the entrance.
`/?pip=1` uses a separate development world to try out a graduated companion.
Neither shortcut unlocks a Heart on the regular course.
Use the same browser and origin to continue an existing save.

Run `npm run test:heart` for the campaign, saves, landing and crossing checks.
Run `npm run scenes -- heartSail heartSwim heartSummit heartSummitPhone heartPedestal heartSite heartRefused heartStall heartPhone lostHeart heartAway heartHome heartVoyage heartOnline heartFriend` for the browser checks.
These cover the boat trip in both directions, the shared workbench, a backgrounded owner, return home, complete course, an interrupted four-player visit and the friend in the vault.
`heartSite` serves the game with the headers of `relay/aws/stack.yaml`, and `heartRefused` and `heartStall` hold the page or its downloads back.

The baked rooms live in `heart/art`.
Run the offline builders from `heart/` when changing the models.
For example, `node tools/ruins/portico.mjs` rebuilds the courtyard and `node tools/ruins/crown.mjs` rebuilds the summit.
`stairs` and `treads` in `heart/sim/headland.mjs` say where the stairs at the pier are, for the summit, for its collision surfaces and for the plain mountain seen from afar.
`summitGate` there says where the gate on top is. `src/render/summit-gate.ts` makes it from the pieces of the gate at the pier, so it has no model of its own, and `wayIn` in `src/game/way-in.ts` has the rule for which of the two is pointed at.
Run `node tools/ruins/breakwater.mjs` after moving it too.
`heart/sim/pedestal.mjs` says how large the Heart's pedestal is, and how many times larger the room shows a small one with the body on it, and `Pedestal` in `heart/client/dais.mjs` draws it in the room and in the Build view.
Run `node tools/ruins/breakwater.mjs` after changing the shoreline to update the collision surfaces in `src/core/cliff-faces.ts`.
`node tools/pack-builder.mjs` packs the builder from the game's own models into `heart/art/builder.binz`, and lists its parts in `heart/client/builder-shape.mjs`.
The map source is in `heart/tools/cartograph`.
The branch can run without the optional recorded sounds.
