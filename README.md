# Tamil Voice Translator

A browser microphone app that transcribes Tamil speech with OpenAI Whisper and translates the transcript with MyMemory.

## Requirements

- Python 3.11
- FFmpeg installed and available on `PATH` (Whisper uses it to decode audio)
- Internet access for MyMemory translation and the initial Whisper model download

## Run locally

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python main.py
```

Open the local URL printed by Gradio, allow microphone access, record Tamil speech, choose a target language, and select **Transcribe and translate**. The first run downloads the selected Whisper model.

To process an audio file instead of using the microphone:

```powershell
python main.py path\to\audio.m4a --target en --model small
```

Supported target language codes are `ta`, `en`, `hi`, `te`, `kn`, `ml`, `bn`, `mr`, `gu`, `pa`, `ur`, `fr`, `es`, `ar`, and `ja`.

## Run with Docker

```powershell
docker build -t tamil-voice-translator .
docker run --rm -p 7860:7860 tamil-voice-translator
```

Open `http://localhost:7860` in your browser. Microphone access works on localhost; remote browser access generally needs HTTPS.
