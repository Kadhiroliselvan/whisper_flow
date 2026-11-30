# WOSOV — Whisper One Shop One Voice

**Your whole shop. One voice.**

## Try these voice commands

- **Create a bill:** “Bill two Tata Salt, UPI.”
- **Generate a bill for three items:** “Generate a bill for 3 Parle-G, cash.”
- **Check expiry warnings:** “Read alerts.” (Includes expiry and low-stock warnings, such as the Amul Milk expiry alert.)
- **Show sales:** “Show sales.”
- **Show stock:** “Show stock.”

Billing creates a draft for you to review and confirm. These commands can be spoken, entered in the dictation box, or typed in the app.

**Language scope (Stage 1):** WOSOV is designed for use with multiple languages. This first-stage prototype focuses on testing and validating English, Hindi, and Tamil; support and recognition quality for other languages can vary by device, browser, and speech service.

WOSOV is a voice-first, mobile-friendly operating assistant concept for Indian Kirana stores. It helps a shop owner handle billing, stock checks, damage/expiry awareness, suppliers, and simple order notes using voice + guided confirmation cards. This repo contains:

- A **web app** (HTML/CSS/JS) you can run locally in a browser.
- A **native Android app** (WebView) that loads the same UI from `assets` and adds:
  - Android **TextToSpeech** for spoken replies (phone speaker).
  - Android **speech recognition** (`RecognizerIntent`) as a fallback input path.
  - Hooks to open **Wispr Flow** (`com.wispr.flowapp`) for better Indian-accent dictation (use Wispr keyboard/Bubble in the app’s dictation box).

> Demo/PoC only: UPI/payment is **simulated** (no real PSP integration). Data is stored in **localStorage** (web) inside the app WebView (Android).

## Features (current)

- **One-page UI** with tabs: **Voice**, **Stock**, **Orders & Suppliers**, **Sales & Shrinkage**
- Dashboard metrics (sales today, cash/UPI totals, low stock count, shrinkage total, order counts)
- **Voice flows (guided)**:
  - Billing: e.g. “Bill two Tata Salt and half kilo Toor Dal, UPI/cash” → draft card → **confirm** → updates stock + logs sale (demo). If payment is omitted, say **“UPI”**, **“U P I”**, **“GPay”**, or **“cash”** when the payment card appears.
  - Damage: “Mark three Amul Milk packets damaged today” → draft → confirm (optional supplier claim flag) → shrinkage log
  - Alerts/read warnings, basic navigation commands (“show stock”, etc.)
  - **Wispr Flow dictation box**: tap **Wake Wispr** → dictate in any language → share back or **Use text** → MyMemory translates → same command parsing + confirm cards
  - **Hands-free toggle**: On (default) = mic always on; Off = only the footer mic button starts/stops listening
  - **Stored command catalog**: common shop commands are saved in `localStorage` (`wosov_command_db_v1`); say **“list commands”** to hear/read them
- **MyMemory translation**: multilingual input translated to English for commands; customer/owner conversation translated both ways with **Speak to customer** TTS
- **Detected-language voice output**: spoken replies, alerts and confirmations use the language detected from the customer's speech (or the Customer selector before the first utterance); the owner card text stays in English
- **Always-visible multilingual keyboard**: English / हिन्दी / தமிழ் chips in the footer; type or paste anytime and tap **Use** (or Enter) to run the same command flow
- **On-device small LLM**: Gemini Nano via ML Kit GenAI parses intent, items, quantities and payment and answers general/off-topic questions on supported Android devices; no API key or cloud endpoint is used, with local answers as fallback
- **Languages (UI selector)**: includes English (India), Hindi, Tamil, Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Urdu, Odia, Assamese (TTS/STT quality depends on device engines)
- **Preloaded demo data**: 10 stock items + 3 suppliers (reset logic clears bad cache on first load after certain updates)
- **Undo toast** for recent actions (demo)

## Project structure

```
.
├── index.html          # Web UI
├── styles.css
├── app.js              # App logic (shared)
├── Dockerfile
├── docker-compose.yml
├── wosov-local.tar     # Prebuilt Docker image
├── android/            # Android Studio/Gradle project (WebView app)
    └── app/src/main/
        ├── assets/     # Copy of index.html/css/app.js loaded by WebView
        ├── java/.../MainActivity.java
        └── ...
└── docs/               # Pitch deck and project documentation
```

