// Layer 02: THE PAINT (v6 Final) — 6-Band Cel Shading + Fresnel Rim Shader + Gouache Textures
// CPU-only SwiftShader friendly: all materials are standard MeshToon/MeshStandard with
// gradient maps — no custom shaders needed here.
import * as THREE from 'three';

export const INK_COLOR = '#1B1530';

let cachedGrad = null;

// -----------------------------------------------------------------------------
// 6-band stylized painterly cel ramp (deep violet shadow -> warm highlight)
// More bands than v4's 4-band for smoother but still graphic shading.
// -----------------------------------------------------------------------------
export function getToonGradientMap() {
  if (cachedGrad) return cachedGrad;
  const data = new Uint8Array([
    78,  67,  109, 255, // Deep violet shadow
    112, 98,  144, 255, // Cool dark-mid shadow
    158, 142, 166, 255, // Cool mid
    206, 198, 194, 255, // Soft warm midtone
    238, 228, 218, 255, // Warm light
    255, 251, 240, 255, // Crisp warm highlight
  ]);
  const tex = new THREE.DataTexture(data, 6, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedGrad = tex;
  return tex;
}

// -----------------------------------------------------------------------------
// Lightweight camera-aware Fresnel rim lighting shader (zero post-processing cost
// on CPU SwiftShader!)
// -----------------------------------------------------------------------------
export function createRimMaterial(baseColor = '#5C3116', rimColor = '#FFD479', rimPower = 3.0, rimIntensity = 0.9) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBaseColor: { value: new THREE.Color(baseColor) },
      uRimColor: { value: new THREE.Color(rimColor) },
      uRimPower: { value: rimPower },
      uRimIntensity: { value: rimIntensity },
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalW = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseColor;
      uniform vec3 uRimColor;
      uniform float uRimPower;
      uniform float uRimIntensity;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float ndv = clamp(dot(normalize(vNormalW), normalize(vViewDir)), 0.0, 1.0);
        float rim = pow(1.0 - ndv, uRimPower) * uRimIntensity;
        float shade = 0.5 + 0.5 * ndv;
        vec3 col = uBaseColor * shade + uRimColor * rim;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

// -----------------------------------------------------------------------------
// Gouache procedural canvas textures (visible painterly brush dashes)
// -----------------------------------------------------------------------------
export function createGouacheTexture(kind = 'grass', base = '#4E9A62', accent = '#347348', pop = '#85C96E') {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  let s = 2026;
  const rand = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

  // Painterly brush dashes
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 12 + rand() * 28;
    const h = 5 + rand() * 11;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rand() - 0.5) * 0.5);
    ctx.fillStyle = rand() > 0.45 ? accent : pop;
    ctx.globalAlpha = 0.2 + rand() * 0.4;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, h * 0.4);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  if (kind === 'wood') {
    ctx.strokeStyle = INK_COLOR;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 3;
    for (let y = 0; y < size; y += 34) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.35, y + (rand() - 0.5) * 6, size * 0.7, y + (rand() - 0.5) * 6, size, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (kind === 'brick' || kind === 'stone') {
    ctx.strokeStyle = kind === 'brick' ? 'rgba(235, 222, 204, 0.4)' : INK_COLOR;
    ctx.globalAlpha = kind === 'brick' ? 0.6 : 0.35;
    ctx.lineWidth = kind === 'brick' ? 3 : 3.5;
    const rows = kind === 'brick' ? 9 : 7;
    const bw = kind === 'brick' ? 50 : 62;
    for (let r = 0; r < rows; r++) {
      const y = (r * size) / rows;
      const off = (r % 2) * (bw * 0.5);
      for (let x = -bw; x < size + bw; x += bw) {
        if (kind === 'brick' && rand() > 0.65) {
          ctx.fillStyle = rand() > 0.5 ? accent : pop;
          ctx.globalAlpha = 0.3;
          ctx.fillRect(x + off + 2, y + 2, bw - 4, size / rows - 4);
          ctx.globalAlpha = kind === 'brick' ? 0.6 : 0.35;
        }
        ctx.beginPath();
        ctx.roundRect(x + off + 2, y + 2, bw - 4, size / rows - 4, kind === 'brick' ? 3 : 8);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  } else if (kind === 'stripe') {
    ctx.fillStyle = accent;
    for (let i = -size; i < size * 2; i += 44) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 22, 0);
      ctx.lineTo(i - size + 22, size);
      ctx.lineTo(i - size, size);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'metal') {
    ctx.fillStyle = INK_COLOR;
    ctx.globalAlpha = 0.35;
    for (let x = 18; x < size; x += 60) {
      for (let y = 18; y < size; y += 60) {
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// -----------------------------------------------------------------------------
// Painted material using 6-band cel ramp + optional gouache texture
// -----------------------------------------------------------------------------
export function createPaintedMaterial(color, opts = {}) {
  const { clayMode = false, texture = null, repeat = [1, 1], side = THREE.FrontSide } = opts;
  if (clayMode) {
    return new THREE.MeshStandardMaterial({ color: '#c4c2cf', roughness: 0.9, metalness: 0, side });
  }
  const params = {
    color: new THREE.Color(color),
    gradientMap: getToonGradientMap(),
    side,
  };
  if (texture) {
    texture.repeat.set(repeat[0], repeat[1]);
    params.map = texture;
  }
  return new THREE.MeshToonMaterial(params);
}

// -----------------------------------------------------------------------------
// Bold indigo outline — backface mesh scaled slightly larger than the original.
// -----------------------------------------------------------------------------
export function addIndigoOutline(mesh, thickness = 0.032, clayMode = false, color = INK_COLOR) {
  if (clayMode || thickness <= 0 || !mesh.geometry) return null;
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  const outline = new THREE.Mesh(mesh.geometry, mat);
  outline.scale.setScalar(1 + thickness);
  outline.castShadow = false;
  outline.receiveShadow = false;
  mesh.add(outline);
  return outline;
}
