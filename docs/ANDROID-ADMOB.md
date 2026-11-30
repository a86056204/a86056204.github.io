# The Android app and AdMob

The `android` folder is a complete Android project. The app shows your UTR Games
launcher and games, and adds **rewarded video ads** from Google AdMob: the player taps
"Watch an ad" and gets a hint, a second chance or an extra life. There are no banners
and no pop-up ads.

Store rules below were checked in November 2026. Check the linked pages again before
you submit.

> **Not yet built.** The project was written and checked without Google's build tools, so
> your first build (step 3) is its first real one. If it fails, keep the error message:
> it says which file and line to fix.

## 1. Decide two things

Both are in `android/utr.properties`.

**The app ID** (`applicationId`, now `com.utrgames.app`). It identifies your app on
Google Play and **can never be changed after you publish**. If you own a domain, use it
backwards, such as `com.yourname.utrgames`.

**Where the games come from** (`siteUrl`):

| `siteUrl` | What happens |
| --- | --- |
| Your website address | The app shows your published site. A new game appears without an app update. Players need a connection the first time. |
| Empty | The site is packed inside the app. A new game needs a new app version on Google Play. |

Use the final address, one that doesn't redirect elsewhere. You need a website either way, for the privacy policy and `app-ads.txt`
([PUBLISHING.md](PUBLISHING.md)). A website address is the better choice for publishing
games often. If the site is on another address later, change `siteUrl` and release an
update.

## 2. Try it first with test ads

Test builds always use Google's test ad unit, so you can try everything before you have
an AdMob account. Real IDs come in step 4.

## 3. Build the app

### Option A: on GitHub (nothing to install)

1. Put the whole project in a GitHub repository, including the hidden `.github` folder.
2. Open **Actions → Android app → Run workflow**.
3. When it finishes, download **utr-games-test-apk** from the bottom of the run, unzip it,
   send the `.apk` to your Android phone and open it. The phone asks you to allow
   installing from that source.

### Option B: Android Studio

