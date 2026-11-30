# UTR Games

A home for your own web games: an Android app with AdMob rewarded ads, and a website.
Players download a game and play it, even with no connection. It speaks English and
Arabic.

[العربية](README.ar.md)

![UTR Games home screen](store/screenshots/en-desktop-1-home.png)

## What players get

- Download, pause, resume and remove games
- Updates that fetch only the files you changed
- Every file checked after download, with one-tap repair
- Offline play, a library with search and favorites, playtime and best scores
- Progress backup to a file
- English and Arabic (right-to-left), mouse, touch, keyboard and gamepad menus
- No accounts
- In the Android app: optional video ads for a hint, a second chance or an extra life,
  with an age question so children are protected (the website has no ads)

## Try it on your computer

You need [Node.js](https://nodejs.org) 20 or newer. Nothing else to install.

```bash
node tools/serve.mjs
```

Open <http://localhost:8080>. Opening `index.html` directly from the folder does not
work; browsers only allow downloads and offline play on a web server.

## Publish it

1. Fill in `site/studio.json`: your name (`owner`), `contactEmail`, and `siteUrl`
   once you know the address.
2. Replace the three sample games with yours, or keep them for now.
3. Put the **`site`** folder online. Ready-made settings are included for GitHub Pages,
   Netlify and Vercel.

Step-by-step instructions: [docs/PUBLISHING.md](docs/PUBLISHING.md).
It also covers the Microsoft Store.

## The Android app and AdMob

Follow [docs/ANDROID-ADMOB.md](docs/ANDROID-ADMOB.md): choose your app ID, build a test
app, add your AdMob IDs, and publish on Google Play. Your settings are in
`android/utr.properties`.

The app has not been built yet: the first build on GitHub or in Android Studio is its
first real test.

## Add your games

- **No installation:** open `tools/publisher.html` in your browser, choose your game
  folder, fill in the form, and unzip the result into the project.
- **With Node.js:** copy the game into `site/games/my-game/`, run
  `node tools/build.mjs`, edit the new `game.json`, and run the build again.

Only **web (HTML5) games** work: a folder with an `index.html`. Windows `.exe`, Android
`.apk` and other native programs cannot be started from a web page.
Details and engine settings: [docs/ADDING-GAMES.md](docs/ADDING-GAMES.md).

## Before you launch

- [ ] `owner` and `contactEmail` are filled in `site/studio.json`
- [ ] You have read `site/privacy.html` and `site/terms.html` and changed them to match
      what you really do. They are starting templates, not legal advice.
- [ ] The final web address is chosen. Players' downloads and saves belong to the
      address, so moving later makes them start again.
- [ ] You have checked the name "UTR Games" in Google Play and trademark registers.
      "UTR" is already a brand elsewhere (for example UTR Sports, in tennis).
- [ ] `LICENSE` has your name
- [ ] `android/utr.properties` has your final app ID and your AdMob IDs
- [ ] `site/app-ads.txt` has your AdMob line and opens at the root of your website
- [ ] You tested on a real phone

## Commands

| Command | What it does |
| --- | --- |
| `node tools/serve.mjs` | Local preview at port 8080 |
| `node tools/build.mjs` | Updates the game list, offline file list and page details |
| `node tools/build.mjs --check` | Tells you if the build is out of date |
| `npm run images` | Retakes store screenshots with your games (needs `npm install` first) |
| `npm test` | Runs the browser tests (needs `npm install` first) |

For the last two, run `npm install` and `npx playwright install chromium` once.

## What is in the folder

```
site/                  the website you publish
android/               the Android app (AdMob)
  games/               one folder per game
  studio.json          your studio's details
  catalog.json         the game list (written by the build)
  sw.js                offline support
tools/                 build, preview, publisher and image tools
store/                 store listings and screenshots
docs/                  guides
tests/                 browser tests
```

## Good to know

- Games run with the same access as the launcher. Publish only games you made or trust.
- Downloads live in the browser's storage. A player who clears site data removes them,
  and a browser may free space on its own. "Protect downloads" in Settings asks the
  browser not to. Safari can also clear sites that are not used for a while
  ([details](https://webkit.org/?p=14403)); adding UTR Games to the Home Screen helps.
- The automated tests run in Chromium. Try Safari and Firefox on real devices before
  you launch.
- In a browser without offline support (some private windows), games still play while
  online.
- Backups include launcher data and progress saved with the game SDK. Progress that an
  engine saves by itself stays on the device and is not in the backup.

## License

See [LICENSE](LICENSE). The fonts are under the SIL Open Font License.
