"""
download_data.py
Downloads real and fake voice datasets for VoxyShield training.

REAL voices (no registration needed):
  - LibriSpeech test-clean  (346 MB)  via openslr.org
  - LibriSpeech dev-clean   (337 MB)  via openslr.org
  - LJSpeech                (2.6 GB)  via keithito.com
  - VoxForge English        (~300 MB) via voxforge.org

FAKE voices (two options):
  Option A -- Hugging Face (free, no registration):
    pip install datasets
    downloads ASVspoof 2019 via HuggingFace hub

  Option B -- Kaggle (free, needs kaggle.json API key):
    pip install kaggle
    kaggle datasets download -d awsaf49/asvpoof-2019-dataset

  Option C -- gTTS fallback (auto, no account needed)
    generates fake voices locally if options A and B fail

Run: python download_data.py
"""

import os
import sys
import shutil
import tarfile
import zipfile
import urllib.request
import subprocess
from pathlib import Path

REAL_DIR = Path("./data/real")
FAKE_DIR = Path("./data/fake")
DL_DIR   = Path("./downloads")

REAL_DIR.mkdir(parents=True, exist_ok=True)
FAKE_DIR.mkdir(parents=True, exist_ok=True)
DL_DIR.mkdir(parents=True, exist_ok=True)

# How many files to collect per source
MAX_REAL = 25000
MAX_FAKE = 3000


# ================================================================
#  HELPERS
# ================================================================

def show_progress(block_num, block_size, total_size):
    downloaded = block_num * block_size
    if total_size > 0:
        pct  = min(downloaded * 100 / total_size, 100)
        done = downloaded / 1024 / 1024
        tot  = total_size / 1024 / 1024
        print(f"\r  {pct:.1f}%  ({done:.1f} / {tot:.1f} MB)", end="", flush=True)


def download_file(url, dest_path, label=""):
    dest_path = Path(dest_path)
    if dest_path.exists() and dest_path.stat().st_size > 1000:
        print(f"  Already downloaded: {dest_path.name}")
        return True
    print(f"Downloading {label or dest_path.name} ...")
    try:
        urllib.request.urlretrieve(url, dest_path, reporthook=show_progress)
        print()
        return True
    except Exception as e:
        print(f"\n  FAILED: {e}")
        if dest_path.exists():
            dest_path.unlink()
        return False


def extract_tar(tar_path, dest_dir, mode="r:gz"):
    print(f"  Extracting {Path(tar_path).name} ...")
    with tarfile.open(tar_path, mode) as tar:
        tar.extractall(dest_dir)


def extract_zip(zip_path, dest_dir):
    print(f"  Extracting {Path(zip_path).name} ...")
    with zipfile.ZipFile(zip_path, "r") as z:
        z.extractall(dest_dir)


def collect_audio(src_dir, dest_dir, exts=(".flac", ".wav", ".mp3"), max_files=3000):
    dest_dir = Path(dest_dir)
    existing = sum(len(list(dest_dir.glob(f"*{e}"))) for e in exts)
    count = 0
    for ext in exts:
        for f in Path(src_dir).rglob(f"*{ext}"):
            if existing + count >= max_files:
                break
            dst = dest_dir / f.name
            if not dst.exists():
                shutil.copy2(f, dst)
                count += 1
    print(f"  Copied {count} files -> {dest_dir}  (total: {existing+count})")
    return count


def pip_install(package):
    subprocess.run([sys.executable, "-m", "pip", "install", package, "-q"], check=True)


def count_files(folder, exts=(".flac", ".wav", ".mp3")):
    return sum(len(list(Path(folder).glob(f"*{e}"))) for e in exts)


# ================================================================
#  REAL VOICES
# ================================================================

