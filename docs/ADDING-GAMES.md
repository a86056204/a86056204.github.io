# Adding your games

## What works

A **web game**: a folder with an `index.html` and everything it needs, using relative
paths. This covers hand-written HTML5 games and web exports from engines such as Unity,
Godot, Construct, GameMaker and Phaser.

Programs for Windows, macOS or Android (`.exe`, `.app`, `.apk`) cannot be started from a
web page.

> Games run with the same access as the launcher, including its saved data. Publish only
> games you made or trust.

## Way 1: the publisher page (nothing to install)

1. Open `tools/publisher.html` in Chrome, Edge, Firefox or Safari.
2. Choose `site/catalog.json`, so your other games stay listed. To drop the samples, untick
   them (or start a new list).
3. Choose your game folder.
4. Fill in the details and check the messages.
5. **Create ZIP**, then follow the steps it shows: unzip into the project folder and
   publish `site` again.

If you publish through GitHub, Netlify or Vercel builds, also **delete the folders** of
removed games from `site/games`; the build lists every folder it finds.

## Way 2: with Node.js

```bash
# 1. copy your game to site/games/my-game/
node tools/build.mjs      # creates site/games/my-game/game.json
# 2. edit that game.json and add a cover image
node tools/build.mjs      # adds the game to the list
node tools/serve.mjs      # try it at http://localhost:8080
```

To remove a game, delete its folder and build again.

The folder name is the game's permanent ID: lowercase letters, numbers and `-`, up to 40
characters. Renaming it later makes it a different game to your players.

## game.json

Text fields take `{ "en": "…", "ar": "…" }`, or one string for both languages.

| Field | Meaning |
| --- | --- |
| `title` | **Required** |
| `tagline` | One line under the title |
| `description` | Shown in Details |
| `genre` | Shown on the game's page and in the library |
| `controls` | How to play |
| `whatsNew` | Notes for this version |
| `scoreLabel` | Name for the best score, if the game reports one |
| `version` | Shown to players, e.g. `1.2.0` |
| `released` | `YYYY-MM-DD` |
| `entry` | Start page, normally `index.html` |
| `cover` | Image file in the game folder. Found automatically if named `cover.webp/png/jpg/jpeg/svg` |
| `accent` | Color such as `#38E8FF` |
| `order` | Lower numbers come first |
| `featured` | `true` puts it ahead of games with the same position |
| `status` | `available`, `coming-soon` (only the cover is published) or `hidden` |
| `hostedAt` | `https://` folder where the files live, if not on your site (see below) |

## Cover image

16:9, for example 1600×900. Keep the important part in the middle and leave text out; the
launcher writes the title itself, in both languages. Aim for under 300 KB.

## Engine settings

**Unity (Web build).** In Player Settings → Publishing Settings, set **Compression Format**
to *Disabled*, or turn on **Decompression Fallback**. Plain `.br` and `.gz` builds need
server headers that cached games do not have.
([Unity manual](https://docs.unity.com/en-us/engine/6000.0/manual/platform-specific/webgl/building-distribution/deploying))

**Godot 4.3 or newer.** Export for Web with **Thread Support** off (the default). Threaded
builds need special server headers. Leave the export's Progressive Web App option off: the
launcher already handles offline play.
([Godot manual](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html))

**Construct, GameMaker, Phaser and others.** Export for web or HTML5. If there is an option
to add a service worker or "offline support", turn it off.

## Rules for files

- Use relative paths: `images/ship.png`, not `/images/ship.png`.
- File names cannot contain `?`, `#`, `%` or `\`.
- Names are case-sensitive on most hosts.
- Load everything from the game folder. Files fetched from other websites are not saved for
  offline play.

## Large files

Hosts limit file sizes (Cloudflare Pages: 25 MiB; GitHub: 100 MB per file in a
repository). Either split the data in your engine, or host that game elsewhere:

1. Add it with the **publisher page** and fill in **Files hosted elsewhere** with an
   `https://` folder address.
2. Upload the files from the ZIP's `upload-to-your-host` folder to that address.
3. That server must send `Access-Control-Allow-Origin` for your site (CORS).

The build keeps such entries in `catalog.json` as long as there is no folder with the same
ID in `site/games`. To remove one, untick it in the publisher page.

## Talking to the launcher (optional)

Copy `tools/lib/utr-sdk.js` into your game folder and load it before your own code:

```html
<script src="utr-sdk.js"></script>
<script src="game.js"></script>
```

```js
UTR.lang;                       // 'en' or 'ar'
UTR.ready();                    // hide the loading screen
UTR.score(1200);                // the launcher keeps the best
UTR.save('progress', { level: 3 });
const progress = UTR.load('progress', { level: 1 });
UTR.onPause(() => {});          // the player switched away
UTR.onResume(() => {});
UTR.exit();                     // back to the launcher
```

The build keeps every copy of this file up to date.

## Rewarded ads (Android app)

```js
UTR.onRewardChange((canReward) => { button.hidden = !canReward; });
button.addEventListener('click', async () => {
  if (await UTR.reward()) giveTheBonus();
});
```

The button stays hidden in a web browser. Say on it that it is an ad and what the player
gets, never require an ad to keep playing, and call `UTR.reward()` directly from the tap.
The three sample games show how: a hint, a second chance and an extra life.

## Saves

Progress saved with `UTR.save` is included in the player's backup and can be removed
when they uninstall the game.

Anything a game or engine stores itself (`localStorage`, IndexedDB) stays in the browser,
is not in the backup, and is not removed on uninstall. All games on one site share that
storage, so give your own keys a unique prefix, and never call `localStorage.clear()`.
