# Snapyard on Discord

There are two bots, each an application of its own with a token of its own:

- **The play bot** is for everybody. Any server can add it, and `/play` in a voice channel gives everyone there a link to the same game. It is the only one that runs all the time.
- **The management bot** is for one server: yours. Its token is only on your own computer, where `discord/manage.ts` uses it to set the server up and look after it. That tool does not stay connected. `discord/steward.ts` does, as the same bot, while you leave it running: it keeps the points that lead to the server's tiers, and answers its commands there.

All of them are plain Node programs with nothing to install. No token is ever printed, and none belongs in this repository.

## The play bot

### Its application

Make one in the [Developer Portal](https://discord.com/developers/applications), with:

- **Installation**: both Guild Install and User Install. Guild Install has the scopes `bot` and `applications.commands`, with the permissions View Channels, Send Messages, Send Messages in Threads and Embed Links. User Install has `applications.commands`.
- **Bot**: Public Bot on. Presence, Server Members and Message Content all off: it asks Discord only for servers and for who is in which voice channel.
- **General Information**: leave Interactions Endpoint URL empty, because commands arrive over the bot's own connection.

Set `DISCORD_PLAY_APP` to its number, the Application ID on **General Information**. The bot and the tool look at which application a token is for, and without the number they say that it is missing and stop. No application's number belongs in this repository: Discord's terms do not allow it in open source. The same number goes to three more places, each by a setting:

| Where | Setting |
| --- | --- |
| The game's pages, when they are built | `VITE_DISCORD_APP`. See [Inside Discord](#inside-discord-the-activity) |
| The relay on your own computer | `DISCORD_APP`. The bot takes it from there too if `DISCORD_PLAY_APP` is not set |
| `relay/aws/deploy.mjs`, for the relay and for the site | `SNAPYARD_DISCORD_APP` |

### Its token

On the Bot page, press Reset Token. Put what it shows in a file that only you can read, outside this repository:

    mkdir -p ~/.snapyard && chmod 700 ~/.snapyard
    (umask 077; pbpaste > ~/.snapyard/play-token)       # after pressing Copy; elsewhere, use an editor
    export DISCORD_TOKEN_FILE=~/.snapyard/play-token

Whoever has the token is the bot. If it may have been seen, press Reset Token again.

### Trying it

    export DISCORD_PLAY_APP=<your application's number>
    export DISCORD_HOME=<your server's number>      # Discord's settings, Advanced, Developer Mode; then right-click the server, Copy Server ID
    node discord/manage.ts commands --here          # its commands, in your server only, at once
    node discord/bot.ts                             # Ctrl+C stops it

Add it to your server with the link on its Installation page. Join a voice channel and type `/play`. To try the game on your own computer as well, run `npm run relay` and `npm run dev:online`, and start the bot with `SNAPYARD_SITE=http://localhost:5188`.

When it works, `node discord/manage.ts commands` registers the commands everywhere, and `commands --away` takes your server's own copies out again, or it would show both. That is needed again only when the commands or the list of islands change. **A new island** needs no change here: the bot reads the names in `islands/`. Send the bot again and register the commands again, so that Discord offers it.

| Setting | |
| --- | --- |
| `DISCORD_TOKEN_FILE` | The file with the play bot's token |
| `SNAPYARD_SITE` | Where the game is. `https://snapyard.org` unless you say otherwise |
| `SNAPYARD_SOURCE` | Where its source is. `/snapyard` has a button for it once this is set |
| `SNAPYARD_FIREBASE_FILE` | The game's Firebase settings, for connecting accounts. Without it that is off |
| `SNAPYARD_LINKS` | The file that connected accounts are kept in |
| `SNAPYARD_LINK_PORT` | Where it listens for the game's pages, on this computer only. 5197 unless you say otherwise |
| `DISCORD_PLAY_APP` | The number of the play bot's application. It does not start without. On the relay's server it is `DISCORD_APP` in `/etc/snapyard/activity` |

### What it does

- `/play` in a voice channel posts one message in that channel's own chat, which mentions each person there, says which game it is, and has the button **Play together**. Bots are never mentioned, and neither is anybody who is not in the channel.
- Anywhere else, or where it cannot write, it answers in place with the same button and does not claim that anybody was told.
- It calls a channel only for somebody whom the server lets be heard there and lets write where they typed the command. Somebody in the audience of a stage, somebody the server has silenced, and somebody who may only read that channel get the link in place and nobody is mentioned. A server's own rules are not got round by way of the bot.
- One invitation in half a minute for each voice channel, and five in five minutes for each person.
- `/link`, `/unlink` and, in the menu that opens on a person under Apps, **Add Snapyard friend**: see below. Their answers are only for whoever asked.
- It writes nothing about anybody to disk but the accounts that people connect. Who is in which voice channel is in memory while it runs. Its log has counts and why its connection dropped.

The link is `?party=<id>&island=<island>`. The bot makes up the id and never talks to the relay: [Parties](../docs/features/parties.md) says what happens then.

### Connecting accounts

People can say that a Discord user and a Snapyard account are the same person. Then others can find them: **Add Snapyard friend** gives a button that opens the game, and the game asks before it sends an ordinary friend request. There is one friends list, the game's own.

`link/` has all of it. Nothing in it needs a secret:

1. The game's page makes up a `state` and a `verifier`, keeps both in that browser, and opens Discord's own page, which asks for `identify` and nothing more.
2. Discord sends the player back to `connect.html` with a code. The page passes it on only if the `state` is the one that this browser made up.
3. The game sends the code, the `verifier` and the player's Firebase ID token to `/discord/connect`. `link/google.ts` checks the token against Google's published keys, and reads the player's name from the database as they themselves. `link/exchange.ts` turns the code into a token, which Discord allows without the client secret because of the `verifier` (PKCE), and asks whose it is and for which application. That token is used once and kept nowhere.
4. `link/store.ts` keeps the Discord number, the account's number, the name and the time, in one file that is replaced whole.

The game asks `/discord/me` whenever somebody signs in or changes their name, and the server reads the name again then. `/unlink`, Disconnect in the game and deleting the account each take the record out of the file at once.

On the application's **OAuth2** page add one redirect, exactly: `https://<your domain>/connect.html`. Leave Public Client off, and make no secret for this. `exchange()` takes one all the same, for work that needs it.

The file is good for 50,000 accounts, and refuses more: each change writes all of it, which takes a few hundredths of a second. To move it to a database, write another class with the methods of `Links` and have `connecting.ts` open that one. The file is on the server's own disk, without a copy elsewhere: if the server is replaced, people connect again.

### As it grows

From Discord's documentation, in December 2026:

- One connection can serve 2,500 servers at most, and an app in 2,500 or more must split itself up. This bot has one connection. Before then it needs the `shard` field when it identifies, and one connection for each part. Discord closes the line of a bot that is in too many with code 4011: this bot says so in its log and stops.
- A bot that is not verified can only be in a limited number of servers. The documentation says that verified ones have no such limit, but not where it lies for the others: see App Verification in the Developer Portal.
- An app that more than 10,000 people can see needs a review to use privileged intents. This bot uses none.
- A bot may begin 1,000 new sessions a day. This one picks up its old session where it can.

## Inside Discord: the Activity

The game can also run inside Discord itself, as the play application's Activity: somebody in a voice channel starts it from the App Launcher, and everybody who opens it there is in one world. Nobody passes a link round. No bot and no token has a part in it: it is the game's own page in a frame, and the relay.

**How it holds together**

- Discord shows the page on a host of its own, `https://<application id>.discordsays.com`, and lets it ask that host for things and no other. Its proxy passes those calls on to the hosts that the application's URL mappings name. So inside the frame the game asks for everything by plain paths, and reaches the relay at `/relay` (`src/discord/frame.ts`).
- Discord puts `instance_id` in the page's address: one for each time an Activity is running in a channel. The game makes a party's name of it (`partyOf`), so everybody there finds the same party. Parties are in `src/game/party.ts`, and work as for a link from `/play`: the first one leads, the leader takes everybody along to another island, and a full party starts another under the same name.
- `src/discord/` has the rest of what differs in a frame: `link.ts` speaks to Discord through its SDK, `gentle.ts` loads files a few at a time because the proxy refuses too many at once, `mouse.ts` stands in for the mouse that a frame may not capture, and `safe.ts` keeps the page clear of a phone's notch. A page outside a frame runs none of it, whatever its address says.
- The relay answers only pages that it knows. `DISCORD_APP` adds that application's frame to them. To the relay everybody inside Discord has Discord's address, so the limits that count by address would count them all as one. With `DISCORD_KEY`, the application's public key, the relay believes what Discord's proxy signs about who is calling ("Proxy Authentication") and counts each by a fingerprint of that (`relay/discord.ts`). Nobody's Discord id is kept.

- A site that forbids frames with the `X-Frame-Options` header cannot be shown in Discord: its proxy passes that header on. It replaces a site's `Content-Security-Policy` with its own, which allows the frame. So `relay/aws/stack.yaml` forbids other sites' frames with `frame-ancestors 'self'` in that header: on the game's own host only the game itself can frame its pages, as it does with `heart.html`, and inside Discord it shows. (Measured in December 2026 with a page behind the proxy that sent each header in turn.) Whether Discord's own policy lets the game open `heart.html` in a frame within its frame has not been measured. If it does not, the player is told that the mountain could not be opened and goes back to the pier.

**Setting it up**, on the application's page in Discord's Developer Portal:

1. Under **Activities → Settings**, enable Activities, and choose the platforms.
2. Under **Activities → URL Mappings**, map `/` to your game's host (`snapyard.org`) and `/relay` to the relay's (`relay.snapyard.org`). Hosts only: no `https://` and no path.
3. On the same Settings page turn on **Proxy Authentication**, so that the relay can tell players apart.
4. Give the relay the application's id and its public key, both from **General Information**, and publish the site with the id. Neither is a secret, but keep them out of this repository:

       export SNAPYARD_DISCORD_APP=<application id> SNAPYARD_DISCORD_KEY=<public key>
       node relay/aws/deploy.mjs relay
       node relay/aws/deploy.mjs site

   The server keeps them in `/etc/snapyard/activity` until others are sent. On your own computer: `DISCORD_APP=… DISCORD_KEY=… npm run relay`.

   `site` builds the pages with `VITE_DISCORD_APP`. In a build of your own, set that yourself, in the environment or in `.env.local`, which Git ignores. Without it the game never speaks to Discord: inside the frame it still runs, and a link to another page shows its address to copy. `site` refuses to publish with connecting Discord and without the number.
5. `node --env-file-if-exists=.env discord/manage.ts commands` leaves the command that starts the Activity ("launch") as it is.

Until Discord has verified the application, only its owner and the testers invited under **App Testers** can start the Activity, and only in small servers. Verification asks for a team that owns the application, links to a privacy policy and to terms of service, and a verified email address and two-factor sign-in for everybody in the team.

**What it leaves out.** Inside Discord there are no accounts and no friends list: everybody plays under the name they type, with whoever is in the voice channel. Full screen, the list of open games and links to copy are hidden, because Discord has its own.

`npm run scenes -- activity` plays it with a stand-in for Discord: a page with the game in a frame, and a proxy that leads `/relay` to a relay. It cannot tell you that Discord's own proxy behaves the same.

## The management bot

### Its application

It is a private application of its own, which only the maintainer's server uses. The maintainer keeps its number and its token outside this repository. In the Developer Portal it has:

- **Installation**: Guild Install only, with Install Link set to None. Discord wants that before a bot can be private.
- **Bot**: Public Bot off, so that only you can add it. Server Members on, for the list of members, which `members` and `points sync` ask for. Presence and Message Content off.
- **Its token**: as above, in a file of its own that only you can read.

Add it to your server as an administrator:

    https://discord.com/oauth2/authorize?client_id=<your application's number>&scope=bot&permissions=8

For your own server, make an application like this, put its number in that address and set `DISCORD_ADMIN_APP` to it. The tool has no number of its own: `whoami` says which application a token belongs to.

Then, on the server, drag its role to the top of the list of roles. It can only change roles below its own.

    export DISCORD_ADMIN_TOKEN_FILE=<your token's file> DISCORD_HOME=<your server's number>
    export DISCORD_ADMIN_APP=<your application's number>
    node discord/manage.ts whoami

It has every right on your server, so keep its token where only you can read it and reset it when you no longer need it. The tool looks at which application a token is for, and refuses to do one bot's work with the other's.

### The tool

| `node discord/manage.ts …` | |
| --- | --- |
| `whoami` | Which bot each token is for, and what it may do in the servers it is in |
| `plan` | Says in words what would change for the server to be as the layout says. Changes nothing |
| `apply` | Makes those changes. Running it again changes nothing more |
| `apply --delete channel:general` | Removes something as well. Also `voice:`, `category:`, `role:` and `message:<channel>/<id>` |
| `plan --only-layout` | The same, and lists everything else on the server, which would be deleted |
| `apply --only-layout --really "<name>"` | Makes the server exactly the layout. See below |
| `commands` | Registers the play bot's commands everywhere. This is the one that uses the play bot's token. The command that Discord made to start the game inside Discord ("Launch") is left as it is |
| `say talk news.md` | Posts a text file as the bot. With a message's number after it, changes that message |
| `members` and `roles` | Lists them |
| `roles give Contributor 123…` | Gives a role to a member, by their number. `take` takes it away |
| `videos make <new file>`, `videos remove` | The address that new videos are posted through. See below |
| `points …` | The points of the tiers: who has how many, giving and taking by hand. See [Tiers, points and bonuses](#tiers-points-and-bonuses) |
| `api GET /guilds/123…/channels` | Anything else in [Discord's API](https://docs.discord.com/developers/reference), with a JSON file after the path if it needs one |

Add `--server <number>` to use another server than `DISCORD_HOME`, and `--layout <file>` for another layout.

### The layout

`layout/layout.json` says how the server should be, and the texts beside it are messages that the bot keeps in it. Change them, look at `plan`, then `apply`.

- Everything goes by name. A channel of the same name that is there already is taken over, not made twice. To rename something, change its `name` and put the old one in `was`.
- What is not in the layout is left alone, and listed at the end of the plan. Nothing is ever deleted unless `--delete` names it or you ask for `--only-layout`.
- `rights` say what a role may do in one place (`may`) and what it may not (`not`), with the names of permissions from Discord's documentation. Channels take those of their category unless they have their own.
- In texts, `{#rules}` becomes a link to that channel and `{@Maintainer}` one to that role. The small last line of each message is how the bot finds it again. Leave it there.
- `community` turns on what announcement channels, forums and the first questions for newcomers need.
- The roles from Yardmaster to Apprentice are a ladder of tiers. They are ordinary roles: change their names, colors and number as you like, the highest first. The steward gives them for points, as `layout/points.json` says: see [Tiers, points and bonuses](#tiers-points-and-bonuses). That file names the roles too, so a name that changes here changes there.

If Discord refuses something, `apply` stops there and says why. What was done stays, and the next `apply` goes on from there.

### Replacing everything on a server

`--only-layout` deletes every channel, category and role that the layout does not have. **Deleted channels take their messages with them, and nothing can bring them back.**

    node discord/manage.ts plan --only-layout                               # read all of it
    node discord/manage.ts apply --only-layout --really "<the server's name>"

- Without the server's own name after `--really`, `apply` changes nothing at all. It prints the list again first.
- The layout's channels are made first and the others deleted last, so the server always has some.
- What somebody makes after the list is printed is left alone.
- `@everyone`, the roles of bots and the role for boosters stay, and so does any role above the bot's own. The plan says why for each. If Discord will not delete a channel because a community server needs it, the bot says so and goes on.
- A channel of the same name and kind as one in the layout is not deleted. It is taken over with what is written in it, and the plan lists it. To begin with an empty one, delete it by hand first.
- Emoji, stickers, events, invites, webhooks and members are not touched.

### A program that stays connected

`gateway.ts`, `rest.ts` and `readToken` in `settings.ts` know nothing of `/play`. A program that has to stay connected as the management bot makes a `Rest` and a `Gateway` with that bot's token, the intents it needs and its own `hear`, as `bot.ts` does for the play bot. `steward.ts` is such a program, and the next section is about it.

## Tiers, points and bonuses

`steward.ts` stays connected as the management bot. It counts points for what people do in your server, gives each member the role of the tier that their points have reached, and answers `/rank`, `/top`, `/points`, `/forget` and `/count`. It serves the one server that `DISCORD_HOME` names, and looks at nothing that happens in any other.

To change it: `steward.ts` has a table of what Discord can tell it (`events`) and hands each thing to one of the files in `steward/`. `posts.ts` reads builds, games and reactions, `earning.ts` turns them into points, `fitting.ts` gives the roles, `place.ts` knows the server's channels, and `start.ts` is what is asked once. A new command is an entry in `COMMANDS` and a line in `answer` in `points/answers.ts`.

**It runs on your own computer, for as long as you leave it running.** What happens while it is stopped is not counted. Putting it on the relay's server as a service, beside the play bot, is a later step that is not built.

### Running it

The management bot must be in your server as its section above says, with its role above the roles of the ladder. The layout must be applied, so that the roles and the channels are there.

    export DISCORD_ADMIN_TOKEN_FILE=<your token's file> DISCORD_HOME=<your server's number>
    export DISCORD_ADMIN_APP=<its application's number> DISCORD_PLAY_APP=<the play bot's>
    export SNAPYARD_POINTS=~/.snapyard/points.json
    node discord/steward.ts                         # Ctrl+C stops it

| Setting | |
| --- | --- |
| `DISCORD_ADMIN_TOKEN_FILE` | The file with the management bot's token. The steward takes a token in no other way, and refuses the play bot's |
| `DISCORD_HOME` | The server whose points these are |
| `SNAPYARD_POINTS` | The file that points are kept in. Keep it in a folder that only you can write in, such as `~/.snapyard` |
| `SNAPYARD_POINTS_RULES` | Another file of rules than `layout/points.json` |
| `SNAPYARD_LINKS` | The play bot's file of connected accounts, which the steward only ever reads. Without it the bonus for connecting an account is off, and `/points` does not mention it. That file is where the play bot runs, so on your own computer this is off unless the play bot runs there too |
| `DISCORD_PLAY_APP` | The number of the play bot's application. Its messages are what count as games |
| `DISCORD_ADMIN_APP` | The number of the management bot's application |

It reads the rules once, when it starts. If they have a mistake it says what is wrong and where, and does not start. After a change to the rules, stop it and start it again.

**In the Developer Portal nothing changes** for a management bot that is set up as above. On its Bot page, Presence and Message Content stay off. The steward uses no privileged intent and never asks for what messages say. Over its connection it asks to hear of four things:

- `GUILDS`: the server, with its roles and channels.
- `GUILD_VOICE_STATES`: who is in which voice channel.
- `GUILD_MESSAGES`: that a message was posted or deleted. Without Message Content, Discord leaves out what it says.
- `GUILD_MESSAGE_REACTIONS`: that somebody reacted to one.

Server Members stays on for the list of members, which the tool asks for (`members`, `points sync`), and the steward when it starts and once a day, to see who has left. It does not ask to hear of people coming and going. On **General Information**, leave Interactions Endpoint URL empty, as for the play bot: commands arrive over the steward's own connection.

**Its commands** need nothing either. The steward registers them in your server, and nowhere else, each time it starts and finds them missing or changed. Discord's documentation says that a bot added with the `bot` scope may have commands in that server: `applications.commands` is “automatically included with the `bot` scope”. So the address above, with `scope=bot&permissions=8`, is enough. Should Discord refuse all the same, the steward says so in its log and counts points without the commands. Then open the same address with `scope=bot+applications.commands`, and start the steward again.

### What earns points

`layout/points.json` says all of it, and `/points` shows members the same, made from that file. As it comes:

| Kind | | Points | Most in a day |
| --- | --- | --- | --- |
| `play` | Starting a game with `/play` | 10 | 30 |
| `joined` | Being called to a game that somebody starts in your voice channel | 5 | 30 |
| `voice` | Every full 10 minutes (`minutes`) in a voice channel with at least one other person | 2 | 24 |
| `shown` | A post in `#show-your-builds` (`builds`) | 15 | 30, which is two posts |
| `liked` | Each different person who reacts to your post there | 2 | 40 |
| `helped` | Given by a maintainer, with the tool | 25 | 200 |

- **Every kind has a limit for one day** (`daily`), and what goes beyond it is not counted. `points: 0` turns a kind off.
- **Once** (`firsts`): the first game that somebody starts gives 20 more, their first post in `#show-your-builds` 20 more, and connecting their Snapyard account with `/link` 50.
- **Days in a row** (`streak`): a day counts when somebody earned from `play`, `joined` or `voice` on it. The third day in a row gives 20, the seventh 60 and the thirtieth 300. After a missed day the count begins again at one. **Days are UTC days**: for everybody they begin at midnight UTC, whatever the time is where they live. The day's limits begin again at the same moment.
- **Bots never earn anything.** Nobody earns from their own reaction, and a reaction counts once for each person and post, whatever the emoji and however often.

**Events** are times in which everything counts more than once. The file comes with none:

    "events": [{ "name": "Launch week", "from": "2027-01-02", "to": "2027-01-08", "times": 2 }]

- `from` and `to` are days, which means all of both UTC days, or moments with their zone, such as `2027-01-02T18:00Z`.
- While one is on, each kind gives `times` as much, bonuses too, and so the most that a day can give grows with it. What a maintainer gives by hand is always exactly what they said. Of two events at once, the larger counts.
- `/points` shows the event that is on and those to come, and `/rank` says when one is on.

### What the steward can see

It does not read messages, so it goes by what Discord tells any bot about them.

- **A game** is a message of the play bot. Where that message answers `/play` in place, Discord says who used the command, and they started the game. In a voice channel the play bot posts an ordinary message in the channel's chat, and of that Discord says only whom it mentions: the starter and everybody who was called, with nothing to tell them apart. So the play bot puts the starter's number in the message's `nonce`, a field that Discord passes on to every bot, with a dot and a few characters after it that make each one another. The steward reads it there, and believes it only of somebody whom the message mentions. A play bot from before that does not say it: then everybody in such a message earns `joined`, the starter too.
- **A post** in `#show-your-builds` is any ordinary message there by a person. Whether it has a picture cannot be seen. Answers to another message, Discord's own notices, bots and webhooks do not count.
- **A reaction** counts for 30 days after the post (`days`), and for the 500 newest posts. A deleted post is forgotten.
- **Voice** counts in every voice channel of the server but the one that Discord moves idle people to, while at least two people who are not bots are in it. Muted or not makes no difference. Time that was short of ten minutes when the steward stops is lost, and so is time while its connection is down.

### Tiers

| Role | From |
| --- | --- |
| Apprentice | the first point |
| Builder | 100 |
| Engineer | 400 |
| Architect | 1,200 |
| Yardmaster | 3,000 |

- A member holds the role of their own tier and no other of the ladder. The new one is given first, and then the old one is taken.
- **Nobody drops by themselves.** Only when a maintainer takes points away does the tier follow the total down. `points sync` does the same for everybody at once, and is for after the rules have changed.
- The steward gives and takes the roles that `tiers` names, and never any other. A role of the ladder that somebody was given by hand in Discord is taken again when the steward next hears of that member, if they have points and it is not their tier's. Give points instead.
- If a role is missing, or does not stand below the bot's own, the log says so once, and points are counted all the same. Once that is put right, `points sync` gives everybody what they are owed.
- A new tier is one line in `#talk` (`announce`). It shows the member's name and sends nobody a notice. `"quiet": true` on a tier leaves that tier out.

### The commands

- `/rank`: your points, your tier, how far it is to the next, and your days in a row. Only you see it.
- `/top`: the ten members with the most points who are still in the server, by the names that they go by there. Everybody in the channel sees it. The names are written out, so nobody is called.
- `/points`: what earns points. Only you see it.
- `/forget`: removes everything about you from the file, and your tier's role, once you choose True for `sure`. From then on you are not counted, whatever you do. Your reactions then earn nobody points either, because one that is to count once has to be remembered.
- `/count`: counts you again, from nothing.

### By hand

| `node discord/manage.ts …` | |
| --- | --- |
| `points` | The twenty members with the most points, by their numbers |
| `points 123…` | Everything about one: what today gave, what they have had once, and the last five times that points were given or taken by hand |
| `points give 123… 25 "helped a newcomer"` | Gives points, as `helped`. Without a number it is what `helped` is worth in the rules. One member gets no more in a day than `helped` allows |
| `points take 123… 50 "counted twice"` | Takes points away. The tier, and its role, follow the total down |
| `points sync --dry` | Says what `points sync` would change, and changes nothing. Read it first |
| `points sync` | Makes every tier follow its total, down as well as up, and gives and takes the ladder's roles of everybody in the server until they fit. It takes them from people who have no points, too. Bots are left alone |
| `points forget 123…` | Takes everything about somebody out of the file, and their tier's role from them |
| `points rules` | What `/points` shows |

Add `--by <your own number>` to `give` and `take` to have it written down who did it.

Looking needs only the file, and no token. Giving, taking, `sync` and `forget` change roles. While the steward runs, the tool leaves it a note beside the file of points, the steward does the work, and the tool needs no token. Otherwise the tool does it itself, with `DISCORD_ADMIN_TOKEN_FILE`. Either way one program writes the file at a time: whichever has it says so in `<file>.lock`. If one of them says that another program has the file and none is running, delete `<file>.lock`. A steward that read other rules than the tool has now is not handed anything: start it again first.

### What it keeps about people

One file, `SNAPYARD_POINTS`, which only you can read. Each change writes a new file beside it, which then takes its place, so it is always whole.

- For each member who has earned something: their Discord number, their total, what each kind gave them today, how many days in a row and the last of them, which of the bonuses they have had, their tier, and the last five times that a maintainer gave or took points: who, if `--by` said so, how many, when, and why, in the words that were typed.
- For each of the 500 newest posts in `#show-your-builds` of the last 30 days: the post's number, its author's number, and the numbers of at most 200 people who reacted.
- The numbers of members who used `/forget`, and nothing more about them.
- For somebody who has left the server, the day on which that was first seen.
- **Nothing else.** No names, no words of any message, no emoji. The names in `/top` are asked of Discord when it is used, and held in memory for ten minutes.
- The log has counts, and what is wrong with a role or a channel. It names nobody.

Somebody who leaves the server is taken out 30 days after the steward first sees it, so that their points are there if they come back soon. It looks when it starts and once a day. If Discord does not give it the list of members, the log says so and nobody is taken out. `points forget` takes somebody out at once: counting begins again if they go on taking part, unless they used `/forget` themselves. The file is good for 50,000 members and counts nobody new beyond that. If it cannot be read, the steward does not start and leaves it as it is.

## Posting new videos

The play bot can also post the new videos of one YouTube channel in `#videos` of one server, and call the people who chose the role Video alerts. It is off unless `YOUTUBE_CHANNEL` is set.

It posts through a webhook: an address that can write in that one channel and nowhere else. Whoever has the address can post there, and could call everybody, so it is treated like a token. Once the layout is in place:

    node discord/manage.ts videos make ~/.snapyard/videos-hook
    node relay/aws/deploy.mjs bot-videos ~/.snapyard/videos-hook <the channel's id>

The first writes the address to that file and never shows it. The second sends it to the server locked, as the token is, and starts the bot again. The id begins with UC: signed in to YouTube as the channel's owner, it is under Settings, Advanced settings.

To stop, `node relay/aws/deploy.mjs bot-videos off`. To make the address useless wherever it is, `node discord/manage.ts videos remove`, and delete the file. Keep the management bot in the server: the webhook is its own, and calls the role by its rights.

- It looks at the channel's public list every five minutes. YouTube keeps an answer for 15, so a video is usually posted within 20 minutes of being in the list.
- The first look posts nothing: what is on the channel by then counts as old. **Set this up before the video that you want announced is public.** After that each video is posted once, the oldest first, and at most five from one look. Only the first of them calls the role. Shorts are posted and call nobody.
- Premieres and live streams are posted once, when they come into the list, and not again when they begin. The list does not say which they are.
- A post stays as it is when a video's title changes or it is taken down. Delete it by hand if you want it gone.
- What it has posted is in `videos.json` in `/var/lib/snapyard-discord`, which new versions leave alone. Each video is written down before it is posted. If the bot stops in that moment, or Discord does not say whether it worked, it is not posted again, and the log says which one to look for. If it is missing, post its link yourself with `say videos <text file>`.
- If YouTube or Discord cannot be reached it tries again, at most half an hour later, and gives up on a video after three days. `/play` goes on meanwhile. If Discord says that the webhook is gone, it stops posting until there is a new one.

To try it on your own computer, give `node discord/bot.ts` the settings `YOUTUBE_CHANNEL`, `DISCORD_VIDEOS_FILE` (the file above) and `DISCORD_VIDEOS_STATE` (a folder to remember in).

## On the relay's server

The play bot runs beside the relay as a service of its own, `snapyard-discord`. Sending it does not restart the relay, and no game is interrupted. With the settings in [relay/aws/README.md](../relay/aws/README.md):

    node relay/aws/deploy.mjs bot-token ~/.snapyard/play-token
    node relay/aws/deploy.mjs bot

The token is locked on your computer with a key that the server makes for that one time, so it is never in a command line or a log. On the server only root can read its file. `bot` needs `SNAPYARD_FIREBASE_FILE`, or `SNAPYARD_NO_ACCOUNTS=yes`, as `site` does, and sends what is committed: the bot and the island files. If a new one does not start, the server goes back to the one before. Stop the copy on your own computer first, or both will answer.

The game's pages reach the bot at `https://relay.<your domain>/discord/`, through the web server in front of the relay. **The next `deploy.mjs relay` opens that way by itself.** To open it sooner:

    node relay/aws/deploy.mjs bot-way

That has the web server read its settings again, and the relay goes on as it is. This first time it closes the line of every open game, and the games call again by themselves within seconds, as after any dropped connection. From then on `stream_close_delay` keeps lines open when the settings are read again. `site` builds connecting into the game only if it can reach the bot, so send the site last.

Connected accounts are in `/var/lib/snapyard-discord/links.json` there, and stay when a new version comes.

`journalctl -u snapyard-discord` on the server shows its log. Settings such as `SNAPYARD_SOURCE` go in `/etc/snapyard/discord-env` there.

## Tests

`tests/discord-frame.test.ts` and `tests/relay-discord.test.ts` are about the Activity. `tests/discord-bot.test.ts`, `tests/discord-link.test.ts`, `tests/discord-manage.test.ts`, `tests/discord-videos.test.ts` and `tests/discord-deploy.test.ts` use a pretend Discord on your own computer, `tests/discord/pretend.ts`. So do the `tests/discord-steward-*.test.ts` files, `tests/discord-leaving.test.ts` and `tests/discord-points-tool.test.ts`, with a server that has the ladder in it, `tests/discord/yard.ts`. `tests/discord-points.test.ts` has the rules and the file of points by themselves. Google is `tests/discord/pretend-google.ts`. Nothing in them reaches the real ones. The scene `connect` plays the game's side.