def download_librispeech_test():
    print("\n" + "="*55)
    print("1/4  LibriSpeech test-clean  (346 MB)")
    print("="*55)
    url  = "https://www.openslr.org/resources/12/test-clean.tar.gz"
    dest = DL_DIR / "librispeech_test_clean.tar.gz"
    ext  = DL_DIR / "librispeech_test"
    if download_file(url, dest, "LibriSpeech test-clean"):
        if not ext.exists():
            extract_tar(dest, ext)
        collect_audio(ext, REAL_DIR, max_files=MAX_REAL)


def download_librispeech_dev():
    print("\n" + "="*55)
    print("2/4  LibriSpeech dev-clean  (337 MB)")
    print("="*55)
    url  = "https://www.openslr.org/resources/12/dev-clean.tar.gz"
    dest = DL_DIR / "librispeech_dev_clean.tar.gz"
    ext  = DL_DIR / "librispeech_dev"
    if download_file(url, dest, "LibriSpeech dev-clean"):
        if not ext.exists():
            extract_tar(dest, ext)
        collect_audio(ext, REAL_DIR, max_files=MAX_REAL)


def download_ljspeech():
    print("\n" + "="*55)
    print("3/4  LJSpeech  (2.6 GB)  -- high quality single speaker")
    print("="*55)
    url  = "https://data.keithito.com/data/speech/LJSpeech-1.1.tar.bz2"
    dest = DL_DIR / "LJSpeech-1.1.tar.bz2"
    ext  = DL_DIR / "ljspeech"
    if download_file(url, dest, "LJSpeech-1.1"):
        if not ext.exists():
            extract_tar(dest, ext, mode="r:bz2")
        collect_audio(ext, REAL_DIR, max_files=MAX_REAL)


def download_voxforge():
    print("\n" + "="*55)
    print("4/4  VoxForge English  (~300 MB)  -- many speakers")
    print("="*55)

    speakers = [
        "Aaron-20080318-kdl",
        "Aaron-20080318-krb",
        "AbbieFletcher-20130201-wsj",
        "AdamHenry-20120511-njh",
        "adele-20170428-rnn",
        "agjoseph-20120509-hxb",
        "AlanMoore-20130713-wxx",
        "AlexStar-20140324-eem",
        "aliaslrob-20170110-xjz",
        "anonymous-20080426-bme",
        "AriaDawn-20080421-hmp",
        "backpackerlewis-20130510-fyz",
        "balgot-20140806-njk",
        "Bamboleo-20090402-ajn",
        "BigFatCat-20080519-gfw",
        "bkuhn-20080714-xbb",
        "brad-20080208-baf",
        "brendan-20141013-bdi",
        "Brownbear-20130803-mhy",
        "bryce-20070904-tup",
    ]

    base = "https://www.repository.voxforge1.org/downloads/SpeechCorpus/Trunk/Audio/Main/16kHz_16bit"
    vox_dir = DL_DIR / "voxforge"
    vox_dir.mkdir(exist_ok=True)

    for name in speakers:
        if count_files(REAL_DIR) >= MAX_REAL:
            break
        url  = f"{base}/{name}.tgz"
        dest = vox_dir / f"{name}.tgz"
        try:
            if download_file(url, dest, f"VoxForge/{name}"):
                extract_tar(dest, vox_dir)
                collect_audio(vox_dir, REAL_DIR, max_files=1000)
        except Exception as e:
            print(f"  Skipping {name}: {e}")


# ================================================================
#  FAKE VOICES -- three options tried in order
# ================================================================

