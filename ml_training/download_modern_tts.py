"""
download_modern_tts.py

Downloads and generates modern AI voice samples from multiple sources
to improve detection of current TTS systems like ElevenLabs.

Sources:
  1. Coqui TTS        -- local generation, no account needed
  2. gTTS             -- Google TTS, no account needed
  3. pyttsx3          -- offline TTS, no account needed
  4. CommonVoice      -- real human voices to add to data/real/
  5. VCTK subset      -- real multi-speaker voices

All fake voices -> data/fake/modern_tts/
All real voices -> data/real/

Run:
  pip install TTS gtts pyttsx3 requests tqdm soundfile
  python download_modern_tts.py
"""

import os
import sys
import shutil
import subprocess
import tempfile
import random
import tarfile
import zipfile
import requests
from pathlib import Path
from tqdm import tqdm

FAKE_DIR   = Path("./data/fake")
REAL_DIR   = Path("./data/real")
DL_DIR     = Path("./downloads/modern_tts")
CACHE_DIR  = Path("./downloads/cache")

FAKE_DIR.mkdir(parents=True, exist_ok=True)
REAL_DIR.mkdir(parents=True, exist_ok=True)
DL_DIR.mkdir(parents=True, exist_ok=True)
CACHE_DIR.mkdir(parents=True, exist_ok=True)

# Sentences covering varied content, length and style
SENTENCES = [
    "The quarterly earnings report exceeded analyst expectations by a significant margin.",
    "Please hold while I transfer your call to the next available representative.",
    "Your package has been successfully delivered to the front door.",
    "Welcome to our online banking portal. Please verify your identity.",
    "The weather forecast predicts heavy rainfall throughout the weekend.",
    "Thank you for subscribing to our premium membership service.",
    "Your appointment has been confirmed for Tuesday at three PM.",
    "The flight to New York departs from gate fourteen at six thirty.",
    "Please enter your four digit PIN to complete the transaction.",
    "Our customer service team is available twenty four hours a day.",
    "The meeting has been rescheduled to next Monday at ten AM.",
    "Your insurance claim has been approved and payment is processing.",
    "Welcome back. Your account balance is two thousand five hundred dollars.",
    "The system update will be completed within the next thirty minutes.",
    "All passengers please proceed to the boarding area immediately.",
    "Your order number is seven eight nine and will ship tomorrow.",
    "The results of your recent medical test are now available online.",
    "Please confirm your email address to activate your new account.",
    "The conference call will begin in five minutes. Please stand by.",
    "Your subscription will automatically renew on the first of next month.",
    "Artificial intelligence is rapidly changing how we interact with technology.",
    "The new research findings suggest a breakthrough in cancer treatment.",
    "Climate scientists warn that immediate action is needed to prevent disaster.",
    "The stock market closed higher today driven by strong tech earnings.",
    "Researchers have developed a new battery that charges in under a minute.",
    "The prime minister announced a new economic stimulus package today.",
    "Electric vehicles now account for twenty percent of new car sales.",
    "Scientists have discovered a new exoplanet that may support life.",
    "The global population is expected to reach ten billion by twenty fifty.",
    "A new study shows that regular exercise improves cognitive function.",
    "She walked into the room and immediately sensed something was wrong.",
    "The old lighthouse stood on the cliff overlooking the stormy sea.",
    "He opened the letter slowly not knowing what news it might contain.",
    "The children played in the park until the sun began to set.",
    "After years of searching she finally found what she was looking for.",
    "The train rattled through the countryside on a cold winter morning.",
    "He sat alone in the cafe watching the rain fall on the empty street.",
    "The decision to leave everything behind was the hardest of her life.",
    "They arrived at the cabin just as the first snowflakes began to fall.",
    "The old man smiled and said nothing for a very long time.",
    "In twenty forty five the world looks very different from today.",
    "The robot assistant greeted each visitor with a warm synthetic smile.",
    "Neural networks can now generate images indistinguishable from photographs.",
    "The boundaries between human and machine creativity are becoming blurred.",
    "Voice synthesis technology has advanced beyond what most experts predicted.",
    "Can you help me find the nearest hospital from my current location?",
    "I would like to book a table for four people at eight o clock.",
    "What is the capital city of Australia and what is its population?",
    "Could you please explain how compound interest works in simple terms?",
    "I need to reschedule my appointment from Wednesday to Friday afternoon.",
]


def pip_install(package, import_name=None):
    name = import_name or package.split("==")[0].split("[")[0]
    try:
        __import__(name)
        return True
    except ImportError:
        print(f"  Installing {package}...")
        result = subprocess.run(
            [sys.executable, "-m", "pip", "install", package, "-q"],
            capture_output=True
        )
        return result.returncode == 0


def count_files(folder, exts=(".wav", ".mp3", ".flac")):
    return sum(len(list(Path(folder).glob(f"*{ext}"))) for ext in exts)


def show_progress(block, block_size, total):
    done = block * block_size
    if total > 0:
        pct = min(done * 100 / total, 100)
        print(f"\r  {pct:.1f}%  ({done/1024/1024:.1f}/{total/1024/1024:.1f} MB)", end="", flush=True)


