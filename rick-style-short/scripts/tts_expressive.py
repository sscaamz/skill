#!/usr/bin/env python3
"""
Free, natural, emotion-directed multi-engine TTS (v6 Final).
  --engine edge             (DEFAULT) Free Microsoft Neural TTS, zero API key, zero GPU,
                            English & Arabic, exact WordBoundary timestamps + per-line
                            emotion prosody (rate / pitch / volume). Pacing is shaped by
                            clean punctuation (!, ..., ?) — NOT by raw SSML tags.
  --engine chatterbox-nano  Optional local CPU model (110M, MIT) with [chuckle]/[laugh]/[sigh].
  --engine gemini           Optional Google AI Studio free-tier API with natural acting directions.
  --engine custom           Use pre-recorded MP3/WAV lines.

Honesty limits (read before choosing an engine):
  * edge-tts is clean, emotive NEURAL NARRATION. Per-line emotion prosody gives real
    energy shifts (excited vs scared vs sad vs triumphant) and exact word-level captions.
    It is NOT a human actor: it cannot do genuine laughs, sobs, trembling, or breathy
    whispers. For true human acting use --engine chatterbox-nano (local CPU) or
    --engine gemini (requires GEMINI_API_KEY).
  * Raw SSML (<speak>, <mstts:express-as>, <break>) is NOT passed to edge-tts.
    edge_tts.Communicate() treats its first argument as PLAIN TEXT and XML-escapes it,
    so SSML tags would either be spoken aloud or inflate audio duration. The edge path
    uses safe per-line prosody only: rate ±30%, pitch clamped to -12Hz..+16Hz (never the
    extreme ±70–110Hz shifts that cause chipmunk/monster distortion), and volume.

Supports per-line "emotion", optional per-line "voice", and "speaker" passthrough so the
right character's mouth moves at the exact moment they speak.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import re
import subprocess
from pathlib import Path
from typing import Any

# Edge-TTS neural emotion prosody. All pitch values are clamped to -12Hz..+16Hz so the
# voice stays natural (no chipmunk/monster distortion). Rates stay within a comfortable
# spoken band; real acting comes from chatterbox-nano or gemini, not from edge-tts.
EMOTION_MAP: dict[str, dict[str, Any]] = {
    "narrator":   {"rate": "+22%", "pitch": "+0Hz",  "volume": "+0%",  "dir": "warm, punchy storyteller pacing around 3.7 words/s"},
    "excited":    {"rate": "+20%", "pitch": "+6Hz",  "volume": "+10%", "dir": "genuinely excited, bright, upbeat energy"},
    "scared":     {"rate": "+14%", "pitch": "+5Hz",  "volume": "-4%",  "dir": "frightened, shaky, breathless"},
    "panicked":   {"rate": "+30%", "pitch": "+8Hz",  "volume": "+8%",  "dir": "urgent panic, fast and breathless"},
    "laughing":   {"rate": "+12%", "pitch": "+6Hz",  "volume": "+6%",  "dir": "amused, smiling while speaking"},
    "joke":       {"rate": "+10%", "pitch": "+4Hz",  "volume": "+4%",  "dir": "playful, witty, light comedic timing"},
    "warm":       {"rate": "+2%",  "pitch": "+1Hz",  "volume": "+0%",  "dir": "gentle, heartfelt, warm and sincere"},
    "shocked":    {"rate": "+16%", "pitch": "+8Hz",  "volume": "+9%",  "dir": "stunned disbelief, sharp surprised lift"},
    "tense":      {"rate": "+12%", "pitch": "-2Hz",  "volume": "+2%",  "dir": "tight, urgent, suspenseful anticipation"},
    "curious":    {"rate": "+6%",  "pitch": "+4Hz",  "volume": "+0%",  "dir": "intrigued, natural upward lift"},
    "dramatic":   {"rate": "-4%",  "pitch": "-5Hz",  "volume": "+6%",  "dir": "deliberate, heavy, cinematic weight"},
    "whisper":    {"rate": "-4%",  "pitch": "-4Hz",  "volume": "-20%", "dir": "hushed, secretive close whisper"},
    "angry":      {"rate": "+18%", "pitch": "+3Hz",  "volume": "+12%", "dir": "sharp, intense, frustrated anger"},
    "sad":        {"rate": "-10%", "pitch": "-6Hz",  "volume": "-8%",  "dir": "soft, slower, heavy sorrowful emotion"},
    "triumphant": {"rate": "+10%", "pitch": "+4Hz",  "volume": "+10%", "dir": "proud, victorious, inspiring payoff"},
    "deadpan":    {"rate": "+2%",  "pitch": "-3Hz",  "volume": "-2%",  "dir": "dry, calm, deadpan comedic timing"},
}

# Safety clamps so edge-tts never produces chipmunk/monster distortion.
PITCH_MIN_HZ = -12
PITCH_MAX_HZ = 16
RATE_MAX_PCT = 30

TAG_RE = re.compile(r"\[(chuckle|laugh|sigh|cough|gasp)\]", re.IGNORECASE)
PITCH_RE = re.compile(r"([+-]?\d+)Hz")


def strip_tags(text: str) -> str:
    return re.sub(r"\s+", " ", TAG_RE.sub("", text)).strip()


def clamp_pitch_hz(value_hz: int) -> int:
    return max(PITCH_MIN_HZ, min(PITCH_MAX_HZ, value_hz))


def clamp_pitch_str(pitch: str) -> str:
    m = PITCH_RE.fullmatch(pitch.strip())
    if not m:
        return "+0Hz"
    return f"{clamp_pitch_hz(int(m.group(1))):+d}Hz"


def clamp_rate_pct(rate: str) -> str:
    r = rate.strip().rstrip("%")
    try:
        v = float(r)
    except ValueError:
        return "+0%"
    v = max(-RATE_MAX_PCT, min(RATE_MAX_PCT, v))
    return f"{v:+.0f}%"


def probe_duration(path: Path) -> float:
    try:
        r = subprocess.run(
            ["ffprobe", "-v", "quiet", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
            capture_output=True, text=True, check=True, timeout=15,
        )
        return max(0.2, float(r.stdout.strip()))
    except Exception:
        return 2.0


def silence_intervals(path: Path, min_dur: float = 0.7) -> list[tuple[float, float]]:
    """Return [start, end] silence intervals longer than min_dur (seconds)."""
    r = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(path), "-af",
         f"silencedetect=n=-40dB:d={min_dur}", "-f", "null", "-"],
        capture_output=True, text=True, timeout=30,
    )
    intervals: list[tuple[float, float]] = []
    cur_start = None
    for line in r.stderr.splitlines():
        if "silence_start:" in line:
            cur_start = float(line.split("silence_start:")[1].split()[0])
        elif "silence_end:" in line and cur_start is not None:
            end = float(line.split("silence_end:")[1].split()[0])
            intervals.append((cur_start, end))
            cur_start = None
    return intervals


def strip_injected_silence(path: Path, words: list[dict[str, Any]]) -> None:
    """Remove endpoint-injected silence gaps (>0.7s) and remap WordBoundary timings."""
    intervals = silence_intervals(path)
    if not intervals:
        return
    tmp = path.with_name(path.stem + "_stripped" + path.suffix)
    subprocess.run(
        ["ffmpeg", "-y", "-hide_banner", "-i", str(path), "-af",
         "silenceremove=start_periods=1:start_duration=0.7:start_threshold=-40dB:"
         "stop_periods=-1:stop_duration=0.7:stop_threshold=-40dB", str(tmp)],
        capture_output=True, text=True, timeout=60,
    )
    if not tmp.exists() or tmp.stat().st_size < 1000:
        return
    tmp.replace(path)

    def shift(t: float) -> float:
        removed = 0.0
        for s, e in intervals:
            if e <= t:
                removed += e - s
            elif s < t:
                removed += t - s
        return t - removed

    for w in words:
        w["start"] = round(max(0.0, shift(w["start"])), 3)
        w["end"] = round(max(w["start"] + 0.05, shift(w["end"])), 3)


def even_timings(text: str, start: float, dur: float) -> list[dict[str, Any]]:
    words = [w for w in strip_tags(text).split() if w]
    if not words:
        return []
    wt = [max(2, len(re.sub(r"[^\w]", "", w))) for w in words]
    tot = sum(wt)
    cur = start
    out = []
    for w, x in zip(words, wt):
        d = dur * (x / tot)
        out.append({"text": w, "start": round(cur, 3), "end": round(cur + d, 3)})
        cur += d
    return out


async def _stream_comm(comm, out_mp3: Path, start: float, fallback_text: str) -> tuple[float, list[dict[str, Any]]]:
    words: list[dict[str, Any]] = []
    with open(out_mp3, "wb") as f:
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                st = start + chunk["offset"] / 10_000_000.0
                d = chunk["duration"] / 10_000_000.0
                words.append({"text": chunk["text"], "start": round(st, 3), "end": round(st + max(0.05, d), 3)})
    total = probe_duration(out_mp3)
    return total, (words if words else even_timings(fallback_text, start, total))


async def synth_edge(text: str, voice: str, emotion: str, out_mp3: Path, start: float, lang: str = "en-US") -> tuple[float, list[dict[str, Any]]]:
    import edge_tts
    clean = strip_tags(text)
    emo = EMOTION_MAP.get(emotion, EMOTION_MAP["narrator"])

    # edge_tts.Communicate() treats its first argument as PLAIN TEXT and XML-escapes it,
    # so we NEVER pass raw <speak>/<mstts:express-as> SSML. We pass clean text plus
    # per-line prosody (rate / pitch / volume). Pacing comes from the text's own
    # punctuation (!, ..., ?). Pitch/rate are clamped to stay natural.
    rate = clamp_rate_pct(emo["rate"])
    pitch = clamp_pitch_str(emo["pitch"])
    volume = emo["volume"]

    # Generous sanity cap: spoken word rarely needs more than ~0.55s/word even slowly.
    max_sane = max(2.0, len(clean.split()) * 0.55) * 2.2

    comm = edge_tts.Communicate(clean, voice=voice, rate=rate, pitch=pitch, volume=volume)
    total, words = await _stream_comm(comm, out_mp3, start, clean)

    if total > max_sane:
        print(
            f"  warn: edge-tts took {total:.1f}s for '{clean[:40]}...' "
            f"(expected < {max_sane:.1f}s); audio may contain endpoint-injected silence.",
            flush=True,
        )

    # The TTS endpoint behind some proxies injects ~1s silence gaps between
    # sentences. Strip them and remap the WordBoundary captions so lip-sync
    # stays exact and the line length stays predictable.
    strip_injected_silence(out_mp3, words)
    total = probe_duration(out_mp3)
    return total, words


def synth_chatterbox_nano(text: str, ref_audio: str | None, out_wav: Path, start: float) -> tuple[float, list[dict[str, Any]]]:
    import torchaudio as ta
    from chatterbox.tts_turbo import ChatterboxTurboTTS
    model = ChatterboxTurboTTS.from_pretrained(device="cpu", nano=True)
    kwargs = {"audio_prompt_path": ref_audio} if ref_audio else {}
    wav = model.generate(text, **kwargs)
    ta.save(str(out_wav), wav, model.sr)
    dur = probe_duration(out_wav)
    return dur, even_timings(text, start, dur)


def synth_gemini(text: str, voice_name: str, emotion: str, out_wav: Path, start: float) -> tuple[float, list[dict[str, Any]]]:
    import wave
    from google import genai
    from google.genai import types
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("Set GEMINI_API_KEY to use --engine gemini.")
    emo = EMOTION_MAP.get(emotion, EMOTION_MAP["narrator"])
    client = genai.Client(api_key=api_key)
    resp = client.models.generate_content(
        model="gemini-2.5-flash-preview-tts",
        contents=f"Speak naturally like a real human (never robotic), in a {emo['dir']} tone:\n{strip_tags(text)}",
        config=types.GenerateContentConfig(
            response_modalities=["AUDIO"],
            speech_config=types.SpeechConfig(
                voice_config=types.VoiceConfig(
                    prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice_name)
                )
            ),
        ),
    )
    pcm = resp.candidates[0].content.parts[0].inline_data.data
    with wave.open(str(out_wav), "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(24000); wf.writeframes(pcm)
    dur = probe_duration(out_wav)
    return dur, even_timings(text, start, dur)


def group_captions(words: list[dict[str, Any]], max_words: int = 2) -> list[dict[str, Any]]:
    out = []
    for i in range(0, len(words), max_words):
        grp = words[i:i + max_words]
        out.append({"text": " ".join(w["text"] for w in grp), "start": grp[0]["start"], "end": grp[-1]["end"], "words": grp})
    return out


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--story", required=True)
    p.add_argument("--out-dir", required=True)
    p.add_argument("--engine", default="edge", choices=["edge", "chatterbox-nano", "gemini", "custom"])
    p.add_argument("--voice", default=None)
    p.add_argument("--ref-audio", default=None)
    p.add_argument("--voice-test", action="store_true", help="Export 4 quick voice auditions (Guy, Christopher, Brian, Roger)")
    args = p.parse_args()

    if args.voice_test:
        out_dir = Path(args.out_dir); out_dir.mkdir(parents=True, exist_ok=True)
        sample = "In 1962, three men carved through concrete with sharpened spoons and vanished into the freezing bay."
        for v in ["en-US-GuyNeural", "en-US-ChristopherNeural", "en-US-BrianMultilingualNeural", "en-US-RogerNeural"]:
            fp = out_dir / f"sample_{v}.mp3"
            asyncio.run(synth_edge(sample, v, "dramatic", fp, 0.0, "en-US"))
            print(f"Saved audition: {fp}")
        return
    story = json.loads(Path(args.story).read_text(encoding="utf-8"))
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    lang = story.get("language", "en")
    default_voice = args.voice or story.get("voice") or ("ar-AE-HamdanNeural" if lang.startswith("ar") else "en-US-GuyNeural")

    cursor = 0.0
    lines_out = []
    all_words: list[dict[str, Any]] = []

    for idx, ln in enumerate(story.get("lines", [])):
        text = ln["text"]
        emo = ln.get("emotion", "narrator")
        line_voice = ln.get("voice") or default_voice
        speaker = ln.get("speaker")
        pause = float(ln.get("pause_after", 0.14))
        ext = "mp3" if args.engine == "edge" else "wav"
        fp = out_dir / f"line_{idx:02d}.{ext}"

        if args.engine == "edge":
            dur, words = asyncio.run(synth_edge(text, line_voice, emo, fp, cursor, "en-US" if not lang.startswith("ar") else "ar-XA"))
        elif args.engine == "chatterbox-nano":
            dur, words = synth_chatterbox_nano(text, args.ref_audio, fp, cursor)
        elif args.engine == "gemini":
            dur, words = synth_gemini(text, line_voice, emo, fp, cursor)
        else:
            fp = Path(ln["audio_file"])
            dur = probe_duration(fp)
            words = even_timings(text, cursor, dur)

        lines_out.append({
            "index": idx, "file": str(fp), "text": text, "emotion": emo,
            "voice": line_voice, "speaker": speaker,
            "start": round(cursor, 3), "end": round(cursor + dur, 3),
            "duration": round(dur, 3), "states": ln.get("states", {}),
        })
        all_words.extend(words)
        cursor += dur + pause
        print(f"[{idx:02d}] {emo:<10} spk={speaker or '-':<10} {dur:.2f}s -> {strip_tags(text)[:54]}")

    total_dur = round(cursor + 0.64, 3)
    timing = {
        "engine": args.engine, "voice": default_voice, "total_duration": total_dur,
        "speech_start": 0.0, "speech_end_gap": 0.64,
        "lines": lines_out, "captions": group_captions(all_words, max_words=2),
    }
    (out_dir / "timing.json").write_text(json.dumps(timing, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Saved timing.json ({total_dur:.2f}s, speech starts 0.00s, end hold 0.64s)")


if __name__ == "__main__":
    main()