def try_huggingface_asvspoof():
    """Option A: Download ASVspoof 2019 via HuggingFace datasets (no login needed)."""
    print("\n  Trying HuggingFace (LanceaKing/asvspoof2019)...")
    try:
        pip_install("datasets")
        from datasets import load_dataset

        print("  Loading dataset (this downloads ~4 GB, please wait)...")
        ds = load_dataset("LanceaKing/asvspoof2019", split="train", trust_remote_code=True)

        count = 0
        for item in ds:
            if count >= MAX_FAKE:
                break
            # Only spoof samples
            if item.get("key") == 0:  # 0 = spoof, 1 = bonafide
                audio = item["audio"]
                out_path = FAKE_DIR / f"asvspoof_{count:05d}.wav"
                if not out_path.exists():
                    import soundfile as sf
                    sf.write(str(out_path), audio["array"], audio["sampling_rate"])
                count += 1
                if count % 100 == 0:
                    print(f"  Saved {count} spoof samples...")

        print(f"  HuggingFace ASVspoof: {count} fake samples saved.")
        return count > 0

    except Exception as e:
        print(f"  HuggingFace failed: {e}")
        return False


def try_kaggle_asvspoof():
    """Option B: Download via Kaggle API (needs kaggle.json)."""
    kaggle_json = Path.home() / ".kaggle" / "kaggle.json"
    if not kaggle_json.exists():
        print("\n  Kaggle API key not found at ~/.kaggle/kaggle.json")
        print("  To use Kaggle:")
        print("    1. Go to https://www.kaggle.com -> Account -> API -> Create New Token")
        print("    2. Save kaggle.json to C:\\Users\\YourName\\.kaggle\\kaggle.json")
        print("    3. Re-run this script")
        return False

    print("\n  Trying Kaggle download (awsaf49/asvpoof-2019-dataset)...")
    try:
        pip_install("kaggle")
        result = subprocess.run(
            [sys.executable, "-m", "kaggle", "datasets", "download",
             "-d", "awsaf49/asvpoof-2019-dataset",
             "-p", str(DL_DIR / "kaggle_asvspoof"),
             "--unzip"],
            capture_output=True, text=True
        )
        if result.returncode == 0:
            ext_dir = DL_DIR / "kaggle_asvspoof"
            # Collect only spoof files using protocol
            count = collect_asvspoof_spoof_files(ext_dir)
            if count == 0:
                count = collect_audio(ext_dir, FAKE_DIR, max_files=MAX_FAKE)
            print(f"  Kaggle ASVspoof: {count} fake samples saved.")
            return count > 0
        else:
            print(f"  Kaggle failed: {result.stderr[:200]}")
            return False
    except Exception as e:
        print(f"  Kaggle failed: {e}")
        return False


def collect_asvspoof_spoof_files(base_dir):
    """Extract only SPOOF labelled files using ASVspoof protocol files."""
    count = 0
    for proto in Path(base_dir).rglob("*.txt"):
        try:
            spoof_ids = set()
            with open(proto) as f:
                for line in f:
                    parts = line.strip().split()
                    if len(parts) >= 5 and parts[4].lower() == "spoof":
                        spoof_ids.add(parts[1])
            flac_dir = proto.parent.parent / "flac"
            if not flac_dir.exists():
                flac_dir = proto.parent / "flac"
            if flac_dir.exists():
                for fid in list(spoof_ids)[:MAX_FAKE]:
                    src = flac_dir / f"{fid}.flac"
                    if src.exists():
                        dst = FAKE_DIR / src.name
                        if not dst.exists():
                            shutil.copy2(src, dst)
                            count += 1
        except Exception:
            pass
    return count