## Pitch deck and project documentation

- [WOSOV pitch deck](./docs/WOSOV-Pitch-Deck.pptx) — editable 10-slide presentation.
- [Project documentation (Markdown)](./docs/WOSOV-Project-Documentation.md)
- [Project documentation (Word)](./docs/WOSOV-Project-Documentation.docx)

## Run the web app (quick)

From the repo root (PowerShell on Windows):

```powershell
python -m http.server 4173
```

Open `http://localhost:4173` in a browser. Browser speech recognition varies by browser; use **Chrome** or **Edge** and allow microphone access. In the web app, tap the mic to start listening—browsers do not permit hands-free microphone startup on page load. Recognition may require an online browser speech service.

## Run WOSOV in Docker

This builds and serves only the WOSOV web app; the Android project and APKs are excluded from the image. Install and start Docker Desktop, then run this command from the repository root:

```powershell
docker compose up --build -d
```

Open `http://localhost:8080` in a browser. Compose publishes host port `8080` to container port `80`. In the web version, tap the mic to start listening and allow browser microphone access; speech recognition support and service availability vary by browser. To stop the container:

```powershell
docker compose down
```

Microphone access requires browser permission. Translation and web fonts use external services and need internet access.

### Run the prebuilt image from the TAR archive

The `wosov-local.tar` file contains the prebuilt `wosov-local:latest` image. From the repository root, load and run it with Docker:

```powershell
docker load -i .\wosov-local.tar
docker run -d --rm --name wosov -p 127.0.0.1:8080:80 wosov-local:latest
```

Open `http://localhost:8080`. Stop the container with:

```powershell
docker stop wosov
```

No npm or Python packages are needed for the web app; Nginx in the Docker image serves the static HTML, CSS, and JavaScript. Docker Desktop is required. Internet access is needed for web fonts and translation.

## Build & install the Android app

### Requirements

- Android SDK (platform-tools, build-tools, platforms as configured in `android/app/build.gradle`)
- JDK 17 (project uses Java 17 in Gradle config)
- ADB + a connected Android device (USB debugging) or emulator

### Build (debug)

From repo root:

```powershell
cd android
$env:JAVA_HOME="C:\Path\To\JDK17"
$env:ANDROID_SDK_ROOT="C:\Users\<you>\AppData\Local\Android\Sdk"
$env:GRADLE_USER_HOME="C:\Users\<you>\.gradle"
.\gradlew.bat :app:assembleDebug
```

APK output (typical):

`android/app/build/outputs/apk/debug/app-debug.apk`

### Install to a connected device

```powershell
$env:ANDROID_SDK_ROOT="C:\Users\<you>\AppData\Local\Android\Sdk"
& "$env:ANDROID_SDK_ROOT\platform-tools\adb.exe" install -r android\app\build\outputs\apk\debug\app-debug.apk
& "$env:ANDROID_SDK_ROOT\platform-tools\adb.exe" shell am start -n com.wosov.app/.MainActivity
```

## Wispr Flow (recommended for Indian accents)

1. Install **Wispr Flow** from Google Play (package commonly `com.wispr.flowapp`).
2. Enable its keyboard/Bubble/permissions as prompted by Wispr.
3. In **WOSOV (Android app)**: go to **Voice** tab, tap the dictation box, use **Wispr** to dictate, then tap **Use text**. Confirm actions on the card.

The in-app button labeled **“Wake Wispr (dictate)”** opens Wispr Flow on Android (or its Play Store page if it is not installed). Dictate in any language you like, then either:
- use Wispr's **Share** action and pick **WOSOV** (the app is registered for `ACTION_SEND` / `ACTION_PROCESS_TEXT` with `text/plain`), or
- paste/type the dictated text into the dictation box and tap **Use text**.

Either path calls `window.processHeardText(text)`, which detects the input language and uses **MyMemory** to translate it to English before running the normal command parser. The **Heard** box shows `original → English`.

## MyMemory translator

