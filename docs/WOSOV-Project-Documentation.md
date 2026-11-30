# WOSOV Project Documentation

**WOSOV — Whisper One Shop One Voice**
Voice-first retail operations prototype for Indian Kirana shops.

## 1. Project summary

WOSOV is a mobile-friendly web application with an Android WebView wrapper. It explores how a shop owner can use natural-language voice or text commands to navigate routine store tasks: draft a bill, review stock, record damage, and view orders and sales. The app turns supported commands into a visible draft; the user must confirm before a shop action is applied.

This repository is a proof of concept, not a production point-of-sale or accounting system. Payment flows are simulated, and application records are stored locally in the browser or Android WebView.

## 2. Intended users and problem hypothesis

**Primary user:** an owner or worker at a small retail/Kirana shop who wants a simple way to interact with basic shop records while serving customers.

**Problem hypothesis to validate:** routine tasks such as billing, checking stock, recording damaged goods, and following up on suppliers compete for a shop operator's attention. A guided voice-first interface may make these tasks easier than navigating multiple forms, especially for users who prefer speaking or typing in an Indian language.

This is a product hypothesis, not a claim supported by a completed market study.

## 3. Current capabilities

- **Voice and text command entry:** browser speech where supported, Android speech recognition, Wispr Flow hand-off on Android, and a multilingual text-entry box.
- **Guided billing:** parse example item/quantity/payment commands into a draft; review and confirm before recording a demo sale and updating demo stock.
- **Stock and shop dashboard:** browse seeded inventory and see demo sales, payment totals, low-stock indicators, orders, and shrinkage summaries.
- **Damage and expiry recording:** draft a damage entry and optionally flag it for a supplier claim; confirm before saving.
- **Orders and suppliers:** view supplier records and demo order information.
- **Multilingual assistance:** language selectors, MyMemory translation integration, and spoken replies using available browser/device speech engines.
- **Hands-free mode:** Android continuous speech recognition with a toggle; recognition support varies by device.
- **On-device AI option:** the Android app can use Gemini Nano through ML Kit GenAI on compatible devices; regex/local behavior remains the fallback.
- **Undo feedback:** recent demo actions expose an undo affordance.

## 4. Typical user flows

### Create a bill

1. Open the Voice tab and speak or type a command, for example: “Bill two Tata Salt and half kilo Toor Dal, UPI.”
2. Review the parsed draft and quantities.
3. If payment is missing, provide the payment method when prompted.
4. Confirm or cancel. Only a confirmed demo action changes the local sales and stock records.

### Record damaged stock

1. Enter a command such as “Mark three Amul Milk packets damaged today.”
2. Review the damage draft and optional supplier-claim flag.
3. Confirm to add it to the local shrinkage log.

### Use multilingual input

Choose the owner/customer language, enter text using the language keyboard, or use the available speech/Wispr path. Translation uses MyMemory when available; the feature may be unavailable offline or rate-limited.

## 5. Technical architecture

| Layer | Implementation |
|---|---|
| Web UI | Static HTML, CSS, and vanilla JavaScript |
| Browser persistence | `localStorage`; no application database or server API |
| Web container | Nginx Alpine image serves `index.html`, `styles.css`, and `app.js` |
| Android | Java Android WebView host; app ID `com.wosov.app`, minimum Android API 26, Java 17 |
| Native speech | Android `SpeechRecognizer` and `TextToSpeech`, subject to device permissions and installed language engines |
| Optional AI | ML Kit GenAI / Gemini Nano on supported Android devices; not required to start the app |
| Translation | Public MyMemory endpoint; requires network and is subject to service availability/quota |

### Data flow

`Voice or text → language/command handling → visible draft → user confirmation → local demo state → refreshed dashboard`

WOSOV does not currently have a cloud backend, multi-user synchronization, remote database, real payment processor, or automated backup.

## 6. Run the web app locally

Requirements: Python 3 for the simple development server, or Docker Desktop for the container workflow. The web app has no npm dependency installation step.

### Python static server

