"""Generuje nagrania wszystkich komunikatów aplikacji.

Użycie:  npm run voice                 (ElevenLabs, głos „Piotr”)
         VOICE_PROVIDER=piper npm run voice   (lokalny Piper, bez internetu)

Czyta listę tekstów (JSON) ze stdin, zapisuje public/voice/<hash>.mp3 i manifest.json.
Nagrania już istniejące (ten sam tekst, głos i ustawienia) są pomijane — ponowne
uruchomienie kosztuje tylko nowe komunikaty.

Klucz ElevenLabs: zmienna ELEVENLABS_API_KEY, albo plik .env w tym repo, albo
.env projektu youtube-pipeline obok (tam jest już podpięte konto). Klucza nie kopiujemy.
"""
import hashlib, io, json, os, re, subprocess, sys, urllib.error, urllib.request, wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "voice"
PROVIDER = os.environ.get("VOICE_PROVIDER", "elevenlabs")

ELEVEN_VOICE = os.environ.get("VOICE_ID", "o2xdfKUpc1Bwq7RchZuW")  # Piotr — Engaging, Reassuring Storyteller
ELEVEN_MODEL = "eleven_multilingual_v2"
ELEVEN_SETTINGS = {"stability": 0.6, "similarity_boost": 0.8, "style": 0.0, "use_speaker_boost": True}
PIPER_MODEL = Path(os.environ.get("PIPER_MODEL", "~/.tts-models/pl_PL-darkman-medium.onnx")).expanduser()

NUMBERS = ["zero", "jeden", "dwa", "trzy", "cztery", "pięć", "sześć", "siedem", "osiem", "dziewięć",
           "dziesięć", "jedenaście", "dwanaście", "trzynaście", "czternaście", "piętnaście",
           "szesnaście", "siedemnaście", "osiemnaście", "dziewiętnaście", "dwadzieścia"]
LETTERS = {"A": "a", "E": "e", "I": "i", "O": "o", "T": "te", "K": "ka", "M": "em", "S": "es", "L": "el", "P": "pe"}


def spoken(text: str) -> str:
    """Tekst do syntezy: liczby i litery słownie, żeby wymowa nie zależała od zgadywania silnika."""
    text = re.sub(r"^1 próba\.", "Jedna próba.", text)
    text = re.sub(r"litera ([A-Z])\.", lambda m: f"litera {LETTERS.get(m[1], m[1])}.", text)
    return re.sub(r"\d+", lambda m: NUMBERS[int(m[0])] if int(m[0]) < len(NUMBERS) else m[0], text)


def load_key() -> str:
    if os.environ.get("ELEVENLABS_API_KEY"):
        return os.environ["ELEVENLABS_API_KEY"]
    for env in (ROOT / ".env", ROOT.parent / "youtube-pipeline" / ".env"):
        if env.exists():
            for line in env.read_text().splitlines():
                if line.startswith("ELEVENLABS_API_KEY="):
                    return line.split("=", 1)[1].strip().strip('"').strip("'")
    sys.exit("Brak ELEVENLABS_API_KEY (zmienna środowiskowa albo .env).")


def to_mp3(audio: bytes, dest: Path) -> None:
    subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-y", "-i", "pipe:0",
         # cisza na początku i końcu precz — reakcja ma być natychmiastowa
         "-af", "silenceremove=start_periods=1:start_threshold=-50dB,areverse,"
                "silenceremove=start_periods=1:start_threshold=-50dB,areverse,"
                "loudnorm=I=-16:TP=-1.5",
         "-ac", "1", "-ar", "44100", "-b:a", "96k", str(dest)],
        input=audio, check=True,
    )


def eleven(key: str):
    def synth(text: str) -> bytes:
        body = {"text": text, "model_id": ELEVEN_MODEL, "language_code": "pl", "voice_settings": ELEVEN_SETTINGS}
        req = urllib.request.Request(
            f"https://api.elevenlabs.io/v1/text-to-speech/{ELEVEN_VOICE}?output_format=mp3_44100_128",
            data=json.dumps(body).encode(),
            headers={"xi-api-key": key, "Content-Type": "application/json", "Accept": "audio/mpeg"},
        )
        for attempt in range(4):
            try:
                return urllib.request.urlopen(req, timeout=60).read()
            except urllib.error.HTTPError as e:
                if e.code == 429 and attempt < 3:
                    import time; time.sleep(2 * (attempt + 1)); continue
                raise SystemExit(f"ElevenLabs HTTP {e.code} dla „{text}”: {e.read()[:200]!r}")
        raise AssertionError
    return synth


def piper():
    from piper import PiperVoice, SynthesisConfig
    voice = PiperVoice.load(str(PIPER_MODEL))
    config = SynthesisConfig(length_scale=1.08, noise_scale=0.6, noise_w_scale=0.7)
    def synth(text: str) -> bytes:
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            voice.synthesize_wav(text, w, syn_config=config)
        return buf.getvalue()
    return synth


def main() -> None:
    phrases: list[str] = json.load(sys.stdin)
    OUT.mkdir(parents=True, exist_ok=True)
    if PROVIDER == "elevenlabs":
        synth, voice_tag, workers = eleven(load_key()), f"elevenlabs:{ELEVEN_VOICE}:{ELEVEN_MODEL}:{ELEVEN_SETTINGS}", 4
    else:
        synth, voice_tag, workers = piper(), f"piper:{PIPER_MODEL.name}", 1

    manifest = {t: hashlib.sha1(f"{voice_tag}|{spoken(t)}".encode()).hexdigest()[:12] + ".mp3" for t in phrases}
    todo = [t for t in phrases if not (OUT / manifest[t]).exists()]
    print(f"{len(phrases)} komunikatów, do wygenerowania {len(todo)} ({sum(len(spoken(t)) for t in todo)} znaków)…")

    def make(text: str) -> None:
        to_mp3(synth(spoken(text)), OUT / manifest[text])

    with ThreadPoolExecutor(workers) as pool:
        list(pool.map(make, todo))

    keep = set(manifest.values())
    removed = [f for f in OUT.glob("*.mp3") if f.name not in keep]
    for f in removed:
        f.unlink()
    (OUT / "manifest.json").write_text(
        json.dumps({"voice": voice_tag.split(":")[0] + ("/Piotr" if PROVIDER == "elevenlabs" and ELEVEN_VOICE == "o2xdfKUpc1Bwq7RchZuW" else ""),
                    "phrases": manifest}, ensure_ascii=False, indent=1))
    print(f"Gotowe: {len(todo)} nowych, {len(removed)} usuniętych → {OUT}")


if __name__ == "__main__":
    main()
