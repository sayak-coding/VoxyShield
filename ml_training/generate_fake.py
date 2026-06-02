"""
generate_fake.py
Generates AI-synthesized voice samples using Coqui TTS (free, no registration).
Run: python generate_fake.py

Installs TTS automatically if not present.
Generates ~2000 fake voice samples into data/fake/
"""

import os
import sys
import subprocess
from pathlib import Path

OUTPUT_DIR = Path("./data/fake")
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

# Sentences to synthesize -- varied length and content for better training
SENTENCES = [
    "The quick brown fox jumps over the lazy dog.",
    "She sells seashells by the seashore.",
    "How much wood would a woodchuck chuck.",
    "To be or not to be that is the question.",
    "All that glitters is not gold.",
    "A journey of a thousand miles begins with a single step.",
    "The early bird catches the worm.",
    "Actions speak louder than words.",
    "Beauty is in the eye of the beholder.",
    "Better late than never.",
    "Curiosity killed the cat but satisfaction brought it back.",
    "Do unto others as you would have them do unto you.",
    "Every cloud has a silver lining.",
    "Fortune favors the bold.",
    "Great minds think alike.",
    "Honesty is the best policy.",
    "If at first you do not succeed try and try again.",
    "Judge not lest you be judged.",
    "Knowledge is power.",
    "Laughter is the best medicine.",
    "Money cannot buy happiness.",
    "Never judge a book by its cover.",
    "One good turn deserves another.",
    "Practice makes perfect.",
    "Quality is better than quantity.",
    "Rome was not built in a day.",
    "Slow and steady wins the race.",
    "The pen is mightier than the sword.",
    "United we stand divided we fall.",
    "Variety is the spice of life.",
    "Waste not want not.",
    "You cannot have your cake and eat it too.",
    "The sun rises in the east and sets in the west.",
    "Water is essential for all living things on earth.",
    "Scientists have discovered a new species of bird.",
    "The weather forecast predicts rain for tomorrow.",
    "Technology has changed the way we communicate.",
    "Education is the foundation of a successful society.",
    "The stock market experienced significant volatility today.",
    "Researchers are working on a cure for the disease.",
    "The new policy will affect millions of citizens.",
    "Climate change is one of the greatest challenges of our time.",
    "Artificial intelligence is transforming many industries.",
    "The concert was attended by thousands of music fans.",
    "She completed the marathon in just under four hours.",
    "The museum opened a new exhibition last weekend.",
    "Fresh vegetables and fruits are important for good health.",
    "The library has an extensive collection of rare books.",
    "He learned to play the piano at the age of seven.",
    "The bridge was constructed over one hundred years ago.",
]


def install_tts():
    """Install Coqui TTS if not already installed."""
    try:
        import TTS
        print("TTS already installed.")
        return True
    except ImportError:
        print("Installing Coqui TTS (this may take a few minutes)...")
        result = subprocess.run(
            [sys.executable, "-m", "pip", "install", "TTS"],
            capture_output=True, text=True
        )
        if result.returncode == 0:
            print("TTS installed successfully.")
            return True
        else:
            print(f"TTS installation failed: {result.stderr}")
            return False


def generate_with_gtts(sentences, output_dir, count_target):
    """
    Fallback: use gTTS (Google Text-to-Speech) if Coqui TTS fails.
    Requires internet connection.
    """
    try:
        from gtts import gTTS
    except ImportError:
        subprocess.run([sys.executable, "-m", "pip", "install", "gtts"], check=True)
        from gtts import gTTS

    print("\nUsing gTTS (Google TTS) for generation...")
    count = 0
    idx = 0

    while count < count_target:
        sentence = sentences[idx % len(sentences)]
        # Add variation by repeating with slight modifications
        if idx >= len(sentences):
            sentence = f"Number {idx}. " + sentence

        out_path = output_dir / f"fake_gtts_{count:04d}.mp3"
        if not out_path.exists():
            try:
                tts = gTTS(text=sentence, lang="en", slow=False)
                tts.save(str(out_path))
                count += 1
                if count % 50 == 0:
                    print(f"  Generated {count}/{count_target} samples...")
            except Exception as e:
                print(f"  Error on sample {count}: {e}")
        else:
            count += 1
        idx += 1

    return count


def generate_with_coqui(sentences, output_dir, count_target):
    """Use Coqui TTS with multiple models for variety."""
    from TTS.api import TTS as CoquiTTS

    # Models to use -- each gives a different voice
    models = [
        "tts_models/en/ljspeech/tacotron2-DDC",
        "tts_models/en/ljspeech/glow-tts",
        "tts_models/en/vctk/vits",
    ]

    count = 0
    for model_name in models:
        if count >= count_target:
            break

        print(f"\nLoading model: {model_name}")
        try:
            tts = CoquiTTS(model_name=model_name, progress_bar=False)
        except Exception as e:
            print(f"  Could not load {model_name}: {e}, skipping...")
            continue

        # Get available speakers for multi-speaker models
        speakers = None
        if tts.is_multi_speaker:
            speakers = tts.speakers[:5] if tts.speakers else None

        idx = 0
        per_model_target = count_target // len(models) + 100

        while count < count_target and idx < per_model_target:
            sentence = sentences[idx % len(sentences)]
            if idx >= len(sentences):
                sentence = f"Sample {idx}. " + sentence

            out_path = output_dir / f"fake_coqui_{count:04d}.wav"
            if not out_path.exists():
                try:
                    kwargs = {"text": sentence, "file_path": str(out_path)}
                    if speakers:
                        kwargs["speaker"] = speakers[idx % len(speakers)]
                    tts.tts_to_file(**kwargs)
                    count += 1
                    if count % 50 == 0:
                        print(f"  Generated {count}/{count_target} samples...")
                except Exception as e:
                    print(f"  Error: {e}")
            else:
                count += 1
            idx += 1

    return count


# ── Main ───────────────────────────────────────────────────────
if __name__ == "__main__":
    TARGET_COUNT = 2000

    print("VoxyShield -- AI voice generator")
    print("=" * 50)
    print(f"Target: {TARGET_COUNT} fake voice samples")
    print(f"Output: {OUTPUT_DIR.resolve()}")

    # Check existing files
    existing = len(list(OUTPUT_DIR.glob("*.wav"))) + len(list(OUTPUT_DIR.glob("*.mp3")))
    if existing >= TARGET_COUNT:
        print(f"\nAlready have {existing} fake samples. Nothing to do.")
        sys.exit(0)

    remaining = TARGET_COUNT - existing
    print(f"Need to generate {remaining} more samples ({existing} already exist).")

    # Try Coqui TTS first, fall back to gTTS
    coqui_ok = install_tts()

    if coqui_ok:
        try:
            print("\nAttempting Coqui TTS generation...")
            count = generate_with_coqui(SENTENCES, OUTPUT_DIR, remaining)
            print(f"\nCoqui TTS generated {count} samples.")
        except Exception as e:
            print(f"Coqui TTS failed: {e}")
            print("Falling back to gTTS...")
            count = generate_with_gtts(SENTENCES, OUTPUT_DIR, remaining)
    else:
        print("Falling back to gTTS...")
        count = generate_with_gtts(SENTENCES, OUTPUT_DIR, remaining)

    total = len(list(OUTPUT_DIR.glob("*.wav"))) + len(list(OUTPUT_DIR.glob("*.mp3")))
    print(f"\n{'='*50}")
    print(f"Total fake voice files: {total}")
    print(f"Saved to: {OUTPUT_DIR.resolve()}")
    print("\nNext step: python train_cnn.py --data_dir ./data --out_dir ../backend/ml_weights")