Run from the project root:

```powershell
python -m http.server 4173
```

Open `http://localhost:4173`. Use a modern browser and grant microphone access if prompted. Stop the server with `Ctrl+C`.

### Docker Compose

Run from the project root with Docker Desktop running:

```powershell
docker compose up --build -d
```

Open `http://localhost:8080`. Stop the container with:

```powershell
docker compose down
```

The checked-in `compose.yaml` publishes `127.0.0.1:8080` to container port `80` (local machine only). For an environment that needs an externally reachable container port, configure the host binding according to that environment's instructions.

### Load the prebuilt Docker image

The `wosov-local.tar` archive contains the prebuilt `wosov-local:latest` image:

```powershell
docker load -i .\wosov-local.tar
docker run -d --rm --name wosov -p 127.0.0.1:8080:80 wosov-local:latest
```

Open `http://localhost:8080`. Stop it with `docker stop wosov`.

## 7. Build the Android debug app

Requirements: JDK 17, Android SDK (compile/target API 34), and an Android emulator or device. For USB installation, enable Developer options and USB debugging on the device.

From the project root in PowerShell:

```powershell
Set-Location .\android
.\gradlew.bat :app:assembleDebug
```

The debug APK is written to:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

To install with ADB (after installing Android SDK Platform-Tools):

```powershell
adb install -r .\app\build\outputs\apk\debug\app-debug.apk
```

Android microphone use requires granting the audio permission. Gemini Nano is optional and is only available on supported devices with the required model/runtime.

## 8. Configuration and dependencies

- No application API key or `.env` file is required to launch the web app or Docker container.
- MyMemory translation and Google Fonts are external services and require network access.
- The Android app bundles ML Kit GenAI as an optional on-device feature; availability depends on the device.
- Docker builds the static web UI from the project files. It does not package the Android app or provide Android build tooling.

## 9. Privacy, safety, and limitations

- **Demo records:** inventory, orders, and sales are sample/local records. Do not rely on them as a source of truth for a real shop.
- **Payments:** UPI and cash selection are simulated. No payment is requested, processed, or settled.
- **Persistence:** browser and Android WebView local storage is device-local and can be cleared by browser/app data removal. It is not encrypted backup or synchronization.
- **Voice:** speech recognition may use browser/device services. Behavior and language coverage depend on platform permissions, device engines, and network conditions.
- **Translation:** text may be sent to the configured public translation service. Avoid entering sensitive customer or business data.
- **AI:** on-device Gemini Nano is optional, device-dependent, and not a guarantee of correct interpretation. Review every proposed action before confirming it.
- **Production readiness:** authentication, access control, durable shared storage, reliable backups, audit trails, real payments, and production monitoring are not implemented.

## 10. Suggested validation plan

These are recommended next steps, not completed validation:

1. Observe shop operators attempting a short list of common billing, stock, and damage tasks.
2. Measure command completion, corrections, time-to-complete, and whether confirmation cards are understood.
3. Test speech recognition in realistic shop noise and across the intended languages/devices.
4. Record failed parses and translation failures without collecting unnecessary personal information.
5. Prioritize improvements with participating shop owners before claiming productivity or revenue gains.

## 11. Roadmap candidates

- Field usability testing and command accuracy improvements.
- Data export/import and a durable backup strategy.
- Optional secure backend and multi-device synchronization.
- Role-based access and audit history.
- Integration with a payment provider only after appropriate authorization and compliance work.
- More reliable offline language and speech options.

These are ideas for future work; they are not current features.

## 12. Repository map

```text
.
├── index.html
├── styles.css
├── app.js
├── compose.yaml
├── Dockerfile
├── android/
│   └── app/src/main/
│       ├── assets/
│       └── java/com/wosov/app/MainActivity.java
├── releases/
└── docs/
    └── WOSOV-Project-Documentation.md
```

## 13. License and project status

This is a hackathon/demo proof of concept. Check the repository for a license before redistributing. No production service-level, payment, financial, or inventory accuracy guarantees are made.
