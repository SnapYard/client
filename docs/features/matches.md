# Matches

An island with a `match` in its file is for playing against others.
`src/core/match.ts` runs what every such game shares: four places, each a player or a bot; the lobby; Ready; building against the clock with the same money for everyone; best of three; and putting your last fort back up.
`refuses` is asked by `act` before anything changes, so nobody can build on another plot, overspend or build once time is up.
A piece costs one coin for each stud of a brick (`price`), and removing it gives the coins back.
A player can keep up to three forts and [bring one back](kept-forts.md) in any later match.

With fingers there is no walking about while you build.
`src/game/board.ts` gives the whole screen to your plot, seen from above, from the front or from the back, and nothing you do turns the view.
A tap puts the piece where you touch.
Sliding lifts it above the finger until you let go, and letting go outside the plot puts nothing down.
Views from the side look down a little, because studs seen level could not be built on.
`src/ui/board.ts` has the buttons; the pieces are the usual bar, moved under the thumb.

Firing with fingers happens on a map of all the plots (`src/game/sling.ts`, drawn over by `src/ui/sling.ts`).
You pull back anywhere on the screen and let go; twice the pull throws twice as far, steeply or flat as you choose.
While you pull, the map shows the whole of the way the boulder will go and where it will come down: `Siege.flight` in `src/core/siege.ts` works that out step by step as the flight itself is, as far as the first piece, ground or sea in its way.
From straight above a climbing rock comes nearer, so the band is wider where the rock is higher.
The map also shows where the last shot flew, where it came down and how far you had pulled.
It works those out from where the boulders are, because that is all a friend’s computer is told.
Once a shot is away, the camera goes to the island it is bound for until the damage is done, and whoever is out of the round picks an island to watch.

What happens after the building is up to a `Rules` object.
`src/core/siege.ts` is the first: each player guards a golden frog and fires a catapult at the rest.
Pieces knocked off your fort earn you their price while your frog is in.
Whoever last hit your plot when the frog goes takes all your points.
In a siege `build.rules.brittle` and `most` make walls break more easily and more pieces come off at once; everywhere else they stay at 1 and 5.
Bots aim with the same physics as you, then miss by an amount that depends on their level and shrinks with each shot at the same target.

Pieces marked `game` in the catalog, the frog and the boulder, are never for sale and cannot be placed outside a match.
Friends can take the bots' places.
