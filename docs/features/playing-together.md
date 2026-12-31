# Playing together

Choose **Friends** in the menu.
If accounts are enabled, choose the **Together** tab for a link or stay on **Friends** to find a username.
Friends who are online appear first.
**Open my island** or **Open my game** gives you a link.
Whoever opens it is on your island with you, up to four players.
Messages travel over a `Wire` (`src/net/wire.ts`), and nothing else knows how.
There are two kinds:

- `src/net/tabs.ts` joins tabs and windows of one browser, with no server.
  A plain `npm run dev` uses it.
- `src/net/relay.ts` joins computers through the relay in `relay/`.
  The page uses it when it is built with `VITE_RELAY` set to the relay's address.

Building on this are [friends](friends.md), [parties](parties.md) and [Discord](discord.md).

## Who does what

- **The host has the only real simulation.**
  Builds, vehicles and worms move there.
  A guest's `Sim` has a `mirror` and copies: loose builds go where the host says, about a tenth of a second late, so there is always somewhere to move them smoothly toward.
- **Everyone walks on their own computer**, so walking never waits for a message.
  Each player sends their `Stance` (`src/core/other.ts`) as a compact array of integers whenever it changes (up to 30 times a second), and the others draw it as an `Other`.
  On a moving build it is measured from that build, so riders stay put on it.
  Their steps are not sent: each computer works them out from where the others are, and evens out places that arrive late ([Other players](../the-figure.md#other-players)).
- **Changes to the world are plain data.**
  Whatever a player does is an `Act` (`src/core/act.ts`).
  A guest's act goes to the host, which checks it like anything else from a stranger and does it or says why not.
  Rules about who may do what belong there.
  A guest may ask for only so much at a time, and can add nothing to a world of 4,000 pieces or more, so that the whole world always fits in one message (`src/net/budget.ts`).
  The host also measures how long it works for each guest, and refuses more once that passes two seconds, and then a fifth of the time (`src/net/effort.ts`).
  A guest whose line breaks over and over waits for the next copy of a big world, so that the others go on seeing things move.
  A guest's page leaves a world bigger than any island is, and says so (`src/net/ceiling.ts`).
  It also leaves when it cannot read the world it is sent on arriving, or a change to it later, because the two worlds would differ, and says that the versions do.
  So whatever an honest host can send has to pass those checks: `tests/honest-host.test.ts` plays every kind of game and holds each message against them.
  A vehicle whose driver has not been heard from for a second and a half is driven by nobody until they are back.
- **The world ends** 3.8 km from the middle and 3 km up (`src/core/edge.ts`).
  The host takes from a loose build only the speed that would carry it further, and puts back what has got past the end or under the ground.
  Nothing falls or flies for ever, so no place, however reckless the player, is beyond what a guest's checks let in.
- **Pieces need no network code.**
  The host compares each part with what it last sent and passes on the difference (`BuildWorld.describe` and `patch`).
  If a new feature gives a part something new to remember, add it to `PartState` and to `signOf` in `src/net/changes.ts`, and (if it changes without bumping `build.revision`) to the pieces that `read` there looks at every time.
- **Undo is each player's own.**
  It will not bring a piece back into a place somebody else has built in since.
- **The world does not stop** for the host's menu or a hidden tab.
  Browsers stop drawing hidden tabs, so `Ticker` keeps time in a worker.
- **Battles** (`src/net/battle.ts`, `battle-host.ts`, `battle-guest.ts`): a guest takes over a hero from a bot, and a bot has it back when they leave.
  Their own hero moves, swings and jumps on their computer at once, by the same `moveHero` as everywhere.
  Fifteen times a second the host says how everybody stands, and it alone decides who is hurt; `Battle.copied` marks a copy, and `Battle.me` says who plays at this computer.
  Guests send where their hero is and what their hands do.
  Presses are counted, not sent as events, so none is lost or heard twice.
  A knock from somebody else is acted out by the player's own computer.
  `Character.lead` is how a figure is moved from elsewhere.
- **Matches** (`src/net/match.ts`): a guest takes over a bot's plot with all that stands on it.
  Building goes the usual way; what is added is the clock, the points and the catapults.
- **Public:** the owner of an open world can turn on Public, or press P in the lobby of a battle or a siege (`src/ui/lobby.ts`), and it shows up under Open games on everybody's menu until it is full (`src/ui/games.ts`: how many there are, and a window to choose one by type or host another; `hostOn` in `src/game/together.ts` goes to an island and opens it for everyone in one step).
  The host writes a few words about it, which the relay passes on unread, and `publicGames` in `src/game/rooms.ts` checks them, because a stranger chose them.
  The owner can also remove somebody, and the relay keeps that browser out of that world.
  Everybody in one house has the same internet address, so it only goes by that for callers who do not say which browser they are.
- **Players on each island.**
  The Open games button counts joinable rooms.
  The island cards count players, including hosts and people in full public games.
  Private or solo games have no listing.
  In tab mode the numbers cover this browser only.
  With a relay they cover that relay.
  The page asks as the menu appears or the window opens, and then every 30 seconds while either can be seen and the tab is not hidden.
  The relay makes one answer a second for everybody and sends it zipped.
  The relay can answer a directory request with player totals grouped by island for full or excess rooms, without showing their links or names.
  Older relays only list rooms with space.

`VERSION` in `src/net/messages.ts` goes up once for each publish in which an older page would misunderstand something, and whoever publishes raises it: `relay/aws/site.ts` runs `scripts/raise-version.ts --check` and refuses to build when a new piece, color, emote, foe or field of an island has no new number yet.
[Change the engine](../changing-the-engine.md#sending-something-new) says when an older page would, and which files something new goes in.
`tests/host-*.test.ts` and `tests/guest-*.test.ts` hold one end of the line and look at each word that the other says.
`tests/together.test.ts` plays a host and guests in one program; the `together` scene does it in two real pages, and `online` in two separate browsers with a slow line that breaks.
For battles and matches it is `tests/friends.test.ts`, and the scenes `rivals`, `allies` and `duel`.
The files `tests/relay-*.test.ts` test the relay by itself, and `tests/relay-load.ts` load-tests it with recorded traffic from the game.
`node scripts/relay-load.mjs` steps up the players until the relay on this computer has enough of them, and shows what a player is told when there is no room.
A guest is not a passenger yet: one seat works each vehicle.
