# Friends

**Friends** (`src/net/accounts.ts`, `src/game/friends.ts`, `src/ui/friends.ts`): somebody who signs in takes a username that nobody else has, asks others to be friends, sees which are online and invites them.
It is there when the page is built with `VITE_FIREBASE`.
An invitation only carries the code of the link, or the id of a party; the game itself still goes over the relay, which knows nothing of accounts.
So a name seen in a game is no proof of who it is: only the Friends page is.
