# Accounts and friends

Signing in, usernames, friends and who is online are kept by [Firebase](https://firebase.google.com): Authentication with Google, and the Realtime Database. The game works without any of it. In a build without `VITE_FIREBASE`, **Friends** has only the link to an island: no signing in, names or list of friends.

`make-rules.mjs` writes `database.rules.json`, the rules that decide who may read and write what. They are what guards accounts, because anyone can change what their own page does. Change the rules there, run `npm run rules`, and add a test that tries to break them.

## Trying it on your computer

You need Java 25 or later (on a Mac, `brew install openjdk`). No Firebase account is needed.

1. In this folder, once: `npm ci`
2. In the main folder, in three terminals: `npm run accounts`, `npm run relay` and `npm run dev:accounts`
3. Open http://localhost:5188 in two browsers, or one and a private window, and sign in to each. The sign-in window is a pretend one: choose Add new account and make somebody up.

`npm test` in this folder tests the rules and `src/net/accounts.ts` against the local Firebase. `npm run scenes -- friends` plays two people in real browsers.

## Putting it on a site of your own

1. Make a project at https://console.firebase.google.com. Analytics is not used.
2. Authentication, Sign-in method: turn on Google, and nothing else.
3. Authentication, Settings, Authorized domains: add your site.
4. Realtime Database: create one in locked mode.
5. Project settings, Your apps: add a web app, and save its settings as JSON in a file outside this repository. It must have `apiKey`, `authDomain`, `databaseURL`, `projectId` and `appId`.
6. In this folder: `npx firebase login`, then `npx firebase deploy --only database --project <your project id>`. Do this before you publish the site, and again whenever the rules change.
7. Publish with `SNAPYARD_FIREBASE_FILE=<that file>`.

The settings are not secret: every visitor's page has them. The rules are the lock.
