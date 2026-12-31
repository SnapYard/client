# Places

One file for each new island or destination, named by its id: `gull-rock.md` for `islands/destinations/gull-rock.json`. A place described in its own file never collides with somebody else's in a pull request. The older places are described among [the features](../how-it-works.md#destinations).

There is no list of the files here, so adding one changes nothing else. Half a page is plenty:

- **Getting there.** From which island, and how: by boat, by air, on a worm.
- **What there is to do.** Who lives there and what they ask, the puzzle in a sentence or two, what can be found and what is given for it.
- **How it is made.** Only what the JSON file does not say: scripts in `blender/` that are its own, tests and scenes that check it, and anything a later change must not break.

The guides are [Add an island](../adding-an-island.md) and [Add a destination](../adding-a-destination.md).
