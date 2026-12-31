# Hover pads

A hover pad holds a build up on a soft cushion a little above whatever is beneath it: land, sea, open sand, a building, another build or the back of a worm.
The large one (4×4 studs) rides 0.65 m up and is rated for 1,000 kg, the small one (2×2) 0.5 m and 255 kg.
They work while somebody sits at the controls, answer to channel 7, and settle to the ground in a couple of seconds when switched off or left.
Pads only lift: it takes thrusters to go anywhere, on W, A, S and D as in the air.
Space brakes, and so does S if no thruster pushes backwards; once stopped, S then runs what W works gently in reverse.
`part.up` holds the state and is saved.

`src/core/vehicle/hover.ts` works on every pad at every step:

- **What is beneath.**
  The lie of the land comes from five heights around the pad, so a stepped hillside is as good as a slope, and a ray along the pad's own underside finds anything solid.
  The push goes back into whatever moves beneath it.
  With nothing in reach, on its side or on its back, a pad lifts nothing.
- **The cushion** is a damped spring.
  Up to the rated load the build rides at the same height whatever it weighs.
  Beyond that it sags, and at one and a half times the rating it sits on the ground.
  The pads share the weight so that a load off the middle still rides level, within reason.
- **Rising ground.**
  A pad looks a second ahead and starts to climb before the slope arrives, and it rides up to 0.4 m higher at speed.
  Even so, a crest taken fast throws the build into the air, and the steepest dunes can still strike the hull.
- **Drag** slows what glides, sideways more than forwards, and holds on harder near a standstill.
  Above 25 m/s or so the cushion spills and drag grows fast, which is what sets the top speed.
- **Standing still**, with no key held, a build keeps to its spot on slopes of up to about 15 degrees and slides off steeper ones.
  Any driving key lets go at once, and a hard enough shove moves it.
- **A gyro in each pad** turns the build to lie along the ground and damps its swinging and its turning.
  It never starts a turn: thrusters do that.

Put pads in pairs, as far apart as the hull allows.
In a single row down the middle there is nothing to stop a build rolling over in a turn.
Keep thrusters near the height of the middle of the weight.
For anybody looking on in somebody else's world the pads only light up: the host does the pushing.
