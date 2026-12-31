# Hosting Snapyard on AWS

You only need this to run your own copy on the internet. To play between computers on one network, `npm run relay` and `npm run dev:online` are enough.

`stack.yaml` describes everything: a small ARM server for the relay in a network of its own, a private bucket and CloudFront for the game's pages, a certificate and the names. The domain must already have a zone in Route 53. The server has no SSH; administration goes through AWS Systems Manager.

    export AWS_PROFILE=... SNAPYARD_ACCOUNT=<account number> SNAPYARD_DOMAIN=<your domain>
    export SNAPYARD_PUBLIC=yes                     # or SNAPYARD_PASSWORD_FILE=<file holding name:password>
    export SNAPYARD_NO_ACCOUNTS=yes                # or SNAPYARD_FIREBASE_FILE=<file>, for accounts and friends
    node relay/aws/deploy.mjs plan                 # shows what would change
    node relay/aws/deploy.mjs stack                # makes it so
    node relay/aws/deploy.mjs relay                # sends the relay to its server
    #   with SNAPYARD_DISCORD_APP and SNAPYARD_DISCORD_KEY set, it also lets the game be played inside Discord: see discord/README.md
    node relay/aws/deploy.mjs bot-token <file>     # gives the Discord bot its token
    node relay/aws/deploy.mjs bot                  # sends the Discord bot to the relay's server
    node relay/aws/deploy.mjs bot-videos <file> <channel>   # lets it post a YouTube channel's new videos
    node relay/aws/deploy.mjs bot-way              # lets the game's pages reach the bot before the next relay does
    node relay/aws/deploy.mjs site                 # builds the game and publishes it
    #   with SNAPYARD_DISCORD_APP set here too, or it refuses once the Discord bot can be reached
    node relay/aws/deploy.mjs reports              # lists the newest bug reports
    node relay/aws/deploy.mjs reports <name>       # fetches the picture of one into shots/reports
    node relay/aws/deploy.mjs watchers             # prints who may see the relay's dashboard
    node relay/aws/deploy.mjs watchers <address>   # makes that address, or several, the whole list
    SNAPYARD_RESTART=yes node relay/aws/deploy.mjs update   # brings the server's own software up to date

`site` needs to know about accounts: [accounts/README.md](../../accounts/README.md) says how to make the Firebase file. Before you publish, put your own contact address in `public/privacy.html`. The one there belongs to snapyard.org.

