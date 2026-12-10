import * as THREE from 'three';
import {
  GuestbookPostcard,
  OwnerProfile,
  POSTCARD_LIMITS,
  PosterItem,
  RoomConfig,
  VinylRecord,
} from '@/types/orihour';
import {
  hasMultipleTracks,
  isSingleSongRelease,
  parseGenres,
} from '@/lib/genreUtils';

const sleeveDataUrlCache = new Map<string, string>();
const corsImageCache = new Map<string, Promise<HTMLImageElement | null>>();

let cachedWalnutPbr: PbrMaterialMaps | null = null;
let cachedWoodFloorPbr: PbrMaterialMaps | null = null;
let cachedBrushedMetalPbr: {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} | null = null;
let cachedCeramicGlazePbr: PbrMaterialMaps | null = null;
let cachedVinylGrooveBumpTex: THREE.CanvasTexture | null = null;
let cachedPageEdgeTex: THREE.CanvasTexture | null = null;
let cachedLeatherPbr: PbrMaterialMaps | null = null;
let cachedPlasterPbr: PbrMaterialMaps | null = null;
let cachedMaroonRugPbr: PbrMaterialMaps | null = null;
let cachedRugFringeTex: THREE.CanvasTexture | null = null;
let cachedCorkboardPbr: PbrMaterialMaps | null = null;
let cachedMeadowPbr: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let cachedBarkPbr: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } | null = null;
let cachedGrassClumpTex: THREE.CanvasTexture | null = null;
let cachedLeafSprigTex: THREE.CanvasTexture | null = null;
let cachedDriftingLeafTex: THREE.CanvasTexture | null = null;
let cachedSunTex: THREE.CanvasTexture | null = null;
let cachedMoonTex: THREE.CanvasTexture | null = null;
let cachedSoftShadowTex: THREE.CanvasTexture | null = null;
let cachedCoffeeTex: THREE.CanvasTexture | null = null;
let cachedSteamWispTex: THREE.CanvasTexture | null = null;
const cachedCloudTexMap = new Map<number, THREE.CanvasTexture>();

function detHash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export interface PbrMaterialMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export function loadCorsImage(url?: string | null): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  const clean = url?.trim();
  if (!clean) return Promise.resolve(null);

  const cached = corsImageCache.get(clean);
  if (cached) return cached;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      corsImageCache.delete(clean);
      resolve(null);
    };
    img.src = clean;
  });

  corsImageCache.set(clean, promise);
  return promise;
}

export function createWalnutWoodPbr(): PbrMaterialMaps {
  if (cachedWalnutPbr) return cachedWalnutPbr;

  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  const baseGrad = cCtx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0.0, '#5A3822');
  baseGrad.addColorStop(0.22, '#6A432A');
  baseGrad.addColorStop(0.48, '#53331F');
  baseGrad.addColorStop(0.76, '#653F27');
  baseGrad.addColorStop(1.0, '#5A3822');
  cCtx.fillStyle = baseGrad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#9A9A9A';
  rCtx.fillRect(0, 0, size, size);

  for (let band = 0; band < 10; band++) {
    const cx = detHash(band * 3.7 + 0.4) * size;
    const cy = detHash(band * 7.1 + 1.9) * size;
    const rx = 210 + detHash(band * 5.3) * 220;
    const isWarm = band % 2 === 0;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const px = cx + ox * size;
        const py = cy + oy * size;
        if (px + rx < 0 || px - rx > size || py + rx < 0 || py - rx > size) continue;
        const g = cCtx.createRadialGradient(px, py, 8, px, py, rx);
        g.addColorStop(0, isWarm ? 'rgba(138, 88, 52, 0.14)' : 'rgba(30, 16, 9, 0.16)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        cCtx.fillStyle = g;
        cCtx.fillRect(px - rx, py - rx, rx * 2, rx * 2);
      }
    }
  }

  const ringCount = 68;
  for (let i = 0; i < ringCount; i++) {
    const y = (i / ringCount) * size;
    const wave1 = Math.sin(i * 0.68) * 26 + Math.cos(i * 1.31) * 12;
    const wave2 = Math.cos(i * 0.83 + 0.7) * 22 - Math.sin(i * 1.52) * 10;
    const thickness = 3.2 + (i % 6) * 2.4;
    const isDark = i % 3 === 0 || i % 7 === 0;

    cCtx.strokeStyle = isDark ? 'rgba(30, 16, 8, 0.27)' : 'rgba(164, 112, 72, 0.13)';
    cCtx.lineWidth = thickness;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.bezierCurveTo(size * 0.33, y + wave1, size * 0.67, y + wave2, size, y);
    cCtx.stroke();

    bCtx.strokeStyle = isDark ? 'rgba(104, 104, 104, 0.45)' : 'rgba(148, 148, 148, 0.38)';
    bCtx.lineWidth = thickness * 0.72;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.bezierCurveTo(size * 0.33, y + wave1, size * 0.67, y + wave2, size, y);
    bCtx.stroke();

    rCtx.strokeStyle = isDark ? 'rgba(182, 182, 182, 0.38)' : 'rgba(128, 128, 128, 0.36)';
    rCtx.lineWidth = thickness * 0.8;
    rCtx.beginPath();
    rCtx.moveTo(0, y);
    rCtx.bezierCurveTo(size * 0.33, y + wave1, size * 0.67, y + wave2, size, y);
    rCtx.stroke();
  }

  for (let y = 0; y < size; y += 3) {
    const wave = Math.sin(y * 0.018) * 16 + Math.cos(y * 0.047) * 6;
    const isDarkFiber = y % 9 === 0;
    cCtx.strokeStyle = isDarkFiber ? 'rgba(28, 14, 7, 0.22)' : 'rgba(174, 122, 82, 0.075)';
    cCtx.lineWidth = isDarkFiber ? 1.5 : 0.95;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.bezierCurveTo(size * 0.34, y + wave, size * 0.66, y - wave, size, y);
    cCtx.stroke();
  }

  for (let i = 0; i < 2400; i++) {
    const x = detHash(i * 2.17 + 0.3) * size;
    const y = detHash(i * 5.43 + 1.7) * size;
    const len = 6 + detHash(i * 8.19) * 18;
    const slope = Math.cos(x * 0.006 + y * 0.012) * 1.4;

    const drawDash = (ox: number) => {
      cCtx.strokeStyle = 'rgba(24, 12, 6, 0.32)';
      cCtx.lineWidth = 1.15;
      cCtx.beginPath();
      cCtx.moveTo(x + ox, y);
      cCtx.lineTo(x + ox + len, y + slope);
      cCtx.stroke();

      bCtx.strokeStyle = '#484848';
      bCtx.lineWidth = 1.25;
      bCtx.beginPath();
      bCtx.moveTo(x + ox, y);
      bCtx.lineTo(x + ox + len, y + slope);
      bCtx.stroke();

      rCtx.strokeStyle = '#D4D4D4';
      rCtx.lineWidth = 1.25;
      rCtx.beginPath();
      rCtx.moveTo(x + ox, y);
      rCtx.lineTo(x + ox + len, y + slope);
      rCtx.stroke();
    };
    drawDash(0);
    if (x + len > size) drawDash(-size);
  }

  const setupTex = (canvas: HTMLCanvasElement, srgb = false) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1.2);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 8;
    return tex;
  };

  cachedWalnutPbr = {
    map: setupTex(colorCanvas, true),
    bumpMap: setupTex(bumpCanvas),
    roughnessMap: setupTex(roughCanvas),
  };
  return cachedWalnutPbr;
}

// Rich Dark Brown Espresso Walnut Wood-Grain Floor
export function createWoodFloorPbr(): PbrMaterialMaps {
  if (cachedWoodFloorPbr) return cachedWoodFloorPbr;

  const size = 1024;
  const cCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = bCanvas.width = rCanvas.width = size;
  cCanvas.height = bCanvas.height = rCanvas.height = size;

  const cCtx = cCanvas.getContext('2d')!;
  const bCtx = bCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  const baseGrad = cCtx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0.0, '#2E1C12');
  baseGrad.addColorStop(0.25, '#382216');
  baseGrad.addColorStop(0.52, '#27170E');
  baseGrad.addColorStop(0.78, '#342014');
  baseGrad.addColorStop(1.0, '#2E1C12');
  cCtx.fillStyle = baseGrad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#A0A0A0';
  rCtx.fillRect(0, 0, size, size);

  // Flowing dark hardwood growth rings
  const ringCount = 72;
  for (let i = 0; i < ringCount; i++) {
    const y = (i / ringCount) * size;
    const wave1 = Math.sin(i * 0.62) * 28 + Math.cos(i * 1.27) * 12;
    const wave2 = Math.cos(i * 0.78 + 0.5) * 24 - Math.sin(i * 1.44) * 10;
    const thickness = 3.0 + (i % 5) * 2.2;
    const isDark = i % 3 === 0 || i % 7 === 0;

    cCtx.strokeStyle = isDark ? 'rgba(14, 7, 4, 0.34)' : 'rgba(98, 64, 42, 0.16)';
    cCtx.lineWidth = thickness;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.bezierCurveTo(size * 0.33, y + wave1, size * 0.67, y + wave2, size, y);
    cCtx.stroke();

    bCtx.strokeStyle = isDark ? 'rgba(108, 108, 108, 0.38)' : 'rgba(148, 148, 148, 0.32)';
    bCtx.lineWidth = thickness * 0.7;
    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.bezierCurveTo(size * 0.33, y + wave1, size * 0.67, y + wave2, size, y);
    bCtx.stroke();

    rCtx.strokeStyle = isDark ? 'rgba(178, 178, 178, 0.32)' : 'rgba(136, 136, 136, 0.3)';
    rCtx.lineWidth = thickness * 0.75;
    rCtx.beginPath();
    rCtx.moveTo(0, y);
    rCtx.bezierCurveTo(size * 0.33, y + wave1, size * 0.67, y + wave2, size, y);
    rCtx.stroke();
  }

  // Fine longitudinal dark-walnut fibers
  for (let y = 0; y < size; y += 3) {
    const wave = Math.sin(y * 0.017) * 18 + Math.cos(y * 0.043) * 6;
    const isDarkFiber = y % 9 === 0;
    cCtx.strokeStyle = isDarkFiber ? 'rgba(12, 6, 3, 0.28)' : 'rgba(104, 68, 44, 0.1)';
    cCtx.lineWidth = isDarkFiber ? 1.4 : 0.9;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.bezierCurveTo(size * 0.34, y + wave, size * 0.66, y - wave, size, y);
    cCtx.stroke();
  }

  // Subtle dark wood pores
  for (let i = 0; i < 1800; i++) {
    const x = detHash(i * 2.31 + 0.5) * size;
    const y = detHash(i * 5.71 + 1.9) * size;
    const len = 7 + detHash(i * 8.43) * 18;
    const slope = Math.cos(x * 0.006 + y * 0.011) * 1.3;

    const drawDash = (ox: number) => {
      cCtx.strokeStyle = 'rgba(10, 5, 2, 0.32)';
      cCtx.lineWidth = 1.05;
      cCtx.beginPath();
      cCtx.moveTo(x + ox, y);
      cCtx.lineTo(x + ox + len, y + slope);
      cCtx.stroke();

      bCtx.strokeStyle = '#585858';
      bCtx.lineWidth = 1.1;
      bCtx.beginPath();
      bCtx.moveTo(x + ox, y);
      bCtx.lineTo(x + ox + len, y + slope);
      bCtx.stroke();
    };
    drawDash(0);
    if (x + len > size) drawDash(-size);
  }

  const setup = (canvas: HTMLCanvasElement, srgb = false) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3.2, 2.8);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 8;
    return tex;
  };

  cachedWoodFloorPbr = {
    map: setup(cCanvas, true),
    bumpMap: setup(bCanvas),
    roughnessMap: setup(rCanvas),
  };
  return cachedWoodFloorPbr;
}

export function createBrushedMetalPbr(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  if (cachedBrushedMetalPbr) return cachedBrushedMetalPbr;

  const size = 512;
  const bCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  bCanvas.width = rCanvas.width = size;
  bCanvas.height = rCanvas.height = size;

  const bCtx = bCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#7C7C7C';
  rCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const h = detHash(y * 3.17 + 0.9);
    const bv = Math.round(112 + h * 32);
    const rv = Math.round(108 + (1 - h) * 38);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, size, 1);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, size, 1);
  }

  for (let i = 0; i < 650; i++) {
    const x = detHash(i * 4.31) * size;
    const y = detHash(i * 7.89) * size;
    const len = 40 + detHash(i * 2.13) * 140;
    const bright = i % 2 === 0;
    bCtx.fillStyle = bright ? 'rgba(176,176,176,0.28)' : 'rgba(84,84,84,0.28)';
    bCtx.fillRect(x, y, len, 1);
    if (x + len > size) bCtx.fillRect(x - size, y, len, 1);
  }

  const setup = (canvas: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.anisotropy = 8;
    return tex;
  };

  cachedBrushedMetalPbr = {
    bumpMap: setup(bCanvas),
    roughnessMap: setup(rCanvas),
  };
  return cachedBrushedMetalPbr;
}

