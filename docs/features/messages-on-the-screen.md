# Messages on the screen

Messages keep off everything else on the page (`src/ui/clear.ts`): one that would lie over the compass, a button or a tip goes below it, and a tag gives way to them.
The `toasts` scene checks it from 320 pixels wide.

A message that only points something out (the giant eagle, the worm under the sand, where to sail or ride first) goes through `game.pointOut`, which says nothing to somebody who is fitting a piece (it is in hand, and its ghost shows where it would go), or over a message that is up.
Being in building mode alone holds nothing back: a new player starts in it.
Whoever has it to say asks again each frame, so it is said once they stop building, if it is still true then.
Where to sail or ride is said at the start only to somebody who has not yet had a piece in hand or a seat; anybody else hears it on the island's pier or in a boat beside it, or on a worm's back, and never in an aircraft (`src/game/setting-out.ts`).
What answers the builder, a refusal or the result of what they did, is said at once with `ui.toast`.