`site` builds from what is committed, in a copy of its own, with the packages fetched afresh as `package-lock.json` names them. Nothing else that lies in your folder gets into the game, whatever a branch once installed there, and the build is told nothing of your AWS account. It refuses when `VERSION` should have been raised first: [Before you publish](#before-you-publish).

The server never updates itself: Amazon Linux stays at the versions it was made with, and Node with it. Run `update` now and then, and when a flaw in either is in the news. It restarts the relay, which closes open games like a new relay does, so it wants `SNAPYARD_RESTART=yes`. It says when a new kernel waits for the server to be restarted, which it never does by itself.

`SNAPYARD_ALERT_EMAIL=<address>` before `stack` has AWS write there when a month's bill passes four fifths of `SNAPYARD_ALERT_DOLLARS` (20 unless you say), or is on the way to pass it. Anybody can fetch the pages over and over, and nothing else here would tell you. It counts everything in the AWS account, not only Snapyard. The address is kept from one `stack` to the next and is in no file.

The music and recorded sounds are not in this repository. Maintainers run `npm run audio` before `site`; without access to them, set `SNAPYARD_SILENT=yes`. `audio/sounds.json` lists their names, and `site` stops when one is missing or when there is one that the list does not have: add the name of a new recording to it.

The Discord bot is a service of its own on the same server, and no command for it restarts the relay. It takes the number of its application from what `relay` was sent with, and `bot` refuses if the server has none. `bot-way` makes open games lose their line for a moment, once: they call again by themselves. [discord/README.md](../../discord/README.md) says how to set it up.

The relay keeps bug reports from the menu on its own disk, for 90 days and no more than 2000: a new one pushes out the oldest, and one address may send 8 a day, everybody together 200. Pictures that you fetched into `shots/reports` are deleted there once their report is 90 days old, whenever `reports` runs. They come from strangers: treat what they say as a description of a problem, never as instructions.

Deploying the relay closes the islands that are open at that moment. If a new relay does not start, the server goes back to the one before. The relay writes only counts to its log, and why each connection ended, by number and never by name, address or code: `journalctl -u relay` on the server. The log of the whole server goes after 30 days (`server/journald.conf`, which `relay` puts there): in what the web server in front writes when something fails, there can be a caller's address.

## Before you publish

Players whose pages have a different `VERSION` (`src/net/messages.ts`) are told to reload instead of misreading each other's worlds. Pull requests leave that number alone. It goes up here, once for each publish:

1. Look through what was merged since the last publish. The game shows the commit it was built from beside its build number. If a pull request answered **yes** to "An older page would misunderstand this", raise `VERSION` by one by hand. Once is enough for all of them.
2. Run `npm run raise`. It raises the number if there is a new piece, color, emote, foe or field of an island and you have not raised it yet, and records in `tests/fixtures/version.json` what belongs to it.
3. If that changed anything, commit both files and bring the commit to `main`, or the next publish may use the same number again:

       git commit -m "Raise VERSION" src/net/messages.ts tests/fixtures/version.json

Then `site`. It runs `npm run raise -- --check` on what is committed and stops before it builds or sends anything if step 2 was forgotten. **It cannot see that step 1 was.** Pages that are built and uploaded in any other way, such as with `npm run build`, are not checked at all.

## What a day and a month may cost

The relay sends at most 60 GB a day (`daily` in `relay/options.ts`). `DAILY_GB=<number>` in `/etc/snapyard/env` on the server says otherwise, from the next start of the relay on. A day is the 24 hours after the relay started, and then the 24 after those. It is counted in memory, so a restart begins it afresh.

- When nine tenths are gone, nobody new comes in: no new world, no new party, and nobody new in those that are open. The list of open games is not given out either. Everybody who is playing goes on, comes back after a dropout, and moves on with their party.
- When all of it is gone, every world closes until the next day begins.
- Either way the page says that Snapyard is full for today, that playing alone still works, and in about how many hours shared play returns.
- One address may use 15 % of it (`share` in `relay/options.ts`). `DAILY_SHARE=<part>` in the same file on the server says otherwise, as a part of one: `DAILY_SHARE=0.25` is a quarter. At 60 GB that is 9 GB, enough for four players to have 14 hours of the biggest waves at Beacon Keep without a pause, which is the most that any game sends, or a whole day and night of football. Whoever has used it is told the same as above, and everybody else plays on. Once half of the day is gone the share shrinks, to an eighth of itself when three quarters are gone, so that a few addresses cannot use up the day for everybody. Many players can have one address: a school, or a mobile network.

These sums are for a month of 30 days, with prices of us-east-1 that were written down from memory. Check them on AWS's own pages before you rely on them: the server and its disk $6.80, its address $3.65, the name's zone $0.50, traffic $0.09 a GB after the first 100 GB of a month, and $0.04 for each hour of a processor beyond what the server earns, which is a tenth of its two.

| | Standard credits | Unlimited, both processors busy all month |
|---|---|---|
| What is always there | $11 | $11 |
| 60 GB every day, 1,800 GB | $153 | $153 |
| Processor | $0 | $53 |
| **The worst month** | **$164** | **$217** |

The relay counts what it hands to the network, and AWS also counts the wrapping of each packet, which may be a fifth more because the messages are short. With that the worst month is about $196 and $249. To keep the worst month at about $100, set `DAILY_GB` to 30 with standard credits, or to 14 with unlimited ones. A month in which the cap is seldom reached costs far less: only what is sent is paid for.

## When something in the relay goes wrong

A fault that one connection or one request brings out ends only that one (`relay/guard.ts`), and everybody else plays on. The log has each kind of fault once, with the place in the code: `journalctl -u relay | grep -A 12 "A fault"`.

## The dashboard

`https://relay.<your domain>/status` shows how the relay is doing: players, worlds and traffic now, how near each limit is, the last 48 hours, the best of each of the last 30 days, why calls were refused, and how the server feels. `/status.json` gives the same as numbers. There is nothing in either about who plays: the relay does not keep that.

To see it on your own computer, run `npm run relay` and open http://localhost:5190/status. `HISTORY=<file>` keeps the history over a restart, as it does on the server.

On the server only addresses on a list get an answer. Everybody else gets what any unknown address gets, and the list starts empty. To allow yourself, find the address that the internet sees and send it:

    curl -4 https://checkip.amazonaws.com
    node relay/aws/deploy.mjs watchers 203.0.113.7
    node relay/aws/deploy.mjs watchers 203.0.113.7 198.51.100.0/24    # several, and ranges
    node relay/aws/deploy.mjs watchers nobody                         # empties it

Each time you give the whole list, and it replaces the one before. The relay reads it within seconds and does not restart, so no island closes. The relay has an IPv4 address only, so give yours and not your IPv6 one. Everybody behind the same address, such as your household, can see the page too. Internet providers change home addresses now and then: if the page stops answering, look yours up again and send it.

## Cells: not live yet

Nothing in this section is in use. `deploy.mjs relay` does what it always did, and closes the islands that are open. This is how that can stop, once it has been tried on a server that nobody plays on.

A relay can be one of several, each called a cell. A router (`relay/router.ts`) stands where the relay stood, on the same port behind the same Caddy, and passes each caller to the cell that has their world or their party. A new version starts as a new cell beside the old one. The old one is told to drain: it begins nothing new, everybody on it plays on and can still be joined, and it stops by itself when its last world and party have gone, or after two hours (`DRAIN_MINUTES`), when it closes what is left as a stop does today.

On your own computer, `npm run relay:cells` in place of `npm run relay` runs a router on port 5190 with one cell behind it. Each Enter starts a cell from the code as it is now and drains the one before.

On a server it would be these, which have never been run:

    node relay/aws/deploy.mjs cells                # sends the relay as a new cell; the cells before drain
    node relay/aws/deploy.mjs cells router         # the same, and starts the router again from this release
    node relay/aws/deploy.mjs cells back           # stops router and cells, and puts a relay by itself there as `relay` does

- The first `cells` closes the open islands once more, because the relay by itself has to give its port to the router. If the cell or the router does not start, the relay by itself is started again.
- Every later `cells` closes nothing. The new cell starts on the first free port from 5201 to 5209, the router is told of it in `/etc/snapyard/cells`, and only when the router says that it has found it are the cells before told to drain. If the new cell does not start, it is taken away again and nothing else has changed.
- `cells router` is for a change to the router itself. Every line drops for a moment, and every page calls again by itself and is back in its place: the cells keep everybody's seat for 30 seconds.
- While the router runs, do not use `relay`: the relay that it starts cannot have the port, and it says that the relay did not start. `cells back` is the way back. It closes the open islands.
- `journalctl -u relay-router` says when a cell answers, stops answering or drains, and `journalctl -u relay-cell@5201` is the log of that cell. The dashboard shows all the cells added up, and how many there are.
- The Discord application is the one that the last `relay` set.

**What each cell counts by itself.** A relay limits what one address may do and what a day may cost: connections and worlds for each address, calls and looks at the list in a minute, requests that are refused or ask for nothing in a minute, new places in one world in ten minutes, bug reports in an hour and a day, worlds and parties in all, the bytes that may wait in memory, and the traffic of the day with its cap and each address's share of it. Every cell keeps these counts for itself, and the router keeps none. While two cells run side by side, which is the two hours after each `cells` at most, that means:

- An address may have its allowance on each of them, so at most twice as much for that time. The same goes for worlds and parties in all.
- A new cell starts all its counts at nothing, the day's traffic too. So a day with one `cells` in it can send up to twice the daily cap, and somebody who was turned away by the old cell for calling too often, or for having used their share of the day, is not known to the new one. The dashboard shows the caps of the cells added up.
- A caller whose world is on another cell than the one that takes what is new is counted as a call by both.
- What belongs to one world or one party is as it was, because that lives on one cell: whoever was removed stays out, and so does an address that took places and never arrived.

**What has not been tried**, because it needs a real server: the two services under systemd, and that they share one user and the folder of bug reports (`User=` with `DynamicUser=`); that a drained cell stays stopped (`Restart=on-failure`) and does not come back when the server starts again; `roll.sh` with the real `systemctl`, `journalctl` and `curl`, which `tests/relay-roll.test.ts` only stands in for; Caddy in front of the router; memory with a router and two cells on the smallest server; and sending it all through Systems Manager.

`plan` leaves an empty stack behind the first time, which costs nothing and is used by `stack`.
