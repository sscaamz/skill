---
name: rick-style-short
description: Autonomous high-craft 3D cartoon Shorts engine (v6 — 55-66 s, 9:16, 24-30 fps, CPU-only Three.js + Playwright/SwiftShader + FFmpeg, NO Blender, NO Kokoro). Give it ANY story idea (true event, fiction, comedy, sci-fi, history, original) and it builds viral-hook scripting, expressive sticker characters with per-character lip-sync, deterministic pose-to-pose animation, two-segment articulated limbs, proportional hand-held/hand-off props, custom animated 3D sceneModules per shot, real vertex-displaced liquid, vehicle parenting, light beams, kinetic captions, and emotion-matched free voices.
---

# rick-style-short (v6) — Story-Driven Animated Shorts Engine

**Internal skill name: `rick-style-short`** (folder + `SKILL.md` name kept unchanged).

Give this skill **ANY short story prompt** — true events, history, fiction, comedy, sci-fi, mystery, horror, explainers, anything. It naturally adapts the story, characters, outfits, voices, lighting, and custom animated 3D scenes with **zero rigid story-type keyword modes**.

## Target hardware (hard constraint)

Linux 64-bit, AMD EPYC 2 cores (1 thread each), 8 GB RAM (~7.5 GB usable) + 4 GB swap, **NO GPU** (CPU-only WebGL via SwiftShader). No Blender required. Reliably renders a 720×1280 (9:16), ~55–66 s short at 24–30 fps without OOM, timeouts, or broken frames. Single worker only.

## What changed structurally (v4 → v6)

| System | v4 problem | v6 fix |
|---|---|---|
| **Characters** (`engine/layers/characters.js`) | Stiff `Math.sin` loops, instant pose snaps, floppy single-stroke limbs, sliding feet, frame-rate/seek-order-dependent turning, `Math.random()` per load. | **100% pure deterministic function of `t`**: per-character phase/blink derived from a name hash (no `Math.random`), eased pose-to-pose blending (anticipation, overshoot, settle), real two-segment arms (shoulder→elbow→hand) and legs (hip→knee→foot), grounded foot planting (no sliding), deterministic paper turns (function of `t` since flip), secondary motion on scarves/head bob. `heldItem` snaps instantly so hand-offs never show a prop in two hands. |
| **Props** | Oversized blocks, floating duplicates. | Proportionally scaled, recognizable held items locked to the hand; **hand-off system** (`startTransit()`) arcs a prop from hand A → hand B (no duplicate floating prop); 3D `PropSprite` for in-transit props; `releaseHeldItem()`/`captureHeldItem()` helpers make targets pure functions of `t`. |
| **Water / liquid** (`engine/layers/shapes.js`) | Rigid extruded block + row of grey dodecahedron "speed bumps". | Real animated **vertex-displaced liquid plane** (layered Gerstner motion in a SwiftShader GPU shader), foam crests, depth tinting, 4-band cel shading with a lifted shadow floor. Fragment shader uses an **analytic normal** (no `dFdx/dfdy` derivatives) so it validates and runs on CPU-only SwiftShader. |
| **Environment** | Flat brick walls, bare boxes, floating glow dots. | Beveled buildings with doors/windows/cornices, boats/rafts/carts with **named attachment points**, crates/barrels/benches, doors/vents/pipes/ladders, flashlight, fog layers, soft clouds. All build-time placement seeded (no unseeded `Math.random()`). |
| **Scene state** (`engine/index.html`) | `sh.states` overwrote `b.states` every frame; no parenting/grounding/beam helpers. | Deterministic precedence: **shot defaults → beat overrides evaluated at `t` → clean reset on shot change**. New helpers: `attachToParent(child, parent, offset)`, `attachLightBeam(source, target/dir)`, `groundAtY(obj, groundY)` / `snapToGround(obj, groundY)`, `releaseHeldItem(char)`, `captureHeldItem(char, item)`. Prop hand-offs update **after** character poses so they never lag or duplicate. |
| **Voice** (`scripts/tts_expressive.py`) | Flat global rate/pitch/volume per line; sounded like a news anchor. Raw SSML was XML-escaped and read aloud. | **Plain text + per-line emotion prosody** (rate / pitch / volume) — never raw `<speak>`/`<mstts:express-as>` SSML. Pitch clamped to **-12Hz..+16Hz** (no chipmunk/monster distortion); pacing shaped by punctuation (`!`, `...`, `?`). Exact word-level captions + per-line `speaker` passthrough kept intact. `--voice-test` audition mode included. |
| **Captions** (`engine/layers/color.js`) | Single-line active pop. | Active-word scale + vertical bounce + `#FFCA28` pop, thick `#140F26` ink outline at 70% height, **two-line wrap** so captions never block faces, zero social-media UI overlays. |
| **QA & tests** | Blind generation, zero visual inspection. | **Mandatory contact-sheet step** (start/mid/end keyframe of every shot) before encoding (`--skip-qa` to bypass). New headless tests: `tools/test_rig.mjs` (determinism, cold-seek, no console errors) and `tools/test_engine.mjs` (all shot modules build/update seek-safe across the timeline). `render_frames.mjs` fails loudly on any browser console/page error. |

