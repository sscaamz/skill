# Start Here — `rick-style-short` (CPU-Only Linux Edition)

This package combines:
1. **All measured rules** from the 31-short viral study (`Cartoon_Shorts_Research.pdf`) and 813-framing camera/animation system (`Cartoon_Shorts_System.pdf`).
2. **All 5 verified QA tools** (`tools/motion_check.py`, `tools/cuts.py`, `tools/measure_shorts.py`, `tools/shimmer.py`, `tools/gate.py`) + a new automated script/concept checker (`tools/check_story.py`).
3. **Zero Blender / Zero GPU**: Built specifically for your **Linux 64-bit, AMD EPYC 2-core (1 thread/core), 8 GB RAM (7.5 GB usable), 4 GB swap, CPU-only** agent using **Three.js + Playwright-core (SwiftShader) + FFmpeg**.
4. **Our own wild signature visual style**: Painted gouache 3D diorama worlds + warm ivory-cream vinyl-card comic characters with deep-indigo ink outlines (`#1B1530`), colored bloom halos, electric-violet shadows, and active-word amber pop captions.
5. **Free expressive voices (no Kokoro default)**: `edge-tts` (free Microsoft Neural voices with per-line emotion prosody + exact word timestamps, English & Arabic), plus optional `chatterbox-nano`, `gemini` free tier, and custom recordings.

## Setup (One Command)

```bash
unzip FA_Noy_Skill.zip
cd rick-style-short
bash scripts/install.sh
```

## Tell Your Agent

```
Use the rick-style-short skill. Read SKILL.md. Check my story against tools/check_story.py first, then build clay -> still -> animatic -> final with --resume enabled for my 2-core CPU.
```

## Performance Notes (AMD EPYC 2 Cores, 8 GB RAM, CPU-Only)

- **Peak RAM**: ~0.7–1.1 GB (single Playwright Chromium tab, one batch at a time).
- **Default final output**: `720×1280 @ 24 fps`, H.264 `yuv420p`, `-14 LUFS`.
- **Safe resume**: Pass `--resume` to `scripts/build_video.py` — already-rendered PNG frames are skipped automatically if a job is interrupted.
- **No Blender needed** and **no 231 MB asset download required** (procedural gouache textures are generated directly in code!).
