# Football

[Blitz Bay](../blitz-bay.md) fields 11 players per side.
Up to four humans choose two positions each, one on offense and one on defense.
Keep room seats (0–3) separate from on-field player indices (0–21).
A lone human plays quarterback on offense and can pick any defender.
The quarterback takes over a bot receiver or back on a pass or handoff.
Switch on touch and Tab on a keyboard cycle the available defenders in the huddle and at the line.
During a play it favors the ball.
The host carries the last manually selected defender into the next defensive snap, leaving a teammate’s position and automatic interception returns alone.

`src/core/football.ts` runs the lobby, huddles, snaps and results.
Each player owns their Ready choice for the current huddle.
Changing the play, flipping it or switching units only unlocks the caller.
A handoff clears a conflicting back route, and a unit change clears old assignments.
The field is 100 yards between goal lines, plus two ten-yard end zones.
`football/field.ts` measures each down in yards toward the far goal.
`book.ts` and `plays.ts` supply the play cards, painted routes, run lanes and coverage.
`front.ts` handles the line, `passing.ts` reads the defense, and `pursuit.ts` steers the other players.
`snap.ts` steps the action, `moving.ts` takes each player one step, and `thinking.ts` presses the buttons of those nobody plays.
A runner can leave the drawn route.
The quarterback leads the runner along the new heading, accounting for the remaining burst and the last stride as the stick is released.
`receiver.ts` guides the final strides toward the pass, lets the player steer away and picks the catch cue for the field and controls.
`builds.ts` uses the same shoulder widths in simulation, network updates, replays and rendering.

