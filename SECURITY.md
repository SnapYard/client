# Security

If you find a way to harm players, their computers or the relay, please **do not open a public issue**. Report it privately: on this repository's **Security** tab, choose **Report a vulnerability**. If that button is not there, write to security@snapyard.org, or open an issue that says only that you have a security report, and we will find a private way to talk. Say what you did, what happened, and which version or commit it was.

We read every report, keep you up to date while we fix it, and thank you by name in the commit that fixes it, unless you would rather we did not. Please give us a chance to fix it before you tell others.

Only the latest version on `main` gets fixes.

## Where to look

Everything that arrives from another computer is treated as if a stranger wrote it. These are the places that matter most:

- **What players send each other**: `src/net/`, and the checks in `src/net/messages.ts` and `src/core/act.ts`. Nothing a player sends may run code, crash somebody else's game, or change a world in a way its owner's game does not allow.
- **The relay**: `relay/server.ts`, which anyone can connect to.
- **Shared data**: islands and saved builds are plain data. `checkIsland` in `src/core/island.ts` and `isKit` in `src/core/kit.ts` check them.

When you test the relay, run your own with `npm run relay`. Please do not test against anybody else's.

Cheating in your own world is not a security problem: whoever opens a world runs it.
