<!-- One change to a pull request. Two things in one are sent back to be split. What does not apply, delete. -->

## What this does for the player

## What kind of change it is

<!-- Keep one: a fix / a piece / an island or destination / something to wear / a character / the engine / the relay, accounts or Discord / words only -->

Closes #

## For a fix: how to see the bug, and why it happened

<!-- And the name of the test or scene that fails without this and passes with it. -->

## Pictures, if it can be seen (for a fix, before and after)

## An older page would misunderstand this: yes / no, because

<!-- Yes, if a page that was opened before this is published could not follow a world, a message or an action of a newer one: the end of "Sending something new" in docs/changing-the-engine.md says when. Leave the number VERSION alone: maintainers raise it when they publish. -->

## Where everything came from

<!-- For whatever is not code: models, pictures, recordings, textures, fonts. "All my own work", or for each: who made it, where it is, its license. If an AI tool made it, which one, and that its terms allow sharing it. -->

## Made with an AI agent: yes / no

<!-- That is welcome. Say which checks it ran and what they said, and what you looked at yourself. -->

## Checks

- [ ] `npm run check` and `npm run build` pass, or I say here which test fails and why
- [ ] I went through the rest of "Before you open a pull request" in CONTRIBUTING.md
- [ ] I played it in the game, and read every line that I am sending
- [ ] For a new destination: `DESTINATION=its-id npm run scenes -- destination` ends with `nothing is wrong`, and some of its pictures are above
- [ ] For a change to the engine: I tried it with two players
- [ ] For new or changed models: I built them with Blender 5.3.1 after my last change to the recipe, and committed both, with `blender/made.json`. The command:
- [ ] For anything worn, or shaped like a person: it is made on our figure and keeps to its outline (docs/the-figure.md). The picture in black beside the standard figure, and those from every side, are above. A hat or hair is shown worn on the head
- [ ] Everything here is my own work, or I have said where it came from and under what license, and I agree to the licenses in CONTRIBUTING.md (AGPL-3.0-only for code, CC BY-SA 4.0 for models, pictures and recordings)
- [ ] For a recording: I listened to it in the game, and it is no louder than docs/adding-a-recording.md says. What `node audio/measure.mjs` printed:
