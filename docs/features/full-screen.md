# Full screen

The button at the top right and **L** turn full screen on and off (`toggleScreen` in `src/game/page.ts`).
Where the browser allows it, **Esc** stays the game's own key there, and holding it always leaves.
Inside Discord there is neither, because Discord decides how big its frame is.

**L** also works while a window is open, in a match of Blitz Bay as in the menu, but not while the player is typing.
`src/main.ts` listens for it before the window does, since some windows let no key past them.
The other shortcuts, **K** for sound and **N** for the next song, wait until the window is closed.
During a match in Blitz Bay the buttons at the top right are hidden, so there the key is the only way.

Going to another island loads the page anew, as joining a game or a party does, and a browser then always begins in a window.
It lets a page fill the screen only when the player presses something.
So `src/game/full-screen.ts` remembers, for this tab only, that the last page was in full screen when it went, and the first key or click on the new page brings it back.
The game gets that key or click as well, and gets it first.
**Esc**, **L**, the F keys and anything held with Ctrl, Alt or Cmd do not count.
Whoever leaves full screen before the trip stays in a window.
A reload with the browser's own button counts as a trip.
The module listens for the page being left, so whatever loads the page anew does not have to know about it.

`tests/full-screen.test.ts` has the rules, and the `fullScreen` scene plays a trip and presses **L** at every stage of a match in Blitz Bay.
