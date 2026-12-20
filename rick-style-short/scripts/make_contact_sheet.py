#!/usr/bin/env python3
"""
Mandatory contact-sheet keyframe QA.

For every shot in the resolved story, renders the start / mid / end keyframe
side by side so the agent can inspect every shot before the final encode.
Output: a single PNG contact sheet.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


THUMB_W = 180
THUMB_H = 320
GAP = 12
LABEL_W = 210
HEADER_H = 40


def load_font(size: int) -> ImageFont.FreeTypeFont:
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ]
    for c in candidates:
        if Path(c).exists():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def frame_path(frames_dir: Path, fps: int, t: float) -> Path:
    idx = round(t * fps)
    return frames_dir / f"frame_{idx:05d}.png"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--frames", required=True)
    ap.add_argument("--story", required=True)
    ap.add_argument("--fps", required=True, type=int)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    frames_dir = Path(args.frames)
    story = json.loads(Path(args.story).read_text(encoding="utf-8"))
    shots = story.get("shots", [])
    if not shots:
        print("No shots to sheet.", file=sys.stderr)
        sys.exit(1)

    duration = float(story.get("duration", 0))
    cols = 3  # start / mid / end
    rows = len(shots)
    sheet_w = LABEL_W + cols * (THUMB_W + GAP) + GAP
    sheet_h = HEADER_H + rows * (THUMB_H + GAP + 34) + GAP

    sheet = Image.new("RGB", (sheet_w, sheet_h), (24, 18, 44))
    draw = ImageDraw.Draw(sheet)
    title_font = load_font(22)
    label_font = load_font(14)
    small_font = load_font(12)

    draw.text((GAP, 12), f"rick-style-short v5 — Contact Sheet ({story.get('slug','story')})",
              font=title_font, fill=(255, 212, 59))
    draw.text((GAP, 36), f"{rows} shots × {cols} keyframes (start / mid / end) — review before final encode",
              font=small_font, fill=(200, 200, 210))

    bold = load_font(15)

    for row, sh in enumerate(shots):
        start = float(sh.get("start", 0))
        end = float(sh.get("end", start + 4))
        if duration > 0:
            end = min(end, duration)
            start = min(start, duration)
        mid = (start + end) / 2.0
        times = [start, mid, end]
        y0 = HEADER_H + row * (THUMB_H + GAP + 34) + GAP

        # Shot label block
        label_x = GAP
        draw.rectangle([label_x, y0, label_x + LABEL_W - GAP, y0 + THUMB_H], fill=(38, 30, 62), outline=(70, 60, 100))
        module = Path(str(sh.get("sceneModule", ""))).name or "diorama"
        draw.text((label_x + 8, y0 + 8), f"Shot {row + 1}", font=bold, fill=(255, 212, 59))
        draw.text((label_x + 8, y0 + 30), f"{start:.1f}s → {end:.1f}s", font=small_font, fill=(200, 200, 210))
        draw.text((label_x + 8, y0 + 48), module, font=small_font, fill=(160, 170, 200))
        mood = sh.get("mood") or story.get("mood")
        if mood:
            draw.text((label_x + 8, y0 + 66), f"mood: {mood}", font=small_font, fill=(160, 170, 200))

        for col, t in enumerate(times):
            x0 = LABEL_W + GAP + col * (THUMB_W + GAP)
            fp = frame_path(frames_dir, args.fps, t)
            cell_y = y0
            draw.rectangle([x0, cell_y, x0 + THUMB_W, cell_y + THUMB_H], fill=(30, 24, 50), outline=(70, 60, 100))
            if fp.exists():
                try:
                    im = Image.open(fp).convert("RGB")
                    im.thumbnail((THUMB_W, THUMB_H))
                    ox = x0 + (THUMB_W - im.width) // 2
                    oy = cell_y + (THUMB_H - im.height) // 2
                    sheet.paste(im, (ox, oy))
                except Exception as e:
                    draw.text((x0 + 6, cell_y + THUMB_H // 2 - 6), "ERR", font=small_font, fill=(255, 80, 80))
                    print(f"Warning: could not read {fp}: {e}", file=sys.stderr)
            else:
                draw.text((x0 + 6, cell_y + THUMB_H // 2 - 6), "MISSING", font=small_font, fill=(255, 80, 80))
                print(f"Warning: missing frame {fp}", file=sys.stderr)
            # time badge
            badge = f"{t:.1f}s"
            bw = draw.textlength(badge, font=small_font)
            draw.rectangle([x0 + 4, cell_y + THUMB_H - 18, x0 + 4 + bw + 8, cell_y + THUMB_H - 2], fill=(0, 0, 0))
            draw.text((x0 + 8, cell_y + THUMB_H - 17), badge, font=small_font, fill=(255, 212, 59))

    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    sheet.save(args.out)
    print(f"Contact sheet saved: {args.out} ({sheet_w}x{sheet_h})")


if __name__ == "__main__":
    main()