`render/football/legs.ts` gives each player a walk of their own, the same one that [everybody in the game](../the-figure.md#put-a-character-on-the-walk) has, in lengths of their own legs.
Whoever goes somewhere on their feet has its planted boots and bent knees.
A stance, a dive or a kick is posed instead, and the knees give as far as the hips are down.
`motion.ts` says which of the two it is, and going over takes a fifth of a second.
The stances themselves are in `stances.ts`.
The two officials on the wings run on the same walk in `render/football/officials.ts`.
After a change there, run `node --test tests/football-legs.test.ts`.

`pursuit.ts` gives the local defender the same matchup, zone landmark and live receiver read used for movement.
When the slot runs outside and the flanker cuts inside downfield, two man defenders can trade assignments.
The cornerback stays outside and the slot defender takes the post.
A safety can make that trade if the linebacker blitzes.
The mint ring and shirt arrow use the selected defender, including a personal adjustment or a switch.
They appear at the line, after the private huddle.
A throw, exchange, turnover or replay clears the cue.
A guest needs only the visible players, formation direction and their own team’s call.

`contact.ts` resolves the first reachable contact just once on the host.
A well-timed jump buys height and a dive trades height for horizontal reach.
Defenders in position to play the ball or the receiver's hands make a contested catch harder.
A clean open catch in reach needs no button or dice roll.
On a quick route the quarterback shortens the lead if teammates are in the way.
Every pass comes down to hand height.
A route that goes deep gets a higher arc by itself.
An early Jump or Dive during the green cue schedules takeoff on the last stride.
A deflection cancels that move.
A trailing defender has to be close enough to reach the receiver before the tuck.
`scouting.ts` remembers up to five completed downs for each offense.
Bot coaches can rotate a safety over a favorite receiver, anticipate shallow crossers, deep seams and outside breaks, drop into zone against repeated passes from one formation or bring help against sweeps.
On Medium and Hard, alternating targets from the same formation can draw man coverage underneath or safety help over a deep route.
If the offense keeps pairing a deep sideline throw with a short outlet, the safety can stay wide while a second defender follows the outlet.
A third target, a run or a throw from another formation breaks that pairing.
The staff can still recognize a single favorite receiver across formations.
A pass is tracked where it arrives, before any run after the catch.
Offenses can counter a repeated blitz, throw outside a low safety or run underneath deep coverage.
They make their decisions before the player selects a new call.

A landed hard tackle has one 3% chance to force a fumble.
No throw goes backward: a pass to somebody level with the quarterback or behind comes down just ahead of the quarterback.
Contact with a quarterback who has drawn his arm back to throw gets one 10% chance to jar the ball loose. Once the arm comes forward it is a pass.
Ordinary tackles and pressure alone cannot cause a fumble.
The host makes this decision once per impact and allows one fumble per down.
In `football/fumble.ts` the loose ball bounces off the turf until it goes out or a player reaches it.
Either side can pick it up and run.
On fourth down, after the two-minute warning and on a try, a teammate of the fumbler only saves it: the play ends where the ball was lost, or where they fell on it if that is farther back.
The original hit has first priority in the automatic replay, with a second angle for a long scoring return.
Guests and replays follow the recorded ball and recovery.

`own-goal.ts` follows whoever takes the ball away near their own goal line.
If only their momentum carries them into the end zone, their side has the ball where they got it and there is no safety.
Whoever gets it in their own end zone may run it out, and a touchback at the 20 is the worst that can happen until they do.
A player has **Take a knee** there, as on a kickoff, on the same button that gives oneself up anywhere else.
It goes away for good once the ball has been out of the end zone, and `out` tells guests so.
The computer goes down at once unless it has room in front of it.
Whoever turns upfield first, or runs back from farther out than they need to pull up, can still give up two points.

In solo and co-op, difficulty changes the opposing bots.
Teammates keep their regular speed and reads.
With people on both sides, both sets of bots use the selected level.
The timing and skill settings live together in `pursuit.ts`.
`moving.ts` and `thinking.ts` apply the delay before a defender recognizes a throw and the time between decisions.
The same catch and tackle rules apply at every level.

A bot quarterback in `passing.ts` reads visible movement and looks for a receiver who will still have room after the defender’s next few strides.
Moving past the first read takes a variable amount of time.
The quarterback checks coverage again, commits to a receiver and takes 0.14 seconds to plant.
A teammate calling for the ball can interrupt the search.
A hit before the throw can still produce a sack.
This timing belongs to the host’s current snap.
Human passes go straight to the shared release and contact checks.

`away.ts` handles a ball thrown away.
Its flight has the passer as its target, which is how a guest knows that it is meant for nobody.
The ball goes over the nearer sideline and past the line, over the head of a receiver there if one is near it.
It is intentional grounding under pressure from inside the pocket with no receiver within six yards of where it crosses the sideline.
Pressure is a free rusher within four yards of the passer, or less than 0.7 seconds away.
The pocket ends at the outside of the tackles as they lined up, and leaving it once is enough for the whole down.
The host decides when the ball lands, and `score.ts` spots the next down where the penalty puts it.
`escape.ts` decides what a bot about to be sacked with nobody to throw to does.
It may run for it when it can beat the rush to the line and nobody free stands there, or throw the ball away, only when that is legal.

`ground.ts` handles a runner on the ground whom nobody has touched.
A diving catch counts from the moment the catcher lands in bounds: `falling` in `low.ts` is true until then, no score or sideline is ruled, and landing out of bounds makes the pass incomplete.
It is not a dead ball: the catcher lies there and may get up, which takes half a second.
A defender touches them within 0.35 yards of their pads, or 0.56 in a dive, and the play ends there as a tackle.
A hit while they are still in the air with the ball counts from the moment they land.
After 1.5 seconds without an attempt to get up they have given themselves up.
A bot gets up when nobody is within 2.4 yards.
Defenders run to a runner on the ground instead of diving at them.
`yield.ts` names the one button for giving oneself up, for every ball carrier: throw the ball away, slide, go down, stay down or take a knee for a touchback.
Whoever took the ball away in the field and was carried into their own end zone by momentum may go down there too, and `own-goal.ts` gives their side the ball where they got it.
The host tells guests so with `out`, which is false until a runner has had the ball outside their end zone by their own choice.
`low.ts` knows where the ball of a runner who slides, lies or gets up is, and the next play starts at the front of it.
A slide is dead where the runner first sits, 0.2 seconds in, and nobody can tackle or strip them from its start.
It is refused when a tackler would arrive within 0.09 seconds.
The poses are in `src/render/football/turf.ts`.

`goal.ts` checks the leading edge of the ball at the inside edge of each white goal stripe.
A runner’s direction, tucked arm and build set its position, including during a tackle.
A runner is out as soon as a boot is on the sideline, and still scores if the ball was over the goal line by then.
A completed catch uses the ball at the point of possession, which for a diver is where they land.
A pass still in flight cannot score.
Each play has a countdown of 15 seconds, for one that goes nowhere.
It never ends a play while the ball is in the air or on the ground, a tackle is under way or the runner gains another half yard within a second.
The next play starts from the front of the ball where the runner was stopped, and first downs are measured from it.
A tackler reaches a runner from 0.3 yards farther than a passer, which keeps the average gain where it was tuned.
Both match formats spot a stopped runner between the one-yard lines.
Across the field, `inbounds.ts` puts the ball down where it was dead, on the nearer inbounds line if that was outside them, and back at the previous spot after an incomplete pass.
Free kicks, tries and the play after a touchback start in the middle.
`Field.hash` is that place in yards from the middle, in the frame of the side with the ball, and it travels to guests.
Everything a play draws is relative to the ball, and `across` in `hash.ts` puts it on the field: ten yards to each side move with the ball, and the splits and routes beyond them share the room that is left before the sideline.
A safety still scores at zero, once the runner is down: whoever is wrapped up in their own end zone can still fight their way out, and whoever is driven back into it is down where they were stopped.
A safety on a try is worth one point.
A delay at the one keeps the ball there and starts the shorter play clock.

The host tracks the threatening defender and the hand protecting the ball during a stiff arm or cut.
Those two values travel in the room snapshot and the replay.
`render/football/carry.ts` moves both gloves through the transfer, then aims the free hand at the defender's pads in the runner's local frame, even on a return.

`wrap.ts` keeps the ball carrier, the first tackler and up to two helpers together through the whistle or a broken tackle.
The host resolves leverage, momentum, forward progress and one push or finish per participant.
`front.ts` pairs linemen and rushers, with help from a free blocker.
The host tracks who is attached so `render/football/contact.ts` can aim each glove independently.
A blocker sent downfield waits within a yard of the line on a pass play until the ball is thrown.
`downfield.ts` refuses the block a receiver may not throw while a pass is in the air: past the line, on a defender who could still get to the ball.
`duel.ts` handles contact on routes, boundary footwork and live deflections.
Scouting records where the back crossed the line to distinguish a stretch run from a cut back toward midfield.

`drives.ts` handles Quick Play.
A pick six uses the returning team's next possession.
In a Quick Play tie both sides get a play from the 12, with yards breaking a points tie.

In a timed game, `match.ts` defines the clock and available units.
`clock.ts` handles quarter changes, timeouts, delay penalties, hurry-up calls, and CPU decisions.
Two limits are read off the clock as it stands, however short the quarters: the last two minutes of the first half and the last five of the second.
Inside them a runner who goes out of bounds stops the clock until the snap.
One departure from the rulebook is deliberate: a running clock stands still while a kick is lined up, so that a player has time for the kick meter.
A CPU offense that needs the time spends three seconds lining up, however quickly the defense is ready.
The host draws the side that receives, at kickoff and again for overtime.
`overtime.ts` counts the possessions in overtime and says when a score has settled the game.
A period that ends level is followed by another, and every second one ends a half.
In the last two minutes of a half, a CPU defense can stop the clock to answer a potential tying or go-ahead score.
It checks the new spot for field-goal range or a red-zone touchdown threat, and leaves a human captain in control.
`score.ts` settles the result.
At the whistle, `next` is in yards from the next offense’s own goal line.
A place kicker lines up on the middle of the goal, so a field goal from a hash mark crosses the field at an angle and an aim of zero is always at the posts.
`kicking.ts` supplies the same wind, timing and trajectory to the meter and simulation.
The returner tracks the point where the descending ball reaches chest height.
A fair catch of a punt starts the next series there, even inside the five, and a punt into the end zone comes out to the 20.
Kickoffs have no fair catch. That is a second deliberate departure: the rulebook allows a fair catch of any free kick that has not touched the ground, but under the landing-zone kickoff it would seldom help the receivers, so the game leaves it out.

`landing.ts` has the rules of the landing-zone kickoff: the two lines, the zone, every spot and what a bot kicker aims for.
Coverage lines up on the receiving team's 40 and the blockers between its 35 and 30.
`released` is the one test for whether they may move: the ball has landed or a returner has it.
`rolling` carries the ball on after it lands, so that it can bounce into the end zone.
A touchback comes out to the 35, or to the 20 if the ball landed in the zone first.
A kick that is short or out of bounds is spotted 25 yards from the tee.
The kick after a safety is the same play from the 20, with a 30-yard penalty.
Both spots, the path of the ball and the choice of returner are worked out on each screen from the kick that the host sends, so a change here needs every player on the same version.
For a deep touchback, the returner clears the lane and the ball continues to the turf.
`teams.ts` resolves the approach, blocks, landing, coverage and onside recovery before a return goes back through the normal runner and tackle code.
`rush.ts` decides whether the protection holds, with one roll for each kick, and moves the man who gets through.
`blocked.ts` turns a blocked kick into a loose ball. It borrows the ball of `fumble.ts` and applies the rules of a kick, so a blocked kick is never counted as a fumble.
The onside stripe and recovery use the same ten-yard line.
The host samples the bounce once per kick.
Strike quality, distance to the ball, lane coverage and the timing of Secure affect who wins a legal scramble.

`stats.ts` credits each play once at the whistle.
A kicker or punter reuses a slot on the field while keeping a separate line in the box score.
`net/football-clock.ts` validates the clock and kicks.
`net/football-stats.ts` sends the nonzero player and team totals plus the most recent 40 scores per side between plays.
A rematch resets the game, including scouting, stats and highlights.

The host runs the game and accepts the other players' requests as football actions.
`src/net/football.ts` gives each guest the positions and clock plus their own team's calls.
A player who joins during a down can take a bot's place immediately.
An empty place goes back to a bot when its player leaves.
`src/game/football.ts` handles controls and presentation.
It uses `src/ui/football.ts` for teams, diagrams and touch buttons and `src/render/football.ts` for the stadium, crowd, kit and cameras.
With fingers, holding Throw opens five directions in a wheel, three forward and two back, and an arrow at each receiver's number shows the same one.
They are numbered in order round the wheel: 1, 2 and 3 in front from left to right, then 4 behind on the right and 5 behind on the left.
The button stands in from the corner, with at least 40 pixels from its rim to every edge, so that the thumb can slide every way.
Burst is outside it, in the corner, and the skill of the moment is inside it, in the same places in every phase (`src/ui/style/football-thumb.css`).
On a phone only 320 pixels wide the button keeps 24 pixels from the side, because the wheel needs the width.
The wheel opens beside the finger, toward the middle of the screen, so that the thumb covers no number and none is squeezed into the corner.
Which way a number lies from the middle of the wheel is the way to slide, from wherever the finger came down, and the knob in the middle goes along with the finger.
Letting go on a number throws to that receiver, and a tap, or a slide that comes back to the middle, throws the ball away.
The Space key still throws to the first read.
`src/ui/football/fan.ts` has the directions as a list, and `middle` there says where the wheel goes.
The `footballFan` scene tries them on thirteen sizes of screen, with and without a notch.
The stadium loads on football islands only.
Rebuild the model from `blender/stadium.py` and `blender/gridiron.py` with `node blender/build.mjs stadium`.

`core/football/moments.ts` sets a shared whistle length and separates automatic replays from the highlight saved for each snap.
Touchdowns, fumbles, interceptions, big gains and pivotal stops earn slow motion.
Automatic replays finish on the last frame of the dead ball. A brief touchdown celebration plays before the cut, and play selection opens as soon as the film ends.
Ordinary first downs, catches and sacks go straight to the next huddle after the normal whistle and remain available for manual replay.
Each viewer's `render/football/replay.ts` records the motion they received, then interpolates and slows it near contact.
`reception.ts` follows both the deflection and the catch from those samples.
In live play the host awards a catch a moment before the ball is seen to arrive.
The ball then flies the rest of the way, and `flow.ts` takes the arms from where they were to where the catch wants them.
It takes four frames at most, and the catcher looks at the ball until then and only afterward turns to run.
`replay-camera.ts` checks several angles for an unobstructed view.
The local postgame reel in `highlights.ts` keeps short samples of up to five plays.
It favors late changes of lead, turnovers and defensive stops.
A long score can have two shots, one of the catch or kick, then one at the goal.
A scoring row links to its clip by snap number.
It never sends video over the room connection.
A manual replay in a shared room ends when the next down is set.
Reduced motion disables automatic playback.
`src/audio/stands.ts` selects the crowd bed and reactions from down, distance, score and drive.
See [recording credits](../../CREDITS.md) for the optional audio pack.

Blitz Bay and Breakaway Yard share the seated spectators in `blender/supporters.py`.
Rebuild both with `node blender/build.mjs stadium works` when those figures change.
`src/render/supporters/` batches visible sections by outfit and screen size.
Fans in Blitz Bay follow the ball and cheer the side that scores, stops a try or recovers an onside kick.
Both stands in Breakaway Yard react to each wall breaking and cheer together at the finish.
Reduced motion keeps the seats still.
The `footballCrowd` and `worksCrowd` scenes check the two grandstands.

The 22 uniforms share identical face and shirt textures until the last wearer changes.
Blitz Bay allows up to 2560 × 1440 pixels for the 3D picture.
The controls and score use the full screen resolution.
If the browser loses its graphics context, a solo game waits for a picture while a shared room keeps playing.
After 1.5 seconds without a picture, `stage.ts` tries a second, lighter view of the same scene.
When the original canvas recovers it takes over again.
The other islands have no second view: the world goes on, and after 3 seconds without a picture a message asks the player to reload.
The `footballRecovery` scene checks the return from a touchdown, the lobby, joining a room and the next snap.

The other browser scenes are `blitzBay`, `footballPhone`, `footballFriends`, `footballFour`, `footballClock` and `footballReturn`.
The last two cover the walk-off kick and the onside recovery in a shared room.
Run them with `node tests/play.mjs <scene> http://localhost:5188/` while the server is running.
