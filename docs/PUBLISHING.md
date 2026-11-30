# Publishing UTR Games

Prices and limits below were checked in November 2026. Check the linked pages again
before you rely on them.

## 1. Prepare

1. Edit `site/studio.json`:

   ```json
   {
     "name": "UTR Games",
     "owner": "Your name or company",
     "contactEmail": "you@example.com",
     "website": "",
     "siteUrl": "https://your-address.example/",
     "description": { "en": "…", "ar": "…" }
   }
   ```

   Leave `siteUrl` empty until you know the address. GitHub Pages, Netlify and Vercel
   fill it in during their build.

2. Read `site/privacy.html` and `site/terms.html` and make them true for you. They
   describe the app with AdMob rewarded ads and an age question. If you or your games add
   analytics, other ads, accounts, chat or payments, the privacy policy must say so.
   These pages are templates, not legal advice.
3. Replace the sample games, or keep them. See [ADDING-GAMES.md](ADDING-GAMES.md).
4. If you can run Node.js: `node tools/build.mjs`. Read the list it prints.
5. **Choose the final address now.** A browser ties downloads, saves and installed apps to
   the address. If you move, players start again (they can carry progress over with
   Settings → Save backup).

## 2. Choose a host

The site is plain files. Any host with **HTTPS** works. Without HTTPS, offline play and
installation are unavailable.

| Host | Good to know |
| --- | --- |
| GitHub Pages | Site up to 1 GB, soft limit 100 GB of traffic a month. Free accounts need a public repository. Not allowed as free hosting for running an online business. ([limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)) |
| Cloudflare Pages | Each file up to 25 MiB; up to 20,000 files on the free plan. ([limits](https://developers.cloudflare.com/pages/platform/limits)) |
| Netlify | The free plan has 300 credits a month: 20 per GB of traffic, 15 per production deploy, 2 per 10,000 requests. The site pauses when they run out. ([credits](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/)) |
| Vercel | Check that your use fits the free plan's terms, especially for commercial projects. ([terms](https://vercel.com/docs/limits/fair-use-guidelines)) |

Estimate traffic as *download size × number of downloads*. A 100 MB game downloaded
1,000 times is about 100 GB.

### GitHub Pages

The workflow in `.github/workflows/pages.yml` is ready.

1. Create a repository and push the whole project to its `main` branch. Make sure the
   hidden `.github` folder goes with it.

   ```bash
   git init -b main
   git add .
   git commit -m "UTR Games"
   git remote add origin https://github.com/USER/REPOSITORY.git
   git push -u origin main
   ```

2. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Open the **Actions** tab and wait for "Publish to GitHub Pages" to finish. If it ran
   before step 2 and failed, run it again.
4. Your site is at `https://USER.github.io/REPOSITORY/`.

From then on, every push publishes.

Git itself refuses files over 100 MB on GitHub, so keep each game file below that.

### Netlify

- **Drag and drop:** run the build on your computer, then drop the `site` folder on
  [Netlify Drop](https://docs.netlify.com/start/quickstarts/netlify-drop-quickstart/).
  Sign in to keep the project, and check that it is visible to everyone. Netlify says
  drops under 50 MB work best and files over 10 MB may get stuck.
- **From Git:** import the repository. `netlify.toml` sets everything.

### Cloudflare Pages

Connect the repository (or upload the `site` folder directly).

- Build command: `node tools/build.mjs`
- Output directory: `site`
- Set `siteUrl` in `studio.json`.

`site/_headers` is picked up automatically.

### Vercel

Import the repository. `vercel.json` sets everything.

### Your own server

Upload the **contents** of `site`. Check that:

- HTTPS is on.
- `.js` is served as `text/javascript`, `.json` as `application/json`,
  `.webmanifest` as `application/manifest+json`, `.wasm` as `application/wasm`.
- `sw.js`, `shell-manifest.js`, `catalog.json` and `studio.json` are not cached for long
  (`Cache-Control: no-cache`).

The site also works in a subfolder, such as `https://example.com/play/`.

## 3. Check the live site

1. Open the address. The three screens (Home, Library, Downloads) load.
2. Download a game and play it.
3. Turn on airplane mode, reload, and play it again.
4. Install it: the browser's "Install app" or "Add to Home screen".
5. On iPhone or iPad, open it in Safari, tap Share, then **Add to Home Screen**.
6. Share the link in a chat app and look at the preview (this needs `siteUrl`).

## 4. Releasing changes

- **A game update:** replace the files, raise `version` in `game.json`, write
  `whatsNew`, build, publish. Players receive it automatically (or from the Downloads
  screen if they turned automatic updates off). Only changed files are downloaded.
- **A launcher change:** run `node tools/build.mjs` before publishing. This step matters:
  it tells installed copies that there is something new, and they offer to reload.

If you upload by hand, never skip the build (or use the publisher page for game changes).

## 5. App stores

**Google Play (Android, with AdMob ads):** use the project in the `android` folder and
follow [ANDROID-ADMOB.md](ANDROID-ADMOB.md).

Ready to use:

- Screenshots in `store/screenshots/` (retake with `npm run images` after changing games)
- `store/feature-graphic-1024x500.png`
- Descriptions in `store/listing-en.md` and `store/listing-ar.md`
- Privacy policy address: `https://your-address/privacy.html`

### Microsoft Store (Windows)

Optional, and without ads. Publish the website first; enter its address at
[PWABuilder](https://www.pwabuilder.com) and choose Windows.

Developer registration is free for individuals and companies
([announcement](https://blogs.windows.com/windowsdeveloper/2026/05/07/publish-to-microsoft-store-as-a-company-now-with-free-registration-and-faster-onboarding/)).

1. Register in Partner Center and reserve the app name.
2. Copy the package ID, publisher ID and publisher display name into PWABuilder's Windows
   options, and download the package.
3. Upload it with the screenshots, description, privacy address and age rating.

Guide: [Publish a PWA to the Microsoft Store](https://learn.microsoft.com/microsoft-edge/progressive-web-apps-chromium/how-to/microsoft-store).

### Apple App Store

Not covered by this package. iPhone and iPad players can use **Add to Home Screen**.

## Problems

| What you see | Try this |
| --- | --- |
| No download button, only online play | The site is not on HTTPS, or this browser or private window blocks offline storage |
| A new game does not appear | Run the build, publish, then reload the page |
| Download fails with a file check error | Publish the files again without changing them in transit; check no tool rewrites line endings or minifies games after the build |
| Game shows a blank screen | Open the browser console. Usual causes: paths starting with `/`, compressed Unity build, Godot threads |
| Install option missing | Open in Chrome or Edge over HTTPS; some browsers install only from their menu |