- Endpoint: `https://api.mymemory.translated.net/get?q=<text>&langpair=<from>|<to>` (e.g. `hi|en`, `ta|hi`).
- On Android, translation runs through the native bridge (`AndroidBridge.translate`) to avoid WebView CORS issues; in a plain browser it uses `fetch`. Set `window.WOSOV_TRANSLATE_URL` to override with your own POST translation endpoint.
- The **Orders & Suppliers** translation panel now translates live in both directions using the **Customer** and **Store Owner / Voice** selectors, and **Speak to customer** reads the reply aloud in the customer's language.
- Results are cached per session. If MyMemory is unavailable (offline/quota), a small built-in demo phrase dictionary is used and the **Translator** chip turns amber. Anonymous MyMemory access is rate-limited (~5,000 characters/day).

## On-device AI (Gemini Nano)

Open the **Voice** tab → **On-device AI (Gemini Nano)** to see the model status. There is no key, cloud endpoint, account, or network prompt call.

On supported Android devices (API 26+, AICore installed, Gemini Nano available), `MainActivity` creates an ML Kit GenAI `GenerativeModelFutures` and exposes it to the WebView as `AndroidBridge.askOnDeviceLlm(prompt, callbackId)`. WOSOV translates non-English input to English first, then asks the model for JSON containing `intent`, `items`, `payment`, `ownerText` and `customerReply`. The prompt includes the stored command catalog and the stock catalogue; items are validated against demo stock, all actions still require confirmation, and general/off-topic questions are answered by the model (shown on an AI answer card and spoken in the customer's language).

If the device does not support Gemini Nano, has not downloaded it, is locked out (for example, an unlocked bootloader), or inference fails/times out, WOSOV falls back to the regex + MyMemory path and a local reply for general questions. No shop action is ever performed from a model reply without a confirmation card.

## Multilingual keyboard

The footer always shows a small keyboard box with **English / हिन्दी / தமிழ்** chips. Pick a chip to set the active language, then type or paste in that script and tap **Use** (or press Enter). The text follows the same path as mic/Wispr input: optional on-device AI parsing → MyMemory fallback → command confirmation card → spoken reply in the chosen language.

## Command DB & hands-free

The command catalog is seeded on first run and stored at `wosov_command_db_v1` in `localStorage`. You can read it with `window.wosovCommandDb()` or replace it with `window.wosovSaveCommandDb([...])`. Say **“list commands”**, **“commands”**, **“कमांड”**, or **“கட்டளை”** to hear/read the saved commands. The on-device AI prompt receives this catalog so shop tasks are routed correctly, while off-topic questions get a real answer instead of a random action.

Hands-free On (default) uses Android `SpeechRecognizer` for **continuous listening** and is saved in `localStorage` (`wosov_handsfree_v1`). Saying **“Hey Kirana”** alone pops up a listening card and keeps the mic on for the next command; wake words accepted are **“Hey Kirana”**, **“OK Kirana”**, **“नमस्ते किराना”**, **“வணக்கம் கிரானா”**, plus the older **“Hey WOSOV”** variants. The mic is paused while WOSOV is speaking and resumes after the reply finishes. While a draft card is open, say **“confirm”** / **“yes”** / **“हाँ”** / **“ஆம்”** or **“cancel”** / **“no”** / **“नहीं”** / **“வேண்டாம்”** to finish it by voice. Tap the footer **Hands-free** button to switch Off: the mic then becomes one-shot, tapping elsewhere does not start it, and only the mic button starts/stops listening. While Wispr Flow is listening, the phone/Google mic does not auto-listen in either mode; hands-free resumes after Wispr text only when On.

## Notes & limitations

- **Not a real payment system**: UPI/cash flows are demos only.
- **STT/TTS quality** depends on the device and installed engines/languages.
- **On-device AI requirements**: Android 8+ (API 26), AICore/Gemini Nano support; ML Kit GenAI is unavailable on devices with unlocked bootloaders.
- **WebView + Android**: some browser-only speech APIs behave differently; native bridges are used where implemented.
- Data is local (demo). Clearing app data resets to default demo stock/suppliers.

## Tech stack

- **Web**: HTML5, CSS3, vanilla JavaScript
- **Android**: Kotlin/Java Android app wrapping the web UI in a `WebView` (see `android/`)

## License

Add a license file if you plan to distribute publicly (not specified in this repo yet).

## Contributing

This is a hackathon/demo project. Issues and PRs are welcome — please describe device model, Android version, and steps to reproduce for bugs.
