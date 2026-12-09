package com.wordpocket.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String INDEX = "https://" + HOST + "/assets/index.html";
    private static final int OPEN_PACK = 61;
    private static final String CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; object-src 'none'; form-action 'none'";
    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView web;
    private TextToSpeech speech;
    private volatile String speechState = "loading";
    private String activeUtterance;
    private long utteranceCount;
    private ValueCallback<Uri[]> chosenFile;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(245, 243, 233));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        web.setWebViewClient(new LocalAssets());
        web.setWebChromeClient(new PackPicker());
        web.addJavascriptInterface(new AudioBridge(), "PocketAudio");
        setContentView(web);
        web.loadUrl(INDEX);
        speech = new TextToSpeech(this, status -> main.post(() -> configureVoice(status)));
    }

    private final class LocalAssets extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !INDEX.equals(request.getUrl().toString());
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!"GET".equals(request.getMethod()) || !"https".equals(uri.getScheme()) || !HOST.equals(uri.getHost())) {
                return notFound();
            }
            String path = uri.getPath();
            if (path == null) return notFound();
            boolean pack = path.matches("/assets/packs/[a-z][a-z0-9-]*\\.json");
            if (!pack && !path.matches("/assets/[a-z][a-z0-9-]*\\.(html|css|mjs)")) return notFound();
            String mime = path.endsWith(".html") ? "text/html"
                : path.endsWith(".css") ? "text/css" : pack ? "application/json" : "text/javascript";
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store");
            headers.put("Content-Security-Policy", CSP);
            headers.put("X-Content-Type-Options", "nosniff");
            try {
                return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers,
                    getAssets().open(path.substring("/assets/".length())));
            } catch (IOException error) {
                return notFound();
            }
        }

        private WebResourceResponse notFound() {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
    }

    private final class PackPicker extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (chosenFile != null) chosenFile.onReceiveValue(null);
            chosenFile = callback;
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("*/*");
            intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[] {"application/json", "text/plain", "application/octet-stream"});
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try {
                startActivityForResult(intent, OPEN_PACK);
            } catch (ActivityNotFoundException error) {
                chosenFile = null;
                callback.onReceiveValue(null);
            }
            return true;
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != OPEN_PACK || chosenFile == null) return;
        ValueCallback<Uri[]> callback = chosenFile;
        chosenFile = null;
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        callback.onReceiveValue(uri != null && "content".equals(uri.getScheme()) ? new Uri[] {uri} : null);
    }

    private void configureVoice(int status) {
        if (speech == null || status != TextToSpeech.SUCCESS) {
            speechState = "unavailable";
            return;
        }
        Set<Voice> voices = speech.getVoices();
        Voice english = null;
        if (voices != null) {
            for (Voice voice : voices) {
                Set<String> features = voice.getFeatures();
                if (voice.isNetworkConnectionRequired() || !"en".equals(voice.getLocale().getLanguage())
                    || (features != null && features.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))) continue;
                if (english == null || "US".equals(voice.getLocale().getCountry())) english = voice;
                if ("US".equals(voice.getLocale().getCountry())) break;
            }
        }
        if (english == null || speech.setVoice(english) != TextToSpeech.SUCCESS) {
            speechState = "unavailable";
            return;
        }
        speech.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) {}
            @Override public void onDone(String id) {}
            @Override public void onError(String id) { main.post(() -> showAudioError(id)); }
        });
        speechState = "ok";
    }

    private final class AudioBridge {
        @JavascriptInterface
        public String speak(String text, float rate) {
            if (!"ok".equals(speechState)) return speechState;
            if (text == null || text.length() > TextToSpeech.getMaxSpeechInputLength()) return "unavailable";
            main.post(() -> {
                if (speech == null) return;
                activeUtterance = "pocket-" + ++utteranceCount;
                speech.setSpeechRate(rate >= 0.5f && rate <= 1.1f ? rate : 1f);
                int result = speech.speak(text, TextToSpeech.QUEUE_FLUSH, null, activeUtterance);
                if (result == TextToSpeech.ERROR) showAudioError(activeUtterance);
            });
            return "ok";
        }

        @JavascriptInterface
        public void stop() {
            main.post(MainActivity.this::stopSpeech);
        }
    }

    private void showAudioError(String id) {
        if (web != null && id.equals(activeUtterance)) {
            web.evaluateJavascript("window.PocketAudioError && window.PocketAudioError()", null);
        }
    }

    private void stopSpeech() {
        activeUtterance = null;
        if (speech != null) speech.stop();
    }

    @Override
    protected void onPause() {
        stopSpeech();
        super.onPause();
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("Boolean(window.PocketGoBack && window.PocketGoBack())", handled -> {
            if (!"true".equals(handled)) super.onBackPressed();
        });
    }

    @Override
    protected void onDestroy() {
        if (chosenFile != null) chosenFile.onReceiveValue(null);
        stopSpeech();
        if (speech != null) {
            speech.shutdown();
            speech = null;
        }
        if (web != null) {
            web.removeJavascriptInterface("PocketAudio");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
