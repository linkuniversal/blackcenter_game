/**
 * js/materials.js — Librería PBR Procedural (técnicas de Pelican Campus Quest + prueba1led.html)
 * 0 descargas: todo se sintetiza en CanvasTexture / DataTexture con normalMap, roughnessMap y AO.
 */

import * as THREE from 'three';
import { createSeededRNG } from './config.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function buildNormalCanvas(heightBuf, w, h, strength = 2.4) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const wm = w - 1, hm = h - 1;
  const s = strength / 255;
  for (let y = 0; y < h; y++) {
    const yU = ((y - 1) & hm) * w, yC = y * w, yD = ((y + 1) & hm) * w;
    for (let x = 0; x < w; x++) {
      const dx = (heightBuf[yC + ((x - 1) & wm)] - heightBuf[yC + ((x + 1) & wm)]) * s;
      const dy = (heightBuf[yU + x] - heightBuf[yD + x]) * s;
      const inv = 127.5 / Math.sqrt(dx * dx + dy * dy + 1);
      const p = (yC + x) * 4;
      d[p]     = Math.max(0, Math.min(255, Math.round(127.5 + dx * inv)));
      d[p + 1] = Math.max(0, Math.min(255, Math.round(127.5 + dy * inv)));
      d[p + 2] = Math.max(0, Math.min(255, Math.round(127.5 + inv)));
      d[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function makeTex(canvas, { repeatX = 1, repeatY = 1, srgb = true, clamp = false, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  if (!clamp) t.repeat.set(repeatX, repeatY);
  t.anisotropy = aniso;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Asfalto California envejecido con huellas de caucho, micro-grietas, pianos y normal/roughness */
function buildAsphaltSuite(wet = false) {
  const rng = createSeededRNG(wet ? 0xa5f111 : 0xa5f222);
  const W = 512, H = 512;
  const c = makeCanvas(W, H), ctx = c.getContext('2d');
  const rc = makeCanvas(W, H), rctx = rc.getContext('2d');
  const img = ctx.createImageData(W, H), d = img.data;
  const rimg = rctx.createImageData(W, H), rd = rimg.data;
  const hBuf = new Uint8Array(W * H);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const idx = y * W + x, p = idx * 4;
      const n = rng();
      // Huellas de caucho más oscuras y pulidas en dos carriles
      const tire = Math.exp(-Math.pow((u - 0.28) / 0.09, 2)) + Math.exp(-Math.pow((u - 0.72) / 0.09, 2));
      const base = wet ? 40 : 58;
      const grit = (n - 0.5) * 18 + (n > 0.94 ? 18 : 0);
      const val = Math.max(24, Math.min(118, Math.round(base - tire * 10 + grit)));

      d[p] = val; d[p + 1] = val + 2; d[p + 2] = val + (wet ? 8 : 5); d[p + 3] = 255;
      hBuf[idx] = Math.max(20, Math.min(240, Math.round(128 + (n - 0.5) * 90)));

      // Si es asfalto húmedo, charcos especulares más suaves (roughness baja)
      const puddle = wet && Math.sin(u * 14 + y * 0.035) * Math.cos(u * 7 - y * 0.022) > 0.28 ? 1 : 0;
      const rVal = wet
        ? (puddle ? 38 : Math.round(115 - tire * 25 + n * 40))
        : Math.round(220 - tire * 28 + (n - 0.5) * 26);
      rd[p] = rd[p + 1] = rd[p + 2] = Math.max(24, Math.min(250, rVal));
      rd[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  rctx.putImageData(rimg, 0, 0);

  // Micro-grietas oscuras
  ctx.strokeStyle = 'rgba(20,22,26,0.55)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 6; i++) {
    let cx = 60 + rng() * (W - 120), cy = rng() * H;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) { cx += (rng() - 0.5) * 32; cy += 18 + rng() * 24; ctx.lineTo(cx, cy); }
    ctx.stroke();
  }

  // Pianos rojo/blanco en ambos bordes + líneas laterales + eje central punteado
  for (let y = 0; y < H; y += 64) {
    ctx.fillStyle = (y / 64) % 2 === 0 ? '#D92632' : '#EDF2F7';
    ctx.fillRect(0, y, 32, 64);
    ctx.fillRect(W - 32, y, 32, 64);
  }
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(35, 0, 5, H); ctx.fillRect(W - 40, 0, 5, H);
  ctx.fillStyle = 'rgba(255,199,0,0.82)';
  for (let y = 18; y < H; y += 128) ctx.fillRect(W / 2 - 4, y, 8, 62);

  return {
    map: makeTex(c, { repeatX: 1, repeatY: 1, srgb: true, aniso: 8 }),
    normalMap: makeTex(buildNormalCanvas(hBuf, W, H, 2.2), { repeatX: 1, repeatY: 1, srgb: false }),
    roughnessMap: makeTex(rc, { repeatX: 1, repeatY: 1, srgb: false })
  };
}

/** Cordón de granito biselado con juntas cada 1.8m (estilo Pelican) */
function buildGraniteCurbSuite() {
  const rng = createSeededRNG(0x918675);
  const W = 256, H = 256;
  const c = makeCanvas(W, H), ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H), d = img.data;
  const hBuf = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const seam = Math.min(y % 128, 128 - (y % 128)) < 3 ? -55 : 0;
    for (let x = 0; x < W; x++) {
      const idx = y * W + x, p = idx * 4;
      const speck = (rng() - 0.5) * 32 + seam;
      d[p]     = Math.max(40, Math.min(220, Math.round(148 + speck)));
      d[p + 1] = Math.max(38, Math.min(212, Math.round(140 + speck * 0.96)));
      d[p + 2] = Math.max(34, Math.min(200, Math.round(128 + speck * 0.92)));
      d[p + 3] = 255;
      hBuf[idx] = Math.max(12, Math.min(248, Math.round(148 + seam * 2 + (rng() - 0.5) * 44)));
    }
  }
  ctx.putImageData(img, 0, 0);
  return {
    map: makeTex(c, { repeatX: 1, repeatY: 120, srgb: true }),
    normalMap: makeTex(buildNormalCanvas(hBuf, W, H, 2.0), { repeatX: 1, repeatY: 120, srgb: false })
  };
}

/** Cajas ?, TNT y NITRO */
function makeCrateTex(bg, border, label, txtCol) {
  const c = makeCanvas(128, 128), g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = border; g.lineWidth = 14; g.strokeRect(7, 7, 114, 114);
  g.strokeStyle = 'rgba(0,0,0,0.34)'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(14, 14); g.lineTo(114, 114); g.moveTo(114, 14); g.lineTo(14, 114); g.stroke();
  g.fillStyle = txtCol; g.font = '900 46px "Chakra Petch", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, 64, 66);
  return makeTex(c, { clamp: true });
}

function makeRampTex() {
  const c = makeCanvas(256, 256), g = c.getContext('2d');
  g.fillStyle = '#1E293B'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#FFC700';
  for (let y = 0; y < 256; y += 64) {
    g.beginPath();
    g.moveTo(0, y + 48); g.lineTo(128, y + 12); g.lineTo(256, y + 48);
    g.lineTo(256, y + 64); g.lineTo(128, y + 28); g.lineTo(0, y + 64);
    g.closePath(); g.fill();
  }
  g.fillStyle = '#E5383B'; g.fillRect(0, 0, 18, 256); g.fillRect(238, 0, 18, 256);
  return makeTex(c, { clamp: true });
}

function makeWheelTex() {
  const c = makeCanvas(128, 128), g = c.getContext('2d');
  g.fillStyle = '#12151E'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#94A3B8'; g.beginPath(); g.arc(64, 64, 46, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1E2430'; g.beginPath(); g.arc(64, 64, 36, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#E2E8F0'; g.lineWidth = 6;
  for (let a = 0; a < 5; a++) {
    const ang = (a / 5) * Math.PI * 2;
    g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(ang) * 40, 64 + Math.sin(ang) * 40); g.stroke();
  }
  g.fillStyle = '#FFC700'; g.beginPath(); g.arc(64, 64, 10, 0, Math.PI * 2); g.fill();
  return makeTex(c, { clamp: true });
}

/** Texturas de partículas Zero-GC (humo FBM, cinta slipstream, chispa aguja, halo solar) */
function makeSmokePuffTex() {
  const S = 128, c = makeCanvas(S, S), ctx = c.getContext('2d');
  const rng = createSeededRNG(0x5a04e);
  ctx.clearRect(0, 0, S, S);
  for (let i = 0; i < 8; i++) {
    const ox = S / 2 + (rng() - 0.5) * 34;
    const oy = S / 2 + (rng() - 0.5) * 34;
    const r = 26 + rng() * 24;
    const g = ctx.createRadialGradient(ox, oy, 2, ox, oy, r);
    g.addColorStop(0, 'rgba(248,244,234,0.48)');
    g.addColorStop(0.55, 'rgba(182,190,204,0.22)');
    g.addColorStop(1, 'rgba(110,120,136,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.fill();
  }
  return makeTex(c, { clamp: true });
}

function makeRibbonTex() {
  const W = 128, H = 24, c = makeCanvas(W, H), ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) {
    const nv = Math.abs(((y + 0.5) / H) * 2 - 1);
    const cross = Math.pow(Math.max(0, 1 - nv * nv), 2.5);
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      const tail = Math.pow(u, 1.5);
      const head = u < 0.85 ? 1 : Math.max(0, (1 - u) / 0.15);
      const a = cross * tail * head;
      const p = (y * W + x) * 4;
      d[p] = d[p + 1] = d[p + 2] = 255; d[p + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return makeTex(c, { clamp: true });
}

function makeSparkNeedleTex() {
  const W = 128, H = 16, c = makeCanvas(W, H), ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) {
    const nv = Math.abs(((y + 0.5) / H) * 2 - 1);
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      const env = u <= 0.8 ? Math.pow(u / 0.8, 1.35) : Math.max(0, (1 - u) / 0.2);
      const lat = nv / Math.max(0.05, env);
      const p = (y * W + x) * 4;
      if (lat >= 1) { d[p + 3] = 0; continue; }
      const glow = Math.pow(1 - lat, 2.4) * env;
      d[p] = 255; d[p + 1] = 235; d[p + 2] = 175; d[p + 3] = Math.round(glow * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return makeTex(c, { clamp: true });
}

function makeWaterNormalTex() {
  const rng = createSeededRNG(0x2c3e3a);
  const S = 256, hBuf = new Uint8Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      const w1 = Math.sin(u * Math.PI * 8 + v * Math.PI * 4) * 0.5 + 0.5;
      const w2 = Math.cos(u * Math.PI * 6 - v * Math.PI * 10) * 0.5 + 0.5;
      hBuf[y * S + x] = Math.round(50 + (w1 * 0.4 + w2 * 0.35 + rng() * 0.25) * 165);
    }
  }
  return makeTex(buildNormalCanvas(hBuf, S, S, 2.2), { repeatX: 6, repeatY: 6, srgb: false });
}

/** Cartel LED cinético con marca BLACK CENTER® / TEAM M111® / C.A.L.A.M.A. (técnica prueba1led.html) */
export function createLedBoardTexture(headline = 'BLACK CENTER®', sub = 'TEAM M111® · C.A.L.A.M.A. · AV. ELCANO 3325', accentHex = '#FFC700') {
  const c = makeCanvas(512, 128);
  const ctx = c.getContext('2d');
  const tex = makeTex(c, { clamp: true });

  const paint = (tSec = 0) => {
    ctx.fillStyle = '#07090F';
    ctx.fillRect(0, 0, 512, 128);

    // Barras láser animadas
    ctx.fillStyle = '#E5383B';
    ctx.fillRect(0, 8, 512, 5);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 115, 512, 5);

    // Titular principal con desplazamiento cinético sutil
    const pulse = 0.85 + 0.15 * Math.sin(tSec * 4.2);
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 italic 48px "Chakra Petch", sans-serif';
    ctx.fillStyle = `rgba(255,255,255,${pulse.toFixed(2)})`;
    ctx.fillText(headline, 256, 52, 480);

    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillStyle = accentHex;
    ctx.fillText(sub, 256, 92, 476);
    ctx.restore();

    // Efecto sheen cinematográfico cruzando el cartel
    const sx = ((tSec * 140) % 720) - 104;
    const grd = ctx.createLinearGradient(sx - 60, 0, sx + 60, 128);
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.22)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 512, 128);

    // Matriz sutil de diodos LED
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < 128; y += 4) ctx.fillRect(0, y, 512, 1);

    tex.needsUpdate = true;
  };
  paint(0);
  tex.userData.paint = paint;
  return tex;
}

