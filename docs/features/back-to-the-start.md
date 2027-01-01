# Back to the start

On Green Isle and Amber Reach a player can go back to where a new player first stands, from anywhere: the island, a place across the sea or the sand, and indoors.
It is the **Home** button at the top right while playing, **U** or the **Home** key, and **Go there** in Settings, above Start over.
The one in Settings goes at once.
The keys and the button ask first, `Press Home again to go back to the start`, and a second press within 4 seconds goes.
U says `Press U again`, and so does the button on a computer, or `Tap Home again` for fingers. The button is gold for as long as the question stands.
U is there because the game holds the mouse while you play, and many laptops have no Home key. It works on foot, in a seat and while building, and the button shows it.
At a pier where **U** puts a found boat in the water it still does just that: there the button shows no letter and says `Click Home again`, and the Home key goes back.
On the back of a companion none of these keys does anything.
It has the word beside the house where there is room, and the house alone where there is not: in a seat or on a ride on a phone, or in a narrow window.
It is not there on the workbench for fingers, over a window, or for fingers during a timed run.
Time running out, the menu, taking a seat or starting to build lets the question go, and the next press asks again.
What would be refused is said on the first press.
That is `HomeKey` in `src/game/input/home.ts`, which also says when U is its letter, and `src/ui/home-button.ts` is the button; nothing is sent to anybody before the second press.
Only the player who asks goes.
Every build, every machine and everybody else stays where they are, and nothing is saved or cleared.
**Start over** is the other thing: it deletes what was built.

It works on foot, swimming, in the air on foot and while building, which it ends.
From a seat it works while the machine stands still on the ground, on its jack or on water, and the machine stays there.
Otherwise it says what to do first: `Stop first`, `Land first`, `Get off the worm first` or `Get off the eagle first`.
Where something stands on the very spot, the player comes down on the nearest free ground; with none it says `There is no room at the start`.
Worlds for a game do not have it: `Homeward.here` in `src/core/homeward.ts` looks for a match, a battle, football or jobs, and never at the name of an island.

The host decides.
A player sends `{ do: 'home' }`, which names nobody, so nobody can send anybody else.
The host finds the place and tells everybody in a `home` event, and each figure is then put there by its own computer.
`Homeward` in `src/core/homeward.ts` keeps who is on their way and for how long; the figure stands still and nothing can throw it until it is there.

It takes about a second.
The figure comes apart into small bricks of its own colors that rise in a column, the view goes through a short dusk, and at the start the bricks come down and are the figure again.
Whoever is near either end sees it, and hears it more softly.
`src/render/homeward.ts` draws the bricks, `src/game/homeward.ts` times the view, the figure and the sounds, and `src/ui/dip.ts` is the dusk.
The two sounds are recordings, made by `audio/record_homeward.py` and `audio/homeward.py`; without them it is silent.
