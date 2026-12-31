# Engineering challenges

[Rivet Works](../engineering.md) has nine jobs, including **First Delivery**.
Finish all nine for Master Engineer and earn all 27 stars for Clockwork Ace.
Choose **Learn to build** to snap an engine and two parcels onto a cart.
Click or tap the studs in the overhead view.
The host checks the five-piece limit and drives the cart you built up a steep hill.
Balance the load for grip and carry a spare to earn all three delivery stars.
The garage and personal builds stay on the free building islands.
Use **M** or the drafting table to choose a job, or walk up to Dash, Alba, Gus or Finn and press **E**.
Each bench has a parts allowance.
On the eight crew jobs, finish within the smaller limit in Rivet’s notes for a parts star.
Tap a fitting on the model or in the list, then tap a part or drag it onto the build.
**Rivet’s notes** explains each test.
A job stays open for another attempt even after the crew awards three stars.

`src/core/engineering.ts` checks the visitor, bench revision, fittings and piece count for every edit.
The host runs the tests at the simulation step.
The road, air and water tests in `src/core/engineering/` run independently, so a crash at one bench cannot take parts from another.
A test reads a copy of the design.
The moving decks, vehicles and water surface also affect players exploring the island.

A run uses two times.
`time` records the event that decides the score.
`t` keeps advancing through braking, a span falling into the canyon, the landing gear settling or Pip getting off the boat.
The result and the live timer use the first time.
The replay includes both.
The road tests sample suspension travel, steering, rotation and slip at each wheel.
Failed bridge panels and broken walls move in the truck’s physics world.
The replay keeps their positions and rotations and interpolates them between samples on the host and on guests.

In Lighthouse Rescue, `src/core/engineering/channel.ts` gives the simulator and renderer the same marker, raft and pier positions.
The skipper steers and changes thrust to slow beside Pip, turn clear of the raft and come alongside the landing.
Pip’s mass joins the boat on boarding.
The finish requires a slow approach with the leading corner of the bow facing the pier and less than a meter to cross.
Late boats can still unload.
The time and tilt limits decide the score.

`src/game/workshop.ts` manages visits, `src/game/works-shot.ts` follows tests and frames the build, and `src/ui/engineering.ts` displays the job map, trays, instruments and result cards.
The host saves each draft and highest-rated successful design.
Guests can collaborate without bringing a saved build or replacing their own workshop.
The Master Engineer and Clockwork Ace outfits travel between islands.
Visiting an island shares future milestones with its crew.
Trophies already on display stay with the people who earned them.

Drag to turn the camera during a test or replay.
**R** restores the tracking shot.
**Slow replay** starts near the jump, impact or rescue.
Drag the time slider or focus it and use the arrow keys.
`src/core/engineering/replay.ts` keeps a short local record of the test from physics steps or the incoming motion updates.
In Heavy Lift the power cuts out on failure.
A drifting pallet can land on the bevel or the yard below.
The lock in Float the Radio uses the same local wave heights and clock as the simulation, so a replay shows which edge took on water.
Replaying cannot edit the design or the result.
A new design or test replaces that recording.
Each bridge bay keeps its own peak stress and its instantaneous load for both live and replay views.

`src/core/engineering/signposts.ts` points both faces of each sign along the next leg of the walking path in `walks.ts`.
The arrows turn at the forks.
`blender/works_signs.py` takes job names and map numbers from the catalog.
Rebuild `works` when the names or order change.

The High Ridge cabins and the shipyard cranes follow the shared simulation clock.
`src/core/engineering/fixtures.ts` uses the same poses as the renderer for the moving collision shapes.
A crane order names the crane, stop, destination and current route version.
The host checks the operator’s distance from the controls and the order before sharing the updated routes.
Guests can reconstruct the lift in progress from the latest stops in `src/core/engineering/freight.ts`.
Only the orders need to travel over the network.

The front clock shows each player’s local time.
The gears turn independently.
The hall has an indoor sound mix with two fixed hearths.
Its opening also controls when the game can stop drawing the landscape behind solid walls.
The scene keeps the workshop, moving gears and sky visible.
At a distance the surrounding buildings use lighter versions made by the same Blender scripts.
The optional recordings for the hall, track and water jobs are `rivet-works.mp3`, `football-stadium.mp3`, `tides.mp3` and `captain-finn.mp3`.
A bridge that gives way has `bridge-*.mp3`: `src/audio/bridge.ts` plays the break, the fall and the splash as the physics of the test says that they happen, once each, and nothing for a bridge that holds.
