# Parties

**Parties** (`relay/parties.ts`, `src/net/party.ts`, `src/game/party.ts`): a link of the form `?party=<id>&island=<island>` brings people together who then stay together from game to game.
Whoever makes the link makes up the id, which is long and random, and the relay hears of it when the first of them comes.

- Everybody in a party has a second line to the relay beside the one to the world.
  On it they hear who leads, which island the party is on, and the code of the leader's world once it is open.
  The page asks this before it loads an island, because the island in the link is only the first one.
- The first to come leads and hosts.
  Four can be in a party.
  A fifth begins another one under the same link, which goes its own way.
- When the leader starts another island, the relay closes the old world and tells everyone.
  Each page loads again by itself and goes to the leader's new world.
  The relay keeps their places for 90 seconds meanwhile (`moving` in `relay/options.ts`).
- When the leader leaves, whoever has been there longest leads, and opens a new world on the same island.
  The relay waits 5 seconds for a page that was closed or loaded again (`brief`), and 30 for somebody whose line was cut (`grace`).
- A party plays in one of its leader's worlds, and what it builds is saved there, for the next time they play.
  The leader is asked which before anybody can come in (`src/game/realm-party.ts`), once in each party and only on islands that are kept.
  Without an answer in 30 seconds it is a new world, never one that the leader made: at the most worlds, the one that an unanswered party had before is used again, so there is never more than one beyond the most.
  The party's world is open in the leader's tab for as long as they are in the party.
  Afterwards, and in any other tab, it is the world from before.
  Whoever has one world, with nothing in it but what the game put there (`src/game/fresh.ts`), is not asked.
  Members see whose world it is, not its name, and nothing of it is saved in their browser.
- Whoever the leader removes stays out of every party of that link while that party lasts.
  When the last has left, the relay forgets the party.
- Somebody who comes by the code of a party's world, from Open games or an invitation, takes one of the four places but does not travel with the party.
- **Invite to party** on a friend's row of the Friends page starts a party where there is none: the page makes up an id (`src/net/party-id.ts`), loads again as the party's first, and asks the friend from there, because an invitation is taken back when the page that sent it goes.
  In a party every invitation is into the party.
  It carries the party's id where another carries the code of a world: an id is twenty letters and a code ten, so the two are never taken for each other.
- The leader can hand the party to another member: **Make leader** by their name under Together, at the main menu only, because every page loads again.
  The relay hears it on the line of the leader's world (`l<guest>`, `hand` in `relay/parties.ts`), closes that world, and the new leader opens the island in a world of their own.
  Whoever led is next in line.
  Somebody who is in the world by its code and not of the party cannot be made leader.
- Nothing of a party is ever added to or taken from what its members have of their own, nor from the leader's other worlds or anybody's saved builds.
  What was built under one leader stays in that leader's world, and is there again if they lead again.

`tests/parties.test.ts` has the relay's side of this, and the scenes `party`, `partyfull`, `partygames`, `partylead`, `worldsParty` and `friendsParty` play it in real pages.
