<h1 align="center">Snapyard</h1>

<p align="center">
  <strong>A free brick-building game in your browser.</strong><br>
  Snap a car, a boat or a flying machine together, drop it off its jack and take it out into the world.
</p>

<p align="center">
  <a href="https://snapyard.org"><img src="docs/pictures/button-play.png" width="190" alt="Play now at snapyard.org"></a>
  &nbsp;
  <a href="https://discord.gg/N8ZuJ9KkhG"><img src="docs/pictures/button-discord.png" width="190" alt="Join the Discord"></a>
  &nbsp;
  <a href="#contribute"><img src="docs/pictures/button-contribute.png" width="190" alt="Contribute"></a>
</p>

<p align="center">
  No account. Nothing to install. On a computer or a phone.
</p>

<!-- TRAILER: when the video is public, put a "Watch the trailer" picture that links to it here, above or in place of the picture below. -->

<p align="center">
  <a href="https://snapyard.org"><img src="docs/pictures/worm.jpg" width="100%" alt="A giant hoopworm charges across a desert of tan studs, dust flying, its round mouth wide open and ringed with brick teeth"></a>
</p>

Ride a giant hoopworm across the desert. Land on an eagle in flight. Hold a castle against giants, wall in a golden frog before the catapults start, or run a touchdown in a full stadium. Go alone, or bring friends. Bots fill the empty spots in battles.

The physics are real. Cars weigh what cars weigh, wheels need suspension, and a flyer that loses a lift core banks toward the damaged wing.

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/pictures/buggy.jpg" width="100%" alt="A builder in a yellow helmet watches a see-through red door find its place on a red buggy on a jack"><br><strong>Snap it together, piece by piece</strong></td>
    <td width="50%" align="center"><img src="docs/pictures/eagle.jpg" width="100%" alt="A figure under a round glider comes down on the back of a giant eagle above the woods of Green Isle"><br><strong>Land on a giant eagle</strong></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/pictures/emberkeel.jpg" width="100%" alt="A black and gold steamship sails out of a stone arch with a glowing forge behind it"><br><strong>Win the Emberkeel from the Cinder Forge</strong></td>
    <td width="50%" align="center"><img src="docs/pictures/windhover.jpg" width="100%" alt="A blue and gold aircraft shaped like a bird of prey skims the sea in front of the white gate of Kestrel Rock"><br><strong>Fly the Windhover off Kestrel Rock</strong></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/pictures/sunbarque.jpg" width="100%" alt="A white and gold barge hovers over the desert sand while a giant worm passes behind it"><br><strong>Hover past a worm in the Sunbarque</strong></td>
    <td width="50%" align="center"><img src="docs/pictures/frog.jpg" width="100%" alt="A golden frog with a crown sits inside a half-built wall of blue and white bricks"><br><strong>Wall in your golden frog on Siege Isles</strong></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/pictures/flag.jpg" width="100%" alt="A knight in blue carries the flag at a run, with the red, yellow and green knights close behind"><br><strong>Run for it with the flag in Four Forts</strong></td>
    <td width="50%" align="center"><img src="docs/pictures/giant.jpg" width="100%" alt="A huge armored giant with glowing eyes towers over a wizard and a ranger at a castle wall"><br><strong>Face the giants at Beacon Keep</strong></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/pictures/touchdown.jpg" width="100%" alt="A football player in blue holds up the ball as confetti falls in a full stadium"><br><strong>Take it into the end zone at Blitz Bay</strong></td>
    <td width="50%" align="center"><img src="docs/pictures/canyon.jpg" width="100%" alt="A red car with a parcel on its roof flies off a ramp and over a canyon"><br><strong>Jump the canyon at Rivet Works</strong></td>
  </tr>
</table>

## Where to go

**Explore and build**

- **Green Isle**: build cars, boats and flying machines at the garage and take them out. Come down on a giant eagle and race it through the rings.
- **Amber Reach**: a desert with hoopworms. Glide onto one, grab the ropes and race it through the arches.

**Sail, fly or ride there.** Each has somebody to ask you for help, a puzzle to build your way through, and something worth having behind its door.

- **Volcano Island**: in the sea off Green Isle. Fill the casting floor of the Cinder Forge and win a ship, the Emberkeel.
- **Kestrel Rock**: also off Green Isle. Raise the great shutter of the Skyworks with balloons and lift stones and win an aircraft, the Windhover.
- **Sunstone Temple**: ride a worm there from Amber Reach. Connect the sun-stones with light and win a hovering barge, the Sunbarque.

**Battle and play**

- **Siege Isles**: build a fort around your golden frog, then fire your catapult at the other players’ forts while they aim at yours.
- **Four Forts**: one flag, four players, no teams. Grab it and get it back to your own fort.
- **Beacon Keep**: four heroes hold a castle against seven waves, giants included.
- **Training Ground**: the same four heroes in an open arena, with four gates and five waves.
- **[Blitz Bay](docs/blitz-bay.md)**: 11-on-11 football on a 100-yard field, from Quick Play to four full quarters. Up to two friends per side, with bots in the other positions.
- **[Rivet Works](docs/engineering.md)**: nine engineering jobs with a limited tray of parts. Fit a suspension, span a canyon or build a rescue boat, alone or with friends.

## Made with AI agents, open to everyone

One person made this whole game by directing AI coding agents. Now the source is open, and anybody can add to it: a piece, an island, a creature to ride, a new game mode. **Or change the engine itself.**

