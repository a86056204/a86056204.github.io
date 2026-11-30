package com.utrgames.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.webkit.WebView;

import androidx.annotation.NonNull;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.Collections;
import java.util.GregorianCalendar;

/** Messages between the launcher page (assets/js/native.js) and the app. */
final class Bridge implements WebViewCompat.WebMessageListener {
    private static final String BIRTH_YEAR = "birthYear";

    private final MainActivity activity;
    private final Ads ads;
    private final SharedPreferences player;
    private JavaScriptReplyProxy page;

    Bridge(MainActivity activity) {
        this.activity = activity;
        this.ads = new Ads(activity, this::sendState);
        this.player = activity.getSharedPreferences("player", Context.MODE_PRIVATE);
    }

    /** Connects the page. Only pages from the games' own address can talk to the app. */
    void attach(WebView web, String home) {
        // A very old Android System WebView can't do this safely: games work, without ads.
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return;
        Uri address = Uri.parse(home);
        String origin = address.getScheme() + "://" + address.getEncodedAuthority();
        WebViewCompat.addWebMessageListener(web, "UTRNative", Collections.singleton(origin), this);
        Age.Group group = group();
        if (group != null) ads.start(group);
    }

    void resume() {
        ads.refresh();
    }

    void destroy() {
        page = null;
        ads.destroy();
    }

    @Override
    public void onPostMessage(@NonNull WebView view, @NonNull WebMessageCompat message, @NonNull Uri sourceOrigin,
                              boolean isMainFrame, @NonNull JavaScriptReplyProxy reply) {
        // Games run in frames and have no business here.
        if (!isMainFrame || message.getType() != WebMessageCompat.TYPE_STRING || message.getData() == null) return;
        try {
            JSONObject request = new JSONObject(message.getData());
            page = reply;
            switch (request.getString("type")) {
                case "hello":
                    sendState();
                    break;
                case "age":
                    setAge(request.getInt("year"));
                    break;
                case "show": {
                    int id = request.getInt("id");
                    ads.show(earned -> sendResult(reply, id, earned));
                    break;
                }
                case "save": {
                    int id = request.getInt("id");
                    activity.saveFile(request.getString("name"), request.getString("data"), saved -> sendResult(reply, id, saved));
                    break;
                }
                case "privacy":
                    ads.showPrivacyOptions();
                    break;
                case "immersive":
                    activity.fullScreen(request.getBoolean("on"));
                    break;
                case "share":
                    activity.share(request.getString("text"));
                    break;
                default:
                    break;
            }
        } catch (JSONException ignored) {
            // Not one of our messages.
        }
    }

    private static int thisYear() {
        return new GregorianCalendar().get(Calendar.YEAR);
    }

    /** Null until the player has answered. */
    private Age.Group group() {
        if (!BuildConfig.AGE_SCREEN) return Age.Group.CHILD;
        int year = player.getInt(BIRTH_YEAR, 0);
        return year == 0 ? null : Age.group(year, thisYear());
    }

    /** The first answer stays, even if the player erases their game progress. */
    private void setAge(int year) {
        if (group() == null && Age.plausible(year, thisYear())) {
            player.edit().putInt(BIRTH_YEAR, year).apply();
            ads.start(Age.group(year, thisYear()));
        }
        sendState();
    }

    private void sendState() {
        try {
            send(page, new JSONObject()
                    .put("type", "state")
                    .put("askAge", group() == null)
                    .put("ready", ads.ready())
                    .put("privacy", ads.privacyOptionsRequired()));
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private void sendResult(JavaScriptReplyProxy to, int id, boolean ok) {
        try {
            send(to, new JSONObject().put("type", "result").put("id", id).put("ok", ok));
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    private static void send(JavaScriptReplyProxy to, JSONObject message) {
        if (to != null && WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            to.postMessage(message.toString());
        }
    }
}
