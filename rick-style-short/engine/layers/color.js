// Layer 06: THE COLOR & KINETIC VIRAL CAPTIONS (v6 Final)
// Punchy active-word scale pop, crisp deep-indigo outline, high readability on ANY background.
// Two-line wrap keeps long phrases from blocking character faces.
// Subtitle background pill for readability on complex backgrounds.
// ZERO Instagram/TikTok/YouTube UI chrome (no buttons, hearts, comments, share icons).

export function applyColorGrade(container, opts = {}) {
  const { saturation = 1.26, contrast = 1.12, vignette = 0.26 } = opts;
  const canvas = container.querySelector('canvas');
  if (canvas) {
    canvas.style.filter = `saturate(${saturation}) contrast(${contrast})`;
  }
  let vig = container.querySelector('.rss-vignette');
  if (!vig) {
    vig = document.createElement('div');
    vig.className = 'rss-vignette';
    vig.style.cssText = `
      position:absolute; inset:0; pointer-events:none;
      background: radial-gradient(circle at 50% 42%, transparent 52%, rgba(22,16,42,${vignette}) 100%);
    `;
    container.appendChild(vig);
  }
}

export function createCaptions(container, opts = {}) {
  const {
    yRatio = 0.72,
    fontSize = 56,
    textColor = '#FFFFFF',
    activeColor = '#FFCA28',
    strokeColor = '#140F26',
    strokeWidth = 10,
    maxCharsPerLine = 34,
    bgColor = 'rgba(22,16,42,0.55)',
    bgPadding = 14,
    bgRadius = 16,
  } = opts;

  const el = document.createElement('div');
  el.className = 'rss-caption';
  el.style.cssText = `
    position: absolute; left: 6%; right: 6%; top: ${Math.round(yRatio * 100)}%;
    transform: translateY(-50%); text-align: center;
    font-family: "Montserrat", "DejaVu Sans", "Liberation Sans", sans-serif;
    font-weight: 900; font-size: ${fontSize}px; line-height: 1.05;
    letter-spacing: -0.02em;
    color: ${textColor};
    -webkit-text-stroke: ${strokeWidth}px ${strokeColor};
    paint-order: stroke fill;
    text-shadow: 0 6px 16px rgba(16,12,32,0.75);
    pointer-events: none; z-index: 10;
  `;
  container.appendChild(el);

  // Background pill for readability
  const bg = document.createElement('div');
  bg.style.cssText = `
    position: absolute; left: 0; right: 0; top: 0; bottom: 0;
    background: ${bgColor};
    backdrop-filter: blur(4px);
    border-radius: ${bgRadius}px;
    pointer-events: none;
    z-index: -1;
    opacity: 0;
    transition: opacity 0.12s ease;
  `;
  el.appendChild(bg);

  function wordSpan(w, t) {
    const on = t >= w.start && t <= w.end;
    const prog = on ? Math.min(1, Math.max(0, (t - w.start) / 0.08)) : 0;
    const sc = on ? (1.0 + 0.18 * Math.sin(prog * Math.PI)) : 1.0;
    const rise = on ? -5 * Math.sin(prog * Math.PI) : 0;
    const style = `display:inline-block; color:${on ? activeColor : textColor}; transform:scale(${sc.toFixed(3)}) translateY(${rise.toFixed(2)}px);`;
    return `<span style="${style}">${esc(w.text)}</span>`;
  }

  function renderGroup(ch, t) {
    if (!ch.words || !ch.words.length) return esc(ch.text);
    // Wrap into at most two lines so long captions never block faces.
    let lines = [[]];
    for (const w of ch.words) {
      const cur = lines[lines.length - 1];
      const trial = cur.concat(w).map((x) => x.text).join(' ');
      if (cur.length && trial.length > maxCharsPerLine) lines.push([w]);
      else cur.push(w);
    }
    return lines
      .map((line) => line.map((w) => wordSpan(w, t)).join(' '))
      .join('<br>');
  }

  return {
    update(captions, t) {
      if (!captions || !captions.length) {
        el.innerHTML = '';
        bg.style.opacity = '0';
        return;
      }
      const ch = captions.find((c) => t >= c.start && t <= c.end);
      if (!ch) {
        el.innerHTML = '';
        bg.style.opacity = '0';
        return;
      }
      el.innerHTML = renderGroup(ch, t);
      // Show background pill when there are words
      bg.style.opacity = ch.words && ch.words.length ? '1' : '0';
    },
  };
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