**The pull request is the proposal.** Build what you have in mind, with or without an AI agent of your own, and send it. [Contribute](#contribute) has the way in, and [CREDITS.md](CREDITS.md#made-with-ai) says which music, voices and sounds were made with AI.

## Play it from source

![Green Isle’s workshop with a builder, a red roadster, an antigravity plane and two garage bays](docs/pictures/yard.jpg)

You need [Node.js](https://nodejs.org), in the version that [CONTRIBUTING.md](CONTRIBUTING.md#what-you-need) names.

    git clone https://github.com/SnapYard/client.git snapyard
    cd snapyard
    npm ci
    npm run dev

Open http://localhost:5188. Pick a picture in **Popular Islands**, or scroll down to search all islands. **Controls** shows how to play your pick. **Start** takes you there. Your builds are kept in your browser.

- **Try the garage.** Walk straight ahead and stop at the entrance. Press **F** to build a roadster or **H** for a dune buggy. Press **F** to get in, **C** to repaint and **G** to lower the lift. Drive back in and stop to repair crash damage with **G**.
- **Fly.** Stand by the aircraft and point at it. Press **F** to release it and **F** again to pilot it. Tap **2** to take off, steer with **A** and **D**, and hold **W** for the nose propeller. Hold **3** as well to fire the tail rocket. Tap **2** again to land. Leave **4** on to cushion the landing.

To try it with two players, choose **Friends** in the menu, select **Open my island**, and open the link in a second window. To play from two computers on one network, run `npm run relay` and `npm run dev:online` in two terminals, open the Network address it prints on both, and share the link from there.

## Contribute

For a first change, choose **Contribute** on the opening screen or open the [beginner guide](http://localhost:5188/contribute.html) while the game is running. It walks you through setup, working with a coding assistant and sending a pull request. You can also download a [Snapyard skill](docs/skills/snapyard-contributor/SKILL.md) there.

Changes to the engine are as welcome as new islands: a creature to ride, a new kind of machine, better physics. So are pieces, clothes, fixes and ideas. **[CONTRIBUTING.md](CONTRIBUTING.md)** covers setting up, the [checks to run](CONTRIBUTING.md#before-you-open-a-pull-request) and sending a pull request. You need Blender only to add or change a model: islands, destinations and engine changes do [without it](CONTRIBUTING.md#do-i-need-blender).

| Make something | Change something | Find your way |
|---|---|---|
| [Add an island](docs/adding-an-island.md) | [Change the engine](docs/changing-the-engine.md) | [CONTRIBUTING.md](CONTRIBUTING.md) |
| [Add a piece](docs/adding-a-piece.md) | [Fix a bug](CONTRIBUTING.md#fixing-a-bug) | [How each feature works](docs/how-it-works.md) |
| [Add a destination](docs/adding-a-destination.md) | [Add something to wear](docs/adding-an-outfit.md) | [AGENTS.md](AGENTS.md), for coding agents |
| [Add a landmark](docs/adding-a-landmark.md) | [Add a recording](docs/adding-a-recording.md) | [Ask on Discord](https://discord.gg/N8ZuJ9KkhG) |

New islands are plain data files, and most new pieces are a few lines, so both are good first contributions. Large ones are as welcome: build it and [send the pull request](CONTRIBUTING.md), without asking first.

Working with a coding agent? It should read [AGENTS.md](AGENTS.md), which has the layout, the rules and the checks to run. Claude Code picks it up through `CLAUDE.md`.

## License

Copyright (c) 2026 The Snapyard contributors.

[![Code: AGPL-3.0-only](https://img.shields.io/badge/code-AGPL--3.0--only-0f7f5f)](LICENSE) [![Models and pictures: CC-BY-SA-4.0](https://img.shields.io/badge/models_and_pictures-CC--BY--SA--4.0-4a57d8)](LICENSE-ASSETS)

In short, and the licenses themselves are what counts: play it, change it, share it, even charge for it. If you pass on a changed version, or let others use one over a network, offer them its source under the same terms. If you use the models, pictures or contributed recordings, give credit and share your changes to them the same way.

<details>
<summary><strong>What is under which license, hosting your own version, and why our music is not included</strong></summary>

- **Code**, which is everything not listed below, including the relay, the islands and the scripts in `blender/` and `audio/`: [GNU Affero General Public License, version 3 only](LICENSE) (`AGPL-3.0-only`).
- **Models, pictures and the recordings that contributors brought**, in `public/assets/`, `src/ui/previews/` and `docs/pictures/`, and the icons in `public/`: [Creative Commons Attribution-ShareAlike 4.0](LICENSE-ASSETS) (`CC-BY-SA-4.0`). A recording in `public/assets/open-sounds/` that came from elsewhere keeps the license that [CREDITS.md](CREDITS.md) names beside it.

The menu links to the source, as the code's license asks of anyone who hosts the game. If you host a changed version, put the address of your own source in `repository` in `package.json`, and the link follows.

The maintainers' own music and recorded sounds are not in this repository and not under these licenses: they come with the game where we publish it, and are not free to reuse, because the tool that made them does not allow it. The game runs without them, and the songs button stays hidden on an island that has only their songs. [CREDITS.md](CREDITS.md) says where everything came from. The libraries and fonts keep their own licenses, which `npm run build` gathers in `licenses.txt` for the site.

</details>
