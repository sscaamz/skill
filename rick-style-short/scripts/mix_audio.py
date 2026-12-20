#!/usr/bin/env python3
"""Mix voice lines with exact timings, ducked music bed (-24 dB, 2800Hz LPF), and -14.0 LUFS loudnorm."""
from __future__ import annotations

import argparse
import json
import subprocess
from pathlib import Path


def run(cmd: list[str]) -> None:
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"FFmpeg failed:\n{' '.join(cmd)}\n{r.stderr}")


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--timing", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--music", default=None)
    args = p.parse_args()

    timing = json.loads(Path(args.timing).read_text(encoding="utf-8"))
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_vo = out_path.parent / "_vo.wav"

    lines = timing.get("lines", [])
    total = float(timing["total_duration"])
    inputs, fparts, labels = [], [], []
    for i, ln in enumerate(lines):
        inputs.extend(["-i", ln["file"]])
        ms = int(round(float(ln["start"]) * 1000))
        fparts.append(f"[{i}:a]aformat=sample_rates=48000:channel_layouts=mono,adelay={ms}|{ms}[a{i}]")
        labels.append(f"[a{i}]")
    fparts.append(f"{''.join(labels)}amix=inputs={len(lines)}:normalize=0,apad=whole_dur={total:.3f}[vo]")

    run(["ffmpeg", "-y", *inputs, "-filter_complex", ";".join(fparts), "-map", "[vo]", "-t", f"{total:.3f}", "-ar", "48000", "-ac", "1", str(tmp_vo)])

    if args.music and Path(args.music).exists():
        fc = (
            "[0:a]asplit=2[vm][vs];"
            "[1:a]aformat=sample_rates=48000:channel_layouts=stereo,lowpass=f=2800,volume=-24dB[bed];"
            "[bed][vs]sidechaincompress=threshold=0.04:ratio=6:attack=40:release=350[dk];"
            "[vm]aformat=channel_layouts=stereo[vst];"
            "[vst][dk]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-2.0:LRA=2.3[out]"
        )
        run(["ffmpeg", "-y", "-i", str(tmp_vo), "-stream_loop", "-1", "-i", args.music, "-filter_complex", fc, "-map", "[out]", "-t", f"{total:.3f}", str(out_path)])
    else:
        run(["ffmpeg", "-y", "-i", str(tmp_vo), "-af", "loudnorm=I=-14:TP=-2.0:LRA=2.3", "-t", f"{total:.3f}", str(out_path)])

    if tmp_vo.exists():
        tmp_vo.unlink()
    print(f"Mixed audio -> {out_path} ({total:.2f}s, target -14 LUFS, TP -2.0 dBTP)")


if __name__ == "__main__":
    main()
