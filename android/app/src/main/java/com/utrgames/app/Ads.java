package com.utrgames.app;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;

import androidx.annotation.NonNull;

import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AgeRestrictedTreatment;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.RequestConfiguration;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

import java.util.function.Consumer;

/**
 * Rewarded ads only, and only after the player's age group is known:
 * age settings first, then consent, then the ads SDK. All methods run on the main thread.
 */
final class Ads {
    private static final String TAG = "UtrAds";
    /** Google lets a loaded rewarded ad be shown for one hour. */
    private static final long FRESH_FOR = 55 * 60 * 1000L;
    private static final long FIRST_RETRY = 10 * 1000L;
    private static final long LAST_RETRY = 5 * 60 * 1000L;

    private final Activity activity;
    private final Runnable onChange;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable retry = this::load;

    private ConsentInformation consent;
    private RewardedAd ad;
    private long loadedAt;
    private long retryAfter = FIRST_RETRY;
    private boolean initializing;
    private boolean initialized;
    private boolean loading;
    private boolean destroyed;
    /** Test builds may show test ads before a consent message has been set up in AdMob. */
    private boolean testWithoutConsent;
    /** Raised when the consent choices change, so ads requested earlier are dropped. */
    private int choices;

    Ads(Activity activity, Runnable onChange) {
        this.activity = activity;
        this.onChange = onChange;
    }

    boolean ready() {
        return ad != null && SystemClock.elapsedRealtime() - loadedAt < FRESH_FOR;
    }

    boolean privacyOptionsRequired() {
        return consent != null && consent.getPrivacyOptionsRequirementStatus()
                == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
    }

    void start(Age.Group group) {
        if (consent != null || destroyed) return;
        if (group == Age.Group.CHILD && !BuildConfig.ADS_FOR_CHILDREN) return;

        AgeRestrictedTreatment treatment = group == Age.Group.CHILD ? AgeRestrictedTreatment.CHILD
                : group == Age.Group.TEEN ? AgeRestrictedTreatment.TEEN
                : AgeRestrictedTreatment.UNSPECIFIED;
        MobileAds.setRequestConfiguration(MobileAds.getRequestConfiguration().toBuilder()
                .setAgeRestrictedTreatment(treatment)
                // The same games are for everyone, so every ad must be suitable for everyone.
                .setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_G)
                .build());

        consent = UserMessagingPlatform.getConsentInformation(activity);
        ConsentRequestParameters parameters = new ConsentRequestParameters.Builder()
                .setTagForUnderAgeOfConsent(group != Age.Group.ADULT)
                .build();
        consent.requestConsentInfoUpdate(activity, parameters,
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity, error -> {
                    if (error != null) Log.w(TAG, "Consent form: " + error.getMessage());
                    initialize();
                }),
                error -> {
                    Log.w(TAG, "Consent update: " + error.getMessage());
                    testWithoutConsent = BuildConfig.DEBUG;
                    initialize();
                });
        // An answer from an earlier visit can be used straight away.
        initialize();
    }

    private void initialize() {
        if (destroyed) return;
        onChange.run();
        if (!mayRequest()) return;
        if (initialized) {
            load();
        } else if (!initializing) {
            initializing = true;
            new Thread(() -> MobileAds.initialize(activity.getApplicationContext(), status -> main.post(() -> {
                initialized = true;
                load();
            }))).start();
        }
    }

    private boolean mayRequest() {
        return consent.canRequestAds() || testWithoutConsent;
    }

    private void load() {
        main.removeCallbacks(retry);
        if (destroyed || !initialized || loading || ad != null || !mayRequest()) return;
        loading = true;
        int requested = choices;
        RewardedAd.load(activity, BuildConfig.REWARDED_AD_UNIT, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
            @Override
            public void onAdLoaded(@NonNull RewardedAd loaded) {
                loading = false;
                if (requested != choices) {
                    load();
                    return;
                }
                ad = loaded;
                loadedAt = SystemClock.elapsedRealtime();
                retryAfter = FIRST_RETRY;
                if (!destroyed) onChange.run();
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError error) {
                loading = false;
                Log.w(TAG, "No ad: " + error.getMessage());
                if (destroyed) return;
                main.postDelayed(retry, retryAfter);
                retryAfter = Math.min(retryAfter * 2, LAST_RETRY);
            }
        });
    }

    /** Shows the loaded ad. The answer is true only if the player earned the reward. */
    void show(Consumer<Boolean> done) {
        if (!ready()) {
            done.accept(false);
            refresh();
            return;
        }
        RewardedAd showing = ad;
        ad = null;
        onChange.run();
        boolean[] earned = {false};
        showing.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override
            public void onAdDismissedFullScreenContent() {
                done.accept(earned[0]);
                load();
            }

            @Override
            public void onAdFailedToShowFullScreenContent(@NonNull AdError error) {
                Log.w(TAG, "Ad not shown: " + error.getMessage());
                done.accept(false);
                load();
            }
        });
        showing.show(activity, reward -> earned[0] = true);
    }

    /** Replaces an ad that has become too old. */
    void refresh() {
        if (consent == null) return;
        if (ad != null && !ready()) {
            ad = null;
            onChange.run();
        }
        load();
    }

    void showPrivacyOptions() {
        if (consent == null) return;
        UserMessagingPlatform.showPrivacyOptionsForm(activity, error -> {
            if (error != null) Log.w(TAG, "Privacy options: " + error.getMessage());
            choices++;
            ad = null;
            initialize();
        });
    }

    void destroy() {
        destroyed = true;
        ad = null;
        main.removeCallbacksAndMessages(null);
    }
}