# ================================================================
#  FAKE VOICE GENERATORS
# ================================================================

def generate_coqui_tts(target=500):
    """Generate fake voices using Coqui TTS -- highest quality local TTS."""
    print("\n" + "="*55)
    print("Coqui TTS  (high quality neural TTS)")
    print("="*55)

    if not pip_install("TTS", "TTS"):
        print("  Coqui TTS install failed. Skipping.")
        return 0

    try:
        from TTS.api import TTS
    except Exception as e:
        print(f"  Cannot import TTS: {e}")
        return 0

    models = [
        "tts_models/en/ljspeech/tacotron2-DDC",
        "tts_models/en/ljspeech/glow-tts",
        "tts_models/en/vctk/vits",
        "tts_models/en/ljspeech/speedy-speech",
    ]

    count = 0
    for model_name in models:
        if count >= target:
            break
        print(f"\n  Loading model: {model_name}")
        try:
            tts = TTS(model_name=model_name, progress_bar=False)
            speakers = None
            if hasattr(tts, 'is_multi_speaker') and tts.is_multi_speaker:
                speakers = tts.speakers[:8] if tts.speakers else None

            per_model = target // len(models) + 50
            idx = 0
            while count < target and idx < per_model:
                sentence = SENTENCES[idx % len(SENTENCES)]
                if idx >= len(SENTENCES):
                    sentence = f"Sample {idx}. " + sentence

                safe_model = model_name.replace("/", "_").replace("-", "_")
                out = FAKE_DIR / f"coqui_{safe_model}_{count:05d}.wav"

                if not out.exists():
                    try:
                        kwargs = {"text": sentence, "file_path": str(out)}
                        if speakers:
                            kwargs["speaker"] = speakers[idx % len(speakers)]
                        tts.tts_to_file(**kwargs)
                        count += 1
                        if count % 50 == 0:
                            print(f"  Generated {count}/{target} samples...")
                    except Exception as e:
                        pass
                else:
                    count += 1
                idx += 1

        except Exception as e:
            print(f"  Model {model_name} failed: {e}")
            continue

    print(f"\n  Coqui TTS: {count} samples generated.")
    return count


def generate_gtts(target=500):
    """Generate fake voices using Google TTS."""
    print("\n" + "="*55)
    print("Google TTS  (cloud-based, requires internet)")
    print("="*55)

    if not pip_install("gtts", "gtts"):
        print("  gTTS install failed. Skipping.")
        return 0

    from gtts import gTTS
    from gtts.tts import gTTSError

    # Different accents for variety
    accents = [
        ("en", "com"),       # US English
        ("en", "co.uk"),     # British English
        ("en", "com.au"),    # Australian English
        ("en", "co.in"),     # Indian English
        ("en", "ca"),        # Canadian English
    ]

    count = 0
    idx = 0

    pbar = tqdm(total=target, desc="  gTTS")
    while count < target:
        sentence = SENTENCES[idx % len(SENTENCES)]
        if idx >= len(SENTENCES):
            sentence = f"Number {idx}. " + sentence

        lang, tld = accents[idx % len(accents)]
        out = FAKE_DIR / f"gtts_{lang}_{tld.replace('.','_')}_{count:05d}.mp3"

        if not out.exists():
            try:
                gTTS(text=sentence, lang=lang, tld=tld, slow=False).save(str(out))
                count += 1
                pbar.update(1)
            except gTTSError as e:
                if "429" in str(e):
                    print("\n  Rate limited by Google. Waiting 10s...")
                    import time; time.sleep(10)
                else:
                    pass
            except Exception:
                pass
        else:
            count += 1
            pbar.update(1)
        idx += 1

    pbar.close()
    print(f"  gTTS: {count} samples generated.")
    return count


def generate_pyttsx3(target=200):
    """Generate fake voices using pyttsx3 (fully offline)."""
    print("\n" + "="*55)
    print("pyttsx3  (offline TTS, no internet needed)")
    print("="*55)

    if not pip_install("pyttsx3"):
        print("  pyttsx3 install failed. Skipping.")
        return 0

    try:
        import pyttsx3
        if not pip_install("soundfile"):
            return 0
        import soundfile as sf
        import numpy as np
    except Exception as e:
        print(f"  Cannot import: {e}")
        return 0

    try:
        engine = pyttsx3.init()
        voices = engine.getProperty("voices")
        print(f"  Found {len(voices)} system voices")
    except Exception as e:
        print(f"  pyttsx3 init failed: {e}")
        return 0

    count = 0
    for i, sentence in enumerate(tqdm(SENTENCES[:target], desc="  pyttsx3")):
        out = FAKE_DIR / f"pyttsx3_{i:05d}.wav"
        if out.exists():
            count += 1
            continue
        try:
            # Alternate between available voices
            if len(voices) > 1:
                engine.setProperty("voice", voices[i % len(voices)].id)
            engine.setProperty("rate", random.randint(140, 200))
            engine.setProperty("volume", random.uniform(0.8, 1.0))
            engine.save_to_file(sentence, str(out))
            engine.runAndWait()
            if out.exists():
                count += 1
        except Exception as e:
            pass

    print(f"  pyttsx3: {count} samples generated.")
    return count