/** SkyDome con degradado y halo solar (técnica Pelican) */
export function createSkyDome(timeOfDay = 'day') {
  const presets = {
    day:    { top: '#3B7DC4', mid: '#8BC2EE', bot: '#DCEBF7', sun: '#FFF7DF', sunDir: [-0.55, 0.42, -0.72] },
    sunset: { top: '#2E3B6E', mid: '#C86D52', bot: '#F4BD84', sun: '#FFD692', sunDir: [-0.62, 0.24, -0.74] },
    night:  { top: '#050A18', mid: '#122040', bot: '#1E3156', sun: '#E2ECFF', sunDir: [-0.45, 0.36, -0.82] },
    neon:   { top: '#07031A', mid: '#240E52', bot: '#461C78', sun: '#38BDF8', sunDir: [-0.40, 0.30, -0.86] }
  };
  const p = presets[timeOfDay] || presets.day;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop:    { value: new THREE.Color(p.top) },
      uMid:    { value: new THREE.Color(p.mid) },
      uBot:    { value: new THREE.Color(p.bot) },
      uSunCol: { value: new THREE.Color(p.sun) },
      uSunDir: { value: new THREE.Vector3(...p.sunDir).normalize() }
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uBot; uniform vec3 uSunCol; uniform vec3 uSunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = h < 0.32 ? mix(uBot, uMid, h / 0.32) : mix(uMid, uTop, pow(max((h - 0.32) / 0.68, 1e-5), 0.72));
        float sd = max(dot(d, normalize(uSunDir)), 0.0);
        float halo = pow(max(sd, 1e-5), 8.0) * 0.42;
        float disc = smoothstep(0.996, 0.9992, sd);
        col = mix(col, uSunCol, clamp(halo + disc * 0.9, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  return new THREE.Mesh(new THREE.SphereGeometry(1350, 24, 14), mat);
}

/** Agua normal-mapped con Fresnel acotado (<= 0.44) — estilo Pelican */
export function createWaterMaterial(normalMap, timeOfDay = 'day') {
  const isDark = timeOfDay === 'night' || timeOfDay === 'neon';
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uNormalMap: { value: normalMap },
      uDeep: { value: new THREE.Color(isDark ? '#08182E' : '#124056') },
      uSky:  { value: new THREE.Color(timeOfDay === 'sunset' ? '#B9785E' : isDark ? '#1A315A' : '#3B6F8F') },
      uGlint:{ value: new THREE.Color(timeOfDay === 'neon' ? '#38BDF8' : '#FFE4A3') },
      uSunDir:{ value: new THREE.Vector3(-0.55, 0.36, -0.74).normalize() }
    },
    vertexShader: /* glsl */ `
      varying vec3 vWp;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform sampler2D uNormalMap;
      uniform vec3 uDeep; uniform vec3 uSky; uniform vec3 uGlint; uniform vec3 uSunDir;
      varying vec3 vWp;
      void main() {
        vec2 uvA = vWp.xz * 0.018 + vec2(uTime * 0.025, -uTime * 0.018);
        vec2 uvB = vWp.xz * 0.031 + vec2(-uTime * 0.022, uTime * 0.026);
        vec3 nA = texture2D(uNormalMap, uvA).xyz * 2.0 - 1.0;
        vec3 nB = texture2D(uNormalMap, uvB).xyz * 2.0 - 1.0;
        vec3 N = normalize(vec3(-(nA.x + nB.x) * 0.14, 1.0, -(nA.y + nB.y) * 0.14));
        vec3 V = normalize(cameraPosition - vWp);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fres = clamp(0.05 + 0.39 * pow(max(1.0 - ndotv, 1e-5), 3.6), 0.05, 0.44);
        vec3 col = mix(uDeep, uSky, fres);
        vec3 H = normalize(normalize(uSunDir) + V);
        float spec = pow(max(dot(N, H), 1e-5), 220.0) * 0.85;
        col += uGlint * spec;
        gl_FragColor = vec4(col, 0.92);
      }
    `,
    transparent: true
  });
  return mat;
}

