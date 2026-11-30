package com.utrgames.app;

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.ServiceWorkerClientCompat;
import androidx.webkit.ServiceWorkerControllerCompat;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewFeature;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.function.Consumer;

/** One screen: the games launcher, with the parts only an app can do. */
public final class MainActivity extends ComponentActivity {
    private static final String TAG = "UtrGames";
    private static final String PACKED = "https://appassets.androidplatform.net/";

    private final String home = BuildConfig.SITE_URL.isEmpty() ? PACKED : BuildConfig.SITE_URL;

    private FrameLayout root;
    private WebView web;
    private View offline;
    private Bridge bridge;
    private OnBackPressedCallback back;
    private boolean immersive;
    private boolean failed;

    private ValueCallback<Uri[]> filePicked;
    private String fileText;
    private Consumer<Boolean> fileSaved;

    private final ActivityResultLauncher<Intent> pickFile = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(), result -> {
                if (filePicked == null) return;
                filePicked.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result.getResultCode(), result.getData()));
                filePicked = null;
            });

    private final ActivityResultLauncher<Intent> createFile = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(), this::writeFile);

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        setContentView(R.layout.activity_main);
        root = (FrameLayout) findViewById(R.id.root);
        web = (WebView) findViewById(R.id.web);
        offline = findViewById(R.id.offline);
        findViewById(R.id.retry).setOnClickListener(button -> load());

        WindowInsetsControllerCompat bars = bars();
        bars.setAppearanceLightStatusBars(false);
        bars.setAppearanceLightNavigationBars(false);
        ViewCompat.setOnApplyWindowInsetsListener(root, (view, insets) -> {
            Insets space = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            view.setPadding(space.left, space.top, space.right, space.bottom);
            return WindowInsetsCompat.CONSUMED;
        });

        back = new OnBackPressedCallback(false) {
            @Override
            public void handleOnBackPressed() {
                web.goBack();
            }
        };
        getOnBackPressedDispatcher().addCallback(this, back);

        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.setBackgroundColor(Color.rgb(13, 10, 43));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebViewAssetLoader packed = BuildConfig.SITE_URL.isEmpty()
                ? new WebViewAssetLoader.Builder().addPathHandler("/", new SiteAssets(getAssets())).build()
                : null;
        if (packed != null && WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_BASIC_USAGE)
                && WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_SHOULD_INTERCEPT_REQUEST)) {
            ServiceWorkerControllerCompat.getInstance().setServiceWorkerClient(new ServiceWorkerClientCompat() {
                @Override
                public WebResourceResponse shouldInterceptRequest(@NonNull WebResourceRequest request) {
                    return packed.shouldInterceptRequest(request.getUrl());
                }
            });
        }

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return packed == null ? null : packed.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // Anything that isn't part of the launcher opens in the phone's browser.
                if (!request.isForMainFrame() || request.getUrl().toString().startsWith(home)) return false;
                openOutside(request.getUrl());
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showOffline();
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame()) showOffline();
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                back.setEnabled(!failed && view.canGoBack());
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // The page's process stopped (often low memory). Start again instead of closing.
                root.removeView(view);
                view.destroy();
                web = null;
                recreate();
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams parameters) {
                if (filePicked != null) filePicked.onReceiveValue(null);
                filePicked = callback;
                // Phones don't agree on the type of a backup file, so any file can be chosen.
                Intent choose = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try {
                    pickFile.launch(choose);
                } catch (ActivityNotFoundException none) {
                    filePicked = null;
                    return false;
                }
                return true;
            }
        });

        bridge = new Bridge(this);
        bridge.attach(web, home);
        load();
    }

    private void load() {
        failed = false;
        offline.setVisibility(View.GONE);
        web.setVisibility(View.VISIBLE);
        web.loadUrl(home);
    }

    private void showOffline() {
        failed = true;
        back.setEnabled(false);
        web.setVisibility(View.INVISIBLE);
        offline.setVisibility(View.VISIBLE);
    }

    private void openOutside(Uri address) {
        String scheme = address.getScheme();
        if (!"https".equals(scheme) && !"http".equals(scheme) && !"mailto".equals(scheme)) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, address).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException none) {
            Log.w(TAG, "Nothing can open " + address);
        }
    }

    /** Hides the system bars and keeps the screen on while a game is open. */
    void fullScreen(boolean on) {
        immersive = on;
        WindowInsetsControllerCompat bars = bars();
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        if (on) {
            bars.hide(WindowInsetsCompat.Type.systemBars());
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } else {
            bars.show(WindowInsetsCompat.Type.systemBars());
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
    }

    private WindowInsetsControllerCompat bars() {
        return WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
    }

    void share(String text) {
        String link = "https://play.google.com/store/apps/details?id=" + getPackageName();
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text + "\n" + link);
        startActivity(Intent.createChooser(send, null));
    }

    /** Lets the player choose where to keep a backup file. */
    void saveFile(String name, String text, Consumer<Boolean> done) {
        if (fileSaved != null) {
            done.accept(false);
            return;
        }
        fileText = text;
        fileSaved = done;
        Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/json")
                .putExtra(Intent.EXTRA_TITLE, name.replaceAll("[^A-Za-z0-9._-]", "_"));
        try {
            createFile.launch(create);
        } catch (ActivityNotFoundException none) {
            finishSaving(false);
        }
    }

    private void writeFile(ActivityResult result) {
        Uri target = result.getData() == null ? null : result.getData().getData();
        boolean saved = false;
        if (result.getResultCode() == RESULT_OK && target != null && fileText != null) {
            try (OutputStream out = getContentResolver().openOutputStream(target, "wt")) {
                if (out != null) {
                    out.write(fileText.getBytes(StandardCharsets.UTF_8));
                    saved = true;
                }
            } catch (IOException | SecurityException error) {
                Log.w(TAG, "Could not save the file", error);
            }
        }
        finishSaving(saved);
    }

    private void finishSaving(boolean saved) {
        Consumer<Boolean> done = fileSaved;
        fileSaved = null;
        fileText = null;
        if (done != null) done.accept(saved);
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        // Ads and dialogs bring the system bars back.
        if (focused && immersive) fullScreen(true);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        bridge.resume();
    }

    @Override
    protected void onPause() {
        // Never pauseTimers(): it would also freeze the ads, which use their own WebViews.
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        bridge.destroy();
        if (web != null) {
            root.removeView(web);
            web.destroy();
        }
        super.onDestroy();
    }
}
