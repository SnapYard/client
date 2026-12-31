# Gliding and riding

Press Space while falling to open the glider chosen in the wardrobe, and again to fold it.
`src/core/glider.ts` says how each one flies and `blender/gliders.py` and `glider_canopy.py` model them.
`src/render/figure/riding.ts` poses whoever glides, sits or rides, with straight knees and elbows; [the walk](../the-figure.md#how-it-walks) takes over again on the ground.
Land on a hoopworm's back, walk toward the front and press F: two harpoons go into its back just ahead of where you stand, and A and D haul on the ropes to steer.
`src/core/rider.ts` keeps the figure on the worm; `src/render/harpoons.ts` draws the ropes.
A worm carrying someone turns away from rock by itself and only dives if it has no way around.

## Hoopworm Lookout

At the Amber Reach outpost, follow the teal flags to the arch of fossil teeth and climb the stairs.
Beat the drum with F or the touch button and watch for the hoopworm to break the surface across the runway.
Get close to the edge before the worm arrives.
If you wait facing out from the line, the view turns toward the spray and returns before the green light.
Move or look around to take over at any time.
When the line turns green, run forward, press Space to jump and press it again to glide.
On a touch screen the Jump button becomes Glide.
Land on its back and walk toward the head until the Fire harpoons prompt appears.
Press F or tap the button to fire both harpoons.
The left rope snaps tight first, then the right, and the rider braces against the pull.
With reduced motion on, the view skips the turn toward the worm and the short tug when both hooks catch.
At full speed there are about nine seconds from landing to the checkered start arch, straight ahead.
Turn left after the arch for the next gate.
If you miss, follow the arrow to the elevator, ride back up and beat the drum to try again.

`src/core/lookout.ts` sets the path of a free local worm and checks for sand across its full width.
The host accepts the drum only from someone in reach and tells the other players the stage of the call with the worm's position.
Nobody can summon a friend's mount or the worm waiting at a distant landing.
The worm makes one pass at its normal cruising speed, even if nobody jumps.
The runway signal allows for the flight time of the glider each player is wearing.
On a glide from the runway the wing adjusts its descent to reach the moving back.
After landing the view swings toward the head.
Firing the harpoons hands the rider the steering.
The player steers and can bank away, pull back or fold the glider to end the help.
`blender/lookout.py` and `blender/lookout_art.py` make the tower, signs and moving parts.
`src/render/lookout.ts` strikes the drum, lights the runway and draws the lift at the height of its moving floor.
`src/render/breach.ts` tracks the upper teeth through the surface, then throws sand in a single batch.
`src/game/view/lookout.ts` frames the breach and the hooks without changing the direction of the jump.
`src/render/tension.ts` times the pull on the ropes, the hands and the camera from the same clock for each rider.
`tests/lookout.test.ts` covers the call, gliders, lift and guests.
`tests/worm-impact.test.ts` checks the two hits, the breach, the view and joining a ride in progress.
The `lookout`, `lookoutTouch` and `lookoutRetry` scenes cover the course start, touch controls and a second attempt by elevator.

## Riding the eagle

Green Isle has a giant eagle (`src/core/eagle.ts`), which flies around the path in the island's file.
Come down on its back from above, by glider, flying machine or a jump off the platform in flight, and it slows down to let you.
A wing or the tail will do: you scramble in.
F takes the reins: A and D turn, S climbs, W dives for speed and Shift flaps harder.
It has no solid body, so it passes through builds, but it will not fly into the land or off the map.
`blender/eagle.py` models it in five pieces and `src/render/eagle.ts` moves them.
