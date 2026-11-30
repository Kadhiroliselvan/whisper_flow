# WOSOV — Whisper One Shop One Voice

WOSOV is a voice-first retail assistant for Kirana shops. This repository contains the WOSOV web app, its Android WebView project, and a prebuilt Docker image. See the [WOSOV README](./wosov/README.md) for features and Android build instructions.

## Run the prebuilt Docker image

Install and start Docker Desktop. From the repository root, load the included image archive and run the container:

```powershell
docker load -i .\wosov\wosov-local.tar
docker run -d --rm --name wosov -p 127.0.0.1:8080:80 wosov-local:latest
```

Open [http://localhost:8080](http://localhost:8080). Stop the container with:

```powershell
docker stop wosov
```

The archive contains only the WOSOV web app served by Nginx; it does not contain the Android app.

## Build the Docker image from source

From the repository root:

```powershell
docker compose up --build -d
```

Open [http://localhost:8080](http://localhost:8080). Stop the Compose service with:

```powershell
docker compose down
```

The web app is static HTML, CSS, and JavaScript; no npm or Python install is needed. Compose publishes host port `8080` to container port `80` so the app is reachable by the evaluation environment. Microphone access requires browser permission. Web fonts and translation use external services and need internet access.
