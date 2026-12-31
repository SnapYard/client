# Channels

A new island starts with a car and a flyer on their jacks: a roadster and a plane on Green Isle, a dune buggy and a sand skiff on Amber Reach.
`src/core/starter.ts` builds them, and Settings can put out another pair.
Both flyers use two main antigravity cores and four small landing cores.
Tap 2 for takeoff.
Tap it again to land.
Leave 4 on for a soft descent, as the small cores lift just under the flyer's weight.
With the small cores on, switching off the main pair immediately slows the climb and cushions the last five meters of descent.
The flight display shows horizontal speed, height above land or water and an arrow as you climb or descend.
In flight, hold W or 1 to run the plane’s nose propeller or the skiff’s pair of rockets.
On the plane, hold 3 for the tail rocket, alone or with W for extra thrust.
A and D steer with the wing jets on 5 and 6.
The row of keys in a flying seat is the same at rest and in the air: the channels that W, A, S and D work come first, then the others, Space, F, R and J.
It shows the letter beside each channel from the moment the lift is on, since they work from then (`Hints.flying`), and each lights up when its thrusters fire.
In the air only thrusters move a build: W, A, S and D press the channels that push or turn it that way, and J in the seat, Flight keys, puts any of them on one or more channels of your choice (`Part.keys` on the seat).
A number pressed there joins what the key works already, its automatic channel too, or comes off it; a key left with only its automatic channels, or with none, is automatic again, and so is one given 0 (`keyWith` in `core/vehicle/channels.ts`).
A thruster with `raise` in the catalog pushes that many degrees upwards as well as ahead, and its flame leaves the opposite way (`pushOf`): the Windhover has one under each wingtip, so it banks into a turn as it is pushed round.
A balloon torn off in a crash bursts after 15 seconds, and **Clear**, beside Loose pieces in Settings, removes everything that has come off a build, in a crash or by hand, keeping only what is still at least half of it; the jack still restores it.
Balloons pull where they are fixed, so a build hangs from the ones it has left; put them over the middle of its weight.

Boosters, lift (cores or balloons) and motor turntables each answer to a number key while driving: 1, 2 and 3 to begin with, 4 for small lift pieces, and 7 for hover pads.
In building mode, point at one and press Shift and a number to move it to that channel; several can share one.
Boosters and motors run while the key is held (a motor changes direction with each press).
Lift and hover pads toggle.
On a channel with both, a tap is for lift and a hold for the rest.
Shift still fires every booster and B still works every lift piece, or the hover pads of a build that has no other lift.

Lift is not switched on under a roof (`src/core/vehicle/roof.ts`).
Indoors is a room of a destination, the same box that gives a hall its sound, and it goes by where the seat is: a key that would switch on enough lift to carry the machine there is refused with `A roof is overhead`, and nothing moves.
The world's owner decides it, for a visitor as well.
Lift that is on already stays on for a machine that flies in, lift too little to raise it switches as ever, and a roof built of bricks is its builder's to mind.