// Smooth, clean satin cream ceramic glaze (zero brown circular spots/speckles)
export function createCeramicGlazePbr(): PbrMaterialMaps {
  if (cachedCeramicGlazePbr) return cachedCeramicGlazePbr;

  const size = 512;
  const cCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = bCanvas.width = rCanvas.width = size;
  cCanvas.height = bCanvas.height = rCanvas.height = size;

  const cCtx = cCanvas.getContext('2d')!;
  const bCtx = bCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  const grad = cCtx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0, '#E8DFD0');
  grad.addColorStop(0.16, '#F4EFE6');
  grad.addColorStop(0.78, '#F6F2EA');
  grad.addColorStop(0.94, '#EDE5D7');
  grad.addColorStop(1.0, '#DFD2BE');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#4A4A4A';
  rCtx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 8) {
    const amp = Math.sin(y * 0.11) * 0.5 + 0.5;
    const bv = Math.round(125 + amp * 6);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, size, 4);
    cCtx.fillStyle = amp > 0.5 ? 'rgba(255,253,249,0.035)' : 'rgba(170,152,130,0.02)';
    cCtx.fillRect(0, y, size, 4);
  }

  const setup = (canvas: HTMLCanvasElement, srgb = false) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 8;
    return tex;
  };

  cachedCeramicGlazePbr = {
    map: setup(cCanvas, true),
    bumpMap: setup(bCanvas),
    roughnessMap: setup(rCanvas),
  };
  return cachedCeramicGlazePbr;
}

export function createVinylGrooveBumpMap(): THREE.CanvasTexture {
  if (cachedVinylGrooveBumpTex) return cachedVinylGrooveBumpTex;

  const size = 1024;
  const cx = size * 0.5;
  const cy = size * 0.5;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#B4B4B4';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, 502, 0, Math.PI * 2);
  ctx.stroke();

  const quietBands = [268, 326, 388, 444];
  for (let r = 212; r <= 494; r += 1.6) {
    const isQuietGap = quietBands.some((qb) => Math.abs(r - qb) < 3.2);
    if (isQuietGap) {
      ctx.strokeStyle = '#848484';
      ctx.lineWidth = 1.4;
    } else {
      const mod = Math.sin(r * 1.9) * 0.5 + 0.5;
      const v = Math.round(92 + mod * 72);
      ctx.strokeStyle = `rgb(${v},${v},${v})`;
      ctx.lineWidth = 0.95;
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = '#A0A0A0';
  ctx.lineWidth = 1.1;
  for (let a = 0; a < Math.PI * 6; a += 0.08) {
    const r1 = 180 + (a / (Math.PI * 6)) * 30;
    const r2 = 180 + ((a + 0.08) / (Math.PI * 6)) * 30;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a + 0.08) * r2, cy + Math.sin(a + 0.08) * r2);
    ctx.stroke();
  }

  ctx.fillStyle = '#8E8E8E';
  ctx.beginPath();
  ctx.arc(cx, cy, 176, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#626262';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 138, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#A8A8A8';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 135, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 8;
  cachedVinylGrooveBumpTex = tex;
  return tex;
}

export function createPageEdgeTexture(): THREE.CanvasTexture {
  if (cachedPageEdgeTex) return cachedPageEdgeTex;

  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#E6DBC8';
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 2) {
    const shade = y % 4 === 0 ? 'rgba(116, 92, 68, 0.34)' : 'rgba(255, 251, 242, 0.45)';
    ctx.fillStyle = shade;
    ctx.fillRect(0, y, w, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = 4;
  cachedPageEdgeTex = tex;
  return tex;
}

// Realistic fine-fiber full-grain calfskin leather (no circular blister-like blobs)
export function createLeatherPbr(): PbrMaterialMaps {
  if (cachedLeatherPbr) return cachedLeatherPbr;

  const size = 512;
  const cCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = bCanvas.width = rCanvas.width = size;
  cCanvas.height = bCanvas.height = rCanvas.height = size;

  const cCtx = cCanvas.getContext('2d')!;
  const bCtx = bCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  cCtx.fillStyle = '#412618';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#9E9E9E';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 24; i++) {
    const x = detHash(i * 19.7 + 1.3) * size;
    const y = detHash(i * 37.1 + 4.7) * size;
    const rad = 70 + (i % 55);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const px = x + ox * size;
        const py = y + oy * size;
        if (px + rad < 0 || px - rad > size || py + rad < 0 || py - rad > size) continue;
        const g = cCtx.createRadialGradient(px, py, 6, px, py, rad);
        g.addColorStop(
          0,
          i % 2 === 0 ? 'rgba(98, 60, 38, 0.14)' : 'rgba(22, 11, 6, 0.14)'
        );
        g.addColorStop(1, 'rgba(0,0,0,0)');
        cCtx.fillStyle = g;
        cCtx.beginPath();
        cCtx.arc(px, py, rad, 0, Math.PI * 2);
        cCtx.fill();
      }
    }
  }

  const drawWrappedFiber = (
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    cx: number,
    cy: number,
    x2: number,
    y2: number
  ) => {
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const dx = ox * size;
        const dy = oy * size;
        if (
          Math.max(x1 + dx, x2 + dx) < -4 ||
          Math.min(x1 + dx, x2 + dx) > size + 4 ||
          Math.max(y1 + dy, y2 + dy) < -4 ||
          Math.min(y1 + dy, y2 + dy) > size + 4
        ) {
          continue;
        }
        ctx.beginPath();
        ctx.moveTo(x1 + dx, y1 + dy);
        ctx.quadraticCurveTo(cx + dx, cy + dy, x2 + dx, y2 + dy);
        ctx.stroke();
      }
    }
  };

  cCtx.lineCap = 'round';
  bCtx.lineCap = 'round';
  rCtx.lineCap = 'round';

  for (let i = 0; i < 3600; i++) {
    const x = detHash(i * 11.31 + 0.4) * size;
    const y = detHash(i * 23.77 + 1.9) * size;
    const baseAngle =
      i % 3 === 0
        ? (detHash(i * 5.13) - 0.5) * 0.7
        : i % 3 === 1
        ? Math.PI * 0.5 + (detHash(i * 6.41) - 0.5) * 0.75
        : detHash(i * 7.89) * Math.PI;
    const len = 5 + detHash(i * 3.71) * 14;
    const bend = (detHash(i * 9.23) - 0.5) * 3.5;

    const x2 = x + Math.cos(baseAngle) * len;
    const y2 = y + Math.sin(baseAngle) * len;
    const midX = (x + x2) * 0.5 - Math.sin(baseAngle) * bend;
    const midY = (y + y2) * 0.5 + Math.cos(baseAngle) * bend;

    const isHighlight = i % 2 === 0;
    cCtx.strokeStyle = isHighlight
      ? 'rgba(116, 74, 48, 0.13)'
      : 'rgba(20, 10, 5, 0.16)';
    cCtx.lineWidth = 0.7 + detHash(i * 13.1) * 0.65;
    drawWrappedFiber(cCtx, x, y, midX, midY, x2, y2);

    bCtx.strokeStyle = isHighlight
      ? 'rgba(154, 154, 154, 0.34)'
      : 'rgba(98, 98, 98, 0.34)';
    bCtx.lineWidth = 0.85;
    drawWrappedFiber(bCtx, x, y, midX, midY, x2, y2);

    rCtx.strokeStyle = isHighlight
      ? 'rgba(138, 138, 138, 0.25)'
      : 'rgba(182, 182, 182, 0.25)';
    rCtx.lineWidth = 0.85;
    drawWrappedFiber(rCtx, x, y, midX, midY, x2, y2);
  }

  for (let i = 0; i < 160; i++) {
    const x = detHash(i * 17.9 + 2.1) * size;
    const y = detHash(i * 31.3 + 4.3) * size;
    const ang = detHash(i * 8.17) * Math.PI;
    const len = 18 + detHash(i * 4.53) * 36;
    const bend = (detHash(i * 12.7) - 0.5) * 8;
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    const cx = (x + x2) * 0.5 - Math.sin(ang) * bend;
    const cy = (y + y2) * 0.5 + Math.cos(ang) * bend;

    cCtx.strokeStyle = 'rgba(18, 9, 4, 0.14)';
    cCtx.lineWidth = 0.9;
    drawWrappedFiber(cCtx, x, y, cx, cy, x2, y2);

    bCtx.strokeStyle = 'rgba(84, 84, 84, 0.36)';
    bCtx.lineWidth = 1.0;
    drawWrappedFiber(bCtx, x, y, cx, cy, x2, y2);
  }

  const setup = (canvas: HTMLCanvasElement, srgb = false) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2.4, 2.0);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 8;
    return tex;
  };

  cachedLeatherPbr = {
    map: setup(cCanvas, true),
    bumpMap: setup(bCanvas),
    roughnessMap: setup(rCanvas),
  };
  return cachedLeatherPbr;
}

export function createCoffeeSurfaceTexture(): THREE.CanvasTexture {
  if (cachedCoffeeTex) return cachedCoffeeTex;

  const size = 512;
  const cx = size * 0.5;
  const cy = size * 0.5;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const baseGrad = ctx.createRadialGradient(cx - 14, cy - 12, 16, cx, cy, 256);
  baseGrad.addColorStop(0.0, '#180B05');
  baseGrad.addColorStop(0.38, '#2C1409');
  baseGrad.addColorStop(0.68, '#582F17');
  baseGrad.addColorStop(0.86, '#965D32');
  baseGrad.addColorStop(0.95, '#C8925A');
  baseGrad.addColorStop(1.0, '#784624');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 14; i++) {
    ctx.rotate(0.68);
    const r = 48 + i * 13;
    const swirlGrad = ctx.createLinearGradient(-140, -50, 140, 50);
    swirlGrad.addColorStop(0, 'rgba(196, 138, 84, 0)');
    swirlGrad.addColorStop(
      0.45,
      i % 2 === 0 ? 'rgba(204, 146, 88, 0.26)' : 'rgba(56, 26, 12, 0.28)'
    );
    swirlGrad.addColorStop(1, 'rgba(196, 138, 84, 0)');
    ctx.strokeStyle = swirlGrad;
    ctx.lineWidth = 9 + (i % 4) * 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0.12, 2.35);
    ctx.stroke();
  }
  ctx.restore();

  for (let i = 0; i < 420; i++) {
    const angle = (i * 2.39996) % (Math.PI * 2);
    const radius = 158 + Math.pow(detHash(i * 3.17), 0.7) * 86;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    const r = 1.0 + detHash(i * 7.91) * 2.8;

    ctx.fillStyle =
      i % 3 === 0
        ? 'rgba(236, 198, 152, 0.42)'
        : i % 3 === 1
        ? 'rgba(176, 118, 70, 0.38)'
        : 'rgba(92, 48, 24, 0.34)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    if (r > 2.1) {
      ctx.fillStyle = 'rgba(255, 244, 224, 0.38)';
      ctx.beginPath();
      ctx.arc(x - r * 0.28, y - r * 0.28, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cachedCoffeeTex = tex;
  return tex;
}

export function createSteamWispTexture(): THREE.CanvasTexture {
  if (cachedSteamWispTex) return cachedSteamWispTex;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const puffs = [
    { x: 64, y: 66, r: 42, a: 0.24 },
    { x: 52, y: 54, r: 32, a: 0.2 },
    { x: 76, y: 50, r: 30, a: 0.18 },
    { x: 60, y: 38, r: 26, a: 0.16 },
    { x: 70, y: 80, r: 28, a: 0.17 },
    { x: 56, y: 74, r: 24, a: 0.14 },
  ];

  for (const p of puffs) {
    const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.r);
    g.addColorStop(0.0, `rgba(255, 248, 238, ${p.a})`);
    g.addColorStop(0.45, `rgba(255, 246, 235, ${p.a * 0.45})`);
    g.addColorStop(1.0, 'rgba(255, 246, 235, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(64, 64, 16, 64, 64, 60);
  mask.addColorStop(0, 'rgba(255,255,255,1)');
  mask.addColorStop(0.7, 'rgba(255,255,255,0.55)');
  mask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSteamWispTex = tex;
  return tex;
}

function drawFineLeatherFibers(ctx: CanvasRenderingContext2D, w: number, h: number, count: number) {
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = detHash(i * 17.31 + 1.1) * w;
    const y = detHash(i * 43.17 + 2.9) * h;
    const ang = detHash(i * 7.13 + 0.3) * Math.PI;
    const len = 4 + detHash(i * 11.9) * 10;
    const x2 = x + Math.cos(ang) * len;
    const y2 = y + Math.sin(ang) * len;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(128, 84, 54, 0.1)' : 'rgba(18, 9, 5, 0.14)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
}

function drawSaddleStitchRect(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  stitchPitch = 14,
  threadLen = 8.2,
  threadWidth = 2.6
) {
  ctx.strokeStyle = 'rgba(12, 5, 2, 0.58)';
  ctx.lineWidth = threadWidth + 2.4;
  ctx.beginPath();
  ctx.roundRect(rx, ry, rw, rh, 14);
  ctx.stroke();

  const drawSegment = (x1: number, y1: number, x2: number, y2: number) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(2, Math.floor(dist / stitchPitch));
    const ux = dx / dist;
    const uy = dy / dist;
    const px = -uy * 0.9;
    const py = ux * 0.9;

    for (let i = 0; i < steps; i++) {
      const cx = x1 + ux * (i + 0.5) * (dist / steps);
      const cy = y1 + uy * (i + 0.5) * (dist / steps);
      const sx = cx - ux * threadLen * 0.5 - px;
      const sy = cy - uy * threadLen * 0.5 - py;
      const ex = cx + ux * threadLen * 0.5 + px;
      const ey = cy + uy * threadLen * 0.5 + py;

      ctx.fillStyle = 'rgba(8, 3, 1, 0.85)';
      ctx.beginPath();
      ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
      ctx.arc(ex, ey, 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(16, 7, 3, 0.65)';
      ctx.lineWidth = threadWidth + 0.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy + 0.8);
      ctx.lineTo(ex, ey + 0.8);
      ctx.stroke();

      ctx.strokeStyle = '#D5B07C';
      ctx.lineWidth = threadWidth;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 240, 214, 0.45)';
      ctx.lineWidth = threadWidth * 0.38;
      ctx.beginPath();
      ctx.moveTo(sx + ux * 1.1, sy + uy * 1.1 - 0.3);
      ctx.lineTo(ex - ux * 1.1, ey - uy * 1.1 - 0.3);
      ctx.stroke();
    }
  };

  const pad = 14;
  drawSegment(rx + pad, ry, rx + rw - pad, ry);
  drawSegment(rx + rw, ry + pad, rx + rw, ry + rh - pad);
  drawSegment(rx + rw - pad, ry + rh, rx + pad, ry + rh);
  drawSegment(rx, ry + rh - pad, rx, ry + pad);
}

