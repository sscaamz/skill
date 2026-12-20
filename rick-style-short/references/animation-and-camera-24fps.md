# Animation & Camera Rules (Measured Numbers at 24 FPS)

Summarized directly from `Cartoon_Shorts_System.pdf` (813 logged framings + 12 animation principles at 24 fps).

## Shot Size Mix (Target Distribution)

- **WS (full bodies)**: `35%`
- **MS (waist up)**: `30%`
- **INSERT (readable prop/detail)**: `16%`
- **MCU (chest up)**: `8%`
- **EWS (aerial establishing)**: `6%`
- **CU (face)**: `3%`
- **TEX (1–2 f doorway transition only)**: `2%`

## Camera Physics & Anti-Jerk Rules

1. **Continuous velocity (C1)**: Never butt two eased moves with a dead-stop key. Use **Catmull-Rom spline** or **Holden's critically damped spring**:
   ```js
   function springStep(x, v, goal, halflife, dt = 1/24) {
     const y = (2 * Math.LN2) / Math.max(halflife, 1e-5);
     const j0 = x - goal;
     const j1 = v + j0 * y;
     const e = Math.exp(-y * dt);
     return [e * (j0 + j1 * dt) + goal, e * (v - j1 * y * dt)];
   }
   ```
   - `halflife = 0.25–0.5 s` for follow cams, `0.6–1.0 s` for slow drifts.
2. **Speed limits (no strobing at 24 fps)**:
   - Drifts/holds: `0.02–0.08 fw/s`
   - Normal moves: `≤ 0.3 fw/s`
   - Fast swoops: `≤ 0.6 fw/s`
   - Ease-out landing: **`≥ 12 f`**, landing **`6–12 f` before** the stressed word.
3. **Never a dead frame**: Moving-hold drift keeps every frame alive (`0.01–0.03 fw/s`).
4. **Time changes happen in a held frame**: Keep the camera locked while lights grade `day → sunset → night` and clouds/props shift.

## Character Animation Numbers (24 FPS)

- **Blink**: `4–6 f` (`2 f` close, `0–1 f` shut, `2–3 f` open), every **`2–5 s`**, never synced between characters.
- **Mouth chatter**: Change mouth shape **on twos (`every 2 f`)** while speaking; **closed** between lines!
- **Moving hold**: Sum of 2 incommensurate sines (`2.7 s` and `4.1 s`), breathing `1–2%` scale, head drift `1–3°`.
- **Squash & stretch**: Preserve volume `sx = 1 / Math.sqrt(sy)`, **pivoted at the feet** (`10–25%` on impacts/takes for `2–4 f`, settle `4–6 f`).
- **Overlap / follow-through**: Body → head (`+2 f`) → hat/hair (`+4 f`) → scarf/tail (`+6 f`).
- **Distance-driven gait**: `phase = (distance_travelled / stride) % 1.0` — feet **never** slide!
- **Gag timing**: Setup `≥ 24 f` (`1 s`), pause beat `6–12 f`, payoff `4–10 f`, reaction hold `18–36 f` (`0.75–1.5 s`).
