package com.wosov.app;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;

import com.google.common.util.concurrent.FutureCallback;
import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;
import com.google.mlkit.genai.common.FeatureStatus;
import com.google.mlkit.genai.prompt.GenerateContentRequest;
import com.google.mlkit.genai.prompt.GenerateContentResponse;
import com.google.mlkit.genai.prompt.Generation;
import com.google.mlkit.genai.prompt.TextPart;
import com.google.mlkit.genai.prompt.java.GenerativeModelFutures;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.Locale;

public class MainActivity extends AppCompatActivity {

    private WebView webView;
    private TextToSpeech tts;
    private GenerativeModelFutures onDeviceModel = null;
    private boolean onDeviceModelAvailable = false;
    private volatile boolean wisprListening = false;
    private SpeechRecognizer speechRecognizer;
    private Intent speechIntent;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable restartRecognition = () -> startRecognition(false);
    private boolean continuousEnabled = false;
    private boolean recognizerActive = false;
    private String sttLang = "en-IN";
    private final int REQ_AUDIO = 101;
    private String pendingSharedText = null;
    private String lastSpokenText = "";
    private boolean pageLoaded = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        webView = findViewById(R.id.wosovWeb);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                pageLoaded = true;
                deliverPendingText();
            }
        });
        webView.setWebChromeClient(new WebChromeClient());

        webView.addJavascriptInterface(new WosovBridge(), "AndroidBridge");

        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                tts.setLanguage(new Locale("en", "IN"));
                tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override
                    public void onStart(String utteranceId) { }

                    @Override
                    public void onDone(String utteranceId) { notifySpeechDone(); }

                    @Override
                    public void onError(String utteranceId) { notifySpeechDone(); }
                });
            }
        });

        try {
            onDeviceModel = GenerativeModelFutures.from(Generation.INSTANCE.getClient());
            Futures.addCallback(onDeviceModel.checkStatus(), new FutureCallback<Integer>() {
                @Override
                public void onSuccess(Integer status) {
                    onDeviceModelAvailable = status != null && status == FeatureStatus.AVAILABLE;
                    notifyOnDeviceStatus();
                }

                @Override
                public void onFailure(Throwable t) {
                    onDeviceModelAvailable = false;
                    notifyOnDeviceStatus();
                }
            }, ContextCompat.getMainExecutor(this));
        } catch (Throwable t) {
            onDeviceModel = null;
            onDeviceModelAvailable = false;
        }

        initContinuousSpeech();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_AUDIO);
            }
        }

        captureIncoming(getIntent());
        webView.loadUrl("file:///android_asset/index.html");
    }

    private String jsonEscape(String s) {
        if (s == null) return "\"\"";
        String out = s.replace("\\", "\\\\").replace("\"", "\\\"")
                .replace("\n", "\\n").replace("\r", "\\r").replace("\t", "\\t")
                .replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
        return "\"" + out + "\"";
    }

    private void initContinuousSpeech() {
        if (speechRecognizer != null) return;
        speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this);
        speechRecognizer.setRecognitionListener(new RecognitionListener() {
            @Override
            public void onReadyForSpeech(Bundle params) { }

            @Override
            public void onBeginningOfSpeech() { }

            @Override
            public void onRmsChanged(float rmsdB) { }

            @Override
            public void onBufferReceived(byte[] buffer) { }

            @Override
            public void onEndOfSpeech() {
                recognizerActive = false;
            }

            @Override
            public void onError(int error) {
                recognizerActive = false;
                webView.evaluateJavascript("javascript:window.onAndroidSpeechError && window.onAndroidSpeechError(" + jsonEscape("stt_" + error) + ")", null);
                long delay = (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) ? 300 : 1200;
                scheduleRestart(delay);
            }

            @Override
            public void onResults(Bundle results) {
                recognizerActive = false;
                ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                String text = matches != null && !matches.isEmpty() ? matches.get(0) : "";
                if (!text.trim().isEmpty()) {
                    webView.evaluateJavascript("javascript:window.onAndroidSpeechResult && window.onAndroidSpeechResult(" + jsonEscape(text) + ")", null);
                }
                scheduleRestart(250);
            }

            @Override
            public void onPartialResults(Bundle partialResults) { }

            @Override
            public void onEvent(int eventType, Bundle params) { }
        });
        buildSpeechIntent();
    }

    private void buildSpeechIntent() {
        speechIntent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        speechIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        speechIntent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, sttLang);
        speechIntent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
        speechIntent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
    }

    private void startRecognition(boolean force) {
        runOnUiThread(() -> {
            if (recognizerActive || (tts != null && tts.isSpeaking())) return;
            if (wisprListening && !force) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M &&
                    ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_AUDIO);
                return;
            }
            buildSpeechIntent();
            try {
                recognizerActive = true;
                speechRecognizer.startListening(speechIntent);
            } catch (Exception e) {
                recognizerActive = false;
                scheduleRestart(1200);
            }
        });
    }

    private void stopRecognitionNow() {
        handler.removeCallbacks(restartRecognition);
        if (speechRecognizer != null && recognizerActive) {
            try { speechRecognizer.cancel(); } catch (Exception e) { }
        }
        recognizerActive = false;
    }

    private void scheduleRestart(long delay) {
        handler.removeCallbacks(restartRecognition);
        if (!continuousEnabled || wisprListening) return;
        handler.postDelayed(restartRecognition, delay);
    }

    private void notifyOnDeviceStatus() {
        webView.post(() -> webView.evaluateJavascript(
                "javascript:window.onOnDeviceStatus && window.onOnDeviceStatus(" +
                        (onDeviceModelAvailable ? "true" : "false") + ")", null));
    }

    private void sendOnDeviceResult(String callbackId, String json) {
        webView.evaluateJavascript(
                "javascript:window.onOnDeviceLlmResult && window.onOnDeviceLlmResult(" +
                        jsonEscape(callbackId == null ? "" : callbackId) + "," + jsonEscape(json) + ")", null);
    }

    private void notifySpeechDone() {
        webView.post(() -> webView.evaluateJavascript(
                "javascript:window.onAndroidSpeechDone && window.onAndroidSpeechDone(" +
                        jsonEscape(lastSpokenText == null ? "" : lastSpokenText) + ")", null));
    }

    private void captureIncoming(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_SEND.equals(action) && "text/plain".equals(intent.getType())) {
            pendingSharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
        } else if (Intent.ACTION_PROCESS_TEXT.equals(action)) {
            CharSequence cs = intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT);
            pendingSharedText = cs == null ? null : cs.toString();
        }
    }

    private void deliverPendingText() {
        if (!pageLoaded || pendingSharedText == null || pendingSharedText.trim().isEmpty()) return;
        final String text = pendingSharedText;
        pendingSharedText = null;
        webView.evaluateJavascript(
                "javascript:window.processHeardText && window.processHeardText(" + jsonEscape(text) + ")", null);
        Toast.makeText(this, "Wispr text received — translating…", Toast.LENGTH_SHORT).show();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureIncoming(intent);
        deliverPendingText();
    }

    class WosovBridge {
        @JavascriptInterface
        public void speak(String text, String langTag) {
            if (text == null) return;
            lastSpokenText = text;
            runOnUiThread(() -> {
                stopRecognitionNow();
                try {
                    Locale loc = Locale.forLanguageTag(langTag != null && !langTag.isEmpty() ? langTag.replace('_', '-') : "en-IN");
                    tts.setLanguage(loc);
                    tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "wosov_tts");
                } catch (Exception e) {
                    tts.setLanguage(new Locale("en", "IN"));
                    tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "wosov_tts");
                }
            });
        }

        @JavascriptInterface
        public String translate(String text, String from, String to) {
            if (text == null || text.trim().isEmpty()) return "";
            HttpURLConnection conn = null;
            try {
                String pair = (from == null || from.isEmpty() ? "en" : from) + "|" +
                        (to == null || to.isEmpty() ? "en" : to);
                String url = "https://api.mymemory.translated.net/get?q=" +
                        URLEncoder.encode(text, "UTF-8") + "&langpair=" + URLEncoder.encode(pair, "UTF-8");
                conn = (HttpURLConnection) new URL(url).openConnection();
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(8000);
                conn.setRequestMethod("GET");
                if (conn.getResponseCode() != HttpURLConnection.HTTP_OK) return text;
                BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"));
                StringBuilder body = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) body.append(line);
                reader.close();
                JSONObject json = new JSONObject(body.toString());
                JSONObject data = json.optJSONObject("responseData");
                String translated = data == null ? "" : data.optString("translatedText", "");
                if (json.optInt("responseStatus", 0) == 200 && translated != null &&
                        !translated.trim().isEmpty() && !translated.startsWith("MYMEMORY WARNING")) {
                    return translated.trim();
                }
            } catch (Exception e) {
                return text;
            } finally {
                if (conn != null) conn.disconnect();
            }
            return text;
        }

        @JavascriptInterface
        public void wakeWisprFlow(String langTag, String prompt) {
            runOnUiThread(() -> {
                wisprListening = true;
                if (!isWisprFlowInstalled()) {
                    openWisprFlow();
                    return;
                }
                String msg = (prompt == null || prompt.isEmpty()) ? "Dictate for WOSOV" : prompt;
                try {
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("text/plain");
                    send.putExtra(Intent.EXTRA_TEXT, msg);
                    send.setPackage("com.wispr.flowapp");
                    send.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(send);
                } catch (Exception e) {
                    openWisprFlow();
                }
                Toast.makeText(MainActivity.this, "Dictate in Wispr, then share back to WOSOV", Toast.LENGTH_LONG).show();
            });
        }

        @JavascriptInterface
        public void askOnDeviceLlm(String prompt, String callbackId) {
            runOnUiThread(() -> {
                if (onDeviceModel == null || !onDeviceModelAvailable) {
                    sendOnDeviceResult(callbackId, "{\"available\":false}");
                    return;
                }
                try {
                    GenerateContentRequest request = new GenerateContentRequest.Builder(new TextPart(prompt)).build();
                    ListenableFuture<GenerateContentResponse> future = onDeviceModel.generateContent(request);
                    Futures.addCallback(future, new FutureCallback<GenerateContentResponse>() {
                        @Override
                        public void onSuccess(GenerateContentResponse response) {
                            String text = "";
                            if (response != null && response.getCandidates() != null && !response.getCandidates().isEmpty()) {
                                String candidate = response.getCandidates().get(0).getText();
                                if (candidate != null) text = candidate;
                            }
                            sendOnDeviceResult(callbackId, "{\"available\":true,\"text\":" + jsonEscape(text) + "}");
                        }

                        @Override
                        public void onFailure(Throwable t) {
                            sendOnDeviceResult(callbackId, "{\"available\":false}");
                        }
                    }, ContextCompat.getMainExecutor(MainActivity.this));
                } catch (Throwable t) {
                    sendOnDeviceResult(callbackId, "{\"available\":false}");
                }
            });
        }

        @JavascriptInterface
        public void setWisprActive(boolean active) {
            wisprListening = active;
            if (active) stopRecognitionNow();
            else scheduleRestart(600);
        }

        @JavascriptInterface
        public void setContinuousListening(boolean enabled) {
            continuousEnabled = enabled;
            if (!enabled) handler.removeCallbacks(restartRecognition);
        }

        @JavascriptInterface
        public void startListening(String langTag) {
            if (langTag != null && !langTag.isEmpty()) sttLang = langTag;
            continuousEnabled = true;
            startRecognition(false);
        }

        @JavascriptInterface
        public void startMicNow(String langTag) {
            if (langTag != null && !langTag.isEmpty()) sttLang = langTag;
            continuousEnabled = false;
            startRecognition(true);
        }

        @JavascriptInterface
        public void stopListening() {
            continuousEnabled = false;
            stopRecognitionNow();
        }

        @JavascriptInterface
        public void openWisprFlow() {
            runOnUiThread(() -> {
                try {
                    Intent launchIntent = getPackageManager().getLaunchIntentForPackage("com.wispr.flowapp");
                    if (launchIntent != null) {
                        startActivity(launchIntent);
                    } else {
                        Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=com.wispr.flowapp"));
                        startActivity(view);
                    }
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Could not open Wispr Flow", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public boolean isWisprFlowInstalled() {
            try {
                getPackageManager().getPackageInfo("com.wispr.flowapp", 0);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void toast(String msg) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show());
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_AUDIO && grantResults.length > 0) {
            if (grantResults[0] == PackageManager.PERMISSION_GRANTED) startRecognition(false);
            else Toast.makeText(this, "Microphone permission needed for voice", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onDestroy() {
        continuousEnabled = false;
        stopRecognitionNow();
        if (speechRecognizer != null) {
            speechRecognizer.destroy();
            speechRecognizer = null;
        }
        if (tts != null) {
            tts.stop();
            tts.shutdown();
        }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }
}
