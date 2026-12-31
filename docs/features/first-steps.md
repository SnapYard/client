# First steps

Somebody new to Green Isle or Amber Reach sees a small box that says how to get going: drop the car or the plane off its jack, get in, drive or take off and fly, and in the end get out again, for which a plane lands first.
Each step gets a check mark, and the first that is not done is the one they are at.
Off the jack and into the seat may come in either order: from the seat it is **G** that drops it, and the box then says so.
How to drive or fly, and how to get out after that, is said once they sit in one of the two, since each has its own words.
With fingers it is a strip with a tick for each step, the words of the current one and the name of the button to tap.

**Enter** leaves it, or the × on a phone.
A desktop has a key for it because the game holds the mouse.
When all is done it stays for three seconds and fades.
Either way that player never sees it again, on any island.
It makes no sound, and hides while the map, a window, the pause menu, the workbench or Flight keys is open, while the camera flies free and during a timed run.

**Who sees it**: a player in their only world, on an island where a car and a flyer wait to be used as they please (`offers`), who has built and saved nothing, and finds both vehicles still on their jacks.
Never a guest, and never in a match, a battle, the stadium or a workshop.
Where islands are saved, `untouched` in `src/game/fresh.ts` compares each with a new one, which takes a while: it is asked once, as the game loads, and the answer no is kept.

**What counts** is read from the game and never from keys, so a remapped channel or a button does as well: a vehicle that was on a jack is not anymore, they sit in one, the car moves with its engine at work, the plane is up, the plane moves up there, and after driving or flying they are out of the seat.
Getting out counts in the air as well, although the line says to land first: nobody is left with a box that cannot be finished.
What was done once stays done.
Whoever leaves halfway finds the same checks on their next visit, and sits in the seat they were in; on the other island they begin again, since everything there is still on its jack.

`src/game/first-steps/rules.ts` has all of that and the words, and knows nothing of the page.
`src/game/first-steps.ts` asks the game each frame, `src/ui/steps.ts` draws the box, and `src/ui/style/steps.css` finds it a corner that is free.
Names that are also on a button or in the row of keys are in `src/game/names.ts`, so that the two cannot drift apart.
The browser keeps `snapyard-found-first-steps`: how far they are, and in the end `yes`.

A new step is a name in `CHECKS`, a line in `achieved` and one in `lines`.
`tests/first-steps.test.ts` has the rules, and the scenes `firstCar`, `firstFlight`, `firstSkip` and `firstTouch` play it for real.
`firstFit` lays it out on every size of phone and tablet, with and without a notch and the button for the next song, and presses all over it and what is around it: a new button at the top needs room there too.
Every other scene is played by somebody who has seen the box and has been told where to sail or ride: `newcomer` in `tests/scenes.mjs` asks for one who has not.
