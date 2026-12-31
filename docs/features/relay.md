# The relay

The relay passes messages on without looking inside them and stores none of them.
It gives out the codes in links, keeps a lost player's place for 30 seconds, limits how much anyone can send, and skips frames marked droppable when a receiver falls behind so stale positions never pile up.
Every 5 seconds it says a word to each side (`.` and how long the line may be silent): a line can go dead without closing, so whoever hears nothing for that long calls again.
Its log has why each connection ended.
A fault that one connection brings out closes that connection alone (`relay/guard.ts`).
Messages lost in a dropout are never sent again: `gap` tells both sides, and the host sends the guest the whole world afresh.
That world counts toward the guest's share of the day's traffic, not the host's, and somebody who comes back too often waits a few seconds for their turn (`COMEBACKS` in `relay/seats.ts`).

To change the relay, these are the places:

| What | Where |
|---|---|
| Another reason to turn somebody away | An entry in `REASONS` in `relay/refusals.ts`, with its code and its name on the dashboard, and a line that gives it: in `noWorld` or `noSeat` there, or in `come` in `relay/parties.ts` |
| Something new for a host to say to the relay | A function in `WORDS` in `relay/rooms/host-says.ts`, by its first letter |
| Another kind of caller, beside host, guest and member of a party | An entry in `welcomes` in `relay/rooms.ts`, and a file beside `relay/parties.ts` |
| A limit on calls or requests | `relay/door.ts`, with the number in `relay/options.ts` |
| When a slow, silent or greedy connection is cut off | `relay/rooms/lines.ts`; `relay/slow.ts` for one that is only slowed down |

`tests/relay-order.test.ts` has what the relay says to whom, in order, and `tests/relay-gone.test.ts` that nothing is left of anybody who has gone.
Pages of an older version play on the same relay, so what it says today must stay as it is.

**A full day** (`relay/day.ts`, `src/net/full.ts`): the relay sends at most 60 GB a day (`daily` in `relay/options.ts`).
When nine tenths of that are gone it lets nobody new in, and those who are playing go on.
At the end it closes every world until the next day begins.
It closes a line for either reason with the code for busy and the words `day <hours>`, from which the page tells players when shared play returns.
An older page says that the relay is busy.

**The relay's dashboard** (`relay/status.ts`, `history.ts`, `watchers.ts`, `dashboard.ts`): `npm run relay` and then http://localhost:5190/status shows how the relay is doing.
`status.ts` gathers numbers once a second and knows nothing of who sees them.
`watchers.ts` reads the list of addresses that may, and everybody else gets the answer of an unknown address.
The page is in `relay/dashboard/`: `page.mjs` asks for the numbers, and each file in `panels/` draws one part of it.
Its files reach the browser as one script, which `joined.ts` makes, so another panel is a new file there, a line in `page.mjs` and a section in `page.html`.
[relay/aws/README.md](../../relay/aws/README.md#the-dashboard) says how to use it on a server.

**Cells and the router** (`relay/router.ts`, `relay/router/`, `relay/cell.ts`): a relay can be one of several, each a cell, with a router where the relay stood.
It is there so that a new version of the relay can start beside the old one, which goes on until its games are over.
`npm run relay:cells` does that on one computer, and [relay/aws/README.md](../../relay/aws/README.md#cells-not-live-yet) says where it stands for a server.

- Every world and every party lives on one cell.
  The page says what it wants in its first words and not in its address, so the router lets a caller begin with the cell that takes what is new, reads those first words and nothing after them, and moves the caller to the cell that has their world or party if that is another one.
  From then on it copies bytes both ways and understands none of them.
- It asks the cells who has a code or a party's link, on a path that a cell answers only to a caller on its own computer who knows the secret (`/cell/` in `cell.ts`).
  Two who come for the same new party at the same instant share one such question and one answer (`where` in `router/cells.ts`).
- A cell that drains begins no new world and no new party, and tells whoever asks to call again (`AGAIN` in `relay/options.ts`), which the router answers with another cell.
  Its worlds can still be joined, and its parties go on to their next island there.
  It stops by itself when the last has gone, or after `DRAIN_MINUTES`.
- The router keeps nothing that it could not ask the cells again, but for the dashboard's history, which it writes where a relay by itself writes it.
  What a relay counts for each address and for each day, each cell counts by itself.

The `tests/relay-router-*.test.ts` files, `tests/relay-cell.test.ts` and `tests/relay-roll.test.ts` have all of this, with real cells and a real router.
