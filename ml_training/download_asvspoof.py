import os
import requests
import zipfile
import shutil
from tqdm import tqdm

# Folders
REAL_DIR = "./data/real"
FAKE_DIR = "./data/fake"
DL_DIR   = "./downloads/asvspoof"

os.makedirs(REAL_DIR, exist_ok=True)
os.makedirs(FAKE_DIR, exist_ok=True)
os.makedirs(DL_DIR,   exist_ok=True)

URL      = "https://datashare.ed.ac.uk/bitstream/handle/10283/3336/LA.zip"
ZIP_PATH = os.path.join(DL_DIR, "LA.zip")
BASE     = os.path.join(DL_DIR, "LA")


def download_file(url, dest):
    if os.path.exists(dest) and os.path.getsize(dest) > 100000:
        print(f"Already downloaded: {os.path.basename(dest)}")
        return
    print(f"Downloading ASVspoof 2019 LA (~4 GB)...")
    print(f"URL: {url}")
    r = requests.get(url, stream=True)
    total = int(r.headers.get("content-length", 0))
    with open(dest, "wb") as f, tqdm(total=total, unit="B", unit_scale=True, desc="ASVspoof") as bar:
        for chunk in r.iter_content(chunk_size=8192):
            f.write(chunk)
            bar.update(len(chunk))
    print("Download complete.")


def extract():
    if os.path.exists(BASE):
        print("Already extracted.")
        return
    print("Extracting LA.zip (this may take a few minutes)...")
    with zipfile.ZipFile(ZIP_PATH, "r") as z:
        z.extractall(DL_DIR)
    print("Extraction complete.")


def sort_files():
    protocol_path = os.path.join(
        BASE,
        "ASVspoof2019_LA_cm_protocols",
        "ASVspoof2019.LA.cm.train.trn.txt"
    )
    audio_dir = os.path.join(BASE, "ASVspoof2019_LA_train", "flac")

    if not os.path.exists(protocol_path):
        print(f"ERROR: Protocol file not found at:\n  {protocol_path}")
        print("Listing what was extracted:")
        for root, dirs, files in os.walk(DL_DIR):
            level = root.replace(DL_DIR, "").count(os.sep)
            indent = "  " * level
            print(f"{indent}{os.path.basename(root)}/")
            if level < 3:
                for f in files[:5]:
                    print(f"{indent}  {f}")
        return

    if not os.path.exists(audio_dir):
        print(f"ERROR: Audio folder not found at:\n  {audio_dir}")
        return

    print(f"\nReading protocol: {protocol_path}")
    print(f"Audio folder    : {audio_dir}")

    with open(protocol_path, "r") as f:
        lines = f.readlines()

    print(f"Total entries in protocol: {len(lines)}")

    spoof_count    = 0
    bonafide_count = 0
    missing        = 0

    for line in tqdm(lines, desc="Sorting files"):
        parts = line.strip().split()
        if len(parts) < 5:
            continue

        file_id = parts[1]          # e.g. LA_T_1000137
        label   = parts[-1]         # "spoof" or "bonafide"
        src     = os.path.join(audio_dir, file_id + ".flac")

        if not os.path.exists(src):
            missing += 1
            continue

        if label == "bonafide":
            dst = os.path.join(REAL_DIR, file_id + ".flac")
            if not os.path.exists(dst):
                shutil.copy2(src, dst)
            bonafide_count += 1

        elif label == "spoof":
            dst = os.path.join(FAKE_DIR, file_id + ".flac")
            if not os.path.exists(dst):
                shutil.copy2(src, dst)
            spoof_count += 1

    print(f"\nSorting complete:")
    print(f"  Bonafide (real) -> data/real/ : {bonafide_count} files")
    print(f"  Spoof    (fake) -> data/fake/ : {spoof_count} files")
    if missing > 0:
        print(f"  Missing audio files skipped  : {missing}")


def summary():
    real = len([f for f in os.listdir(REAL_DIR) if f.endswith(".flac")])
    fake = len([f for f in os.listdir(FAKE_DIR) if f.endswith(".flac")])
    print("\n" + "="*50)
    print("FINAL SUMMARY")
    print("="*50)
    print(f"  data/real/  ->  {real} .flac files  (human voices)")
    print(f"  data/fake/  ->  {fake} .flac files  (AI-generated voices)")
    print()
    if real >= 500 and fake >= 500:
        print("  Dataset ready for training!")
        print()
        print("  Next steps:")
        print("    python train_cnn.py --data_dir ./data --out_dir ../backend/ml_weights --epochs 50")
        print("    python train_svm.py --data_dir ./data --out_dir ../backend/ml_weights")
    else:
        print("  WARNING: Not enough files. Check errors above.")


if __name__ == "__main__":
    print("VoxyShield -- ASVspoof 2019 Downloader")
    print("="*50)
    print(f"Real voices -> {os.path.abspath(REAL_DIR)}")
    print(f"Fake voices -> {os.path.abspath(FAKE_DIR)}")
    print()
    download_file(URL, ZIP_PATH)
    extract()
    sort_files()
    summary()
