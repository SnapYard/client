# Fire and cloth

`src/render/alive.ts` moves whatever a model has of the materials `cloth` and `flag`, and `src/render/fire.ts` burns whatever is made of `flame`.
As a model loads, `enliven` works out how far each point of cloth is from where it is held, and keeps that with the point, in the fourth channel of its color; of a flame it keeps only where it stands and how big it is, and puts a window there that turns to the camera, with a halo and a few sparks.
In the window each point of the picture looks some steps deep into a small block of noise that rises, faster the higher it is, and whirls.
How much hot gas it passes makes the color: deep red where it is thin, then orange, and nearly white at the heart.
So a fire has no outline and never repeats.
`breath` makes a fire grow and shrink a little, and the baked light around it uses the same `breath` at the same time.
One clock is all that changes from frame to frame.

What a model must be like is in [Add a landmark](../adding-a-landmark.md#fire-and-cloth), and how something that moves can burn or carry sails in [Change the engine](../changing-the-engine.md#drawing-it).
