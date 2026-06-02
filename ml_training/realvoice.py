import re
import os
import sys
import shutil
import tarfile
import urllib.request
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import ssl

# ================================================================
# CONFIG
# ================================================================

BASE_URL = "https://www.repository.voxforge1.org/downloads/SpeechCorpus/Trunk/Audio/Main/16kHz_16bit"

REAL_DIR = Path("./data/real")
DL_DIR   = Path("./downloads/voxforge")

REAL_DIR.mkdir(parents=True, exist_ok=True)
DL_DIR.mkdir(parents=True, exist_ok=True)

TARGET_SAMPLES = 4500
MAX_WORKERS = 4   # increase to 6–8 for faster downloads

# ================================================================
# HELPERS
# ================================================================

def log(msg):
    print(msg, flush=True)


def count_audio_files(folder):
    return sum(len(list(folder.glob(f"*{ext}"))) for ext in [".wav", ".flac", ".mp3"])


def download_file(url, dest):
    if dest.exists() and dest.stat().st_size > 1000:
        return True
    try:
        urllib.request.urlretrieve(url, dest)
        return True
    except:
        if dest.exists():
            dest.unlink()
        return False


def extract_tar(file_path, extract_to):
    try:
        with tarfile.open(file_path, "r:gz") as tar:
            tar.extractall(extract_to)
        return True
    except:
        return False


def collect_audio(src, dst, limit):
    count = 0
    existing = count_audio_files(dst)

    for file in Path(src).rglob("*"):
        if file.suffix.lower() not in [".wav", ".flac", ".mp3"]:
            continue

        if existing + count >= limit:
            break

        dest_file = dst / file.name

        # avoid overwrite duplicates
        if dest_file.exists():
            continue

        shutil.copy2(file, dest_file)
        count += 1

    return count


# ================================================================
# FETCH SPEAKER LIST
# ================================================================

import ssl

def fetch_speakers():
    log("Fetching VoxForge speaker list...")

    url = "https://www.repository.voxforge1.org/downloads/SpeechCorpus/Trunk/Audio/Main/16kHz_16bit/"

    try:
        # 🔥 Fix SSL issue
        ssl._create_default_https_context = ssl._create_unverified_context

        response = urllib.request.urlopen(url)
        html = response.read().decode("utf-8")

        files = re.findall(r'href="(.*?\.tgz)"', html)
        speakers = sorted(set(files))

        log(f"Found {len(speakers)} archives")
        return speakers

    except Exception as e:
        log(f"ERROR fetching list: {e}")
        return []


# ================================================================
# PROCESS SINGLE FILE
# ================================================================

def process_archive(file_name):
    url = f"{BASE_URL}/{file_name}"
    local_file = DL_DIR / file_name

    if not download_file(url, local_file):
        return 0

    if not extract_tar(local_file, DL_DIR):
        return 0

    return collect_audio(DL_DIR, REAL_DIR, TARGET_SAMPLES)


# ================================================================
# MAIN DOWNLOADER
# ================================================================

def download_voxforge():
    log("\n" + "="*60)
    log("VOXFORGE AUTO PIPELINE (TARGET: 4500 FILES)")
    log("="*60)

    speakers = fetch_speakers()

    if not speakers:
        log("No speakers found.")
        return

    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as executor:
        for file_name in speakers:

            current = count_audio_files(REAL_DIR)

            if current >= TARGET_SAMPLES:
                log(f"\nTarget reached: {TARGET_SAMPLES} files ✅")
                break

            executor.submit(process_archive, file_name)

    log("\nDownload complete.")


# ================================================================
# SUMMARY
# ================================================================

def summary():
    total = count_audio_files(REAL_DIR)

    log("\n" + "="*60)
    log("FINAL SUMMARY")
    log("="*60)
    log(f"Real voice samples: {total}")
    log(f"Dataset path: {REAL_DIR.resolve()}")

    if total < 500:
        log("WARNING: Not enough data for training.")
    else:
        log("Dataset ready for training ✅")


# ================================================================
# ENTRY
# ================================================================

if __name__ == "__main__":
    log("Voice Dataset Pipeline 🚀")
    download_voxforge()
    summary()