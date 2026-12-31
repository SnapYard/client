# Discord

**The Discord bot** (`discord/`) answers `/play` with the link of a [party](parties.md) for everybody in a voice channel.
It never talks to the relay.
It can also post a YouTube channel's new videos (`discord/videos.ts`).
A second program, `discord/steward.ts`, keeps points for what people do in one server and gives the roles of its tiers; its rules are data, in `discord/layout/points.json`.
Its parts are in `discord/steward/`.
[discord/README.md](../../discord/README.md) has the rest.

**Inside Discord** (`src/discord/`).
Discord can show the game in a frame, as an Activity, to everybody in a voice channel.
`frame.ts` sees that at the very start, from the address and from being in a frame, and gives the page the address of a party named after the Activity's `instance_id`.
From there on it is a party like any other.
The relay is reached through Discord's proxy at `/relay`, and `relay/discord.ts` tells the players apart by what that proxy signs.
Accounts, the list of open games, full screen and links to copy are left out there.
The page speaks to Discord when it is built with `VITE_DISCORD_APP`, the number of a Discord application: see [discord/README.md](../../discord/README.md#inside-discord-the-activity).

**Links from Discord** (`src/game/connect.ts`, `src/ui/connect.ts`, `src/net/discord.ts`): `?connect=discord` opens the Friends page and asks whether to connect the player's Discord.
`?befriend=<name>` asks whether to send that person a friend request.
Neither does anything until the player presses, and the question waits while somebody signs in, makes an account or has their phone load the page again.
Closing the page is a no.
Discord sends the player back to `connect.html`, which hands its answer to the game that asked, or starts one if that is gone.
**Discord** under Friends, Account shows how things are.
The server's side is in [discord/README.md](../../discord/README.md#connecting-accounts).
It is there when the page is built with `VITE_DISCORD`, the address of that server.