/** Pasto 3D instanciado con ondas de viento (estilo Pelican) */
export function createGrassMaterial() {
  const uniforms = { uTime: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff', roughness: 0.84, metalness: 0.0, side: THREE.DoubleSide
  });
  mat.customProgramCacheKey = () => 'bc_inst_grass_v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying float vTip;`)
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vTip = clamp(uv.y, 0.0, 1.0);
        #ifdef USE_INSTANCING
          vec4 rootW = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sway = sin(rootW.x * 0.09 + rootW.z * 0.07 + uTime * 2.1) * 0.42;
          transformed.x += sway * vTip * vTip;
          transformed.z += cos(rootW.z * 0.11 + uTime * 1.6) * 0.25 * vTip * vTip;
        #endif
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vTip;`)
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        diffuseColor.rgb *= mix(vec3(0.11, 0.22, 0.08), vec3(0.46, 0.54, 0.18), vTip);
      `);
  };
  return { material: mat, uniforms };
}

/** Crea toda la librería de materiales reutilizable */
export function createMaterialLibrary() {
  return {
    asphaltDry: buildAsphaltSuite(false),
    asphaltWet: buildAsphaltSuite(true),
    curb: buildGraniteCurbSuite(),
    crateQ: makeCrateTex('#D97706', '#FFC700', '?', '#FFFBEB'),
    crateTNT: makeCrateTex('#DC2626', '#7F1D1D', 'TNT', '#FFFFFF'),
    crateNitro: makeCrateTex('#16A34A', '#14532D', 'N2O', '#ECFDF5'),
    ramp: makeRampTex(),
    wheel: makeWheelTex(),
    smokePuff: makeSmokePuffTex(),
    ribbon: makeRibbonTex(),
    sparkNeedle: makeSparkNeedleTex(),
    waterNormal: makeWaterNormalTex(),
    ledMain: createLedBoardTexture('BLACK CENTER®', 'TEAM M111® · C.A.L.A.M.A. · AV. ELCANO 3325', '#FFC700'),
    ledAlt:  createLedBoardTexture('GRAN PREMIO 3D', 'ESTÉTICA & LAVADO VEHICULAR · COLEGIALES', '#0EA5E9')
  };
}