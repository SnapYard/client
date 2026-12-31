# Timed runs

Green Isle has Ring Flight, for the eagle, and Amber Reach has Hoopworm Run, for a worm.
Both come from `courses` in the island files.
`src/core/course.ts` starts the clock when somebody holding the reins goes the right way through the first gate, wants the rest in order, and stops it at the last.
Letting go ends the run, and going through the start again begins a new one.
Times are taken where the rider crosses the gate, between two steps, so they do not depend on the frame rate.
Each player's computer times only its own player.

`src/render/course.ts` draws the next three gates, with the next one glowing, only while you hold the reins (so gates are never solid), and paints the board by the building platform.
`src/ui/course.ts` has the clock and the pointer.
The best eight times are kept in this browser under `snapyard-times`, apart from the island, so clearing the island leaves them.
