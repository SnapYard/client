# Contributing to Snapyard

Thank you for helping. Changes to the engine are as welcome as new islands and pieces: how things move, what can be ridden, driven or played, how it looks, how players share a world. [Change the engine](docs/changing-the-engine.md) is the guide for them.

**The pull request is the proposal.** Build what you have in mind and send it, large or small: an island, a creature, a new kind of machine, puzzle or match. Nobody has to be asked first, and something that can be played is a better thing to talk about than a description. If you would like to hear from us early, or to show others what you are working on so that two people do not build the same island, open a draft pull request as soon as there is something to see. You never have to.

What makes a large pull request easy to accept is how it is made. It does one thing, and a whole island is one thing. Its checks pass. Its description says what a player will notice and how to try it. And it follows the [Rules](AGENTS.md#rules): released ids stay, saved builds still load, what players send each other is checked, and the work is original. When a large one is sent back, it is for one of these. If an island or a piece needs a change to the engine, send that change by itself first, and the content after it. An idea that you do not want to build yourself is welcome as an [issue](https://github.com/SnapYard/client/issues/new/choose).

**New to GitHub or working with an AI tool?** Choose **Contribute** on the opening screen for a guided first change. The [local guide](http://localhost:5188/contribute.html) runs alongside the game after `npm run dev`. It includes a practice edit, prompts for your assistant and a downloadable [skill](docs/skills/snapyard-contributor/SKILL.md). Keep practice edits local and send a pull request for a change you would like in the game.

**Ready to playtest?** Run `node scripts/playtest.ts --help` in the game folder. [Playtest a contribution](docs/playtesting.md) shows how to try the change, reproduce a failure and check a fix with or without an AI helper.

## Do I need Blender?

Only to add or change a model. The built models are in the repository, and no test or check starts Blender.

| No Blender | Blender |
|---|---|
| An island, made of the plants and buildings there are | A new plant or building |
| A destination, made of the landmarks, finds and doors there are | A new landmark, find or door |
| A shirt, cape, emblem or face, or an outfit made of items there are | A hat, hair, a beard, glasses, armor, wings, a pack, a glider or something to hold |
| A sound or a song, a change to the engine, a fix, a test, a document | A new piece, or a change to the shape of one |

An island is one file to play in your own copy: `islands/your-island.json`. A pull request adds two more beside it, its menu picture (`ISLAND=your-island npm run scenes -- postcards` takes it in a browser) and its page in `docs/places/`. No file that others share is edited. [Add an island](docs/adding-an-island.md) has the steps.

## What you need

| | Needed for | Get it |
|---|---|---|
| **Git** | everything | https://git-scm.com |
| **A GitHub account** | sending a change, not playing with your own copy | https://github.com/signup, and [below](#git-and-a-github-account) |
| **Node.js 24.15 or newer** | everything. The Firebase libraries in the game ask for 24.12, and the tools in `accounts/` for 24.15: with an older one `npm ci` warns about them. GitHub checks every pull request with Node 24 | https://nodejs.org |
| **Blender 5.3.1** | new or changed models only, and every new piece has one | https://www.blender.org/download, or https://download.blender.org/release/Blender5.3/ once there is a newer one |
| **A Chromium for tests** | playing scenes automatically | `npx playwright install chromium`. On Linux: `npx playwright install --with-deps chromium`, which asks for your password to install system libraries |

### Git and a GitHub account

Git keeps track of what you change. GitHub holds your copy of the game, which is called a fork, and passes your change on to us. `git --version` in a terminal says whether you have Git.

- **macOS**: [GitHub Desktop](https://desktop.github.com/download/) brings its own. For the terminal, run `xcode-select --install`, which installs Apple's command line tools.
- **Windows**: GitHub Desktop, or [Git for Windows](https://git-scm.com/downloads/win) for the terminal.
- **Linux**: your distribution's package, such as `sudo apt install git`.

An account is free. GitHub's [terms](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service) ask that you are 13 or older, and in some countries the law asks for more. If you are younger, a parent or guardian can send your work with an account of their own.

Everything you send is public, so know two things before your first commit:

- **Your username is public**, on every change you send. It does not have to be your real name.
- **So is the email address in every commit**, unless you keep it out. On GitHub open **Settings**, then **Emails**, and turn on **Keep my email addresses private** and **Block command line pushes that expose my email**. That page then shows an address that ends in `@users.noreply.github.com`. Copy it, and in the folder of your clone run `git config user.email "the address that ends in noreply.github.com"`. Commits you made before that keep the old address.

### What works without anything of ours

Everything you need to play and change the game is in this repository. `npm ci` and `npm run dev` need no key, no account and no `.env` file of your own.

| Not in your copy | What happens |
|---|---|
| The maintainers' recordings | The game makes its own sounds, and the songs button stays hidden on an island that has only their songs. `npm run audio` is for maintainers only. Recordings that contributors brought are in your copy, and [you can bring your own](docs/adding-a-recording.md) |
| A relay | Two windows of one browser can play together. For two computers, run `npm run relay` and `npm run dev:online` |
| Accounts | The Friends page offers only the link. To work on accounts, follow [accounts/README.md](accounts/README.md): they run on your computer, without a Firebase account |
| Discord | The game says nothing of connecting Discord, and the bots do not start. To work on them, make a Discord application of your own and set its number as [discord/README.md](discord/README.md#its-application) says. No application's number goes in the repository |

### Setting up Blender

Everything is modeled by scripts, so you never have to open Blender or know how to use it.

- **macOS**: put it in Applications and it is found by itself. Or `brew install --cask blender`, which installs the newest. To see which you have: `/Applications/Blender.app/Contents/MacOS/Blender --version`.
- **Linux**: it is found if `blender` runs in a terminal. Your distribution's package may be another version: then download 5.3.1 and set `BLENDER` to its program.
- **Windows, or anywhere else**: set `BLENDER` to the program. In PowerShell: `$env:BLENDER = "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe"`

`blender --version` says which version you have, with the full path in place of `blender` where it is not found by itself. To check the whole of it, build one piece again, which takes about a second, and then look at what changed:

    node blender/build.mjs parts:brick-2x4
    git status

Nothing should have changed: the same source gives the same file, byte for byte. If `public/assets/parts/brick-2x4.glb` shows as changed, compare your version of Blender with the one above. Commit only models built with 5.3.1.

Never run `node blender/build.mjs` with nothing after it: that builds every model in the game again, in about 30 Blenders at once. `npm run models` builds every piece, which you will seldom need.

### Models are compressed

The scripts compress every model as they write it, which makes them a little over half the size to download. Two things follow:

- **Only the scripts can make a model.** A `.glb` exported from Blender by hand, or by any other tool, is not packed the same way, and one such file stops the game from starting. `npm test` tells you which.
- **Git cannot merge a model.** If a merge or rebase reports a conflict in a `.glb`, it does not matter which side you take. Finish merging the Python in `blender/`, build that file again, for example `node blender/build.mjs wardrobe:hats` or `node blender/build.mjs parts:your-piece-id`, and commit the result. A conflict in `blender/made.json` goes the same way: take either side and build the models of both sides again, which writes their lines anew. Do the same for every model that your branch added if it was started before December 24, 2026, when packing came in.

### How your model is checked

You build the model and commit it with its recipe and `blender/made.json`, which the build writes too. Nobody can read a `.glb`, so before merging, a maintainer reads the recipe, builds the model from it again, and merges only if both files are the same byte for byte. So commit only what `node blender/build.mjs` wrote, with Blender 5.3.1, after your last change to the recipe. A recipe makes shapes and nothing else: it opens no files, starts no programs and never uses the network.

If the pull request changes no model, you need no Blender, and no check asks for it.

### Commands that begin with a setting

Some commands in these guides begin with `NAME=value`, such as `ISLAND=your-island npm run scenes -- postcards`. That is how macOS and Linux write it. In PowerShell on Windows, set it first, and clear it when you are done:

    $env:ISLAND = "your-island"; npm run scenes -- postcards
    Remove-Item Env:ISLAND

## Make a change

1. Fork the repository on GitHub, clone your fork, and run `npm ci`. That installs exactly what `package-lock.json` names. Use `npm install` only to add or update a library.
2. Make a branch: `git switch -c my-new-piece`.
3. Run `npm run dev`, open http://localhost:5188 and make your change. The page reloads as you save.
4. Go through [Before you open a pull request](#before-you-open-a-pull-request).
5. Commit, push to your fork and open a pull request. Say what it does for the player, and add a picture if it can be seen.

`npm run lint` says which rule a change breaks and where. Please fix the code and leave the limits as they are. Code, data and documents are written in American English (color, center, meter), and `node --test tests/american.test.ts` says where one is not. A file stops at 600 lines, and some are close to it: put new code in a new file beside such a one.

To leave the commits that only changed the formatting out of `git blame`: `git config blame.ignoreRevsFile .git-blame-ignore-revs`. GitHub does it by itself.

Guides: [add a piece](docs/adding-a-piece.md), [add an island](docs/adding-an-island.md), [add a destination](docs/adding-a-destination.md), [add a landmark](docs/adding-a-landmark.md), [the figure and new characters](docs/the-figure.md), [improve the walk](docs/improving-the-walk.md), [add something to wear](docs/adding-an-outfit.md), [add a recording](docs/adding-a-recording.md), [change the engine](docs/changing-the-engine.md), [how each feature works](docs/how-it-works.md).

One pull request does one thing: it is reviewed sooner, and one that does several is sent back to be split. [Looking after the repository](docs/maintaining.md) says how pull requests are handled. Changes to `.github/`, `scripts/`, the packages and the other files listed in [CODEOWNERS](.github/CODEOWNERS) run with a maintainer's keys, and a maintainer usually makes such a change personally. Leave them out unless your change cannot do without, and say in the pull request why.

## Fixing a bug

Send one fix in each pull request.

1. **Find the code.** [Where things are](AGENTS.md#where-things-are) in AGENTS.md names the file for each job. For something on the screen, search `src/` for the words it shows, or for its class in the browser's inspector.
2. **Make sure it is a bug.** Look the feature up in the list in [docs/how-it-works.md](docs/how-it-works.md), read its file, and read the [Rules](AGENTS.md#rules): some things that look wrong are meant. If you still cannot tell, open an issue and ask. A report can be half right too, so go by what you see happen.
3. **Prove it first.** Before you change the game, write a test that fails because of the bug, beside the tests of the same feature. Most need no browser: `src/core` runs in Node, and `tests/page.ts` stands in for the page, so that what is in `src/ui` does too (`tests/hud.test.ts` is a short example). It lays nothing out: every box on it has the size zero unless the test gives it one. Where only the real page can show the bug, [write a scene](AGENTS.md#writing-a-scene). For a phone, `phone(page, log, 'four-forts')` in `tests/scenes/phone-help.mjs` opens an island on one, and `p.setViewportSize` makes it smaller.
4. **Make the smallest change that puts it right**, and leave tidying for another pull request.
5. **Run what is beside it**: your test file, and those of the same feature. If you wrote a scene, run that. Each takes seconds. `npm run groups -- changed` may name the whole engine for a change of one line: leave that to `npm run check`, once, at the end.
6. **In the pull request** say how to see the bug, why it happened, and which test failed before and passes now.

## Before you open a pull request

This is the one list of checks. The other documents point here.

1. `npm run format` tidies your code, in a few seconds.
2. `npm run check` runs the formatting check, the linter, the types and all the tests. It takes about 6 minutes on a recent laptop, nearly all of it the tests. While you work, run only what your change touches: one test file takes seconds (`node --test tests/search.test.ts`), and `npm run groups -- changed` names the groups of tests for the files you changed. For a file in `islands/` that is the whole engine: the guide for it names the few tests to run first. A new test file needs no registering, unless it is about one island, playing together or fighting: the end of [Writing a scene in AGENTS.md](AGENTS.md#writing-a-scene) says what to do then.
3. `npm run build` checks the types and makes the production build, in a few seconds.
4. If the change can be seen, play the scene for it and open the pictures in `shots/`: `npm run scenes -- finder`, or the scene your guide names. Most scenes take from a few seconds to a minute. All of them together take well over an hour, and nobody needs to run them all for one change.
5. If you changed the catalog or anything in `blender/`, build those models again and commit them with the source: `node blender/build.mjs parts:your-piece-id` for a piece. Commit `blender/made.json` with them: `build.mjs` writes down there what each model was built from. `node --test tests/made.test.ts` compares that with the scripts, without Blender, and names each model that you forgot and the command that builds it.
6. If you changed how a feature works, update the feature's own file in `docs/features/`, a line for each sentence: [docs/how-it-works.md](docs/how-it-works.md) lists the files. A new island or destination is described in a file of its own in [docs/places/](docs/places/README.md) instead.
7. Only if you changed `accounts/` or `relay/`: in `accounts/`, run `npm ci` once and then `npm test`, which needs Java 25 ([accounts/README.md](accounts/README.md)). In `relay/`, run `npm ci` once and see that `node server.ts` starts.

### What GitHub runs

GitHub runs these on every pull request, on Linux with Node 24, each after `npm ci`. They are in `.github/workflows/check.yml`.

| Job | What it runs |
|---|---|
| `lint` | `npm run format:check` and `npm run lint` |
| `tests (…)` | All the tests, each group of `tests/groups.mjs` on a computer of its own and the largest in parts: `npm run test:group -- engine 1/2`. `groups` reads the list for them |
| `test` | Whether `lint` and every one of the tests passed |
| `build` | `npm run build`: the types, then the production build |
| `scenes` | Four scenes in a real browser, without a graphics card: `discover` and `drive`, and `build` and `phone-islands`. If one fails, its pictures are kept with the run for a week |
| `accounts` | In `accounts/`: `npm ci` and `npm test`, with Java 25 |
| `relay` | In `relay/`: `npm ci`, then it starts `node server.ts` and asks it whether it is up |

Steps 2 and 3 above are the same as `lint`, `test` and `build`. The others run whatever you changed. None of them needs a password, the recordings or Blender, so they run the same for a pull request from your fork. Build and commit the model of a new piece before you send it: without it `test` fails.

On Windows, some tests of the relay and the Discord bots fail because they expect macOS or Linux. If those are the only ones, send the pull request: the run on GitHub decides.

### When a test you never touched fails

First run that file by itself. If it passes, the computer was probably busy: some tests measure time. If it still fails, put your change aside with `git stash -u`, run it again, and bring your change back with `git stash pop`. If it fails without your change too, leave the test as it is and say so in the pull request, with the message. Some have a reason of their own:

- **A test whose name ends in `-fuzz`** tries hundreds or thousands of spoiled or unlikely things, chosen by a seed that is the same on every run. The message names the seed and what was tried. The top of the test file says how to run it again, and how to try others with another seed: `FUZZ_SEED=7` or `SEED=7` before the command. A new piece or destination changes what is tried, so it can bring out a fault that was there before you: if it has nothing to do with your change, say so in the pull request, with the message.
- **`saves-kept`** loads what the launch build saved, from `tests/fixtures/saves/launch/`. If it fails, players would lose something: fix the code. **Never change those files or make them again** ([why](tests/fixtures/saves/launch/README.md)).
- **`destinations` or `npm run places`** may refuse a file that looks right in the game. A piece in `builds` or in a build to find must hold on to a stud of the ground or of a piece listed before it, and the message says which piece does not.
- **A `soak` scene** plays the same round again and again and fails when the page keeps more after each. Something your change makes is not let go of: `dispose` of it, or take its listener away. These scenes take minutes, and GitHub does not run them.

## Using a coding agent

Go ahead. Point it at [AGENTS.md](AGENTS.md); Claude Code reads it by itself. You are still the author: play your change and read what the agent wrote before you send it. Say in the pull request that you used one, which checks it ran, and what you looked at yourself.

## Only send what is yours

Snapyard's code is under the [AGPL, version 3](LICENSE), and its models, its pictures and the recordings that contributors bring are under [CC BY-SA 4.0](LICENSE-ASSETS). By sending a pull request you agree that your work is too. It stays yours.

Send only work you made or have the right to share, and say where anything else came from and under what license. That includes models, sounds and pictures made with AI tools, whose terms differ. Models, pictures and recordings from elsewhere must be public domain, CC0, CC BY 4.0 or CC BY-SA 4.0: nothing marked non-commercial or no-derivatives. Add it to [CREDITS.md](CREDITS.md). Do not copy toy brands, films or other games.

**You can bring your own recordings**, sounds and songs alike: [Add a recording](docs/adding-a-recording.md) says how. Not from a tool or a library whose terms forbid giving the files away. That is exactly why the maintainers' own music and recorded sounds are missing from your copy: they were made with a paid tool that does not allow it. A sound made with an AI tool is welcome when that tool's terms allow an open license: check them, and say which tool. Take nothing from a game, a film, a song or a sample pack that does not allow it, and use no voice of a real person but your own, nor an imitation of one. Keep it gentle. A maintainer listens to every recording before it is merged.

Without the maintainers' recordings the scenes `music` and `sound` are skipped, which is normal. If you would like a sound and cannot make it, [ask for it](docs/adding-a-destination.md#ask-for-a-sound).

## Reporting a bug

If it could be used against other players or the relay, do not open an issue: see [SECURITY.md](SECURITY.md).

Open an issue with what you did and on which island, what happened, what you expected, your browser and computer or phone, and the build, which is the number in a corner of the screen while you play. If you want to fix it yourself, see [Fixing a bug](#fixing-a-bug). For a build that misbehaves, a picture helps a lot.