def generate_gtts_fallback(target=2000):
    """Option C: Generate fake voices using gTTS (always works, needs internet)."""
    print(f"\n  Generating {target} fake voice samples using gTTS...")
    try:
        pip_install("gtts")
        from gtts import gTTS
    except Exception as e:
        print(f"  Cannot install gTTS: {e}")
        return 0

    sentences = [
        "The quick brown fox jumps over the lazy dog.",
        "She sells seashells by the seashore.",
        "To be or not to be that is the question.",
        "All that glitters is not gold.",
        "A journey of a thousand miles begins with a single step.",
        "The early bird catches the worm.",
        "Actions speak louder than words.",
        "Every cloud has a silver lining.",
        "Fortune favors the bold.",
        "Knowledge is power.",
        "Laughter is the best medicine.",
        "Practice makes perfect.",
        "Rome was not built in a day.",
        "Slow and steady wins the race.",
        "The pen is mightier than the sword.",
        "United we stand divided we fall.",
        "Technology has changed the way we communicate.",
        "Education is the foundation of a successful society.",
        "Climate change is one of the greatest challenges of our time.",
        "Artificial intelligence is transforming many industries.",
        "The weather today is sunny and warm outside.",
        "Please confirm your reservation number now.",
        "Your order has been successfully placed online.",
        "The system will restart in five minutes automatically.",
        "Thank you for calling our customer support line.",
        "Fresh vegetables and fruits are important for health.",
        "He learned to play the piano at age seven.",
        "The bridge was constructed over one hundred years ago.",
        "Scientists have discovered a new species of deep sea fish.",
        "The stock market experienced significant gains today.",
    ]

    existing = count_files(FAKE_DIR, (".mp3",))
    count = 0
    idx = 0

    while count < target:
        sentence = sentences[idx % len(sentences)]
        if idx >= len(sentences):
            sentence = f"Sequence {idx}. " + sentence
        out = FAKE_DIR / f"fake_gtts_{existing+count:05d}.mp3"
        if not out.exists():
            try:
                gTTS(text=sentence, lang="en").save(str(out))
                count += 1
                if count % 100 == 0:
                    print(f"  Generated {count} / {target}...")
            except Exception as e:
                print(f"  gTTS error at {count}: {e}")
        else:
            count += 1
        idx += 1

    print(f"  gTTS: {count} fake samples generated.")
    return count


def download_fake_voices():
    print("\n" + "="*55)
    print("FAKE VOICES -- ASVspoof 2019")
    print("="*55)
    print("Trying 3 methods in order...")

    # Option A: HuggingFace
    if try_huggingface_asvspoof():
        return

    # Option B: Kaggle
    if try_kaggle_asvspoof():
        return

    # Option C: gTTS fallback
    print("\n  Both ASVspoof download methods failed.")
    print("  Using gTTS to generate synthetic fake voices instead.")
    print("  (These are real TTS-generated voices, valid for training)")
    generate_gtts_fallback(target=2000)


# ================================================================
#  SUMMARY
# ================================================================

def print_summary():
    real = count_files(REAL_DIR)
    fake = count_files(FAKE_DIR)

    print("\n" + "="*55)
    print("DOWNLOAD COMPLETE")
    print("="*55)
    print(f"  Real voice files : {real}  in {REAL_DIR.resolve()}")
    print(f"  Fake voice files : {fake}  in {FAKE_DIR.resolve()}")
    print()

    if real < 500:
        print("  WARNING: Need at least 500 real samples.")
    if fake < 500:
        print("  WARNING: Need at least 500 fake samples.")
        print("  Run: python generate_fake.py  to add more fake samples.")

    if real >= 500 and fake >= 500:
        print("  Dataset is ready for training!")
        print()
        print("  Run training now:")
        print("    python train_cnn.py --data_dir ./data --out_dir ../backend/ml_weights --epochs 50")
        print("    python train_svm.py --data_dir ./data --out_dir ../backend/ml_weights")


# ================================================================
#  MAIN
# ================================================================

if __name__ == "__main__":
    print("VoxyShield -- Dataset Downloader")
    print("="*55)
    print("This will download approximately 3-4 GB of data.")
    print("Real voice sources: LibriSpeech + LJSpeech + VoxForge")
    print("Fake voice source:  ASVspoof 2019 (HuggingFace or Kaggle or gTTS)")
    print()

    print("--- REAL VOICES ---")
    download_librispeech_test()
    download_librispeech_dev()
    download_ljspeech()
    download_voxforge()

    print("\n--- FAKE VOICES ---")
    download_fake_voices()

    print_summary()
