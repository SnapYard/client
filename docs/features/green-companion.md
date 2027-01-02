# The companion on Green Isle

The owner earns one companion by completing [The Lost Heart](../places/lost-heart.md).
In development, `/?pip=1` creates an independent practice world with its own selection, den, catches and diary.
The normal adventure reads the owner's existing Heart, learned personality and saved designs.
An unstable or unfinished body stays in the archive.
A guest can see the companion without opening that archive.

## Rebuilding, teaching and putting away

The owner opens the Heart with **I** or the heart button.
The first time back on Green Isle after the adventure, the game says so once.
Pip’s thought shows above him up to 24 meters from the eye and fades out by 32 (`src/core/thought-range.ts`), so it never hangs over a speck far away.
**Pieces → Heart Brick** and **Rebuild** enter the shared stud editor.
Both workshops use the same placement, rotation, support and kit checks.
There is one Heart and up to 128 pieces.
**New** starts with just the Heart at the selected scale and **Undo** restores the previous design.
On the course, the owner’s shelf receives a body when it completes a task.
Trying a design keeps it available for the next edit without adding it to the shelf.
The same design keeps its name across later wins.
**Save** lets the owner keep an unfinished draft, and **Save & wake** on Green Isle saves and fits a usable body.
Changed shapes are separate shelf entries.
Renaming or deleting a shelf entry leaves the gate record in place.
Preview cards use the jointed model rendered on the game renderer and fall back to a sketch.

The Green Isle version of **Teach** offers examples from actual encounters.
Each example trains one personality preference with the observed input mask.
The animated graph and the next decision use the same updated parameters.
The post-lesson button repeats an activity without applying another update.
Training on Green Isle sets a checkpoint, so changing a later temple example preserves those lessons and avoids duplicating the course history.

The development practice world has a separate library and personality.
A graduate writes the shelf and lessons to the existing adventure slot after checking the current slot and snapshot.
The per-world diary records the den, since when Pip stays there, visits and **Put away** state.
The owner can summon Pip or select a body while he is still put away.
Temporary stowing on a vehicle is independent.

**Free roam** samples nearby terrain with the ordinary foot and collision checks.
Pip looks around between trips, keeps within calling distance and can use suitable wings.
A whistle, stay, fetch or den visit ends the outing.

## Starter homes

**I → Starter homes** previews Crown Keep, Berry Cottage and Star Lodge.
The preview uses the actual parts and leaves the physics world alone.
Only the owner can place a home.
The walls are as high as the current body needs: four rows of bricks for most, and up to eight for a tall one.
Everything above the walls moves up with them, and the picker shows the home and counts its pieces as it will be built.
A body that is too tall for eight rows, or too wide for the room of 3.5 meters, is told so in the picker, and nothing is built.
A home that stands already stays as it is when the body changes.
The simulation rechecks the plot, owner, ground and clearance before stamping a complete structure.
Undo removes one placement.
Each brick can also be taken off independently.
Existing houses stay on the island.

After two steps, the companion checks the finished room in the physics world.
It remembers the new bed only if it can use it.
Where there is a den that only a smaller body could use, the message is "Pip needs a larger home."
Where there is none, it is "Pip needs a roof, three walls and a doorway."
For a hard approach it aims for the opening first.
Grounded flyers fold their wings in tight for the doorway and wait for open space before spreading them again.
A visitor sees the same motion through the existing fold channel.

## Staying at home

Once Pip has a home on the main island, **Stay home** lets him live there while the owner goes anywhere.
It stands where **Nap at home** would be: a nap ends when the owner walks off, so the two are never offered together.
A home elsewhere in the world still offers the nap alone.
He naps in the den, comes out, walks around the yard and goes back in, about once every two minutes.
`routine` in `heart/sim/homebody.mjs` says what the time is for, so that it is the same after a reload.
Pip is simulated while the owner is within 50 meters of the bed and the ground there is solid.
Beyond that he rests and only the clock goes on.
When the owner comes back within 46 meters, he is asleep in the den or out in the yard, as the clock says.
Visitors see him only while he is simulated.

**Call over**, **Follow me**, **Free roam**, a ride and **Put away** end it, from near or far.
A thrown wheel or a cuddle near the home does not.
If the home is taken apart or the body no longer fits, Pip says what is wrong and waits beside it, awake, until it is a home again.
At the adventure nothing changes: he comes along into the mountain, and is at home again on Green Isle afterward.
The button is not offered for a home at a destination, on a pier or on a ship.

## Decisions and physical contact

The ten observations per second in `heart/sim/homeward.mjs` sample the actual physics world.
The Heart's trained preferences respond to proximity, a friend, a prize, movement and recent surprises.
The separate learned steering network compares seventeen directions and projected changes in clearance.
It chooses a local heading and helps decide between open routes.
The companion also sweeps against moving objects and yields to crossing traffic.
A bounded terrain search can back out of a blind alley and reconsider a route after a wall moves.
The fixed-step character controller remains responsible for physical movement.

A thrown toy is a dynamic rigid body.
Picking it up requires a clear jaw, a reachable rim and enough support for the load.
A joint carries the tire.
A detached catalog wheel stays in the build world when the companion changes bodies.
A den needs a floor, a ceiling, room to turn, three distinct walls and an open entrance.
Surface normals distinguish the sides.
Pip checks the way out from the sleeping spot to open ground using the same body width and step clearance as when walking.
Replacing a wall, changing bodies or taking the roof off changes the result.

A saddle contributes the same passenger weight as at Sky Canyon.
The owner controls flight only while riding.
On landing, a capsule check finds room to stand.
The last dry starting position is the fallback if the world is saved while airborne.

## Presentation and visitors

`src/game/traveler.ts` connects the owner, room camera and emotes to the shared companion modules.
A local day change triggers the return greeting.
The head, eyelids, jaw, ears and tail act out reactions, and the same event and body mass drive the chirps.
The dance uses the builder's emote clock, even with sound off.

The host sends a numeric pose in the ordinary movement message.
A new drawing carries the body description.
Later poses carry compact motion and expression data.
The guest uses the movement clock to interpolate between samples.
It does not run a second decision loop or write to the owner's diary.
The client only accepts complete, bounded sketches.

## Save boundaries

The Heart follows the player across Green Isle worlds in this browser.
Each world has its own bed, visits and away state.
Deleting one world removes only the diary records for that world.
Starting a new run and restoring the old one returns the selected body and diary to the same Heart.
The old playtest record is read on first use.
If a newer version or unreadable record is found, it stays untouched.
A friend visiting the island never opens a local Heart for editing.

## Checks

Run `npm run test:heart` for placement, behavior, guest and save checks.
`npm run scenes -- heartHome` builds a castle, changes the companion's body and habits, reloads, then invites a guest onto the moving deck.
