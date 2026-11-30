package com.utrgames.app;

import android.content.res.AssetManager;
import android.webkit.WebResourceResponse;

import androidx.annotation.NonNull;
import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Serves the games packed inside the app as if they came from a website. */
final class SiteAssets implements WebViewAssetLoader.PathHandler {
    private static final Map<String, String> TYPES = new HashMap<>();

    static {
        String[] known = {
            "html text/html", "js text/javascript", "mjs text/javascript", "css text/css", "json application/json",
            "webmanifest application/manifest+json", "txt text/plain", "xml application/xml", "svg image/svg+xml",
            "png image/png", "jpg image/jpeg", "jpeg image/jpeg", "gif image/gif", "webp image/webp", "avif image/avif",
            "ico image/x-icon", "woff2 font/woff2", "woff font/woff", "ttf font/ttf", "otf font/otf",
            "mp3 audio/mpeg", "ogg audio/ogg", "wav audio/wav", "m4a audio/mp4", "mp4 video/mp4", "webm video/webm",
            "wasm application/wasm",
        };
        for (String pair : known) {
            String[] parts = pair.split(" ");
            TYPES.put(parts[0], parts[1]);
        }
    }

    private final AssetManager assets;

    SiteAssets(AssetManager assets) {
        this.assets = assets;
    }

    @Override
    @NonNull
    public WebResourceResponse handle(@NonNull String path) {
        if (path.isEmpty() || path.endsWith("/")) path += "index.html";
        String extension = path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        String type = TYPES.containsKey(extension) ? TYPES.get(extension) : "application/octet-stream";
        boolean text = type.startsWith("text/") || type.endsWith("json") || type.endsWith("xml");
        try {
            InputStream file = assets.open("site/" + path);
            return new WebResourceResponse(type, text ? "utf-8" : null, 200, "OK",
                    Collections.singletonMap("Cache-Control", "no-cache"), file);
        } catch (IOException missing) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
    }
}
