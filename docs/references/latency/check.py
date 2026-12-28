"""Recompute the historical comparison offline. Optional --audio uses eSpeak NG."""
import csv
import hashlib
from pathlib import Path
from statistics import median
import subprocess
import sys
from tempfile import TemporaryDirectory

base = Path(__file__).parent
with (base / "overlay.csv").open(newline="", encoding="utf-8") as stream:
    rows = list(csv.DictReader(stream))
assert len(rows) == 15
clips = {}
for name in ("0.10", "parallel-http", "0.11"):
    selected = [row for row in rows if row["path"] == name]
    assert [r["scenario"] for r in selected] == list("12345")
    for row in selected:
        clip = (row["script"], row["audio_sha256"])
        assert clips.setdefault(row["scenario"], clip) == clip
    times = [int(r["audio_ms_to_overlay"]) for r in selected]
    print(name, "median", median(times), "range", min(times), max(times),
          "ms. Within 2 seconds", sum(t <= 2000 for t in times))
with (base / "http.csv").open(newline="", encoding="utf-8") as stream:
    writes = [sum(int(v) for k,v in r.items() if k.endswith("_write")) for r in csv.DictReader(stream)]
    print("Serial writes (ms)", writes)
if "--audio" in sys.argv:
    with TemporaryDirectory() as folder:
        for number, (text, expected) in clips.items():
            wav = Path(folder) / (number + ".wav")
            subprocess.run(["espeak-ng", "-v", "en-us", "-s", "164", "-w", str(wav), text], check=True)
            assert hashlib.sha256(wav.read_bytes()).hexdigest() == expected, number
        print("All five WAV fingerprints match.")
