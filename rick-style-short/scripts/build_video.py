#!/usr/bin/env python3
"""
End-to-end CPU-only build pipeline:
  check_story.py -> tts_expressive.py -> render_frames.mjs (--resume) ->
  CONTACT SHEET QA (mandatory) -> mix_audio.py -> FFmpeg MP4
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def load_profile() -> dict:
    p = ROOT / ".vm_profile.json"
    if p.exists():
        return json.loads(p.read_text(encoding="utf-8"))
    return {"recommended_width": 720, "recommended_height": 1280, "recommended_fps": 24}


def run(cmd: list[str]) -> None:
    print("+", " ".join(cmd))
    subprocess.run(cmd, check=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--story", required=True)
    ap.add_argument("--mode", default="final", choices=["clay", "still", "animatic", "final", "hd"])
    ap.add_argument("--tts", default="edge", choices=["edge", "chatterbox-nano", "gemini", "custom"])
    ap.add_argument("--voice", default=None)
    ap.add_argument("--ref-audio", default=None)
    ap.add_argument("--music", default=None)
    ap.add_argument("--resume", action="store_true")
    ap.add_argument("--skip-qa", action="store_true", help="Skip the mandatory contact-sheet QA step (not recommended)")
    ap.add_argument("--out", default=None)
    args = ap.parse_args()

    prof = load_profile()
    story_path = Path(args.story).resolve()
    story = json.loads(story_path.read_text(encoding="utf-8"))
    slug = story.get("slug", story_path.stem)

    work = ROOT / "build" / slug
    aud_dir = work / "audio"
    frm_dir = work / f"frames_{args.mode}"
    work.mkdir(parents=True, exist_ok=True)

    # Gate 1: Story check
    subprocess.run([sys.executable, str(ROOT / "tools" / "check_story.py"), "--story", str(story_path)], check=False)

    # Gate 2: Expressive Voice & Timings
    resolved = work / "story_resolved.json"
    if args.mode != "clay":
        tcmd = [sys.executable, str(ROOT / "scripts" / "tts_expressive.py"), "--story", str(story_path), "--out-dir", str(aud_dir), "--engine", args.tts]
        if args.voice: tcmd += ["--voice", args.voice]
        if args.ref_audio: tcmd += ["--ref-audio", args.ref_audio]
        run(tcmd)
        timing = json.loads((aud_dir / "timing.json").read_text(encoding="utf-8"))
        story["duration"] = timing["total_duration"]
        story["captions"] = timing["captions"]
        story["beats"] = [{"start": ln["start"], "end": ln["end"], "speaker": ln.get("speaker"), "states": ln.get("states", {})} for ln in timing["lines"]]
    resolved.write_text(json.dumps(story, indent=2, ensure_ascii=False), encoding="utf-8")

    # Gate 3: Render frames (CPU-safe single worker + --resume)
    if args.mode == "hd":
        w, h, fps = 1080, 1920, 24
    elif args.mode == "animatic":
        w, h, fps = 540, 960, 12
    else:
        w, h, fps = prof["recommended_width"], prof["recommended_height"], prof["recommended_fps"]

    rcmd = [
        "node", str(ROOT / "scripts" / "render_frames.mjs"),
        "--story", str(resolved), "--mode", args.mode, "--out-dir", str(frm_dir),
        "--width", str(w), "--height", str(h), "--fps", str(fps),
    ]
    if args.resume: rcmd.append("--resume")
    run(rcmd)

    # Gate 3b: MANDATORY contact-sheet keyframe QA before encoding.
    # Run for any motion mode; bypass only with explicit --skip-qa.
    if args.mode in ("animatic", "final", "hd") and not args.skip_qa:
        sheet = work / f"contact_sheet_{args.mode}.png"
        run([
            sys.executable, str(ROOT / "scripts" / "make_contact_sheet.py"),
            "--frames", str(frm_dir), "--story", str(resolved), "--fps", str(fps),
            "--out", str(sheet),
        ])
        print(f"\n>>> QA CONTACT SHEET (mandatory): {sheet}")
        print("    Review start/mid/end keyframes of every shot BEFORE final encode.")
        print("    Check: floating/duplicated props, clipping, wrong character count,")
        print("    stray light beams, closed mouths on silent characters, static actors.")
        print("    Re-run with --skip-qa only after you have inspected the sheet.")
    elif args.mode in ("animatic", "final", "hd") and args.skip_qa:
        print("\n>>> QA CONTACT SHEET skipped (--skip-qa).")

    if args.mode in ("clay", "still"):
        print(f"\nPreview frames saved to {frm_dir}")
        return

    # Gate 4: Mix audio to -14 LUFS
    mixed = work / "mixed.m4a"
    mcmd = [sys.executable, str(ROOT / "scripts" / "mix_audio.py"), "--timing", str(aud_dir / "timing.json"), "--out", str(mixed)]
    if args.music: mcmd += ["--music", args.music]
    run(mcmd)

    # Gate 5: Encode MP4
    out_dir = ROOT / "output"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_mp4 = Path(args.out).resolve() if args.out else out_dir / f"{slug}_{args.mode}.mp4"
    run([
        "ffmpeg", "-y", "-framerate", str(fps), "-i", str(frm_dir / "frame_%05d.png"),
        "-i", str(mixed), "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-shortest", str(out_mp4),
    ])
    print(f"\nDone! Exported: {out_mp4}")


if __name__ == "__main__":
    main()
