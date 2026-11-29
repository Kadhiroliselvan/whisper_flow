"""Transcribe Tamil audio with OpenAI Whisper and translate it with MyMemory.

Run ``python main.py`` to open the microphone interface, or pass an audio file
path to process that file directly.
"""

import argparse
from functools import lru_cache
from pathlib import Path
import sys

import gradio as gr
import requests
import whisper

LANGUAGES = {
    "Tamil": "ta",
    "English": "en",
    "Hindi": "hi",
    "Telugu": "te",
    "Kannada": "kn",
    "Malayalam": "ml",
    "Bengali": "bn",
    "Marathi": "mr",
    "Gujarati": "gu",
    "Punjabi": "pa",
    "Urdu": "ur",
    "French": "fr",
    "Spanish": "es",
    "Arabic": "ar",
    "Japanese": "ja",
}
MYMEMORY_URL = "https://api.mymemory.translated.net/get"


def translate_text(text: str, source: str, target: str) -> str:
    """Translate text with the MyMemory endpoint used by translate_online.py."""
    response = requests.get(
        MYMEMORY_URL,
        params={"q": text, "langpair": f"{source}|{target}"},
        timeout=30,
    )
    response.raise_for_status()
    payload = response.json()
    if payload.get("responseStatus") != 200:
        raise RuntimeError(payload.get("responseDetails", "Translation failed"))
    return payload["responseData"]["translatedText"]


@lru_cache(maxsize=2)
def load_whisper_model(model_name: str):
    return whisper.load_model(model_name)


def transcribe_and_translate(audio_path: str | Path, model_name: str, target: str) -> tuple[str, str]:
    """Transcribe an audio file as Tamil and translate the result."""
    model = load_whisper_model(model_name)
    result = model.transcribe(
        str(audio_path), language="ta", task="transcribe", fp16=False
    )
    tamil_text = result["text"].strip()
    if not tamil_text:
        raise RuntimeError("Whisper did not detect any speech in the audio.")
    translated_text = translate_text(tamil_text, "ta", target)
    return tamil_text, translated_text


def handle_microphone(audio_path: str | None, target_language: str, model_name: str):
    if not audio_path:
        return "Record something first.", ""
    try:
        tamil_text, translated_text = transcribe_and_translate(
            audio_path, model_name, LANGUAGES[target_language]
        )
        return tamil_text, translated_text
    except Exception as error:
        return f"Transcription/translation failed: {error}", ""


def launch_microphone_app() -> None:
    with gr.Blocks(title="Tamil Voice Translator") as app:
        gr.Markdown("# Tamil Voice Translator")
        gr.Markdown("Record Tamil speech. Whisper transcribes it, then MyMemory translates it.")
        microphone = gr.Audio(
            sources=["microphone"], type="filepath", recording=True, label="Record Tamil speech"
        )
        with gr.Row():
            target_language = gr.Dropdown(
                choices=list(LANGUAGES), value="English", label="Translate to"
            )
            model_name = gr.Dropdown(
                choices=["tiny", "base", "small", "medium", "large"],
                value="small", label="Whisper model",
            )
        button = gr.Button("Transcribe and translate", variant="primary")
        transcript = gr.Textbox(label="Tamil transcription", lines=4)
        translation = gr.Textbox(label="Translation", lines=4)
        button.click(
            fn=handle_microphone,
            inputs=[microphone, target_language, model_name],
            outputs=[transcript, translation],
        )
    app.launch(server_name="0.0.0.0", server_port=7860)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Transcribe Tamil audio with Whisper and translate it with MyMemory."
    )
    parser.add_argument(
        "audio_file", nargs="?", help="Optional audio file; omit to use your microphone."
    )
    parser.add_argument(
        "--target", choices=sorted(set(LANGUAGES.values())), default="en",
        help="Translation language code when processing an audio file (default: en).",
    )
    parser.add_argument(
        "--model", choices=["tiny", "base", "small", "medium", "large"],
        default="small", help="OpenAI Whisper model size (default: small).",
    )
    args = parser.parse_args()

    if not args.audio_file:
        launch_microphone_app()
        return 0

    audio_path = Path(args.audio_file)
    if not audio_path.is_absolute() and not audio_path.is_file():
        audio_path = Path(__file__).resolve().parent / audio_path
    if not audio_path.is_file():
        print(f"Audio file not found: {audio_path}", file=sys.stderr)
        return 2

    try:
        tamil_text, translated_text = transcribe_and_translate(
            audio_path, args.model, args.target
        )
    except (requests.RequestException, KeyError, RuntimeError) as error:
        print(f"Processing failed: {error}", file=sys.stderr)
        return 1

    print("\n--- TAMIL TRANSCRIPTION ---")
    print(tamil_text)
    print(f"\n--- {next(name for name, code in LANGUAGES.items() if code == args.target).upper()} TRANSLATION ---")
    print(translated_text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())




