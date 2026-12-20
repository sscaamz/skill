// Layer 06: THE COLOR & KINETIC VIRAL CAPTIONS (v5 Final)
// Punchy active-word scale pop, crisp deep-indigo outline, high readability on ANY background.
// Two-line wrap keeps long phrases from blocking character faces.
// ZERO Instagram/TikTok/YouTube UI chrome (no buttons, hearts, comments, share icons).

export function applyColorGrade(container, opts = {}) {
  const { saturation = 1.24, contrast = 1.09, vignette = 0.24 } = opts;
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
    yRatio = 0.70,
    fontSize = 54,
    textColor = '#FFFFFF',
    activeColor = '#FFCA28',
    strokeColor = '#140F26',
    strokeWidth = 10,
    maxCharsPerLine = 36,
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

  function wordSpan(w, t) {
    const on = t >= w.start && t <= w.end;
    const prog = on ? Math.min(1, Math.max(0, (t - w.start) / 0.09)) : 0;
    const sc = on ? (1.0 + 0.18 * Math.sin(prog * Math.PI)) : 1.0;
    const rise = on ? -4 * Math.sin(prog * Math.PI) : 0;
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
      if (!captions || !captions.length) { el.innerHTML = ''; return; }
      const ch = captions.find((c) => t >= c.start && t <= c.end);
      el.innerHTML = ch ? renderGroup(ch, t) : '';
    },
  };
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
