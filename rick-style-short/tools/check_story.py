#!/usr/bin/env python3
"""
Automated Story, Multi-Scene & Animated Module Validator (v3)
Works naturally for ANY story type (true stories, fiction, comedy, sci-fi, explainers).
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

BANNED_TITLE_PHRASES = ["science behind", "actually work", "actually works", "hates you", "every ", "would you"]
QUESTION_OPEN_RE = re.compile(r"^\s*(how|why|what|when|where|did you|do you|have you|would you)\b", re.I)


def check_story(story: dict, story_path: Path | None = None, strict: bool = False) -> tuple[bool, list[str]]:
    issues: list[str] = []
    warnings: list[str] = []

    title = str(story.get("title", "")).strip()
    if not title:
        issues.append("TITLE: Missing title.")
    else:
        wc = len(title.split())
        if not (4 <= wc <= 8):
            warnings.append(f"TITLE: {wc} words (target 4-8 words).")
        if "?" in title:
            warnings.append("TITLE: Statements generally outperform question marks in titles.")
        low = title.lower()
        for bad in BANNED_TITLE_PHRASES:
            if bad in low:
                warnings.append(f"TITLE: Contains cliché phrase '{bad.strip()}'.")

    lines = story.get("lines", [])
    if not lines:
        issues.append("SCRIPT: No lines found.")
        return False, issues

    full_text = " ".join(str(ln.get("text", "")) for ln in lines)
    words = full_text.split()
    total_words = len(words)
    est_dur = total_words / 3.7
    first_line = str(lines[0].get("text", "")).strip()

    if QUESTION_OPEN_RE.search(first_line) or first_line.endswith("?"):
        warnings.append("HOOK: Opening with a concrete physical action usually hooks viewers harder than a question.")

    if total_words < 180:
        warnings.append(f"LENGTH: {total_words} words (~{est_dur:.0f}s at 3.7 w/s). Target for full Short: 200-245 words (55-66s). OK for short test demos.")
    elif total_words > 255:
        warnings.append(f"LENGTH: {total_words} words (~{est_dur:.0f}s at 3.7 w/s). Over 66s drops retention.")

    # Verify multi-scene custom animated modules
    shots = story.get("shots", [])
    if not isinstance(shots, list) or len(shots) == 0:
        issues.append("SCENES: Missing 'shots' array! Create distinct animated scenes matching every beat of the narration.")
    else:
        modules = [s.get("sceneModule") for s in shots if s.get("sceneModule")]
        unique_modules = set(modules)
        if len(modules) == 0:
            warnings.append("SCENES: No shots use 'sceneModule'. Write custom animated .js scenes inside engine/scenes/<slug>/ for each shot!")
        if est_dur >= 45 and len(shots) < 5:
            issues.append(f"SCENES: Only {len(shots)} shots for ~{est_dur:.0f}s script (need >= 5 animated shots).")
        if est_dur >= 45 and len(unique_modules) < 3 and len(modules) > 0:
            issues.append(f"SCENES: Only {len(unique_modules)} unique sceneModule(s) (need >= 3 distinct animated scenes).")

        engine_dir = Path(__file__).resolve().parent.parent / "engine"
        for m in unique_modules:
            rel = str(m).lstrip("./")
            target = engine_dir / rel
            if not target.exists():
                issues.append(f"SCENES: Missing sceneModule file '{target}'.")

    for w in warnings:
        print("  WARN:", w)
    for e in issues:
        print("  FAIL:", e)

    ok = (len(issues) == 0) and (not strict or len(warnings) == 0)
    return ok, issues + warnings


def main() -> None:
    parser = argparse.ArgumentParser(description="Validate story JSON and custom animated sceneModules (v3)")
    parser.add_argument("--story", required=True)
    parser.add_argument("--strict", action="store_true")
    args = parser.parse_args()

    sp = Path(args.story)
    story = json.loads(sp.read_text(encoding="utf-8"))
    print(f"Checking: {story.get('title', args.story)}")
    ok, _ = check_story(story, story_path=sp, strict=args.strict)
    print("RESULT:", "PASS" if ok else "FAIL")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