## Non-negotiable output rules (enforced by the engine + QA gate)

- Story-agnostic: no rigid story-type keyword modes.
- Clean bold-outlined sticker/cartoon characters with **story-matched outfits** (12 built-in + custom overrides; never one repeated fit across stories).
- **Per-character lip-sync**: only the character actually speaking in a beat moves their mouth; silent characters keep mouths closed and react with expression/look/body language.
- Proportional hand-held & hand-off props: scaled, recognizable, attached to the hand, animated on a believable arc when passed.
- Every shot uses its own custom animated `sceneModule` — never one recycled static set.
- **Zero social media UI overlays** (no fake buttons, hearts, comments, share icons).
- Free expressive voice by default; never Kokoro; emotion matches narration.

## First-time setup command

```bash
# 1. Unpack the skill (keeps internal name rick-style-short)
unzip FA_Noy_Skill_v6_kilo.zip
cd rick-style-short

# 2. Install one-time (Node engine + Python deps + FFmpeg + Chromium)
./scripts/install.sh

# 3. Profile this VM and lock CPU-safe defaults (writes .vm_profile.json)
python3 scripts/profile_vm.py
```

`install.sh` installs `edge-tts`, `pillow`, `numpy`, three.js, playwright-core, downloads Chromium, installs Playwright system dependencies, checks FFmpeg, and profiles the VM.

## Reusable prompt (works for any story)

```
Create a 55–66 second vertical short (9:16, 720×1280, 24 fps) for the rick-style-short engine.

Story: {{STORY_IDEA}}

Requirements:
- Tone: {{TONE}} (e.g. curious, tense, triumphant, deadpan, warm).
- Hook: open at Frame 0 mid-action with a strong visual — no questions, no "science behind" intros.
- Script: 200–245 words at ~3.7 words/s, speech starts at 0.0 s, end with a 0.6 s hold, no CTA/outro.
- Characters: name each character, give each a distinct story-matched outfit (never reuse one fit), and mark which character speaks each line (`speaker`).
- Every sentence must show a physical action — never let characters stand still while only their faces change.
- 6–10 distinct animated shots, ~4–6 s each, with dynamic camera moves (push-ins, pans, fov shifts) — no static locked shots.
- Per-character lip-sync: only the speaking character's mouth moves; silent characters react with expression + body language.
- Include at least one hand-off: a proportionally scaled object passed hand → hand along a believable arc.
- Use custom animated sceneModules per shot (water, a vehicle/boat/cart, a building, fog, light beams) — no recycled static sets.
- Emotion-matched narration: excitement, fear, tension, humor, whisper, surprise, sadness — not a flat news anchor.
- No social media UI overlays.

Output: a story JSON with `slug`, `title`, `language`, `voice`, `shots[]` (start/end/sceneModule/mood/cameraKeyframes/characters) and `lines[]` (text, emotion, speaker, states, pause_after).
```

## One filled-in example prompt (for testing)

```
Create a 55–66 second vertical short (9:16, 720×1280, 24 fps) for the rick-style-short engine.

Story: In October 1912, two lighthouse keepers rowed into a storm that had sunk three ships. The engine died, the oars snapped — all they had was one oil lantern. One keeper passed the lantern hand to hand through the spray; the beam punched through fog toward the coast.

Tone: tense → warm → triumphant.

Requirements:
- Frame-0 hook: black storm waves slamming a pitching boat.
- Two characters: "captain" (sailor outfit) and "mate" (civilian outfit) — distinct outfits.
- Script ~210 words, 3.7 words/s, speech starts at 0.0 s, 0.6 s end hold, no CTA.
- 6–10 shots: storm deck → lantern hand-off → beam through fog → calm coast → cracked lighthouse tower → golden mirror payoff.
- Camera: dynamic push-in/pan in every shot, no static locked shots.
- Lip-sync: captain says "Pass me the lantern — quick!" (only his mouth moves); mate says "I have got it, captain!" (only hers moves).
- Hand-off: the lantern arcs from captain's hand to mate's hand.
- Light beam: attaches to the lantern in the mate's hand and cuts through fog.
- Boat floats; both characters stay parented to the deck with feet glued.
- Emotion-matched voices: tense, scared, determined, triumphant.
- No social media UI overlays.

The repo already contains this exact story at `scripts/example_story.json` — run it to verify the engine end-to-end.
```

## Autonomous workflow

```bash
# 1. Validate story + sceneModules
python3 tools/check_story.py --story stories/<slug>.json   (use scripts/example_story.json for a test)

# 2. Voice first (produces audio + exact word timings)
python3 scripts/tts_expressive.py --story stories/<slug>.json --out-dir build/<slug>/audio --tts edge

# 3. Quick voice audition (compare 4 free neural voices before rendering)
python3 scripts/tts_expressive.py --story scripts/example_story.json --out-dir auditions --voice-test

# 4. Render (still → animatic → final; --resume skips finished frames)
python3 scripts/build_video.py --story stories/<slug>.json --mode still --tts edge
python3 scripts/build_video.py --story stories/<slug>.json --mode animatic --tts edge
python3 scripts/build_video.py --story stories/<slug>.json --mode final --tts edge --resume

# Output: output/<slug>_final.mp4
```