export function createWalletCoverTexture(brandText = 'ORIHOUR'): THREE.CanvasTexture {
  const w = 512;
  const h = 400;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(w * 0.46, h * 0.42, 24, w * 0.5, h * 0.5, 330);
  grad.addColorStop(0, '#5B3723');
  grad.addColorStop(0.58, '#422617');
  grad.addColorStop(0.88, '#2C180E');
  grad.addColorStop(1, '#1D0F08');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  drawFineLeatherFibers(ctx, w, h, 2200);

  ctx.strokeStyle = 'rgba(14, 6, 3, 0.78)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.roundRect(14, 14, w - 28, h - 28, 22);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(168, 114, 74, 0.18)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(17, 17, w - 34, h - 34, 20);
  ctx.stroke();

  drawSaddleStitchRect(ctx, 28, 28, w - 56, h - 56, 15, 8.6, 2.7);

  if (brandText) {
    const label = brandText.toUpperCase();
    ctx.textAlign = 'right';
    ctx.font = '600 22px Georgia, serif';
    ctx.fillStyle = 'rgba(10, 4, 2, 0.88)';
    ctx.fillText(label, w - 52, h - 55);
    ctx.fillStyle = 'rgba(222, 182, 122, 0.44)';
    ctx.fillText(label, w - 51, h - 53.5);
    ctx.font = 'bold 9.5px monospace';
    ctx.fillStyle = 'rgba(18, 8, 4, 0.72)';
    ctx.fillText('HANDCRAFTED LEATHER', w - 52, h - 39);
    ctx.fillStyle = 'rgba(196, 152, 102, 0.28)';
    ctx.fillText('HANDCRAFTED LEATHER', w - 51.5, h - 38.2);
    ctx.textAlign = 'left';
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createWalletInteriorTexture(side: 'left' | 'right'): THREE.CanvasTexture {
  const w = 512;
  const h = 400;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const baseGrad = ctx.createLinearGradient(0, 0, w, h);
  baseGrad.addColorStop(0, '#442818');
  baseGrad.addColorStop(0.55, '#3A2114');
  baseGrad.addColorStop(1, '#2E1A0F');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  drawFineLeatherFibers(ctx, w, h, 1600);

  const spineGrad =
    side === 'left'
      ? ctx.createLinearGradient(w - 72, 0, w, 0)
      : ctx.createLinearGradient(0, 0, 72, 0);
  spineGrad.addColorStop(0, side === 'left' ? 'rgba(12, 5, 2, 0)' : 'rgba(12, 5, 2, 0.66)');
  spineGrad.addColorStop(1, side === 'left' ? 'rgba(12, 5, 2, 0.66)' : 'rgba(12, 5, 2, 0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(0, 0, w, h);

  drawSaddleStitchRect(ctx, 18, 18, w - 36, h - 36, 14, 7.8, 2.3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createIdentityCardTexture(
  owner: OwnerProfile,
  avatarImg?: HTMLImageElement | null
): THREE.CanvasTexture {
  const w = 768;
  const h = 486;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#F6F0E3');
  bg.addColorStop(0.55, '#EFE6D5');
  bg.addColorStop(1, '#E4D6BE');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(154, 120, 84, 0.16)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 16; i++) {
    const baseY = 95 + i * 24;
    ctx.beginPath();
    ctx.moveTo(0, baseY);
    ctx.bezierCurveTo(220, baseY - 22, 520, baseY + 22, w, baseY - 6);
    ctx.stroke();
  }

  ctx.fillStyle = '#1B1410';
  ctx.fillRect(0, 0, w, 84);
  ctx.fillStyle = '#842536';
  ctx.fillRect(0, 80, w, 5);

  ctx.fillStyle = '#FAF5EC';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText('ORIHOUR', 34, 45);

  ctx.fillStyle = '#D4AA63';
  ctx.font = 'bold 14px monospace';
  ctx.fillText('RESIDENT IDENTITY PASS', 34, 67);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#EDE2D3';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(owner.idCode.toUpperCase(), w - 34, 42);
  ctx.fillStyle = '#B8A694';
  ctx.font = '13px monospace';
  ctx.fillText(owner.location.toUpperCase(), w - 34, 64);
  ctx.textAlign = 'left';

  const px = 34;
  const py = 112;
  const pw = 198;
  const ph = 246;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 14);
  ctx.clip();

  if (avatarImg) {
    const imgRatio = avatarImg.width / avatarImg.height;
    const boxRatio = pw / ph;
    let drawW = pw;
    let drawH = ph;
    let ox = px;
    let oy = py;
    if (imgRatio > boxRatio) {
      drawW = ph * imgRatio;
      ox = px - (drawW - pw) * 0.5;
    } else {
      drawH = pw / imgRatio;
      oy = py - (drawH - ph) * 0.5;
    }
    ctx.drawImage(avatarImg, ox, oy, drawW, drawH);
  } else {
    const studioBg = ctx.createLinearGradient(px, py, px + pw, py + ph);
    studioBg.addColorStop(0, '#3D2C24');
    studioBg.addColorStop(0.55, '#594235');
    studioBg.addColorStop(1, '#261B16');
    ctx.fillStyle = studioBg;
    ctx.fillRect(px, py, pw, ph);

    const halo = ctx.createRadialGradient(
      px + pw * 0.5,
      py + ph * 0.42,
      12,
      px + pw * 0.5,
      py + ph * 0.42,
      118
    );
    halo.addColorStop(0, 'rgba(244, 198, 142, 0.36)');
    halo.addColorStop(1, 'rgba(244, 198, 142, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(px, py, pw, ph);

    const cx = px + pw * 0.5;
    ctx.fillStyle = '#1E1A18';
    ctx.beginPath();
    ctx.ellipse(cx, py + ph + 16, 86, 82, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#EAE2D6';
    ctx.beginPath();
    ctx.moveTo(cx - 24, py + 178);
    ctx.lineTo(cx, py + 216);
    ctx.lineTo(cx + 24, py + 178);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#C99B7B';
    ctx.beginPath();
    ctx.roundRect(cx - 17, py + 148, 34, 42, 12);
    ctx.fill();

    ctx.fillStyle = '#D6A989';
    ctx.beginPath();
    ctx.ellipse(cx, py + 112, 41, 50, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1D1815';
    ctx.beginPath();
    ctx.ellipse(cx, py + 90, 44, 34, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx - 34, py + 95, 12, 0, Math.PI * 2);
    ctx.arc(cx + 34, py + 95, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = '#9D8366';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 14);
  ctx.stroke();

  const rx = 258;

  ctx.fillStyle = '#6E5A47';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('FULL NAME', rx, 130);

  ctx.fillStyle = '#120E0B';
  ctx.font = 'bold 39px Georgia, serif';
  ctx.fillText(owner.name.slice(0, 22), rx, 174);

  ctx.fillStyle = '#842536';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(owner.role.toUpperCase().slice(0, 34), rx, 202);

  ctx.fillStyle = 'rgba(30, 22, 16, 0.2)';
  ctx.fillRect(rx, 220, w - rx - 34, 2);

  const spY = 238;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.strokeStyle = 'rgba(22, 163, 74, 0.45)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(rx, spY, w - rx - 34, 54, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#1DB954';
  ctx.beginPath();
  ctx.arc(rx + 28, spY + 27, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  [
    { y: spY + 22, dx: 8.5, lift: 2.6 },
    { y: spY + 27.5, dx: 7.0, lift: 2.1 },
    { y: spY + 32.5, dx: 5.4, lift: 1.6 },
  ].forEach((arc) => {
    ctx.beginPath();
    ctx.moveTo(rx + 28 - arc.dx, arc.y);
    ctx.quadraticCurveTo(rx + 28, arc.y - arc.lift, rx + 28 + arc.dx, arc.y);
    ctx.stroke();
  });

  ctx.fillStyle = '#584E45';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('SPOTIFY', rx + 56, spY + 21);
  ctx.fillStyle = '#120E0B';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText(owner.spotifyHandle, rx + 56, spY + 43);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#15803D';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('OPEN ↗', w - 50, spY + 33);
  ctx.textAlign = 'left';

  const igY = 304;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.strokeStyle = 'rgba(74, 46, 27, 0.36)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(rx, igY, w - rx - 34, 54, 12);
  ctx.fill();
  ctx.stroke();

  const igGrad = ctx.createLinearGradient(rx + 14, igY + 42, rx + 42, igY + 12);
  igGrad.addColorStop(0, '#9E2D41');
  igGrad.addColorStop(0.55, '#C13584');
  igGrad.addColorStop(1, '#5B3A9E');
  ctx.fillStyle = igGrad;
  ctx.beginPath();
  ctx.roundRect(rx + 14, igY + 13, 28, 28, 8);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(rx + 28, igY + 27, 6.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(rx + 35.5, igY + 19.5, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#584E45';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('INSTAGRAM', rx + 56, igY + 21);
  ctx.fillStyle = '#120E0B';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText(owner.instagramHandle, rx + 56, igY + 43);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#4A2E1B';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('OPEN ↗', w - 50, igY + 33);
  ctx.textAlign = 'left';

  ctx.fillStyle = 'rgba(27, 20, 16, 0.1)';
  ctx.fillRect(0, h - 88, w, 88);

  ctx.fillStyle = '#3F3228';
  ctx.font = 'italic 24px Georgia, serif';
  ctx.fillText(owner.name, 34, h - 38);

  ctx.fillStyle = '#6D5D4E';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('AUTHORIZED LISTENING ROOM PASS · VALID INDEFINITELY', 34, h - 18);

  let bx = w - 220;
  for (let i = 0; i < 38; i++) {
    const bw = i % 5 === 0 ? 4 : i % 3 === 0 ? 3 : 1.8;
    ctx.fillStyle = 'rgba(20, 15, 12, 0.78)';
    ctx.fillRect(bx, h - 66, bw, 38);
    bx += bw + (i % 2 === 0 ? 2.5 : 3.5);
  }

  ctx.strokeStyle = 'rgba(42, 31, 24, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Clean matte architectural plaster (no dark clouding patches in bright daylight)
export function createPlasterWallPbr(): PbrMaterialMaps {
  if (cachedPlasterPbr) return cachedPlasterPbr;

  const size = 512;
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = roughCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = roughCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;

  cCtx.fillStyle = '#F4EFE7';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#E0E0E0';
  rCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 5200; i++) {
    const x = detHash(i * 12.9898 + 0.5) * size;
    const y = detHash(i * 78.233 + 1.9) * size;

    cCtx.fillStyle =
      i % 2 === 0 ? 'rgba(138, 126, 112, 0.016)' : 'rgba(255, 255, 255, 0.02)';
    cCtx.fillRect(x, y, 1.6, 1.6);

    bCtx.fillStyle = i % 2 === 0 ? '#777777' : '#898989';
    bCtx.fillRect(x, y, 1.5, 1.5);
  }

  const setup = (canvas: HTMLCanvasElement, srgb = false) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 3);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 8;
    return tex;
  };

  cachedPlasterPbr = {
    map: setup(colorCanvas, true),
    bumpMap: setup(bumpCanvas),
    roughnessMap: setup(roughCanvas),
  };
  return cachedPlasterPbr;
}

export function createMaroonRugPbr(): PbrMaterialMaps {
  if (cachedMaroonRugPbr) return cachedMaroonRugPbr;

  const w = 1024;
  const h = 768;
  const cCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = bCanvas.width = rCanvas.width = w;
  cCanvas.height = bCanvas.height = rCanvas.height = h;

  const ctx = cCanvas.getContext('2d')!;
  const bCtx = bCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  ctx.fillStyle = '#5A1521';
  ctx.fillRect(0, 0, w, h);

  const rad = ctx.createRadialGradient(w * 0.48, h * 0.46, 50, w / 2, h / 2, 620);
  rad.addColorStop(0, 'rgba(132, 36, 52, 0.48)');
  rad.addColorStop(0.65, 'rgba(84, 20, 30, 0.25)');
  rad.addColorStop(1, 'rgba(38, 9, 14, 0.62)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#24120B';
  ctx.lineWidth = 24;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  ctx.strokeStyle = '#C9A46C';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(32, 32, w - 64, h - 64);

  ctx.strokeStyle = '#2F1910';
  ctx.lineWidth = 44;
  ctx.strokeRect(58, 58, w - 116, h - 116);

  ctx.strokeStyle = '#B8925A';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(83, 83, w - 166, h - 166);

  ctx.strokeStyle = '#3C1E14';
  ctx.lineWidth = 10;
  ctx.strokeRect(94, 94, w - 188, h - 188);

  ctx.strokeStyle = '#A8824E';
  ctx.lineWidth = 2;
  ctx.strokeRect(104, 104, w - 208, h - 208);

  const drawBorderMotif = (mx: number, my: number, idx: number) => {
    ctx.fillStyle = idx % 2 === 0 ? '#C79F65' : '#7D2231';
    ctx.beginPath();
    ctx.moveTo(mx, my - 13);
    ctx.lineTo(mx + 14, my);
    ctx.lineTo(mx, my + 13);
    ctx.lineTo(mx - 14, my);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#EFE3CC';
    ctx.beginPath();
    ctx.arc(mx, my, 3.5, 0, Math.PI * 2);
    ctx.fill();
  };

  let mIdx = 0;
  for (let x = 76; x <= w - 76; x += 38) {
    drawBorderMotif(x, 58, mIdx);
    drawBorderMotif(x, h - 58, mIdx + 1);
    mIdx++;
  }
  for (let y = 96; y <= h - 96; y += 38) {
    drawBorderMotif(58, y, mIdx);
    drawBorderMotif(w - 58, y, mIdx + 1);
    mIdx++;
  }

  const corners: [number, number, number, number][] = [
    [110, 110, 1, 1],
    [w - 110, 110, -1, 1],
    [110, h - 110, 1, -1],
    [w - 110, h - 110, -1, -1],
  ];
  corners.forEach(([kx, ky, sx, sy]) => {
    ctx.fillStyle = '#2D1810';
    ctx.beginPath();
    ctx.moveTo(kx, ky);
    ctx.lineTo(kx + sx * 108, ky);
    ctx.quadraticCurveTo(kx + sx * 52, ky + sy * 52, kx, ky + sy * 108);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#B8925A';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  });

  ctx.strokeStyle = 'rgba(38, 18, 12, 0.42)';
  ctx.lineWidth = 2.4;
  const step = 56;
  for (let x = 120; x < w - 160; x += step) {
    for (let y = 120; y < h - 160; y += step) {
      ctx.beginPath();
      ctx.moveTo(x + step / 2, y);
      ctx.lineTo(x + step, y + step / 2);
      ctx.lineTo(x + step / 2, y + step);
      ctx.lineTo(x, y + step / 2);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = 'rgba(196, 156, 98, 0.28)';
      ctx.beginPath();
      ctx.arc(x + step / 2, y + step / 2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const cx = w / 2;
  const cy = h / 2;
  const drawSteppedDiamond = (rx: number, ry: number, fill: string, stroke?: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(cx, cy - ry);
    ctx.lineTo(cx + rx * 0.52, cy - ry * 0.48);
    ctx.lineTo(cx + rx, cy);
    ctx.lineTo(cx + rx * 0.52, cy + ry * 0.48);
    ctx.lineTo(cx, cy + ry);
    ctx.lineTo(cx - rx * 0.52, cy + ry * 0.48);
    ctx.lineTo(cx - rx, cy);
    ctx.lineTo(cx - rx * 0.52, cy - ry * 0.48);
    ctx.closePath();
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
  };

  drawSteppedDiamond(210, 152, '#2B160E', '#C49D64');
  drawSteppedDiamond(154, 110, '#6E1C2A', '#DFC59B');
  drawSteppedDiamond(92, 66, '#26130C', '#B8925A');
  drawSteppedDiamond(38, 28, '#C49D64');

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#D8D8D8';
  rCtx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 3) {
    const abrash = Math.sin(y * 0.045) * 0.5 + 0.5;
    ctx.fillStyle =
      y % 6 === 0
        ? 'rgba(18, 7, 5, 0.09)'
        : abrash > 0.65
        ? 'rgba(255, 224, 198, 0.038)'
        : 'rgba(0, 0, 0, 0.025)';
    ctx.fillRect(0, y, w, 1.5);

    bCtx.fillStyle = y % 6 === 0 ? '#5C5C5C' : '#A4A4A4';
    bCtx.fillRect(0, y, w, 1.6);

    const rv = Math.round(204 + abrash * 32);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, w, 2);
  }

  for (let x = 0; x < w; x += 4) {
    bCtx.fillStyle = x % 8 === 0 ? 'rgba(64,64,64,0.35)' : 'rgba(168,168,168,0.35)';
    bCtx.fillRect(x, 0, 1.6, h);
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.generateMipmaps = true;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = 4;

  cachedMaroonRugPbr = { map, bumpMap, roughnessMap };
  return cachedMaroonRugPbr;
}

// Matching maroon knotted wool fringe strands for the rug ends
export function createRugFringeTexture(): THREE.CanvasTexture {
  if (cachedRugFringeTex) return cachedRugFringeTex;

  const w = 1024;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const rootGrad = ctx.createLinearGradient(0, 0, 0, 18);
  rootGrad.addColorStop(0, '#3D1019');
  rootGrad.addColorStop(0.65, '#531420');
  rootGrad.addColorStop(1, 'rgba(83, 20, 32, 0)');
  ctx.fillStyle = rootGrad;
  ctx.fillRect(0, 0, w, 18);

  const strandColors = ['#5A1521', '#48101A', '#6A1B29', '#3B0D15', '#54141F'];
  const tuftGroups = 128;
  const groupPitch = w / tuftGroups;

  ctx.lineCap = 'round';
  for (let g = 0; g < tuftGroups; g++) {
    const baseX = (g + 0.5) * groupPitch;
    ctx.fillStyle = g % 2 === 0 ? '#4B121D' : '#5F1724';
    ctx.beginPath();
    ctx.arc(baseX, 8, 2.8, 0, Math.PI * 2);
    ctx.fill();

    for (let f = 0; f < 5; f++) {
      const h1 = detHash(g * 13.7 + f * 3.1 + 0.4);
      const h2 = detHash(g * 29.3 + f * 7.7 + 1.2);
      const h3 = detHash(g * 41.9 + f * 11.3 + 2.5);

      const startX = baseX + (f - 2) * 0.95;
      const len = 74 + h1 * 42;
      const sway = (h2 - 0.5) * 9.5;
      const tipX = startX + sway + (f - 2) * 1.1;

      const grad = ctx.createLinearGradient(startX, 6, tipX, len);
      const col = strandColors[(g + f) % strandColors.length];
      grad.addColorStop(0.0, '#3C0E16');
      grad.addColorStop(0.25, col);
      grad.addColorStop(0.82, col);
      grad.addColorStop(1.0, 'rgba(72, 16, 26, 0.25)');

      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.3 + h3 * 1.1;
      ctx.beginPath();
      ctx.moveTo(startX, 6);
      ctx.quadraticCurveTo(startX + sway * 0.45, len * 0.52, tipX, len);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 8;
  cachedRugFringeTex = tex;
  return tex;
}

function fitTextEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const clean = text.trim();
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let out = clean;
  while (out.length > 1 && ctx.measureText(out + '...').width > maxWidth) {
    out = out.slice(0, -1);
  }
  return out.trimEnd() + '...';
}

function wrapTextSafe(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): number {
  const rawWords = text.split(/\s+/).filter(Boolean);
  const tokens: string[] = [];
  for (const word of rawWords) {
    if (ctx.measureText(word).width <= maxWidth) {
      tokens.push(word);
    } else {
      let chunk = '';
      for (const ch of word) {
        if (chunk && ctx.measureText(chunk + ch).width > maxWidth) {
          tokens.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      if (chunk) tokens.push(chunk);
    }
  }

  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const candidate = current ? `${current} ${token}` : token;

    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = token;
      if (lines.length === maxLines - 1) {
        const rest = [current, ...tokens.slice(i + 1)].join(' ');
        lines.push(fitTextEllipsis(ctx, rest, maxWidth));
        current = '';
        break;
      }
    } else {
      current = candidate;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(fitTextEllipsis(ctx, current, maxWidth));
  }

  for (const line of lines) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }

  return y;
}

// Classic warm natural tan corkboard color & fine texture
export function createCorkboardTexture(): PbrMaterialMaps {
  if (cachedCorkboardPbr) return cachedCorkboardPbr;

  const size = 512;
  const cCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = bCanvas.width = rCanvas.width = size;
  cCanvas.height = bCanvas.height = rCanvas.height = size;

  const ctx = cCanvas.getContext('2d')!;
  const bCtx = bCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;

  ctx.fillStyle = '#C79C6D';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#E4E4E4';
  rCtx.fillRect(0, 0, size, size);

  const granuleTones = [
    '#D5AC7D',
    '#BA8D5E',
    '#CFA374',
    '#DFBA8E',
    '#AE8051',
    '#C49666',
    '#E4C399',
  ];

  for (let i = 0; i < 6200; i++) {
    const x = detHash(i * 19.13 + 0.3) * size;
    const y = detHash(i * 47.71 + 1.7) * size;
    const rw = 1.6 + detHash(i * 7.31) * 3.8;
    const rh = 1.4 + detHash(i * 11.19) * 3.2;
    const rot = detHash(i * 3.91) * Math.PI;
    const col = granuleTones[i % granuleTones.length];
    const bv = Math.round(108 + detHash(i * 5.67) * 44);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = col;
    ctx.fillRect(-rw * 0.5, -rh * 0.5, rw, rh);
    ctx.restore();

    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, rw * 0.85, rh * 0.85);
  }

  for (let i = 0; i < 1400; i++) {
    const x = detHash(i * 23.7 + 1.2) * size;
    const y = detHash(i * 59.3 + 2.8) * size;
    ctx.fillStyle = 'rgba(98, 64, 34, 0.24)';
    ctx.fillRect(x, y, 1.8, 1.4);
    bCtx.fillStyle = '#606060';
    bCtx.fillRect(x, y, 1.6, 1.4);
  }

  const setup = (canvas: HTMLCanvasElement, srgb = false) => {
    const tex = new THREE.CanvasTexture(canvas);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 8;
    return tex;
  };

  cachedCorkboardPbr = {
    map: setup(cCanvas, true),
    bumpMap: setup(bCanvas),
    roughnessMap: setup(rCanvas),
  };
  return cachedCorkboardPbr;
}

function formatPostcardDateOnly(postcard: GuestbookPostcard): string {
  if (postcard.createdAt) {
    const d = new Date(postcard.createdAt);
    if (!Number.isNaN(d.getTime())) {
      return d
        .toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
        .toUpperCase();
    }
  }
  return (postcard.dateLabel || '').toUpperCase();
}

export function createPostcardTexture(postcard: GuestbookPostcard): THREE.CanvasTexture {
  const w = 768;
  const h = 540;
  const s = 1.5;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const accent =
    postcard.pinColor && postcard.pinColor.toUpperCase() !== '#D94E28'
      ? postcard.pinColor
      : '#4A2E1B';

  const stockGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, w * 0.65);
  stockGrad.addColorStop(0, '#FCF6E8');
  stockGrad.addColorStop(0.72, '#F7EEDC');
  stockGrad.addColorStop(1, '#EADCC4');
  ctx.fillStyle = stockGrad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 1400; i++) {
    const x = detHash(i * 13.7 + 0.4) * w;
    const y = detHash(i * 29.3 + 1.1) * h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(116, 88, 62, 0.036)' : 'rgba(255, 253, 248, 0.05)';
    ctx.fillRect(x, y, 2.2, 1.6);
  }

  ctx.strokeStyle = 'rgba(100, 74, 52, 0.26)';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  ctx.save();
  ctx.beginPath();
  ctx.rect(28, 28, w - 56, h - 56);
  ctx.clip();

  ctx.fillStyle = accent;
  ctx.fillRect(42, 40, 108, 7);

  ctx.fillStyle = '#735E4C';
  ctx.font = `bold ${Math.round(13 * s)}px monospace`;
  ctx.fillText(
    postcard.isPinned ? 'CURATOR PINNED NOTE · AIRMAIL' : 'VISITOR POSTCARD · CARTE POSTALE',
    42,
    82
  );

  const stX = w - 142;
  const stY = 38;
  const stW = 98;
  const stH = 112;
  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(stX - 5, stY - 5, stW + 10, stH + 10);
  ctx.fillStyle = '#F3E8D3';
  for (let px = stX - 2; px <= stX + stW + 2; px += 11) {
    ctx.beginPath();
    ctx.arc(px, stY - 5, 3.2, 0, Math.PI * 2);
    ctx.arc(px, stY + stH + 5, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let py = stY + 4; py <= stY + stH - 2; py += 11) {
    ctx.beginPath();
    ctx.arc(stX - 5, py, 3.2, 0, Math.PI * 2);
    ctx.arc(stX + stW + 5, py, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = accent;
  ctx.fillRect(stX, stY, stW, stH);
  ctx.strokeStyle = 'rgba(255,250,240,0.45)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(stX + 6, stY + 6, stW - 12, stH - 12);

  ctx.fillStyle = 'rgba(255,250,240,0.92)';
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ORIHOUR', stX + stW * 0.5, stY + 42);
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText('33⅓', stX + stW * 0.5, stY + 70);
  ctx.font = '13px monospace';
  ctx.fillText('POST', stX + stW * 0.5, stY + 94);
  ctx.textAlign = 'left';

  ctx.save();
  ctx.translate(stX - 16, stY + 76);
  ctx.rotate(-0.14);
  ctx.strokeStyle = 'rgba(42, 30, 24, 0.34)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, Math.PI * 2);
  ctx.stroke();
  for (let wy = -14; wy <= 14; wy += 9) {
    ctx.beginPath();
    ctx.moveTo(28, wy);
    ctx.bezierCurveTo(46, wy - 5, 62, wy + 5, 80, wy - 2);
    ctx.stroke();
  }
  ctx.restore();

  const safeTitle = postcard.songTitle.slice(0, POSTCARD_LIMITS.songTitle);
  const safeArtist = postcard.artist.slice(0, POSTCARD_LIMITS.artist);
  const safeSender = postcard.senderName.slice(0, POSTCARD_LIMITS.senderName);
  const safeReason = postcard.reason.slice(0, POSTCARD_LIMITS.reason);

  ctx.fillStyle = '#19130F';
  const titleFontSize = safeTitle.length > 24 ? 31 : safeTitle.length > 18 ? 35 : 40;
  ctx.font = `bold ${titleFontSize}px Georgia, serif`;
  ctx.fillText(fitTextEllipsis(ctx, safeTitle, 535), 42, 156);

  ctx.fillStyle = '#6A4127';
  ctx.font = 'italic 27px Georgia, serif';
  ctx.fillText(fitTextEllipsis(ctx, `by ${safeArtist}`, 535), 42, 202);

  ctx.strokeStyle = 'rgba(110, 70, 44, 0.17)';
  ctx.lineWidth = 1.8;
  for (let ly = 278; ly <= 422; ly += 48) {
    ctx.beginPath();
    ctx.moveTo(42, ly);
    ctx.lineTo(w - 42, ly);
    ctx.stroke();
  }

  ctx.fillStyle = '#2C241E';
  ctx.font = '25px Georgia, serif';
  wrapTextSafe(ctx, `"${safeReason}"`, 42, 268, w - 90, 48, 4);

  ctx.fillStyle = '#6D5B4B';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(fitTextEllipsis(ctx, `FROM: ${safeSender.toUpperCase()}`, 395), 42, h - 42);
  ctx.textAlign = 'right';
  ctx.fillText(formatPostcardDateOnly(postcard), w - 42, h - 42);
  ctx.textAlign = 'left';

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 8;
  return tex;
}

export function createNotepadTexture(
  vinyl: VinylRecord | null,
  isPlaying: boolean
): THREE.CanvasTexture {
  const w = 768;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const paperGrad = ctx.createLinearGradient(0, 0, w, h);
  paperGrad.addColorStop(0, '#EFE7D8');
  paperGrad.addColorStop(0.5, '#EBE2D2');
  paperGrad.addColorStop(1, '#E2D6C3');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, w, h);

  const spineShadow = ctx.createLinearGradient(0, 0, 54, 0);
  spineShadow.addColorStop(0, 'rgba(38, 24, 16, 0.24)');
  spineShadow.addColorStop(0.5, 'rgba(38, 24, 16, 0.06)');
  spineShadow.addColorStop(1, 'rgba(38, 24, 16, 0)');
  ctx.fillStyle = spineShadow;
  ctx.fillRect(0, 0, 54, h);

  for (let i = 0; i < 1600; i++) {
    const x = (Math.sin(i * 19.31 + 1.1) * 0.5 + 0.5) * w;
    const y = (Math.cos(i * 53.77 + 2.7) * 0.5 + 0.5) * h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 68, 48, 0.035)' : 'rgba(255, 252, 246, 0.05)';
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = 'rgba(110, 78, 56, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 42, w - 84, h - 84);

  ctx.fillStyle = '#4A2E1B';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('ORIHOUR · LISTENING LOG', 78, 94);

  ctx.textAlign = 'right';
  ctx.fillStyle = !vinyl ? '#7C6D5E' : isPlaying ? '#2E6F4E' : '#7C6D5E';
  ctx.font = 'bold 17px monospace';
  ctx.fillText(
    !vinyl ? '○ EMPTY PLATTER' : isPlaying ? '● NOW SPINNING' : '○ STANDBY',
    w - 76,
    94
  );
  ctx.textAlign = 'left';

  ctx.fillStyle = '#4A2E1B';
  ctx.fillRect(78, 114, 140, 3);
  ctx.fillStyle = 'rgba(74, 46, 27, 0.22)';
  ctx.fillRect(218, 115, w - 294, 1.5);

  ctx.strokeStyle = 'rgba(118, 96, 78, 0.16)';
  ctx.lineWidth = 1.5;
  for (let ly = 216; ly < 928; ly += 46) {
    ctx.beginPath();
    ctx.moveTo(78, ly);
    ctx.lineTo(w - 76, ly);
    ctx.stroke();
  }

  if (!vinyl) {
    ctx.fillStyle = '#6E462C';
    ctx.font = 'bold 17px monospace';
    ctx.fillText('TURNTABLE STANDBY', 78, 166);

    ctx.fillStyle = '#1D1713';
    ctx.font = 'bold 46px Georgia, serif';
    ctx.fillText('No Record on Platter', 78, 246);

    ctx.fillStyle = '#5C4D40';
    ctx.font = 'italic 26px Georgia, serif';
    wrapTextSafe(
      ctx,
      'The platter and cover display stand are resting quietly right now.',
      78,
      308,
      w - 156,
      44,
      3
    );

    ctx.fillStyle = '#312923';
    ctx.font = '25px Georgia, serif';
    wrapTextSafe(
      ctx,
      'Click the wooden vinyl rack on the left or open Collection to place a record onto the turntable and read its liner notes.',
      78,
      446,
      w - 156,
      46,
      5
    );

    ctx.fillStyle = '#8A7968';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('PICK A RECORD FROM THE RACK TO BEGIN', 78, h - 68);
  } else {
    const isSingle = isSingleSongRelease(vinyl);
    const isMulti = hasMultipleTracks(vinyl);
    const genreList = parseGenres(vinyl.genre || vinyl.mood);
    const genreLabel = (genreList.join(' / ') || 'INDIE').toUpperCase();
    const typeLabel = (vinyl.releaseType || 'Song').toUpperCase();

    const metaLine = `${genreLabel} · ${typeLabel} · ${vinyl.releaseYear} · ${
      isMulti ? `${vinyl.tracks?.length || 0} TRACKS` : vinyl.duration
    }`;

    ctx.fillStyle = '#6E462C';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(fitTextEllipsis(ctx, metaLine, w - 154), 78, 162);

    ctx.fillStyle = '#1D1713';
    ctx.font = 'bold 42px Georgia, serif';
    let y = wrapTextSafe(ctx, vinyl.title, 78, 212, w - 156, 48, 2);

    ctx.fillStyle = '#5C4D40';
    ctx.font = 'italic 25px Georgia, serif';
    const subline =
      isSingle && vinyl.album?.trim() ? `${vinyl.artist} - ${vinyl.album}` : vinyl.artist;
    y = wrapTextSafe(ctx, subline, 78, y + 6, w - 156, 34, 2);

    const favLyric = isSingle ? (vinyl.favoriteLyric || '').trim() : '';
    const favSong = !isSingle ? (vinyl.favoriteSong || '').trim() : '';
    const notes = (vinyl.linerNotes || '').trim();

    if (favLyric) {
      y += 30;
      ctx.fillStyle = '#4A2E1B';
      ctx.font = 'bold 15px monospace';
      ctx.fillText('FAVORITE LYRIC', 78, y);

      const quoteTopY = y + 44;
      ctx.fillStyle = '#241D18';
      ctx.font = 'italic 29px Georgia, serif';
      const afterQuoteY = wrapTextSafe(
        ctx,
        `"${favLyric}"`,
        102,
        quoteTopY,
        w - 180,
        44,
        3
      );

      const barTop = quoteTopY - 26;
      const barBottom = Math.max(barTop + 30, afterQuoteY - 32);
      ctx.fillStyle = '#4A2E1B';
      ctx.fillRect(78, barTop, 4, barBottom - barTop);
      y = afterQuoteY;
    } else if (favSong) {
      y += 30;
      ctx.fillStyle = '#4A2E1B';
      ctx.font = 'bold 15px monospace';
      ctx.fillText('FAVORITE TRACK', 78, y);

      const songTopY = y + 44;
      ctx.fillStyle = '#241D18';
      ctx.font = 'italic 29px Georgia, serif';
      const afterSongY = wrapTextSafe(ctx, favSong, 102, songTopY, w - 180, 44, 2);

      const barTop = songTopY - 26;
      const barBottom = Math.max(barTop + 30, afterSongY - 32);
      ctx.fillStyle = '#4A2E1B';
      ctx.fillRect(78, barTop, 4, barBottom - barTop);
      y = afterSongY;
    }

    if (notes) {
      const notesHeaderY = y + 28;
      ctx.fillStyle = '#4A2E1B';
      ctx.font = 'bold 15px monospace';
      ctx.fillText('CURATOR NOTES', 78, notesHeaderY);

      ctx.fillStyle = '#312923';
      ctx.font = '25px Georgia, serif';
      wrapTextSafe(ctx, notes, 78, notesHeaderY + 42, w - 156, 44, 7);
    }

    ctx.fillStyle = '#8A7968';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('CLICK JOURNAL TO READ · ESC TO PUT DOWN', 78, h - 68);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Clean crisp vinyl jacket edges (ring-wear circle removed)
function applyVinylJacketPatina(ctx: CanvasRenderingContext2D, size: number) {
  const spineCrease = ctx.createLinearGradient(0, 0, size * 0.032, 0);
  spineCrease.addColorStop(0, 'rgba(0, 0, 0, 0.24)');
  spineCrease.addColorStop(0.35, 'rgba(255, 252, 244, 0.09)');
  spineCrease.addColorStop(0.7, 'rgba(0, 0, 0, 0.08)');
  spineCrease.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = spineCrease;
  ctx.fillRect(0, 0, size * 0.032, size);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.fillRect(0, 0, size, 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
  ctx.fillRect(0, size - 2.5, size, 2.5);
}

export function renderSleeveCanvas(
  vinyl: VinylRecord,
  coverImg?: HTMLImageElement | null
): HTMLCanvasElement {
  const size = 768;
  const s = size / 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const base =
    vinyl.labelColor && vinyl.labelColor.toUpperCase() !== '#D94E28'
      ? vinyl.labelColor
      : '#4A2E1B';

  if (coverImg) {
    const imgRatio = coverImg.naturalWidth / Math.max(1, coverImg.naturalHeight);
    let drawW = size;
    let drawH = size;
    let ox = 0;
    let oy = 0;
    if (imgRatio > 1) {
      drawW = size * imgRatio;
      ox = -(drawW - size) * 0.5;
    } else if (imgRatio < 1) {
      drawH = size / imgRatio;
      oy = -(drawH - size) * 0.5;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(coverImg, ox, oy, drawW, drawH);

    if (vinyl.showCoverOverlay !== false) {
      const headerGrad = ctx.createLinearGradient(0, 0, 0, 128 * s);
      headerGrad.addColorStop(0, 'rgba(12, 13, 18, 0.86)');
      headerGrad.addColorStop(0.68, 'rgba(12, 13, 18, 0.62)');
      headerGrad.addColorStop(1, 'rgba(12, 13, 18, 0)');
      ctx.fillStyle = headerGrad;
      ctx.fillRect(0, 0, size, 128 * s);

      ctx.fillStyle = base;
      ctx.fillRect(24 * s, 84 * s, 64 * s, 3 * s);

      const titleSize = vinyl.title.length > 26 ? 21 * s : 25 * s;
      ctx.fillStyle = '#F8F6F0';
      ctx.font = `bold ${titleSize}px Georgia, serif`;
      ctx.fillText(fitTextEllipsis(ctx, vinyl.title, size - 48 * s), 24 * s, 42 * s);

      ctx.fillStyle = '#E2E8F0';
      ctx.font = `600 ${15.5 * s}px monospace`;
      ctx.fillText(
        fitTextEllipsis(ctx, `${vinyl.artist} · ${vinyl.releaseYear}`, size - 48 * s),
        24 * s,
        70 * s
      );
    }

    applyVinylJacketPatina(ctx, size);
    return canvas;
  }

  const style = vinyl.artStyle % 4;
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, base);
  grad.addColorStop(0.65, '#191D28');
  grad.addColorStop(1, '#0D0F16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.scale(s, s);
  if (style === 0) {
    for (let r = 215; r >= 45; r -= 36) {
      ctx.beginPath();
      ctx.arc(256, 292, r, 0, Math.PI * 2);
      ctx.fillStyle = r % 72 === 0 ? 'rgba(12,14,20,0.44)' : 'rgba(248,244,234,0.13)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(248,244,234,0.18)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(348, 202, 48, 0, Math.PI * 2);
    ctx.fillStyle = '#F6EFE2';
    ctx.fill();
  } else if (style === 1) {
    ctx.fillStyle = 'rgba(12,14,20,0.5)';
    ctx.fillRect(42, 118, 188, 350);
    ctx.strokeStyle = 'rgba(246,239,226,0.28)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(42, 118, 188, 350);
    ctx.fillStyle = 'rgba(246,239,226,0.94)';
    ctx.beginPath();
    ctx.arc(345, 290, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.arc(345, 290, 26, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 2) {
    ctx.strokeStyle = 'rgba(246,239,226,0.62)';
    ctx.lineWidth = 2.8;
    for (let y = 136; y <= 442; y += 24) {
      ctx.beginPath();
      ctx.moveTo(42, y);
      ctx.bezierCurveTo(185, y - 36, 325, y + 36, 470, y);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = 'rgba(246,239,226,0.22)';
    ctx.beginPath();
    ctx.moveTo(0, 512);
    ctx.lineTo(310, 0);
    ctx.lineTo(512, 0);
    ctx.lineTo(202, 512);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(246,239,226,0.34)';
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 116, 440, 360);
  }

  for (let i = 0; i < 1400; i++) {
    const px = detHash(i * 11.7 + 0.3) * 512;
    const py = detHash(i * 27.9 + 1.4) * 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,240,0.035)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(px, py, 1.8, 1.8);
  }

  if (vinyl.showCoverOverlay !== false) {
    ctx.fillStyle = 'rgba(11, 13, 18, 0.9)';
    ctx.fillRect(0, 0, 512, 92);
    ctx.fillStyle = base;
    ctx.fillRect(0, 88, 512, 4);

    ctx.fillStyle = '#FAF5EC';
    ctx.font = 'bold 23px Georgia, serif';
    ctx.fillText(fitTextEllipsis(ctx, vinyl.title, 382), 24, 41);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 15.5px monospace';
    ctx.fillText(fitTextEllipsis(ctx, `${vinyl.artist} · ${vinyl.releaseYear}`, 410), 24, 69);

    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(212, 170, 99, 0.85)';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('STEREO LP', 488, 38);
    ctx.fillStyle = 'rgba(203, 213, 225, 0.65)';
    ctx.font = '10px monospace';
    ctx.fillText('33⅓ RPM', 488, 56);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  applyVinylJacketPatina(ctx, size);
  return canvas;
}

export function getSleeveDataUrl(vinyl: VinylRecord): string {
  if (vinyl.coverUrl) return vinyl.coverUrl;
  const key = `${vinyl.id}_${vinyl.title}_${vinyl.artist}_${vinyl.releaseYear}_${vinyl.labelColor}_${vinyl.artStyle}_${vinyl.showCoverOverlay}_v7`;
  if (!sleeveDataUrlCache.has(key)) {
    sleeveDataUrlCache.set(key, renderSleeveCanvas(vinyl).toDataURL('image/jpeg', 0.92));
  }
  return sleeveDataUrlCache.get(key)!;
}

export function createSleeveTexture(
  vinyl: VinylRecord,
  coverImg?: HTMLImageElement | null
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(renderSleeveCanvas(vinyl, coverImg));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  return tex;
}

export function createVinylDiscTexture(vinyl: VinylRecord): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size * 0.5;
  const cy = size * 0.5;

  ctx.fillStyle = '#0A0B0E';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 502, 0, Math.PI * 2);
  ctx.stroke();

  const quietBands = [268, 326, 388, 444];
  for (let r = 212; r <= 494; r += 2.2) {
    const isQuiet = quietBands.some((qb) => Math.abs(r - qb) < 3.6);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    if (isQuiet) {
      ctx.strokeStyle = '#050608';
      ctx.lineWidth = 2.4;
    } else {
      const mod = Math.sin(r * 0.22) * 0.5 + 0.5;
      const alpha = 0.024 + mod * 0.036;
      ctx.strokeStyle = `rgba(215, 224, 238, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.1;
    }
    ctx.stroke();
  }

  const deadwaxGrad = ctx.createRadialGradient(cx, cy, 174, cx, cy, 212);
  deadwaxGrad.addColorStop(0, '#07080B');
  deadwaxGrad.addColorStop(1, '#0C0E13');
  ctx.fillStyle = deadwaxGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 212, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.lineWidth = 1.0;
  for (let a = 0; a < Math.PI * 4; a += 0.1) {
    const r1 = 180 + (a / (Math.PI * 4)) * 28;
    const r2 = 180 + ((a + 0.1) / (Math.PI * 4)) * 28;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a + 0.1) * r2, cy + Math.sin(a + 0.1) * r2);
    ctx.stroke();
  }

  const labelColor =
    vinyl.labelColor && vinyl.labelColor.toUpperCase() !== '#D94E28'
      ? vinyl.labelColor
      : '#4A2E1B';

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 176, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = labelColor;
  ctx.fillRect(cx - 180, cy - 180, 360, 360);

  ctx.fillStyle = 'rgba(248, 242, 228, 0.14)';
  ctx.fillRect(cx - 180, cy - 180, 360, 96);

  const lblVig = ctx.createRadialGradient(cx, cy, 24, cx, cy, 176);
  lblVig.addColorStop(0, 'rgba(255,255,255,0.06)');
  lblVig.addColorStop(0.78, 'rgba(0,0,0,0)');
  lblVig.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = lblVig;
  ctx.fillRect(cx - 180, cy - 180, 360, 360);
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, 162, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(248, 242, 228, 0.72)';
  ctx.lineWidth = 3.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 136, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 133.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = '#FAF5EC';
  ctx.textAlign = 'center';
  ctx.font = 'bold 23px Georgia, serif';
  ctx.fillText('ORIHOUR', cx, cy - 92);

  ctx.fillStyle = 'rgba(250, 245, 236, 0.82)';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(`HI-FI PRESSING · ${vinyl.releaseYear}`, cx, cy - 64);

  ctx.font = 'bold 14px monospace';
  ctx.fillText('STEREO', cx - 94, cy + 4);
  ctx.fillText('33⅓ RPM', cx + 94, cy + 4);

  const labelTitleSize = vinyl.title.length > 20 ? 22 : 26;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `bold ${labelTitleSize}px Georgia, serif`;
  ctx.fillText(fitTextEllipsis(ctx, vinyl.title, 265), cx, cy + 68);

  ctx.fillStyle = 'rgba(250, 245, 236, 0.86)';
  ctx.font = '600 18px monospace';
  ctx.fillText(fitTextEllipsis(ctx, vinyl.artist, 240), cx, cy + 102);

  ctx.beginPath();
  ctx.arc(cx, cy, 21.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(245, 238, 224, 0.65)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 19, 0, Math.PI * 2);
  ctx.fillStyle = '#090A0D';
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 8;
  return tex;
}

export function drawFlipClockFace(
  canvas: HTMLCanvasElement,
  hourDecimal: number,
  isLive: boolean,
  phaseLabel: string
) {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const s = w / 512;

  ctx.save();
  ctx.scale(s, s);

  const totalMins = Math.floor((((hourDecimal % 24) + 24) % 24) * 60);
  const hh = String(Math.floor(totalMins / 60)).padStart(2, '0');
  const mm = String(totalMins % 60).padStart(2, '0');

  const cavityGrad = ctx.createLinearGradient(0, 0, 0, 256);
  cavityGrad.addColorStop(0, '#140D09');
  cavityGrad.addColorStop(0.5, '#1F150E');
  cavityGrad.addColorStop(1, '#100A06');
  ctx.fillStyle = cavityGrad;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = 'rgba(212, 170, 99, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(8, 6, 496, 244);

  ctx.fillStyle = '#DFBA74';
  ctx.font = 'bold 11.5px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ORIHOUR · SPLIT-FLAP CHRONOMETER', 256, 19);

  const drawFlipTile = (x: number, y: number, tw: number, th: number, digits: string) => {
    ctx.fillStyle = '#0A0604';
    ctx.beginPath();
    ctx.roundRect(x - 4, y - 4, tw + 8, th + 10, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(200, 155, 84, 0.24)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#D5C3A6';
    ctx.beginPath();
    ctx.roundRect(x + 3, y - 2, tw - 6, 8, 6);
    ctx.fill();

    const tileGrad = ctx.createLinearGradient(0, y, 0, y + th);
    tileGrad.addColorStop(0.0, '#FFFDF7');
    tileGrad.addColorStop(0.485, '#F4E7D0');
    tileGrad.addColorStop(0.515, '#E7D5B6');
    tileGrad.addColorStop(1.0, '#D6C09D');
    ctx.fillStyle = tileGrad;
    ctx.beginPath();
    ctx.roundRect(x, y, tw, th, 13);
    ctx.fill();

    ctx.strokeStyle = 'rgba(64, 38, 22, 0.38)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = '#191009';
    ctx.font = 'bold 114px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(digits, x + tw * 0.5, y + th * 0.52);

    const splitY = y + th * 0.5;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(x + 1, splitY - 3.4, tw - 2, 1.2);
    ctx.fillStyle = '#0E0805';
    ctx.fillRect(x, splitY - 2.2, tw, 4.4);

    const creaseShade = ctx.createLinearGradient(0, splitY + 2.2, 0, splitY + 17);
    creaseShade.addColorStop(0, 'rgba(22, 13, 8, 0.32)');
    creaseShade.addColorStop(1, 'rgba(22, 13, 8, 0)');
    ctx.fillStyle = creaseShade;
    ctx.fillRect(x + 2, splitY + 2.2, tw - 4, 15);

    const pinGrad = ctx.createLinearGradient(0, splitY - 13, 0, splitY + 13);
    pinGrad.addColorStop(0, '#F1D499');
    pinGrad.addColorStop(0.5, '#C89B54');
    pinGrad.addColorStop(1, '#7D5B28');
    ctx.fillStyle = pinGrad;
    ctx.fillRect(x - 3, splitY - 13, 9, 26);
    ctx.fillRect(x + tw - 6, splitY - 13, 9, 26);
  };

  drawFlipTile(28, 36, 206, 162, hh);
  drawFlipTile(278, 36, 206, 162, mm);

  ctx.fillStyle = '#ECC882';
  ctx.beginPath();
  ctx.arc(256, 95, 5.6, 0, Math.PI * 2);
  ctx.arc(256, 139, 5.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = 'bold 14.5px monospace';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isLive ? '#6EE7B7' : '#F3C982';
  ctx.textAlign = 'left';
  ctx.fillText(isLive ? '● LIVE SYNC' : '◐ TIME SCRUB', 30, 227);

  ctx.fillStyle = '#E5D2B8';
  ctx.textAlign = 'right';
  ctx.fillText(phaseLabel.toUpperCase(), 482, 227);

  ctx.restore();
}

export function createWallPlaqueTexture(config: RoomConfig): THREE.CanvasTexture {
  const w = 1200;
  const h = 250;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const woodGrad = ctx.createLinearGradient(0, 0, w, h);
  woodGrad.addColorStop(0, '#462B1B');
  woodGrad.addColorStop(0.5, '#3B2315');
  woodGrad.addColorStop(1, '#2D1A10');
  ctx.fillStyle = woodGrad;
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 3) {
    const wave = Math.sin(y * 0.055) * 8 + Math.cos(y * 0.14) * 3;
    const isDark = y % 6 === 0 || y % 9 === 0;
    ctx.strokeStyle = isDark ? 'rgba(22, 11, 6, 0.42)' : 'rgba(148, 102, 68, 0.14)';
    ctx.lineWidth = isDark ? 1.8 : 1.0;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(w * 0.35, y + wave, w * 0.65, y - wave, w, y);
    ctx.stroke();
  }

  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, 180, w * 0.5, h * 0.5, w * 0.56);
  vig.addColorStop(0, 'rgba(255, 220, 175, 0.06)');
  vig.addColorStop(1, 'rgba(15, 8, 4, 0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(212, 172, 106, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(22, 22, w - 44, h - 44);

  ctx.strokeStyle = 'rgba(212, 172, 106, 0.25)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(30, 30, w - 60, h - 60);

  const spacedTitle = config.wallTitle.toUpperCase().split('').join('  ');
  ctx.textAlign = 'center';
  ctx.font = '400 76px Georgia, serif';

  ctx.fillStyle = 'rgba(14, 7, 3, 0.72)';
  ctx.fillText(spacedTitle, w * 0.5 + 2, 128);

  const brassTextGrad = ctx.createLinearGradient(0, 62, 0, 134);
  brassTextGrad.addColorStop(0, '#F6E8CE');
  brassTextGrad.addColorStop(0.55, '#DFBE86');
  brassTextGrad.addColorStop(1, '#B88F52');
  ctx.fillStyle = brassTextGrad;
  ctx.fillText(spacedTitle, w * 0.5, 126);

  const ruleY = 154;
  ctx.strokeStyle = 'rgba(212, 172, 106, 0.48)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - 195, ruleY);
  ctx.lineTo(w * 0.5 - 14, ruleY);
  ctx.moveTo(w * 0.5 + 14, ruleY);
  ctx.lineTo(w * 0.5 + 195, ruleY);
  ctx.stroke();

  ctx.fillStyle = '#4D0F18';
  ctx.beginPath();
  ctx.moveTo(w * 0.5, ruleY - 6);
  ctx.lineTo(w * 0.5 + 6, ruleY);
  ctx.lineTo(w * 0.5, ruleY + 6);
  ctx.lineTo(w * 0.5 - 6, ruleY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#D5BC96';
  ctx.font = '600 18px monospace';
  ctx.fillText(config.wallSubtitle.toUpperCase(), w * 0.5, 194);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createPosterFallbackTexture(poster: PosterItem): THREE.CanvasTexture {
  const w = 768;
  const h = 1050;
  const s = 1.5;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const accent =
    poster.accentColor && poster.accentColor.toUpperCase() !== '#D94E28'
      ? poster.accentColor
      : '#4A2E1B';

  const ragGrad = ctx.createLinearGradient(0, 0, w, h);
  ragGrad.addColorStop(0, '#F8F3E8');
  ragGrad.addColorStop(1, '#EFE6D6');
  ctx.fillStyle = ragGrad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 1600; i++) {
    const px = detHash(i * 17.3 + 0.7) * w;
    const py = detHash(i * 31.9 + 2.1) * h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(96, 74, 52, 0.028)' : 'rgba(255, 253, 248, 0.045)';
    ctx.fillRect(px, py, 2.2, 2.2);
  }

  ctx.save();
  ctx.scale(s, s);

  const artX = 30;
  const artY = 30;
  const artW = 452;
  const artH = 512;

  const grad = ctx.createLinearGradient(artX, artY, artX + artW, artY + artH);
  grad.addColorStop(0, accent);
  grad.addColorStop(0.75, '#171C28');
  grad.addColorStop(1, '#0C0F17');
  ctx.fillStyle = grad;
  ctx.fillRect(artX, artY, artW, artH);

  ctx.save();
  ctx.beginPath();
  ctx.rect(artX, artY, artW, artH);
  ctx.clip();

  const st = poster.style % 4;
  if (st === 0) {
    ctx.fillStyle = 'rgba(248, 243, 232, 0.14)';
    ctx.beginPath();
    ctx.arc(256, 266, 162, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(248, 243, 232, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(256, 266, 186, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#F7F1E5';
    ctx.beginPath();
    ctx.arc(318, 198, 48, 0, Math.PI * 2);
    ctx.fill();
  } else if (st === 1) {
    ctx.strokeStyle = 'rgba(247, 241, 229, 0.58)';
    ctx.lineWidth = 2.6;
    for (let y = 78; y < 504; y += 20) {
      ctx.beginPath();
      ctx.moveTo(artX + 16, y);
      ctx.bezierCurveTo(180, y - 42, 332, y + 42, artX + artW - 16, y);
      ctx.stroke();
    }
  } else if (st === 2) {
    for (let r = 192; r >= 28; r -= 24) {
      ctx.beginPath();
      ctx.arc(256, 286, r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(247, 241, 229, 0.36)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(247, 241, 229, 0.2)';
    ctx.beginPath();
    ctx.moveTo(artX, 286);
    ctx.lineTo(artX + artW, 286);
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(247, 241, 229, 0.18)';
    ctx.fillRect(68, 76, 156, 412);
    ctx.fillStyle = 'rgba(247, 241, 229, 0.88)';
    ctx.beginPath();
    ctx.arc(322, 290, 84, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.fillStyle = '#4A382B';
  ctx.font = 'bold 10.5px monospace';
  ctx.fillText('ORIHOUR ARCHIVAL PRINT SERIES', 30, 564);

  ctx.textAlign = 'right';
  ctx.fillText(`NO. 0${poster.slotIndex || 1}`, 482, 564);
  ctx.textAlign = 'left';

  ctx.fillStyle = 'rgba(74, 56, 43, 0.22)';
  ctx.fillRect(30, 573, 452, 1.2);

  ctx.fillStyle = '#181411';
  ctx.font = 'bold 31px Georgia, serif';
  ctx.fillText(fitTextEllipsis(ctx, poster.title, 452), 30, 610);

  ctx.fillStyle = '#5B4D42';
  ctx.font = '600 15.5px monospace';
  ctx.fillText(fitTextEllipsis(ctx, poster.subtitle, 452), 30, 642);

  ctx.fillStyle = accent;
  ctx.fillRect(30, 660, 76, 4.5);

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 8;
  return tex;
}

export function createMeadowPbr(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (cachedMeadowPbr) return cachedMeadowPbr;

  const size = 512;
  const colorCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  colorCanvas.width = bumpCanvas.width = size;
  colorCanvas.height = bumpCanvas.height = size;

  const cCtx = colorCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#3F5A2E';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const drawWrappedRadial = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    innerCol: string,
    outerCol: string
  ) => {
    for (let ox = -1; ox <= 1; ox++) {
      const px = x + ox * size;
      if (px + r < 0 || px - r > size) continue;
      for (let oy = -1; oy <= 1; oy++) {
        const py = y + oy * size;
        if (py + r < 0 || py - r > size) continue;
        const g = ctx.createRadialGradient(px, py, 2, px, py, r);
        g.addColorStop(0, innerCol);
        g.addColorStop(1, outerCol);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  const patches = [
    'rgba(78, 108, 52, 0.28)',
    'rgba(46, 68, 33, 0.30)',
    'rgba(82, 74, 48, 0.18)',
    'rgba(62, 90, 44, 0.26)',
    'rgba(102, 122, 62, 0.20)',
    'rgba(52, 74, 38, 0.24)',
  ];
  for (let i = 0; i < 140; i++) {
    const x = (Math.sin(i * 17.13 + 0.6) * 0.5 + 0.5) * size;
    const y = (Math.cos(i * 31.71 + 2.2) * 0.5 + 0.5) * size;
    const r = 24 + (i % 56);
    drawWrappedRadial(cCtx, x, y, r, patches[i % patches.length], 'rgba(0,0,0,0)');
    drawWrappedRadial(
      bCtx,
      x,
      y,
      r,
      i % 2 === 0 ? 'rgba(154,154,154,0.14)' : 'rgba(102,102,102,0.14)',
      'rgba(128,128,128,0)'
    );
  }

  for (let i = 0; i < 5500; i++) {
    const x = (Math.sin(i * 12.9898 + 1.3) * 0.5 + 0.5) * size;
    const y = (Math.cos(i * 78.233 + 3.7) * 0.5 + 0.5) * size;
    const len = 3 + (i % 6);
    const lean = ((i % 7) - 3) * 0.6;

    const strokeCol =
      i % 5 === 0
        ? 'rgba(114, 140, 70, 0.42)'
        : i % 5 === 1
        ? 'rgba(46, 68, 33, 0.45)'
        : i % 5 === 2
        ? 'rgba(72, 100, 48, 0.42)'
        : i % 5 === 3
        ? 'rgba(84, 74, 50, 0.26)'
        : 'rgba(130, 152, 80, 0.30)';

    cCtx.strokeStyle = strokeCol;
    cCtx.lineWidth = 1.2;

    const drawStroke = (ox: number, oy: number) => {
      cCtx.beginPath();
      cCtx.moveTo(x + ox, y + oy);
      cCtx.lineTo(x + ox + lean, y + oy - len);
      cCtx.stroke();
    };
    drawStroke(0, 0);
    if (y - len < 0) drawStroke(0, size);
    if (x + lean < 0) drawStroke(size, 0);
    if (x + lean > size) drawStroke(-size, 0);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(8, 6);
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(8, 6);
  bumpMap.generateMipmaps = true;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;

  cachedMeadowPbr = { map, bumpMap };
  return cachedMeadowPbr;
}

export function createGrassClumpTexture(): THREE.CanvasTexture {
  if (cachedGrassClumpTex) return cachedGrassClumpTex;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const hash = (n: number) => {
    const s = Math.sin(n * 91.7 + 17.3) * 43758.5453;
    return s - Math.floor(s);
  };

  for (let i = 0; i < 24; i++) {
    const r1 = hash(i * 2.3 + 4.1);
    const r2 = hash(i * 4.7 + 1.9);
    const baseX = 18 + (i / 23) * 220 + (r1 - 0.5) * 10;
    const height = 62 + r2 * 78;
    const bend = (r1 - 0.5) * 52 + (baseX - 128) * 0.22;
    const baseW = 9 + r2 * 5;

    const grad = ctx.createLinearGradient(baseX, size, baseX + bend, size - height);
    grad.addColorStop(0.0, '#3A5229');
    grad.addColorStop(0.55, '#4A6834');
    grad.addColorStop(1.0, '#628342');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(baseX - baseW * 0.5, size);
    ctx.quadraticCurveTo(
      baseX + bend * 0.35 - baseW * 0.25,
      size - height * 0.5,
      baseX + bend,
      size - height
    );
    ctx.quadraticCurveTo(
      baseX + bend * 0.35 + baseW * 0.25,
      size - height * 0.5,
      baseX + baseW * 0.5,
      size
    );
    ctx.closePath();
    ctx.fill();
  }

  for (let i = 0; i < 30; i++) {
    const r1 = hash(i * 1.7 + 0.5);
    const r2 = hash(i * 3.1 + 2.4);
    const r3 = hash(i * 5.9 + 4.1);

    const baseX = 22 + (i / 29) * 212 + (r1 - 0.5) * 14;
    const height = 104 + r2 * 136;
    const bend = (r3 - 0.5) * 86 + (baseX - 128) * 0.32;
    const baseW = 6.5 + r1 * 4.5;

    const grad = ctx.createLinearGradient(baseX, size, baseX + bend, size - height);
    grad.addColorStop(0.0, '#3F5A2E');
    grad.addColorStop(0.32, i % 4 === 0 ? '#4E7037' : '#53763B');
    grad.addColorStop(0.72, i % 5 === 0 ? '#77984C' : '#6D8F47');
    grad.addColorStop(1.0, i % 6 === 0 ? '#A8B76C' : '#90AC5C');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(baseX - baseW * 0.5, size);
    ctx.quadraticCurveTo(
      baseX + bend * 0.38 - baseW * 0.24,
      size - height * 0.55,
      baseX + bend,
      size - height
    );
    ctx.quadraticCurveTo(
      baseX + bend * 0.38 + baseW * 0.24,
      size - height * 0.55,
      baseX + baseW * 0.5,
      size
    );
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedGrassClumpTex = tex;
  return tex;
}

export function createBarkPbr(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  if (cachedBarkPbr) return cachedBarkPbr;

  const size = 512;
  const cCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  cCanvas.width = bCanvas.width = size;
  cCanvas.height = bCanvas.height = size;

  const ctx = cCanvas.getContext('2d')!;
  const bCtx = bCanvas.getContext('2d')!;

  const hash = (n: number) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };

  ctx.fillStyle = '#3C2E24';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#6A6A6A';
  bCtx.fillRect(0, 0, size, size);

  const drawWrappedPlate = (
    cx: number,
    cy: number,
    rw: number,
    rh: number,
    tilt: number,
    fillColor: string,
    edgeColor: string,
    bumpVal: number
  ) => {
    for (let ox = -1; ox <= 1; ox++) {
      const px = cx + ox * size;
      if (px + rw * 2 < 0 || px - rw * 2 > size) continue;
      for (let oy = -1; oy <= 1; oy++) {
        const py = cy + oy * size;
        if (py + rh * 2 < 0 || py - rh * 2 > size) continue;

        const drawPath = (targetCtx: CanvasRenderingContext2D) => {
          targetCtx.save();
          targetCtx.translate(px, py);
          targetCtx.rotate(tilt);
          targetCtx.beginPath();
          targetCtx.moveTo(0, -rh);
          targetCtx.bezierCurveTo(rw * 0.9, -rh * 0.65, rw * 1.05, rh * 0.45, rw * 0.15, rh);
          targetCtx.bezierCurveTo(-rw * 0.85, rh * 0.72, -rw * 1.0, -rh * 0.4, 0, -rh);
          targetCtx.closePath();
        };

        drawPath(ctx);
        ctx.fillStyle = fillColor;
        ctx.fill();
        ctx.strokeStyle = edgeColor;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();

        drawPath(bCtx);
        const bv = Math.max(60, Math.min(205, bumpVal));
        bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bCtx.fill();
        bCtx.strokeStyle = '#3B3B3B';
        bCtx.lineWidth = 2.6;
        bCtx.stroke();
        bCtx.restore();
      }
    }
  };

  const platePalette = [
    '#4A3B2F',
    '#534336',
    '#43352A',
    '#5A4A3C',
    '#3E3026',
    '#4E4034',
    '#57483B',
  ];

  for (let i = 0; i < 210; i++) {
    const x = hash(i * 1.73 + 0.4) * size;
    const y = hash(i * 2.91 + 1.8) * size;
    const rw = 10 + hash(i * 4.17 + 0.9) * 18;
    const rh = 34 + hash(i * 5.63 + 2.1) * 58;
    const tilt = (hash(i * 7.21 + 3.3) - 0.5) * 0.22;
    const fillCol = platePalette[Math.floor(hash(i * 9.13) * platePalette.length)];
    const bumpVal = 118 + Math.round(hash(i * 11.41) * 48);

    drawWrappedPlate(
      x,
      y,
      rw,
      rh,
      tilt,
      fillCol,
      'rgba(24, 17, 12, 0.44)',
      bumpVal
    );
  }

  for (let i = 0; i < 48; i++) {
    let x = hash(i * 3.17 + 7.2) * size;
    let y = hash(i * 6.41 + 1.5) * size;
    const steps = 6 + Math.floor(hash(i * 8.11) * 7);
    const width = 1.6 + hash(i * 2.59) * 2.6;

    const pts: { x: number; y: number }[] = [{ x, y }];
    for (let s = 1; s <= steps; s++) {
      x += (hash(i * 19.3 + s * 4.7) - 0.5) * 16;
      y += 14 + hash(i * 13.7 + s * 6.1) * 20;
      pts.push({ x, y });
    }

    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        ctx.strokeStyle = 'rgba(22, 15, 10, 0.56)';
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        pts.forEach((pt, idx) => {
          const px = pt.x + ox * size;
          const py = pt.y + oy * size;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();

        bCtx.strokeStyle = 'rgba(42, 42, 42, 0.65)';
        bCtx.lineWidth = width + 0.8;
        bCtx.lineCap = 'round';
        bCtx.lineJoin = 'round';
        bCtx.beginPath();
        pts.forEach((pt, idx) => {
          const px = pt.x + ox * size;
          const py = pt.y + oy * size;
          if (idx === 0) bCtx.moveTo(px, py);
          else bCtx.lineTo(px, py);
        });
        bCtx.stroke();
      }
    }
  }

  for (let i = 0; i < 60; i++) {
    const x = hash(i * 14.3 + 2.1) * size;
    const y = hash(i * 21.7 + 5.4) * size;
    const r = 10 + hash(i * 7.8) * 22;
    const isMoss = i % 4 === 0;
    const col = isMoss ? 'rgba(74, 86, 56, 0.14)' : 'rgba(98, 84, 70, 0.14)';
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const px = x + ox * size;
        const py = y + oy * size;
        if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
        const g = ctx.createRadialGradient(px, py, 1, px, py, r);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  for (let i = 0; i < 3200; i++) {
    const x = hash(i * 12.9898 + 1.1) * size;
    const y = hash(i * 78.233 + 3.9) * size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(26, 18, 12, 0.16)' : 'rgba(132, 114, 96, 0.1)';
    ctx.fillRect(x, y, 2, 3);
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.5, 2.5);
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1.5, 2.5);
  bumpMap.generateMipmaps = true;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;

  cachedBarkPbr = { map, bumpMap };
  return cachedBarkPbr;
}

export function createLeafSprigTexture(): THREE.CanvasTexture {
  if (cachedLeafSprigTex) return cachedLeafSprigTex;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  ctx.scale(0.5, 0.5);

  const hash = (n: number) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };

  const subLobes = [
    { x: 256, y: 258, r: 145 },
    { x: 162, y: 215, r: 112 },
    { x: 348, y: 222, r: 112 },
    { x: 258, y: 152, r: 108 },
    { x: 185, y: 332, r: 100 },
    { x: 332, y: 328, r: 100 },
  ];

  const drawSoftLeaf = (
    x: number,
    y: number,
    len: number,
    wid: number,
    angle: number,
    c1: string,
    c2: string
  ) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const grad = ctx.createLinearGradient(0, len * 0.45, 0, -len * 0.55);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, len * 0.48);
    ctx.bezierCurveTo(-wid * 0.95, len * 0.16, -wid * 0.88, -len * 0.28, 0, -len * 0.52);
    ctx.bezierCurveTo(wid * 0.88, -len * 0.28, wid * 0.95, len * 0.16, 0, len * 0.48);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  };

  const innerPalette: [string, string][] = [
    ['#294B24', '#396530'],
    ['#244320', '#345C2C'],
    ['#2E5328', '#417036'],
  ];
  const midPalette: [string, string][] = [
    ['#396531', '#568641'],
    ['#417036', '#61934A'],
    ['#345C2C', '#4F7E3D'],
  ];
  const outerPalette: [string, string][] = [
    ['#4E7D3C', '#78A858'],
    ['#578742', '#86B464'],
    ['#477438', '#6FA051'],
  ];

  for (let i = 0; i < 150; i++) {
    const tier = i < 55 ? 0 : i < 110 ? 1 : 2;
    const lobe = subLobes[i % subLobes.length];

    const r1 = hash(i * 1.93 + 0.7);
    const r2 = hash(i * 3.71 + 2.3);
    const r3 = hash(i * 6.13 + 4.9);
    const r4 = hash(i * 8.47 + 1.5);

    const theta = r1 * Math.PI * 2;
    const distScale = tier === 0 ? 0.62 : tier === 1 ? 0.86 : 1.02;
    const dist = Math.sqrt(r2) * lobe.r * distScale;

    const lx = lobe.x + Math.cos(theta) * dist;
    const ly = lobe.y + Math.sin(theta) * dist * 0.92;

    const outwardAngle =
      Math.atan2(ly - 256, lx - 256) + Math.PI * 0.5 + (r3 - 0.5) * 1.65;
    const leafLen = (tier === 0 ? 40 : tier === 1 ? 34 : 27) + r4 * 14;
    const leafWid = leafLen * (0.52 + r2 * 0.16);

    const pal = tier === 0 ? innerPalette : tier === 1 ? midPalette : outerPalette;
    const [c1, c2] = pal[i % pal.length];
    drawSoftLeaf(lx, ly, leafLen, leafWid, outwardAngle, c1, c2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  cachedLeafSprigTex = tex;
  return tex;
}

export function createDriftingLeafTexture(): THREE.CanvasTexture {
  if (cachedDriftingLeafTex) return cachedDriftingLeafTex;

  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createLinearGradient(12, 54, 52, 10);
  grad.addColorStop(0, '#6F8E47');
  grad.addColorStop(0.55, '#9EB45D');
  grad.addColorStop(1, '#C5B86A');
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(32, 56);
  ctx.bezierCurveTo(10, 40, 12, 18, 32, 6);
  ctx.bezierCurveTo(52, 18, 54, 40, 32, 56);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedDriftingLeafTex = tex;
  return tex;
}

export function createSunTexture(): THREE.CanvasTexture {
  if (cachedSunTex) return cachedSunTex;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = 128;
  const cy = 128;

  ctx.clearRect(0, 0, size, size);

  const glow = ctx.createRadialGradient(cx, cy, 9, cx, cy, 125);
  glow.addColorStop(0.0, 'rgba(255, 254, 246, 1.0)');
  glow.addColorStop(0.11, 'rgba(255, 250, 232, 0.96)');
  glow.addColorStop(0.16, 'rgba(255, 236, 192, 0.55)');
  glow.addColorStop(0.28, 'rgba(255, 218, 152, 0.24)');
  glow.addColorStop(0.48, 'rgba(255, 204, 132, 0.09)');
  glow.addColorStop(0.74, 'rgba(255, 196, 124, 0.025)');
  glow.addColorStop(1.0, 'rgba(255, 196, 124, 0.0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, 21);
  core.addColorStop(0.0, 'rgba(255, 255, 252, 1.0)');
  core.addColorStop(0.72, 'rgba(255, 252, 238, 0.98)');
  core.addColorStop(0.92, 'rgba(255, 244, 214, 0.55)');
  core.addColorStop(1.0, 'rgba(255, 240, 200, 0.0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx, cy, 21, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSunTex = tex;
  return tex;
}

export function createMoonTexture(): THREE.CanvasTexture {
  if (cachedMoonTex) return cachedMoonTex;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = 128;
  const cy = 128;

  ctx.clearRect(0, 0, size, size);

  const halo = ctx.createRadialGradient(cx, cy, 21, cx, cy, 124);
  halo.addColorStop(0.0, 'rgba(225, 238, 255, 0.42)');
  halo.addColorStop(0.2, 'rgba(195, 218, 252, 0.2)');
  halo.addColorStop(0.45, 'rgba(165, 196, 245, 0.075)');
  halo.addColorStop(0.75, 'rgba(145, 180, 238, 0.018)');
  halo.addColorStop(1.0, 'rgba(145, 180, 238, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  const moonR = 32;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, moonR, 0, Math.PI * 2);
  ctx.clip();

  const base = ctx.createRadialGradient(cx - 8, cy - 8, 4, cx, cy, moonR + 3);
  base.addColorStop(0, '#FFFDF7');
  base.addColorStop(0.68, '#E6EBF3');
  base.addColorStop(1, '#BAC5D6');
  ctx.fillStyle = base;
  ctx.fillRect(cx - moonR - 2, cy - moonR - 2, moonR * 2 + 4, moonR * 2 + 4);

  const maria = [
    { x: -8, y: -6, r: 10, a: 0.17 },
    { x: 7, y: -8, r: 8, a: 0.15 },
    { x: 5, y: 6, r: 10, a: 0.16 },
    { x: -11, y: 8, r: 7, a: 0.13 },
  ];
  maria.forEach((m) => {
    const mg = ctx.createRadialGradient(cx + m.x, cy + m.y, 1, cx + m.x, cy + m.y, m.r);
    mg.addColorStop(0, `rgba(98, 112, 134, ${m.a})`);
    mg.addColorStop(1, 'rgba(98, 112, 134, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(cx + m.x, cy + m.y, m.r, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedMoonTex = tex;
  return tex;
}

export function createSoftShadowTexture(): THREE.CanvasTexture {
  if (cachedSoftShadowTex) return cachedSoftShadowTex;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(14, 28, 16, 0.55)');
  grad.addColorStop(0.55, 'rgba(14, 28, 16, 0.22)');
  grad.addColorStop(1, 'rgba(14, 28, 16, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  cachedSoftShadowTex = tex;
  return tex;
}

export function createCloudTexture(variant = 0): THREE.CanvasTexture {
  const key = variant % 3;
  const cached = cachedCloudTexMap.get(key);
  if (cached) return cached;

  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const presets: {
    x: number;
    y: number;
    rx: number;
    ry: number;
    bright: number;
    alpha: number;
  }[][] = [
    [
      { x: 140, y: 154, rx: 95, ry: 42, bright: 215, alpha: 0.42 },
      { x: 245, y: 152, rx: 135, ry: 48, bright: 210, alpha: 0.5 },
      { x: 365, y: 156, rx: 95, ry: 40, bright: 215, alpha: 0.4 },
      { x: 195, y: 122, rx: 86, ry: 56, bright: 246, alpha: 0.55 },
      { x: 278, y: 108, rx: 98, ry: 66, bright: 255, alpha: 0.62 },
      { x: 345, y: 130, rx: 74, ry: 48, bright: 244, alpha: 0.5 },
      { x: 118, y: 144, rx: 64, ry: 34, bright: 238, alpha: 0.35 },
      { x: 404, y: 148, rx: 62, ry: 32, bright: 235, alpha: 0.32 },
    ],
    [
      { x: 130, y: 158, rx: 105, ry: 36, bright: 212, alpha: 0.38 },
      { x: 265, y: 156, rx: 150, ry: 42, bright: 208, alpha: 0.46 },
      { x: 385, y: 160, rx: 92, ry: 34, bright: 214, alpha: 0.36 },
      { x: 215, y: 132, rx: 92, ry: 44, bright: 250, alpha: 0.52 },
      { x: 315, y: 126, rx: 95, ry: 48, bright: 255, alpha: 0.56 },
      { x: 165, y: 142, rx: 72, ry: 36, bright: 242, alpha: 0.42 },
    ],
    [
      { x: 160, y: 152, rx: 112, ry: 46, bright: 205, alpha: 0.46 },
      { x: 290, y: 154, rx: 132, ry: 46, bright: 202, alpha: 0.5 },
      { x: 195, y: 114, rx: 84, ry: 62, bright: 252, alpha: 0.6 },
      { x: 268, y: 98, rx: 92, ry: 68, bright: 255, alpha: 0.64 },
      { x: 348, y: 122, rx: 82, ry: 52, bright: 246, alpha: 0.54 },
      { x: 108, y: 144, rx: 68, ry: 36, bright: 232, alpha: 0.34 },
      { x: 408, y: 146, rx: 68, ry: 34, bright: 232, alpha: 0.32 },
    ],
  ];

  const puffs = presets[key];

  puffs.forEach((p) => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1, p.ry / p.rx);
    const g = ctx.createRadialGradient(0, -p.rx * 0.16, p.rx * 0.08, 0, 0, p.rx);
    g.addColorStop(
      0,
      `rgba(${p.bright}, ${p.bright}, ${Math.min(255, p.bright + 4)}, ${p.alpha})`
    );
    g.addColorStop(
      0.55,
      `rgba(${Math.max(175, p.bright - 18)}, ${Math.max(180, p.bright - 14)}, ${Math.max(
        190,
        p.bright - 8
      )}, ${p.alpha * 0.65})`
    );
    g.addColorStop(1, 'rgba(220, 226, 236, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, p.rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  ctx.globalCompositeOperation = 'destination-out';
  const bottomFade = ctx.createLinearGradient(0, 178, 0, 232);
  bottomFade.addColorStop(0, 'rgba(0,0,0,0)');
  bottomFade.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = bottomFade;
  ctx.fillRect(0, 178, w, 78);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedCloudTexMap.set(key, tex);
  return tex;
}