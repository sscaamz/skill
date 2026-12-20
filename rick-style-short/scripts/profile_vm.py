#!/usr/bin/env python3
"""Auto-detect CPU/RAM/GPU and write .vm_profile.json with safe low-memory defaults."""
import json
import os
import platform
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROFILE = ROOT / ".vm_profile.json"


def ram_gb() -> float:
    try:
        with open("/proc/meminfo", "r", encoding="utf-8") as f:
            for line in f:
                if line.startswith("MemTotal:"):
                    return round(int(line.split()[1]) / (1024 * 1024), 2)
    except Exception:
        pass
    return 7.5


def has_gpu() -> bool:
    if not shutil.which("nvidia-smi"):
        return False
    try:
        r = subprocess.run(["nvidia-smi", "-L"], capture_output=True, text=True, timeout=5)
        return r.returncode == 0 and "GPU" in r.stdout
    except Exception:
        return False


def main() -> None:
    cpus = os.cpu_count() or 2
    mem = ram_gb()
    gpu = has_gpu()
    cpu_only = not gpu

    data = {
        "os": platform.system().lower(),
        "arch": platform.machine(),
        "cpu_cores": cpus,
        "ram_gb": mem,
        "has_gpu": gpu,
        "max_workers": 1 if cpu_only or cpus <= 2 else 2,
        "batch_frames": 96 if cpu_only else 240,
        "recommended_width": 720 if cpu_only else 1080,
        "recommended_height": 1280 if cpu_only else 1920,
        "recommended_fps": 24,
        "shadow_size": 1024 if cpu_only else 2048,
        "tts_default": "edge",
        "ffmpeg_available": bool(shutil.which("ffmpeg")),
        "node_available": bool(shutil.which("node")),
    }
    PROFILE.write_text(json.dumps(data, indent=2), encoding="utf-8")
    print(f"Wrote {PROFILE}:")
    print(json.dumps(data, indent=2))


if __name__ == "__main__":
    main()