# ================================================================
#  REAL VOICE DOWNLOADERS
# ================================================================

def download_commonvoice_subset():
    """Download Mozilla Common Voice English subset (real human voices)."""
    print("\n" + "="*55)
    print("Mozilla Common Voice  (real human voices)")
    print("="*55)
    print("  Common Voice requires registration at https://commonvoice.mozilla.org")
    print("  Skipping -- LibriSpeech + ASVspoof bonafide already provides enough real voices.")
    print("  If you want more: download from https://commonvoice.mozilla.org/en/datasets")


def download_vctk_subset():
    """Download VCTK multi-speaker dataset subset."""
    print("\n" + "="*55)
    print("VCTK multi-speaker dataset  (real human voices)")
    print("="*55)

    url      = "https://datashare.ed.ac.uk/bitstream/handle/10283/3443/VCTK-Corpus-0.92.zip"
    zip_path = DL_DIR / "VCTK-Corpus-0.92.zip"
    ext_dir  = DL_DIR / "VCTK"

    print(f"  Downloading VCTK (~11 GB)...")
    print(f"  URL: {url}")

    try:
        if not zip_path.exists() or zip_path.stat().st_size < 1000000:
            r = requests.get(url, stream=True, timeout=30)
            total = int(r.headers.get("content-length", 0))
            with open(zip_path, "wb") as f, tqdm(total=total, unit="B", unit_scale=True, desc="  VCTK") as bar:
                for chunk in r.iter_content(chunk_size=8192):
                    f.write(chunk)
                    bar.update(len(chunk))

        if not ext_dir.exists():
            print("  Extracting VCTK...")
            with zipfile.ZipFile(zip_path, "r") as z:
                z.extractall(ext_dir)

        count = 0
        for f in Path(ext_dir).rglob("*.wav"):
            if count >= 2000:
                break
            dst = REAL_DIR / f.name
            if not dst.exists():
                shutil.copy2(f, dst)
                count += 1

        print(f"  VCTK: {count} real voice files added.")

    except Exception as e:
        print(f"  VCTK download failed: {e}")
        print("  This is a large dataset (11 GB). You can download manually from:")
        print("  https://datashare.ed.ac.uk/handle/10283/3443")


# ================================================================
#  SUMMARY
# ================================================================

def print_summary():
    real = count_files(REAL_DIR)
    fake = count_files(FAKE_DIR)

    print("\n" + "="*55)
    print("PIPELINE COMPLETE")
    print("="*55)
    print(f"  data/real/  ->  {real} files  (human voices)")
    print(f"  data/fake/  ->  {fake} files  (AI-generated)")
    print()

    fake_breakdown = {
        "ASVspoof 2019": len(list(FAKE_DIR.glob("LA_*.flac"))),
        "Coqui TTS"    : len(list(FAKE_DIR.glob("coqui_*.wav"))),
        "Google TTS"   : len(list(FAKE_DIR.glob("gtts_*.mp3"))),
        "pyttsx3"      : len(list(FAKE_DIR.glob("pyttsx3_*.wav"))),
    }
    print("  Fake voice breakdown:")
    for source, cnt in fake_breakdown.items():
        if cnt > 0:
            print(f"    {source:<20} : {cnt}")

    print()
    if real >= 1000 and fake >= 1000:
        print("  Dataset ready for retraining!")
        print()
        print("  Run:")
        print("    python train_cnn.py --data_dir ./data --out_dir ../backend/ml_weights --epochs 50")
        print("    python train_svm.py --data_dir ./data --out_dir ../backend/ml_weights")
        print()
        print("  Then reload models:")
        print("    cd D:\\VoxyShield && docker compose down && docker compose up -d")
    else:
        if fake < 1000:
            print(f"  WARNING: Only {fake} fake samples. Need at least 1000.")
        if real < 1000:
            print(f"  WARNING: Only {real} real samples. Need at least 1000.")


# ================================================================
#  MAIN
# ================================================================

if __name__ == "__main__":
    print("VoxyShield -- Modern TTS Data Pipeline")
    print("="*55)
    print(f"Fake voices -> {FAKE_DIR.resolve()}")
    print(f"Real voices -> {REAL_DIR.resolve()}")
    print()

    existing_fake = count_files(FAKE_DIR)
    existing_real = count_files(REAL_DIR)
    print(f"Existing fake samples: {existing_fake}")
    print(f"Existing real samples: {existing_real}")
    print()

    # Generate fake voices from 3 sources
    print("--- GENERATING FAKE VOICES ---")
    coqui_count  = generate_coqui_tts(target=500)
    gtts_count   = generate_gtts(target=500)
    pyttsx_count = generate_pyttsx3(target=200)

    # Download more real voices
    print("\n--- DOWNLOADING REAL VOICES ---")
    download_vctk_subset()
    download_commonvoice_subset()

    print_summary()