Modes: `clay` (flat, 1 fps), `still` (4 keyframes), `animatic` (540×960 @12 fps), `final` (720×1280 @24 fps), `hd` (1080×1920 @24 fps).

## Mandatory visual QA gate (before every final encode)

`build_video.py` automatically writes `build/<slug>/contact_sheet_<mode>.png` (start/mid/end keyframe of every shot). **Do not encode final until you have reviewed it.**

Check every shot for:
- [ ] Floating, detached, or duplicated props (object in air AND in a hand).
- [ ] Characters clipping into boats, walls, furniture, or each other; feet floating above ground/deck.
- [ ] Wrong character count vs. what the narration explicitly states.
- [ ] Disconnected light beams or stray glowing dots (beam must start at the lamp/flashlight).
- [ ] Silent characters flapping mouths, or speaking characters stuck closed-mouth.
- [ ] Static characters failing to perform the physical action the narrator describes.
- [ ] Characters drifting off-frame or awkwardly cropped during camera moves.
- [ ] Water looks like a flat box/stripes or grey puffs (must be a real curved displaced wave).
- [ ] Mouths closed during third-person narration.

## Voice engines — honest capabilities

- **`edge` (default, free, no API key, no GPU):** Microsoft Neural voices (`en-US-GuyNeural` default, `en-US-BrianMultilingualNeural`, `en-GB-RyanNeural`, `en-US-AriaNeural`; Arabic `ar-AE-HamdanNeural`). Per-line emotion via **plain text + per-line prosody** (rate / pitch / volume) — never raw SSML. Pitch is clamped to **-12Hz..+16Hz** so the voice stays natural (no chipmunk/monster distortion); pacing is shaped by the text's own punctuation (`!`, `...`, `?`). Exact WordBoundary captions + per-line `speaker` passthrough. **Honest limit:** these are neural TTS, not a human actor — energy shifts are real but bounded. edge-tts cannot do genuine laughs, sobs, trembling, or breathy whispers.
- **`chatterbox-nano` (optional, local CPU, 110M MIT model):** full human acting with `[chuckle]`, `[laugh]`, `[sigh]` tags. Best for laughs/whispers; heavier CPU use — test on this 2-core box first.
- **`gemini` (optional, free-tier API, `GEMINI_API_KEY`):** natural-language acting directions. Requires network and an API key.
- **`custom`:** your own MP3/WAV lines.

Raw SSML (`<speak>`, `<mstts:express-as>`, `<break>`) is **not** passed to edge-tts: `edge_tts.Communicate()` treats its first argument as plain text and XML-escapes it, so SSML tags would be spoken aloud or inflate audio duration. Flat rate/pitch shifts do **not** equal real acting — that is why true human acting requires chatterbox-nano or gemini instead of only global offsets.

## CPU / SwiftShader trade-offs

- Water displacement runs in a GPU shader via SwiftShader (no per-frame JS geometry uploads) — fast enough on 2 cores.
- Shadows use 1024×1024 shadow maps (final); 512×512 in animatic.
- Single worker, `--resume` for interrupted renders.
- Measured on target-class hardware: ~0.4–0.5 s per 720×1280 frame (~10 min for a 55–66 s short at 24 fps).

## File layout (internal name `rick-style-short`)

```
rick-style-short/
  SKILL.md
  engine/index.html            # render loop: state precedence, attachToParent, attachLightBeam, groundAtY, snapToGround, startTransit, releaseHeldItem, captureHeldItem (hand-offs)
  engine/layers/characters.js  # deterministic sticker rig (nameHash, no Math.random), articulated limbs, held props, PropSprite
  engine/layers/shapes.js      # vertex-displaced liquid (SwiftShader-safe, no dFdx/dfdy), buildings, vehicles, furniture, doors, fog, clouds
  engine/layers/light.js       # moods, bloom, soft particles, attachLightBeam
  engine/layers/paint.js       # 6-band cel ramp, rim shader, gouache textures, outlines
  engine/layers/camera.js      # spline rig + critically damped spring
  engine/layers/color.js       # kinetic captions (no social UI)
  engine/layers/world.js       # fallback diorama biome
  engine/scenes/<slug>/shot_*.js   # custom animated sceneModule per shot (e.g. demo_handoff/)
  scripts/build_video.py       # pipeline incl. mandatory contact-sheet QA (--skip-qa to bypass)
  scripts/make_contact_sheet.py
  scripts/tts_expressive.py    # expressive TTS (plain-text prosody) + --voice-test
  scripts/mix_audio.py         # -14 LUFS mix
  scripts/render_frames.mjs    # single-worker SwiftShader renderer (fails on console/page errors)
  scripts/example_story.json   # filled-in example story (The Lantern That Won the Storm)
  tools/check_story.py         # story + sceneModule validator
  tools/test_rig.mjs           # headless rig determinism / cold-seek / no-error test
  tools/test_engine.mjs        # headless engine smoke test across all shot modules
```