1. Install [Android Studio](https://developer.android.com/studio).
2. If `siteUrl` is empty, run `node tools/build.mjs` in the project folder.
3. In Android Studio choose **Open** and select the `android` folder. Let it finish
   syncing.
4. Connect a phone with USB debugging on, and press **Run**.

### Check on a real phone

- [ ] The first start asks for the birth year, and asks only once.
- [ ] In each sample game, the "Watch an ad" button shows a **test ad**.
      (Circuit Link: below the board. The other two: after a game over.)
- [ ] The reward arrives only after the ad is watched far enough; closing early gives nothing.
- [ ] Started in airplane mode, downloaded games still play and no ad button appears.
- [ ] The back button leaves a game, then the app.
- [ ] Arabic, rotation, "Save backup" and "Restore backup" work.

## 4. Set up AdMob

1. Create an account at [admob.google.com](https://admob.google.com).
2. **Apps → Add app → Android.** If the app isn't on Google Play yet, say so; you link it
   later.
3. In that app, **Ad units → Add ad unit → Rewarded.** The reward amount and name there
   are not used: the game decides the bonus.
4. Copy both IDs into `android/utr.properties`:

   ```properties
   admobAppId=ca-app-pub-0000000000000000~0000000000
   rewardedAdUnitId=ca-app-pub-0000000000000000/0000000000
   ```

   The app ID has a `~`, the ad unit ID has a `/`.
5. **Privacy & messaging → European regulations:** create and publish the consent message
   for your app. Without it, players in the EEA, UK and Switzerland may get no ads.
   Consider the US state regulations message too.

**Never tap your own live ads**, and don't ask others to. Google can close the account.
Debug builds are safe. To try a release build on your own phone, first add the phone
under **Settings → Test devices** in AdMob.

### app-ads.txt

AdMob uses this file to confirm that you may sell the app's ads
([help](https://support.google.com/admob/answer/9363762)).

1. In AdMob, copy your `app-ads.txt` line. It looks like
   `google.com, pub-0000000000000000, DIRECT, …`.
2. Paste it into `site/app-ads.txt` and publish the site.
3. It must open at the **root** of the developer website named in your Google Play listing:
   `https://your-domain/app-ads.txt`. A GitHub *project* site
   (`name.github.io/repository/`) cannot do that. Use your own domain, or put the file in
   a repository named `name.github.io`.

## 5. Players of all ages

You chose an app for everyone, so Google Play's
[Families rules](https://support.google.com/googleplay/android-developer/answer/9893335)
apply. This is what the app already does:

| Rule | In the app |
| --- | --- |
| Neutral age question | A list of years with nothing pre-selected, asked once, with no hint of a limit |
| Only approved ad SDKs for children | Google's `play-services-ads`, which is on the [list](https://support.google.com/googleplay/android-developer/answer/9283445) |
| No personalised ads or advertising ID for children | Under 13: marked as child-directed before the ads SDK starts |
| Suitable ads | Every request asks for rating G |
| No surprise ads | Rewarded ads only, started by the player's tap |
| Unknown age | No ads are requested until the question is answered |

Two things are yours to check:

- Families rules require that a child can **close any ad after 5 seconds**, optional ads
  included. Google's servers decide how an ad looks, so test with a child's birth year
  (clear the app's storage to be asked again). If you see an ad that breaks the rule, or
  you would rather not risk it, set `adsForChildren=false`.
- Google released a newer ads SDK ("Next-Gen") and keeps the one used here in maintenance
  mode. The newer one was not on the Families list when this was written. Review this
  from time to time.

If you change `ageScreen` or `adsForChildren`, update `site/privacy.html` to match.

## 6. Build the version for Google Play

Google Play needs a signed **app bundle** (`.aab`). The build stops with a message until
your own AdMob IDs are filled in.

Create your upload key once (`keytool` comes with Java and Android Studio), and **keep the
file and its password safe**. Never put them in the project or the repository.

```bash
keytool -genkeypair -v -keystore utr-upload.jks -alias utr -keyalg RSA -keysize 2048 -validity 10000
```

**Android Studio:** Build → Generate Signed App Bundle / APK → Android App Bundle, and
choose the key.

**GitHub:** in the repository, **Settings → Secrets and variables → Actions**, add:

| Secret | Value |
| --- | --- |
| `UTR_KEYSTORE_BASE64` | The key file as text. Linux: `base64 -w0 utr-upload.jks`. macOS: `base64 -i utr-upload.jks`. Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("utr-upload.jks"))` |
| `UTR_KEYSTORE_PASSWORD` | The password you chose |
| `UTR_KEY_ALIAS` | `utr` |
| `UTR_KEY_PASSWORD` | The same password (unless you set a separate one) |

Run the workflow again and download **utr-games-play-bundle**.

For every later upload, raise `versionCode` by 1.

## 7. Google Play Console

- Registration is a one-time US$25
  ([source](https://support.google.com/googleplay/android-developer/answer/6112435)).
- Personal accounts created after 13 November 2023 need a closed test with at least 12
  testers for 14 days in a row before production
  ([source](https://support.google.com/googleplay/android-developer/answer/14151465)).
- New apps must target Android API 36; this project does
  ([source](https://developer.android.com/google/play/requirements/target-sdk)).

Under **App content**:

| Form | Answer |
| --- | --- |
| Privacy policy | `https://your-address/privacy.html` (fill in `owner` and `contactEmail` in `site/studio.json` first) |
| Ads | Yes, the app contains ads |
| Advertising ID | Yes, used for advertising |
| Target audience | Every age group your games are for, including children |
| Data safety | Declare what the ads SDK collects: IP address, app interactions, diagnostics, and device or other IDs, for advertising, analytics and fraud prevention, encrypted in transit ([Google's list](https://developers.google.com/admob/android/privacy/play-data-disclosure)). Add anything your own games collect. |
| Content rating | Answer for all your games, and again when a new game changes the answers |

Use the texts and images in the `store` folder for the listing. Enter your website as the
developer website, so `app-ads.txt` can be found. After the app is published, link it in
AdMob (**Apps → your app → App settings → Add store**). Expect limited ads until AdMob
has reviewed the app.

Google can refuse apps that are no more than a website in a frame, so publish real,
complete games. Replace the three samples with yours.

## Adding "Watch an ad" to your own game

```js
UTR.onRewardChange((canReward) => { button.hidden = !canReward; });

button.addEventListener('click', async () => {
  if (await UTR.reward()) giveTheBonus();
});
```

- `canReward` stays `false` in a web browser and while no ad is ready.
- Call `UTR.reward()` directly from the tap; it refuses otherwise.
- Say on the button that it is an ad and what the player gets.
- Never require an ad to keep playing, and never reward clicking an ad.
