# Whisper Flow

This repository contains two independent voice projects:

- [`stt_from_mic/`](./stt_from_mic/) — Tamil speech transcription and translation.
- [`wosov/`](./wosov/) — WOSOV, a voice-first retail assistant for Kirana shops. See its [README](./wosov/README.md) for features and Android build instructions.

## Run WOSOV with the prebuilt Docker image

Install and start Docker Desktop. From the repository root, load the included image archive and run the container:

```powershell
docker load -i .\wosov\wosov-local.tar
docker run -d --rm --name wosov -p 127.0.0.1:8080:80 wosov-local:latest
```

Open [http://localhost:8080](http://localhost:8080). Stop the container with:

```powershell
docker stop wosov
```

The archive contains the WOSOV web app image. It is separate from the Android APK and excludes the Android project.

## Build the WOSOV image from source

From the repository root:

```powershell
Set-Location .\wosov
docker compose up --build -d
```

Open [http://localhost:8080](http://localhost:8080). Stop the Compose service with:

```powershell
docker compose down
```

The web app is static HTML, CSS, and JavaScript served by Nginx; no npm or Python install is needed. The container publishes only to `127.0.0.1`. Microphone access requires browser permission. Web fonts and translation use external services and need internet access.

The existing Tamil translator remains under `stt_from_mic/`; its requirements and run instructions are documented in [`stt_from_mic/README.md`](./stt_from_mic/README.md).
