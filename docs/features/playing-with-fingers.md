# Playing with fingers

On a touch screen (`src/ui/device.ts` decides, and changes its mind if a mouse turns up) every kind of play has its own view and buttons:

- **On foot** the left thumb has a stick and the right one looks around.
  Build opens the workbench.
- **The workbench** (`src/game/board.ts`) is the same screen as a plot in a match, centered on the car on its jack, or on open ground.
  It has five set views, and two fingers move it or bring it closer.
- **On a jack** there are no pedals, because nothing would move: one large button drops it, with you in the seat.
  With keys that is G.
- **A car** has two arrows to steer with, Gas, and one pedal that brakes and then backs up.
- **A flying machine** has a stick, Up, Down, and a button for each channel the stick does not already work.
  A tap on Down has it sink by itself, and the button stays lit until it is down, or until Up or Down is tapped or its pilot gets out.
  Opening the menu or the map does not end that.
  Held instead, Down has it sink for as long, and it climbs again when it is let go in the air.
  Once it has come down, on wheels or on skids, Down switches off the lift that carries it, so that it stays there until Up.
- **An eagle, a worm or a glider** goes where you drag, anywhere on the screen.
- **Fights** are seen from above at a fixed angle (`src/game/above.ts`).
  Tap an enemy to attack and target them: Attack and the skills then go at them until they are dead or you tap somebody else.
  With a keyboard Tab goes through the enemies in sight (`src/game/target.ts`), and attacks go at the target while they are on the screen; otherwise the crosshair decides.
  The target has a bright edge (`src/render/outline.ts`).
  A player’s arrows and bolts are aimed ahead of a moving enemy and bend after them, and the view turns with the target while a ranger or wizard shoots.
  With fingers a snare waits to be told where (`src/game/placing.ts`): press it, then tap the place.
  Slide off Attack, or off a skill, to aim it yourself; slide a skill back to cancel.
- **A castle between waves** is a map with a price on every spot (`src/game/plan.ts`).
  It opens by itself on a phone, and with B on a computer.

`src/game/touch.ts` works out the buttons for each moment and `src/ui/pads.ts` draws them; `src/ui/style/touch.css` makes room for them, upright and sideways.
The buttons press the same keys as a keyboard, through `Input.down` and `Input.up`, and most of them come straight from `src/game/hints.ts`.
So a new action needs only its key and its hint, and phones get a button for it.
Anything on a card or in a window that names a key can be tapped if it has `data-press`.
The scenes that start with `phone` play each kind of game with real touches, and check that nothing lies over anything else, from the smallest phones to tablets.
`public/manifest.json` and the icons are for people who add the game to their home screen, which is the only way an iPhone gives it the whole screen.
