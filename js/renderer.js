/* ==========================================================================
   High-Resolution Canvas 2D Renderer — Lacre Studio v2.0
   12 Editorial Templates · 16 Vector Emblems · 4 Font Pairings · 6 Color Moods
   ========================================================================== */

import {
  getTemplateById,
  getFormatById,
  getFilterById,
  getOccasionById,
  getFontPairingById,
  resolveTemplatePalette,
  resolveSealStyle,
} from './templates.js';
import {
  createFoilStyle,
  drawSurfacePattern,
  drawEventMetaBar,
  drawPlacedStickers,
} from './stickers.js';

let cachedGrainPattern = null;
let activeRenderState = null;

// In-memory cache & async preloader for Boutique Illustrated Card Artworks
const artworkCache = new Map();

export function preloadArtwork(src) {
  if (!src) return Promise.resolve(null);
  const existing = artworkCache.get(src);
  if (existing && existing.status === 'loaded') {
    return Promise.resolve(existing.img);
  }
  if (existing && existing.promise) {
    return existing.promise;
  }
  const img = new Image();
  img.decoding = 'async';
  const entry = { status: 'loading', img, promise: null };
  entry.promise = new Promise((resolve) => {
    img.onload = () => {
      entry.status = 'loaded';
      resolve(img);
    };
    img.onerror = () => {
      entry.status = 'error';
      resolve(null);
    };
  });
  artworkCache.set(src, entry);
  img.src = src;
  return entry.promise;
}

function getArtworkImage(src, onReady) {
  if (!src) return null;
  const existing = artworkCache.get(src);
  if (existing && existing.status === 'loaded') {
    return existing.img;
  }
  preloadArtwork(src).then((img) => {
    if (img && typeof onReady === 'function') onReady(img);
  });
  return null;
}

function getGrainPattern(ctx) {
  if (cachedGrainPattern) return cachedGrainPattern;
  const tile = document.createElement('canvas');
  tile.width = 160;
  tile.height = 160;
  const gctx = tile.getContext('2d');
  const img = gctx.createImageData(tile.width, tile.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = 120 + Math.floor(Math.random() * 135);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
    d[i + 3] = 10;
  }
  gctx.putImageData(img, 0, 0);
  cachedGrainPattern = ctx.createPattern(tile, 'repeat');
  return cachedGrainPattern;
}

function getInitials(sender) {
  const clean = (sender || 'L').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase() || 'LS';
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function archPath(ctx, x, y, w, h) {
  const r = w / 2;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.arc(x + r, y + r, r, Math.PI, 0, false);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

function tracePhotoFramePath(ctx, frameId, defaultShape, x, y, w, h, radius = 14) {
  const shape = !frameId || frameId === 'auto' ? defaultShape : frameId;
  if (shape === 'arch') {
    archPath(ctx, x, y, w, h);
  } else if (shape === 'circle') {
    const r = Math.min(w, h) / 2;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, r, 0, Math.PI * 2);
    ctx.closePath();
  } else {
    roundRectPath(ctx, x, y, w, h, radius);
  }
}

function wrapLines(ctx, text, maxWidth, maxLines = 7) {
  const clean = (text || '').trim();
  if (!clean) return [];
  const paragraphs = clean.split(/\n+/);
  const lines = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = word;
      }
      if (lines.length >= maxLines) break;
    }
    if (current && lines.length < maxLines) lines.push(current);
    if (lines.length >= maxLines) break;
  }
  return lines.slice(0, maxLines);
}

function drawTrackedText(ctx, text, x, y, letterSpacing = 0) {
  const str = String(text || '');
  if (!letterSpacing) {
    ctx.fillText(str, x, y);
    return;
  }
  const chars = [...str];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth = widths.reduce((a, b) => a + b, 0) + letterSpacing * Math.max(chars.length - 1, 0);

  let cursorX = x;
  if (ctx.textAlign === 'center') cursorX = x - totalWidth / 2;
  else if (ctx.textAlign === 'right') cursorX = x - totalWidth;

  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursorX, y);
    cursorX += widths[i] + letterSpacing;
  }
  ctx.textAlign = prevAlign;
}

function fitTitleFontSize(ctx, text, fontFamily, baseSize, maxWidth, weight = 600) {
  const userScale = activeRenderState && activeRenderState.titleScale ? activeRenderState.titleScale : 1;
  let size = Math.round(baseSize * userScale);
  while (size > 34) {
    ctx.font = `${weight} ${size}px ${fontFamily}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 4;
  }
  return size;
}

function formatDisplayTitle(rawTitle, occ) {
  const base = rawTitle || occ.defaultContent.title;
  return activeRenderState && activeRenderState.titleUppercase ? base.toUpperCase() : base;
}

function deckleRectPath(ctx, x, y, w, h, amp = 5.5) {
  const step = 18;
  ctx.beginPath();
  let seed = 1337;
  const jitter = () => {
    seed = (seed * 16807) % 2147483647;
    return (((seed - 1) / 2147483646) - 0.5) * 2 * amp;
  };
  ctx.moveTo(x, y);
  for (let px = x + step; px < x + w; px += step) ctx.lineTo(px, y + jitter());
  ctx.lineTo(x + w, y);
  for (let py = y + step; py < y + h; py += step) ctx.lineTo(x + w + jitter(), py);
  ctx.lineTo(x + w, y + h);
  for (let px = x + w - step; px > x; px -= step) ctx.lineTo(px, y + h + jitter());
  ctx.lineTo(x, y + h);
  for (let py = y + h - step; py > y; py -= step) ctx.lineTo(x + jitter(), py);
  ctx.closePath();
}

/* ==========================================================================
   16 Crisp Vector Emblems
   ========================================================================== */

export function drawEmblem(ctx, emblemId, cx, cy, radius, color, secondaryColor, sender) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const lw = Math.max(2, radius * 0.055);
  ctx.lineWidth = lw;

  if (emblemId === 'star') {
    ctx.beginPath();
    const spikes = 8;
    for (let i = 0; i < spikes * 2; i++) {
      const isLong = i % 4 === 0;
      const isMed = i % 2 === 0 && !isLong;
      const r = isLong ? radius : isMed ? radius * 0.62 : radius * 0.2;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * radius * 0.88, Math.sin(a) * radius * 0.88, radius * 0.055, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (emblemId === 'cake') {
    const baseW = radius * 1.16;
    const baseH = radius * 0.42;
    const topW = radius * 0.78;
    const topH = radius * 0.34;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.82, radius * 0.62);
    ctx.lineTo(radius * 0.82, radius * 0.62);
    ctx.stroke();
    roundRectPath(ctx, -baseW / 2, radius * 0.16, baseW, baseH, radius * 0.08);
    ctx.fill();
    roundRectPath(ctx, -topW / 2, -radius * 0.22, topW, topH, radius * 0.08);
    ctx.fill();
    ctx.strokeStyle = secondaryColor || '#ffffff';
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(-topW / 2 + radius * 0.06, radius * 0.14);
    ctx.lineTo(topW / 2 - radius * 0.06, radius * 0.14);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.fillRect(-radius * 0.055, -radius * 0.54, radius * 0.11, radius * 0.32);
    ctx.fillStyle = secondaryColor || color;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.92);
    ctx.quadraticCurveTo(radius * 0.18, -radius * 0.68, 0, -radius * 0.58);
    ctx.quadraticCurveTo(-radius * 0.18, -radius * 0.68, 0, -radius * 0.92);
    ctx.closePath();
    ctx.fill();
    for (const [dx, dy] of [[-radius * 0.62, -radius * 0.48], [radius * 0.62, -radius * 0.48]]) {
      ctx.beginPath();
      ctx.arc(dx, dy, radius * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (emblemId === 'heart') {
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.96, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    const s = radius * 0.72;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.85);
    ctx.bezierCurveTo(-s * 1.18, s * 0.18, -s * 1.05, -s * 0.82, 0, -s * 0.25);
    ctx.bezierCurveTo(s * 1.05, -s * 0.82, s * 1.18, s * 0.18, 0, s * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = secondaryColor || '#ffffff';
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(-s * 0.26, -s * 0.22, radius * 0.07, 0, Math.PI * 2);
    ctx.fill();
  } else if (emblemId === 'laurel') {
    const r = radius * 0.78;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        r,
        side === -1 ? Math.PI * 0.62 : Math.PI * 0.38,
        side === -1 ? Math.PI * 1.38 : -Math.PI * 0.38,
        side === 1
      );
      ctx.stroke();
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const angle = side === -1 ? Math.PI * (0.68 + t * 0.64) : Math.PI * (0.32 - t * 0.64);
        ctx.save();
        ctx.translate(Math.cos(angle) * r, Math.sin(angle) * r);
        ctx.rotate(angle + (side === -1 ? -0.45 : 0.45));
        ctx.beginPath();
        ctx.ellipse(0, 0, radius * 0.085, radius * 0.21, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.fillStyle = secondaryColor || color;
    const st = radius * 0.34;
    ctx.beginPath();
    ctx.moveTo(0, -st);
    ctx.quadraticCurveTo(0, 0, st, 0);
    ctx.quadraticCurveTo(0, 0, 0, st);
    ctx.quadraticCurveTo(0, 0, -st, 0);
    ctx.quadraticCurveTo(0, 0, 0, -st);
    ctx.closePath();
    ctx.fill();
  } else if (emblemId === 'spark') {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const innerR = i % 2 === 0 ? radius * 0.24 : radius * 0.38;
      const outerR = i % 2 === 0 ? radius * 0.94 : radius * 0.68;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
      ctx.lineTo(Math.cos(a) * outerR, Math.sin(a) * outerR);
      ctx.stroke();
    }
    ctx.fillStyle = secondaryColor || color;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (emblemId === 'wreath') {
    const r = radius * 0.76;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.translate(0, -r);
      ctx.rotate(0.55);
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 0.09, radius * 0.21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = secondaryColor || '#b9313b';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.25;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, radius * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (emblemId === 'snowflake') {
    ctx.lineWidth = Math.max(2.4, radius * 0.07);
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -radius * 0.92);
      ctx.stroke();
      for (const frac of [0.42, 0.72]) {
        const y = -radius * frac;
        const arm = radius * (frac === 0.42 ? 0.25 : 0.18);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(-arm * 0.85, y - arm * 0.75);
        ctx.moveTo(0, y);
        ctx.lineTo(arm * 0.85, y - arm * 0.75);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.12, 0, Math.PI * 2);
    ctx.fill();
  } else if (emblemId === 'flower') {
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.beginPath();
      ctx.ellipse(0, -radius * 0.44, radius * 0.24, radius * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = secondaryColor || '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (emblemId === 'trophy') {
    // Minimalist prestige cup
    ctx.beginPath();
    ctx.moveTo(-radius * 0.56, -radius * 0.62);
    ctx.lineTo(radius * 0.56, -radius * 0.62);
    ctx.quadraticCurveTo(radius * 0.52, radius * 0.18, 0, radius * 0.28);
    ctx.quadraticCurveTo(-radius * 0.52, radius * 0.18, -radius * 0.56, -radius * 0.62);
    ctx.closePath();
    ctx.fill();
    // Handles
    ctx.lineWidth = Math.max(2.5, radius * 0.08);
    ctx.beginPath();
    ctx.arc(-radius * 0.56, -radius * 0.26, radius * 0.26, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(radius * 0.56, -radius * 0.26, radius * 0.26, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();
    // Stem & base
    ctx.fillRect(-radius * 0.11, radius * 0.24, radius * 0.22, radius * 0.36);
    roundRectPath(ctx, -radius * 0.42, radius * 0.56, radius * 0.84, radius * 0.18, radius * 0.06);
    ctx.fill();
  } else if (emblemId === 'infinity') {
    ctx.lineWidth = Math.max(3, radius * 0.1);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(radius * 0.32, -radius * 0.58, radius * 0.96, -radius * 0.52, radius * 0.92, 0);
    ctx.bezierCurveTo(radius * 0.88, radius * 0.52, radius * 0.32, radius * 0.58, 0, 0);
    ctx.bezierCurveTo(-radius * 0.32, -radius * 0.58, -radius * 0.96, -radius * 0.52, -radius * 0.92, 0);
    ctx.bezierCurveTo(-radius * 0.88, radius * 0.52, -radius * 0.32, radius * 0.58, 0, 0);
    ctx.stroke();
    ctx.fillStyle = secondaryColor || color;
    ctx.beginPath();
    ctx.arc(0, -radius * 0.52, radius * 0.08, 0, Math.PI * 2);
    ctx.fill();
  } else if (emblemId === 'plane') {
    // Sleek editorial paper/jet plane + dotted arc
    ctx.globalAlpha = 0.4;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.86, Math.PI * 0.7, Math.PI * 1.9);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.rotate(-0.35);
    ctx.beginPath();
    ctx.moveTo(radius * 0.72, 0);
    ctx.lineTo(-radius * 0.58, -radius * 0.42);
    ctx.lineTo(-radius * 0.28, 0);
    ctx.lineTo(-radius * 0.58, radius * 0.42);
    ctx.closePath();
    ctx.fill();
  } else if (emblemId === 'music') {
    ctx.lineWidth = Math.max(3, radius * 0.09);
    ctx.beginPath();
    ctx.moveTo(-radius * 0.26, radius * 0.42);
    ctx.lineTo(-radius * 0.26, -radius * 0.52);
    ctx.lineTo(radius * 0.48, -radius * 0.68);
    ctx.lineTo(radius * 0.48, radius * 0.26);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-radius * 0.42, radius * 0.44, radius * 0.22, radius * 0.16, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(radius * 0.32, radius * 0.28, radius * 0.22, radius * 0.16, -0.35, 0, Math.PI * 2);
    ctx.fill();
  } else if (emblemId === 'sun') {
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.42, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r1 = radius * 0.56;
      const r2 = i % 2 === 0 ? radius * 0.94 : radius * 0.76;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
      ctx.stroke();
    }
  } else if (emblemId === 'bouquet') {
    // Three botanical stems meeting with ribbon
    for (const rot of [-0.36, 0, 0.36]) {
      ctx.save();
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(0, radius * 0.78);
      ctx.lineTo(0, -radius * 0.46);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-radius * 0.15, 0, radius * 0.08, radius * 0.18, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(radius * 0.15, -radius * 0.12, radius * 0.08, radius * 0.18, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = secondaryColor || color;
      ctx.beginPath();
      ctx.arc(0, -radius * 0.56, radius * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.restore();
    }
    ctx.beginPath();
    ctx.moveTo(-radius * 0.24, radius * 0.44);
    ctx.lineTo(radius * 0.24, radius * 0.44);
    ctx.stroke();
  } else if (emblemId === 'butterfly') {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.08);
      ctx.bezierCurveTo(radius * 0.55, -radius * 0.88, radius * 1.05, -radius * 0.15, radius * 0.18, radius * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.82;
      ctx.beginPath();
      ctx.moveTo(0, radius * 0.06);
      ctx.bezierCurveTo(radius * 0.78, radius * 0.16, radius * 0.62, radius * 0.82, radius * 0.06, radius * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = secondaryColor || color;
    roundRectPath(ctx, -radius * 0.06, -radius * 0.44, radius * 0.12, radius * 0.86, radius * 0.06);
    ctx.fill();
  } else if (emblemId === 'pine') {
    const layers = [
      { top: -radius * 0.88, base: -radius * 0.16, w: radius * 0.44 },
      { top: -radius * 0.42, base: radius * 0.3, w: radius * 0.64 },
      { top: -radius * 0.02, base: radius * 0.72, w: radius * 0.84 },
    ];
    for (const l of layers) {
      ctx.beginPath();
      ctx.moveTo(0, l.top);
      ctx.lineTo(l.w, l.base);
      ctx.lineTo(-l.w, l.base);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillRect(-radius * 0.11, radius * 0.72, radius * 0.22, radius * 0.22);
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.76, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.font = `600 ${Math.round(radius * 0.78)}px "Cormorant Garamond", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getInitials(sender), 0, radius * 0.04);
  }

  ctx.restore();
}

/* ---------- Shared Visual Helpers ---------- */

function drawPhotoCover(ctx, img, x, y, w, h, zoom = 1, offsetY = 0, filterCss = '') {
  const iw = img ? (img.videoWidth || img.naturalWidth || img.width || 0) : 0;
  const ih = img ? (img.videoHeight || img.naturalHeight || img.height || 0) : 0;
  if (!iw || !ih) return;
  const boxRatio = w / h;
  const imgRatio = iw / ih;

  let drawW, drawH;
  if (imgRatio > boxRatio) {
    drawH = h * zoom;
    drawW = drawH * imgRatio;
  } else {
    drawW = w * zoom;
    drawH = drawW / imgRatio;
  }

  const offsetX = activeRenderState && typeof activeRenderState.photoOffsetX === 'number' ? activeRenderState.photoOffsetX : 0;
  const maxShiftX = Math.max((drawW - w) / 2, w * 0.22);
  const maxShiftY = Math.max((drawH - h) / 2, h * 0.22);
  const dx = x + (w - drawW) / 2 + (offsetX / 100) * maxShiftX;
  const dy = y + (h - drawH) / 2 + (offsetY / 100) * maxShiftY;

  const bright = activeRenderState && activeRenderState.photoBrightness ? activeRenderState.photoBrightness : 100;
  const contrast = activeRenderState && activeRenderState.photoContrast ? activeRenderState.photoContrast : 100;
  const toneFilter = bright !== 100 || contrast !== 100 ? `brightness(${bright}%) contrast(${contrast}%)` : '';
  const combined = [filterCss && filterCss !== 'none' ? filterCss : '', toneFilter].filter(Boolean).join(' ') || 'none';

  ctx.save();
  ctx.filter = combined;
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
}

function drawStarField(ctx, w, h, count, color, seed = 42, maxRadius = 2.4) {
  let s = seed;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  ctx.save();
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 0.6 + rand() * maxRadius;
    ctx.globalAlpha = 0.16 + rand() * 0.55;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFourPointSparkle(ctx, x, y, size, color, alpha = 0.8) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.quadraticCurveTo(0, 0, size, 0);
  ctx.quadraticCurveTo(0, 0, 0, size);
  ctx.quadraticCurveTo(0, 0, -size, 0);
  ctx.quadraticCurveTo(0, 0, 0, -size);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWaxSeal(ctx, cx, cy, r, state) {
  const seal = resolveSealStyle(state);
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;

  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const wobble = 1 + Math.sin(a * 5) * 0.032 + Math.cos(a * 3) * 0.024;
    const px = cx + Math.cos(a) * r * wobble;
    const py = cy + Math.sin(a) * r * wobble;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r * 1.1);
  grad.addColorStop(0, seal.top);
  grad.addColorStop(1, seal.bottom);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255, 238, 210, 0.34)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.74, 0, Math.PI * 2);
  ctx.stroke();

  drawEmblem(ctx, state.emblemId, cx, cy, r * 0.44, seal.ink, seal.ink, state.sender);
  ctx.restore();
}

/* ==========================================================================
   12 Editorial Template Renderers
   ========================================================================== */

function renderNocheDorada(ctx, w, h, state, photoImg, template, p, fonts, occ) {
  const isStory = state.formatId === 'story';
  const isSquare = state.formatId === 'square';
  const hasPhoto = Boolean(photoImg);

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, p.bgTop);
  bg.addColorStop(1, p.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.32, 40, w * 0.5, h * 0.35, w * 0.72);
  glow.addColorStop(0, p.glow);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  drawStarField(ctx, w, h, 55, p.accent, 107, 2.2);
  const grain = getGrainPattern(ctx);
  if (grain) {
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, w, h);
  }

  const m = 52;
  ctx.strokeStyle = p.accentSoft;
  ctx.lineWidth = 2;
  ctx.strokeRect(m, m, w - m * 2, h - m * 2);
  ctx.strokeStyle = p.accentSoft;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1;
  ctx.strokeRect(m + 14, m + 14, w - (m + 14) * 2, h - (m + 14) * 2);
  ctx.globalAlpha = 1;

  for (const [cx, cy] of [[m + 14, m + 14], [w - m - 14, m + 14], [m + 14, h - m - 14], [w - m - 14, h - m - 14]]) {
    drawFourPointSparkle(ctx, cx, cy, 10, p.accent, 0.75);
  }

  const topY = isStory ? 175 : isSquare ? 120 : 132;
  ctx.fillStyle = p.accent;
  ctx.font = `600 22px ${fonts.body}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, (state.recipient || 'CON TODO CARIÑO').toUpperCase(), w / 2, topY, 6);

  let contentStartY;
  if (hasPhoto) {
    const photoW = isSquare ? 420 : isStory ? 620 : 540;
    const photoH = isSquare ? 340 : isStory ? 640 : 470;
    const px = (w - photoW) / 2;
    const py = topY + (isStory ? 68 : 44);

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'arch', px, py, photoW, photoH, 22);
    ctx.clip();
    drawPhotoCover(ctx, photoImg, px, py, photoW, photoH, state.photoZoom, state.photoOffsetY, getFilterById(state.photoFilterId).css);
    ctx.restore();

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'arch', px, py, photoW, photoH, 22);
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    contentStartY = py + photoH + (isStory ? 92 : isSquare ? 62 : 76);
  } else {
    const emblemY = isStory ? 540 : isSquare ? 315 : 390;
    const emblemR = isStory ? 112 : isSquare ? 78 : 96;
    ctx.save();
    ctx.strokeStyle = p.accentSoft;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(w / 2, emblemY, emblemR * 1.48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([4, 10]);
    ctx.beginPath();
    ctx.arc(w / 2, emblemY, emblemR * 1.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    drawEmblem(ctx, state.emblemId, w / 2, emblemY, emblemR, p.accent, '#f8e6b8', state.sender);
    contentStartY = emblemY + emblemR * 1.72 + (isStory ? 110 : isSquare ? 64 : 84);
  }

  const titleText = formatDisplayTitle(state.title, occ);
  const titleSize = fitTitleFontSize(ctx, titleText, fonts.display, isSquare ? 76 : isStory ? 96 : 86, w - 180, 600);
  ctx.fillStyle = p.textPrimary;
  ctx.font = `600 ${titleSize}px ${fonts.display}`;
  ctx.fillText(titleText, w / 2, contentStartY);

  const divY = contentStartY + (isSquare ? 54 : 64);
  ctx.strokeStyle = p.accentSoft;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 110, divY);
  ctx.lineTo(w / 2 - 20, divY);
  ctx.moveTo(w / 2 + 20, divY);
  ctx.lineTo(w / 2 + 110, divY);
  ctx.stroke();
  drawFourPointSparkle(ctx, w / 2, divY, 7, p.accent, 0.9);

  const bodySize = isSquare ? 28 : isStory ? 33 : 30;
  const lineH = Math.round(bodySize * 1.52);
  ctx.fillStyle = p.textSecondary;
  ctx.font = `400 ${bodySize}px ${fonts.body}`;
  const lines = wrapLines(ctx, state.message, w - 230, hasPhoto ? 5 : 6);
  let textY = divY + (isStory ? 64 : 48);
  for (const line of lines) {
    ctx.fillText(line, w / 2, textY);
    textY += lineH;
  }

  const footerBaseY = h - (isStory ? 150 : 120);
  if (state.sender) {
    ctx.fillStyle = p.accent;
    ctx.font = `600 44px ${fonts.signature}`;
    ctx.fillText(`— ${state.sender}`, w / 2, footerBaseY - 42);
  }
  if (state.footer) {
    ctx.fillStyle = p.textMuted;
    ctx.font = `500 20px ${fonts.body}`;
    drawTrackedText(ctx, state.footer.toUpperCase(), w / 2, footerBaseY + 14, 3);
  }
}

function renderPortadaEditorial(ctx, w, h, state, photoImg, template, p, fonts, occ) {
  const isStory = state.formatId === 'story';
  const isSquare = state.formatId === 'square';
  const hasPhoto = Boolean(photoImg);

  // Full-bleed background: Photo or dramatic editorial studio backdrop
  if (hasPhoto) {
    drawPhotoCover(ctx, photoImg, 0, 0, w, h, state.photoZoom, state.photoOffsetY, getFilterById(state.photoFilterId).css);
    // Top & bottom editorial contrast gradients
    const topFade = ctx.createLinearGradient(0, 0, 0, h * 0.28);
    topFade.addColorStop(0, 'rgba(10, 9, 8, 0.72)');
    topFade.addColorStop(1, 'transparent');
    ctx.fillStyle = topFade;
    ctx.fillRect(0, 0, w, h * 0.28);

    const botFade = ctx.createLinearGradient(0, h * 0.36, 0, h);
    botFade.addColorStop(0, 'transparent');
    botFade.addColorStop(0.55, 'rgba(12, 10, 9, 0.72)');
    botFade.addColorStop(1, 'rgba(10, 9, 8, 0.94)');
    ctx.fillStyle = botFade;
    ctx.fillRect(0, h * 0.36, w, h * 0.64);
  } else {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, p.bgTop);
    bg.addColorStop(1, p.bgBottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w * 0.5, h * 0.36, 30, w * 0.5, h * 0.4, w * 0.78);
    glow.addColorStop(0, p.glow);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const grain = getGrainPattern(ctx);
    if (grain) {
      ctx.fillStyle = grain;
      ctx.fillRect(0, 0, w, h);
    }

    // Monumental translucent emblem centerpiece
    ctx.save();
    ctx.globalAlpha = 0.22;
    drawEmblem(ctx, state.emblemId, w / 2, isStory ? h * 0.36 : h * 0.34, isSquare ? 150 : 190, p.accent, '#ffffff', state.sender);
    ctx.restore();
    drawEmblem(ctx, state.emblemId, w / 2, isStory ? h * 0.36 : h * 0.34, isSquare ? 80 : 102, p.accent, '#fff5dc', state.sender);
  }

  // Editorial magazine masthead rule
  const pad = 64;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, pad + 44);
  ctx.lineTo(w - pad, pad + 44);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.fillStyle = p.accent;
  ctx.font = `700 18px ${fonts.body}`;
  ctx.textAlign = 'left';
  drawTrackedText(ctx, `EDICIÓN · ${occ.label.toUpperCase()}`, pad, pad + 18, 4);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(250, 246, 238, 0.78)';
  drawTrackedText(ctx, 'NO. 01 · 2026', w - pad, pad + 18, 3);

  // Bottom editorial headline & story block
  const bottomMargin = isStory ? 116 : 82;
  const footY = h - bottomMargin;

  // Recipient pill left-aligned
  const recText = (state.recipient || 'PARA TI').toUpperCase();
  const titleText = formatDisplayTitle(state.title, occ);
  const bodySize = isSquare ? 26 : isStory ? 32 : 28;
  ctx.font = `400 ${bodySize}px ${fonts.body}`;
  const lines = wrapLines(ctx, state.message, w - pad * 2, isSquare ? 3 : 4);
  const lineH = Math.round(bodySize * 1.48);
  const msgHeight = lines.length * lineH;

  const msgStartY = footY - 94 - msgHeight;
  const titleY = msgStartY - (isSquare ? 68 : 82);

  ctx.textAlign = 'left';
  ctx.fillStyle = p.accent;
  ctx.font = `700 20px ${fonts.body}`;
  drawTrackedText(ctx, recText, pad, titleY - (isSquare ? 58 : 72), 5);

  const titleSize = fitTitleFontSize(ctx, titleText, fonts.display, isSquare ? 82 : isStory ? 104 : 96, w - pad * 2, 700);
  ctx.fillStyle = p.textPrimary;
  ctx.font = `700 ${titleSize}px ${fonts.display}`;
  ctx.fillText(titleText, pad, titleY);

  // Accent bar
  ctx.fillStyle = p.accent;
  ctx.fillRect(pad, msgStartY - 30, 74, 3);

  ctx.fillStyle = p.textSecondary;
  ctx.font = `400 ${bodySize}px ${fonts.body}`;
  let y = msgStartY;
  for (const line of lines) {
    ctx.fillText(line, pad, y);
    y += lineH;
  }

  // Bottom signature rule
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, footY - 38);
  ctx.lineTo(w - pad, footY - 38);
  ctx.stroke();

  if (state.sender) {
    ctx.fillStyle = p.accent;
    ctx.font = `600 42px ${fonts.signature}`;
    ctx.textAlign = 'left';
    ctx.fillText(`— ${state.sender}`, pad, footY + 6);
  }
  if (state.footer) {
    ctx.fillStyle = p.textMuted;
    ctx.font = `500 18px ${fonts.body}`;
    ctx.textAlign = 'right';
    ctx.fillText(state.footer.toUpperCase(), w - pad, footY + 6);
  }
}

function renderBoletoDorado(ctx, w, h, state, photoImg, template, p, fonts, occ) {
  const isStory = state.formatId === 'story';
  const isSquare = state.formatId === 'square';
  const hasPhoto = Boolean(photoImg);

  // Dark velvet studio stage
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, p.bgTop);
  bg.addColorStop(1, p.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w / 2, h * 0.45, 40, w / 2, h * 0.45, w * 0.72);
  glow.addColorStop(0, p.glow);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  drawStarField(ctx, w, h, 42, p.accent, 505, 1.8);

  // Ticket geometry with semicircular side punch notches
  const tx = isSquare ? 72 : 84;
  const ty = isStory ? 120 : isSquare ? 68 : 82;
  const tw = w - tx * 2;
  const th = h - ty * 2;
  const stubY = ty + th - (isSquare ? 190 : isStory ? 280 : 225);
  const notchR = 26;

  const traceTicket = () => {
    const r = 24;
    ctx.beginPath();
    ctx.moveTo(tx + r, ty);
    ctx.lineTo(tx + tw - r, ty);
    ctx.arcTo(tx + tw, ty, tx + tw, ty + r, r);
    ctx.lineTo(tx + tw, stubY - notchR);
    ctx.arc(tx + tw, stubY, notchR, -Math.PI / 2, Math.PI / 2, true);
    ctx.lineTo(tx + tw, ty + th - r);
    ctx.arcTo(tx + tw, ty + th, tx + tw - r, ty + th, r);
    ctx.lineTo(tx + r, ty + th);
    ctx.arcTo(tx, ty + th, tx, ty + th - r, r);
    ctx.lineTo(tx, stubY + notchR);
    ctx.arc(tx, stubY, notchR, Math.PI / 2, -Math.PI / 2, true);
    ctx.lineTo(tx, ty + r);
    ctx.arcTo(tx, ty, tx + r, ty, r);
    ctx.closePath();
  };

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 20;
  const tGrad = ctx.createLinearGradient(tx, ty, tx + tw, ty + th);
  tGrad.addColorStop(0, p.ticketTop || '#2b2319');
  tGrad.addColorStop(1, p.ticketBottom || '#19140e');
  ctx.fillStyle = tGrad;
  traceTicket();
  ctx.fill();
  ctx.restore();

  // Golden border & inner foil rule
  ctx.save();
  traceTicket();
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.clip();

  // Subtle diagonal gold sheen
  const sheen = ctx.createLinearGradient(tx, ty, tx + tw, ty + th * 0.5);
  sheen.addColorStop(0, 'rgba(255, 240, 200, 0.06)');
  sheen.addColorStop(0.5, 'transparent');
  sheen.addColorStop(1, 'rgba(235, 202, 116, 0.05)');
  ctx.fillStyle = sheen;
  ctx.fillRect(tx, ty, tw, th);

  ctx.strokeStyle = p.accentSoft;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(tx + 22, ty + 22, tw - 44, stubY - ty - 40);
  ctx.restore();

  // Perforated dashed stub line
  ctx.save();
  ctx.strokeStyle = p.accentSoft;
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 10]);
  ctx.beginPath();
  ctx.moveTo(tx + notchR + 12, stubY);
  ctx.lineTo(tx + tw - notchR - 12, stubY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Top VIP ticket header
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = p.accent;
  ctx.font = `700 18px ${fonts.body}`;
  drawTrackedText(ctx, `PASE ESPECIAL · ${occ.label.toUpperCase()}`, w / 2, ty + 62, 5);

  // Center visual
  let titleY;
  if (hasPhoto) {
    const pw = isSquare ? 340 : isStory ? 520 : 460;
    const ph = isSquare ? 240 : isStory ? 480 : 350;
    const px = (w - pw) / 2;
    const py = ty + (isStory ? 116 : 96);

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'rounded', px, py, pw, ph, 16);
    ctx.clip();
    drawPhotoCover(ctx, photoImg, px, py, pw, ph, state.photoZoom, state.photoOffsetY, getFilterById(state.photoFilterId).css);
    ctx.restore();

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'rounded', px, py, pw, ph, 16);
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    titleY = py + ph + (isStory ? 84 : isSquare ? 54 : 68);
  } else {
    const ey = ty + (isStory ? 340 : isSquare ? 206 : 258);
    const er = isSquare ? 64 : isStory ? 96 : 82;
    ctx.strokeStyle = p.accentSoft;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(w / 2, ey, er * 1.4, 0, Math.PI * 2);
    ctx.stroke();
    drawEmblem(ctx, state.emblemId, w / 2, ey, er, p.accent, '#fff2cb', state.sender);
    titleY = ey + er * 1.4 + (isStory ? 92 : isSquare ? 56 : 74);
  }

  const titleText = formatDisplayTitle(state.title, occ);
  const titleSize = fitTitleFontSize(ctx, titleText, fonts.display, isSquare ? 68 : isStory ? 88 : 78, tw - 110, 700);
  ctx.fillStyle = p.textPrimary;
  ctx.font = `700 ${titleSize}px ${fonts.display}`;
  ctx.fillText(titleText, w / 2, titleY);

  const bodySize = isSquare ? 24 : isStory ? 30 : 27;
  ctx.fillStyle = p.textSecondary;
  ctx.font = `400 ${bodySize}px ${fonts.body}`;
  const lines = wrapLines(ctx, state.message, tw - 130, hasPhoto ? 4 : 5);
  let y = titleY + (isStory ? 74 : isSquare ? 54 : 64);
  for (const line of lines) {
    ctx.fillText(line, w / 2, y);
    y += Math.round(bodySize * 1.48);
  }

  // Bottom stub metadata + aesthetic barcode
  const stubMidY = stubY + (ty + th - stubY) / 2;
  const leftPad = tx + 52;
  ctx.textAlign = 'left';
  ctx.fillStyle = p.textMuted;
  ctx.font = `600 15px ${fonts.body}`;
  drawTrackedText(ctx, 'TITULAR DEL PASE', leftPad, stubMidY - 38, 3);
  ctx.fillStyle = p.textPrimary;
  ctx.font = `700 28px ${fonts.body}`;
  ctx.fillText(state.recipient || 'Invitado Especial', leftPad, stubMidY - 6);

  ctx.fillStyle = p.accent;
  ctx.font = `600 28px ${fonts.signature}`;
  ctx.fillText(state.sender ? `De ${state.sender}` : state.footer || 'Edición Limitada', leftPad, stubMidY + 36);

  // Decorative foil barcode right side of stub
  const bcX = tx + tw - 210;
  const bcY = stubMidY - 36;
  const barWidths = [4, 2, 6, 3, 2, 5, 2, 4, 6, 2, 3, 5, 2, 4, 2, 6, 3, 2, 5];
  let cx = bcX;
  ctx.fillStyle = p.accent;
  ctx.globalAlpha = 0.72;
  for (const bw of barWidths) {
    ctx.fillRect(cx, bcY, bw, 56);
    cx += bw + 4;
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = p.textMuted;
  ctx.font = `600 14px ${fonts.body}`;
  drawTrackedText(ctx, 'NO. 2026-VIP', bcX + 76, bcY + 74, 3);
}

function renderPapelAlgodon(ctx, w, h, state, photoImg, template, p, fonts, occ) {
  const isStory = state.formatId === 'story';
  const isSquare = state.formatId === 'square';
  const hasPhoto = Boolean(photoImg);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, p.bgTop);
  bg.addColorStop(1, p.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const grain = getGrainPattern(ctx);
  if (grain) {
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, w, h);
  }

  const m = 48;
  ctx.strokeStyle = p.accentSoft;
  ctx.lineWidth = 2;
  ctx.strokeRect(m, m, w - m * 2, h - m * 2);

  const drawSprig = (cx, cy, rot) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.strokeStyle = p.accentSecondary || '#1b4332';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(40, -10, 86, 18);
    ctx.stroke();

    ctx.fillStyle = p.accentSecondary || '#1b4332';
    for (let i = 1; i <= 5; i++) {
      const lx = i * 14;
      const ly = i * 2.2;
      ctx.beginPath();
      ctx.ellipse(lx, ly - 10, 5, 13, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(lx + 4, ly + 11, 5, 13, 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = p.accent;
    for (const [bx, by] of [[14, -2], [24, 5], [20, -9]]) {
      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  drawSprig(m + 24, m + 28, 0.2);
  drawSprig(w - m - 24, m + 28, Math.PI - 0.2);
  drawSprig(m + 24, h - m - 28, -0.2);
  drawSprig(w - m - 24, h - m - 28, Math.PI + 0.2);

  const topY = isStory ? 180 : isSquare ? 124 : 138;
  ctx.fillStyle = p.accent;
  ctx.font = `700 21px ${fonts.body}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, (state.recipient || 'CON CARIÑO').toUpperCase(), w / 2, topY, 5.5);

  let titleY;
  if (hasPhoto) {
    const pw = isSquare ? 480 : isStory ? 680 : 600;
    const ph = isSquare ? 330 : isStory ? 620 : 450;
    const px = (w - pw) / 2;
    const py = topY + (isStory ? 64 : 42);

    ctx.save();
    ctx.shadowColor = 'rgba(26, 43, 35, 0.14)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#ffffff';
    tracePhotoFramePath(ctx, state.photoFrameId, 'rounded', px - 14, py - 14, pw + 28, ph + 28, 12);
    ctx.fill();
    ctx.restore();

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'rounded', px, py, pw, ph, 6);
    ctx.clip();
    drawPhotoCover(ctx, photoImg, px, py, pw, ph, state.photoZoom, state.photoOffsetY, getFilterById(state.photoFilterId).css);
    ctx.restore();

    titleY = py + ph + (isStory ? 110 : isSquare ? 72 : 88);
  } else {
    const embY = isStory ? 510 : isSquare ? 305 : 375;
    const embR = isStory ? 105 : isSquare ? 76 : 92;
    drawEmblem(ctx, state.emblemId, w / 2, embY, embR, p.accentSecondary || '#1b4332', p.accent, state.sender);
    titleY = embY + embR + (isStory ? 120 : isSquare ? 72 : 94);
  }

  const titleText = formatDisplayTitle(state.title, occ);
  const titleSize = fitTitleFontSize(ctx, titleText, fonts.display, isSquare ? 76 : isStory ? 96 : 86, w - 180, 700);
  ctx.fillStyle = p.textPrimary;
  ctx.font = `700 ${titleSize}px ${fonts.display}`;
  ctx.fillText(titleText, w / 2, titleY);

  const ruleY = titleY + (isSquare ? 48 : 58);
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 48, ruleY);
  ctx.lineTo(w / 2 + 48, ruleY);
  ctx.stroke();

  const bodySize = isSquare ? 28 : isStory ? 33 : 30;
  const lineH = Math.round(bodySize * 1.54);
  ctx.fillStyle = p.textSecondary;
  ctx.font = `400 ${bodySize}px ${fonts.body}`;
  const lines = wrapLines(ctx, state.message, w - 220, hasPhoto ? 4 : 6);
  let curY = ruleY + (isStory ? 62 : 46);
  for (const line of lines) {
    ctx.fillText(line, w / 2, curY);
    curY += lineH;
  }

  const sealY = h - (isStory ? 248 : isSquare ? 148 : 202);
  drawWaxSeal(ctx, w / 2, sealY, isSquare ? 36 : 42, state);

  if (state.sender) {
    ctx.fillStyle = p.textPrimary;
    ctx.font = `600 38px ${fonts.display}`;
    ctx.fillText(state.sender, w / 2, sealY + (isSquare ? 58 : 72));
  }
  if (state.footer && !isSquare) {
    ctx.fillStyle = p.textMuted;
    ctx.font = `500 18px ${fonts.body}`;
    drawTrackedText(ctx, state.footer.toUpperCase(), w / 2, h - (isStory ? 96 : 84), 2.5);
  }
}

function renderAcuarelaBotanica(ctx, w, h, state, photoImg, template, p, fonts, occ) {
  const isStory = state.formatId === 'story';
  const isSquare = state.formatId === 'square';
  const hasPhoto = Boolean(photoImg);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, p.bgTop);
  bg.addColorStop(1, p.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft multi-layered watercolor washes
  const washes = [
    [w * 0.14, h * 0.14, w * 0.48, p.washA || 'rgba(218, 152, 162, 0.24)'],
    [w * 0.88, h * 0.18, w * 0.42, p.washB || 'rgba(229, 194, 128, 0.22)'],
    [w * 0.82, h * 0.86, w * 0.5, p.washA || 'rgba(218, 152, 162, 0.22)'],
    [w * 0.16, h * 0.82, w * 0.44, p.washC || 'rgba(136, 178, 156, 0.18)'],
  ];
  for (const [wx, wy, wr, col] of washes) {
    const g = ctx.createRadialGradient(wx, wy, 10, wx, wy, wr);
    g.addColorStop(0, col);
    g.addColorStop(0.6, col.replace(/[\d.]+\)$/, '0.07)'));
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  const grain = getGrainPattern(ctx);
  if (grain) {
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, w, h);
  }

  // Fine inset botanical frame
  const m = 56;
  ctx.strokeStyle = p.accentSoft;
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, m, m, w - m * 2, h - m * 2, 24);
  ctx.stroke();

  const topY = isStory ? 170 : isSquare ? 120 : 138;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = p.accent;
  ctx.font = `600 20px ${fonts.body}`;
  drawTrackedText(ctx, (state.recipient || occ.label).toUpperCase(), w / 2, topY, 5);

  let titleY;
  if (hasPhoto) {
    const pw = isSquare ? 430 : isStory ? 620 : 530;
    const ph = isSquare ? 340 : isStory ? 630 : 460;
    const px = (w - pw) / 2;
    const py = topY + (isStory ? 68 : 46);

    ctx.save();
    ctx.shadowColor = 'rgba(70, 48, 52, 0.14)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = '#ffffff';
    tracePhotoFramePath(ctx, state.photoFrameId, 'arch', px - 12, py - 12, pw + 24, ph + 24, 24);
    ctx.fill();
    ctx.restore();

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'arch', px, py, pw, ph, 18);
    ctx.clip();
    drawPhotoCover(ctx, photoImg, px, py, pw, ph, state.photoZoom, state.photoOffsetY, getFilterById(state.photoFilterId).css);
    ctx.restore();

    titleY = py + ph + (isStory ? 96 : isSquare ? 68 : 82);
  } else {
    const ey = isStory ? 510 : isSquare ? 305 : 375;
    const er = isStory ? 108 : isSquare ? 78 : 94;
    ctx.strokeStyle = p.accentSoft;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(w / 2, ey, er * 1.42, 0, Math.PI * 2);
    ctx.stroke();
    drawEmblem(ctx, state.emblemId, w / 2, ey, er, p.accent, p.accentSecondary || '#456f5b', state.sender);
    titleY = ey + er * 1.42 + (isStory ? 106 : isSquare ? 66 : 86);
  }

  const titleText = formatDisplayTitle(state.title, occ);
  const titleSize = fitTitleFontSize(ctx, titleText, fonts.display, isSquare ? 78 : isStory ? 96 : 88, w - 190, 600);
  ctx.fillStyle = p.textPrimary;
  ctx.font = `600 ${titleSize}px ${fonts.display}`;
  ctx.fillText(titleText, w / 2, titleY);

  const bodySize = isSquare ? 27 : isStory ? 33 : 30;
  ctx.fillStyle = p.textSecondary;
  ctx.font = `400 ${bodySize}px ${fonts.body}`;
  const lines = wrapLines(ctx, state.message, w - 230, hasPhoto ? 4 : 6);
  let y = titleY + (isStory ? 88 : 70);
  for (const line of lines) {
    ctx.fillText(line, w / 2, y);
    y += Math.round(bodySize * 1.54);
  }

  const footY = h - (isStory ? 148 : 112);
  if (state.sender) {
    ctx.fillStyle = p.accent;
    ctx.font = `600 44px ${fonts.signature}`;
    ctx.fillText(`Con cariño, ${state.sender}`, w / 2, footY - 40);
  }
  if (state.footer) {
    ctx.fillStyle = p.textMuted;
    ctx.font = `500 18px ${fonts.body}`;
    drawTrackedText(ctx, state.footer.toUpperCase(), w / 2, footY + 14, 2.5);
  }
}

function renderCristalNocturno(ctx, w, h, state, photoImg, template, p, fonts, occ) {
  const isStory = state.formatId === 'story';
  const isSquare = state.formatId === 'square';
  const hasPhoto = Boolean(photoImg);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, p.bgTop);
  bg.addColorStop(1, p.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Ambient luminous aura orbs behind glass card
  const orbs = [
    [w * 0.22, h * 0.22, w * 0.45, p.orbA || 'rgba(226, 186, 108, 0.32)'],
    [w * 0.82, h * 0.34, w * 0.46, p.orbB || 'rgba(104, 148, 232, 0.30)'],
    [w * 0.45, h * 0.84, w * 0.48, p.orbC || 'rgba(196, 114, 146, 0.24)'],
  ];
  for (const [ox, oy, or, col] of orbs) {
    const g = ctx.createRadialGradient(ox, oy, 10, ox, oy, or);
    g.addColorStop(0, col);
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  drawStarField(ctx, w, h, 45, '#ffffff', 717, 1.8);

  // Floating Frosted Glass Card
  const gx = 68;
  const gy = isStory ? 116 : 68;
  const gw = w - gx * 2;
  const gh = h - gy * 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 24;
  const glassGrad = ctx.createLinearGradient(gx, gy, gx, gy + gh);
  glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.11)');
  glassGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.05)');
  glassGrad.addColorStop(1, 'rgba(255, 255, 255, 0.08)');
  ctx.fillStyle = glassGrad;
  roundRectPath(ctx, gx, gy, gw, gh, 36);
  ctx.fill();
  ctx.restore();

  // Crisp specular glass rim
  ctx.save();
  const rim = ctx.createLinearGradient(gx, gy, gx, gy + gh);
  rim.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
  rim.addColorStop(0.5, 'rgba(255, 255, 255, 0.1)');
  rim.addColorStop(1, 'rgba(255, 255, 255, 0.22)');
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.8;
  roundRectPath(ctx, gx, gy, gw, gh, 36);
  ctx.stroke();
  ctx.restore();

  // Recipient translucent pill
  const topY = gy + (isStory ? 96 : isSquare ? 74 : 84);
  const pillText = (state.recipient || occ.label).toUpperCase();
  ctx.font = `600 18px ${fonts.body}`;
  const pillW = Math.min(ctx.measureText(pillText).width + pillText.length * 4 + 56, gw - 120);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 1.2;
  roundRectPath(ctx, w / 2 - pillW / 2, topY - 22, pillW, 44, 999);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = p.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, pillText, w / 2, topY, 4);

  let titleY;
  if (hasPhoto) {
    const pw = isSquare ? 430 : isStory ? 620 : 540;
    const ph = isSquare ? 310 : isStory ? 610 : 440;
    const px = (w - pw) / 2;
    const py = topY + (isStory ? 66 : 48);

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'rounded', px, py, pw, ph, 24);
    ctx.clip();
    drawPhotoCover(ctx, photoImg, px, py, pw, ph, state.photoZoom, state.photoOffsetY, getFilterById(state.photoFilterId).css);
    ctx.restore();

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'rounded', px, py, pw, ph, 24);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    titleY = py + ph + (isStory ? 94 : isSquare ? 64 : 80);
  } else {
    const ey = gy + (isStory ? 440 : isSquare ? 265 : 335);
    const er = isStory ? 105 : isSquare ? 76 : 92;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(w / 2, ey, er * 1.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawEmblem(ctx, state.emblemId, w / 2, ey, er, p.accent, '#ffffff', state.sender);
    titleY = ey + er * 1.48 + (isStory ? 108 : isSquare ? 66 : 86);
  }

  const titleText = formatDisplayTitle(state.title, occ);
  const titleSize = fitTitleFontSize(ctx, titleText, fonts.display, isSquare ? 74 : isStory ? 94 : 84, gw - 120, 600);
  ctx.fillStyle = p.textPrimary;
  ctx.font = `600 ${titleSize}px ${fonts.display}`;
  ctx.fillText(titleText, w / 2, titleY);

  const bodySize = isSquare ? 26 : isStory ? 32 : 29;
  ctx.fillStyle = p.textSecondary;
  ctx.font = `400 ${bodySize}px ${fonts.body}`;
  const lines = wrapLines(ctx, state.message, gw - 140, hasPhoto ? 4 : 6);
  let y = titleY + (isStory ? 86 : 68);
  for (const line of lines) {
    ctx.fillText(line, w / 2, y);
    y += Math.round(bodySize * 1.54);
  }

  const footY = gy + gh - (isStory ? 92 : 68);
  if (state.sender) {
    ctx.fillStyle = p.accent;
    ctx.font = `600 40px ${fonts.signature}`;
    ctx.fillText(`— ${state.sender}`, w / 2, footY - 38);
  }
  if (state.footer) {
    ctx.fillStyle = p.textMuted;
    ctx.font = `500 18px ${fonts.body}`;
    drawTrackedText(ctx, state.footer.toUpperCase(), w / 2, footY + 12, 3);
  }
}

function renderArtDeco(ctx, w, h, state, photoImg, template, p, fonts, occ) {
  const isStory = state.formatId === 'story';
  const isSquare = state.formatId === 'square';
  const hasPhoto = Boolean(photoImg);

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, p.bgTop);
  bg.addColorStop(1, p.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w / 2, h * 0.34, 30, w / 2, h * 0.36, w * 0.68);
  glow.addColorStop(0, p.glow);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Gatsby stepped Art Déco geometric frame
  const m = 48;
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 2.2;
  ctx.strokeRect(m, m, w - m * 2, h - m * 2);
  ctx.strokeStyle = p.accentSoft;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(m + 14, m + 14, w - (m + 14) * 2, h - (m + 14) * 2);

  // Corner Art Déco sunburst fans
  const drawFan = (cx, cy, startA, endA) => {
    ctx.save();
    ctx.strokeStyle = p.accent;
    ctx.globalAlpha = 0.52;
    ctx.lineWidth = 1.5;
    for (let r = 34; r <= 90; r += 28) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, startA, endA);
      ctx.stroke();
    }
    const rays = 5;
    for (let i = 0; i <= rays; i++) {
      const a = startA + ((endA - startA) * i) / rays;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 90, cy + Math.sin(a) * 90);
      ctx.stroke();
    }
    ctx.restore();
  };

  drawFan(m, m, 0, Math.PI / 2);
  drawFan(w - m, m, Math.PI / 2, Math.PI);
  drawFan(m, h - m, -Math.PI / 2, 0);
  drawFan(w - m, h - m, Math.PI, Math.PI * 1.5);

  const topY = isStory ? 175 : isSquare ? 124 : 138;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = p.accent;
  ctx.font = `700 20px ${fonts.body}`;
  drawTrackedText(ctx, (state.recipient || occ.label).toUpperCase(), w / 2, topY, 6);

  let titleY;
  if (hasPhoto) {
    const pw = isSquare ? 410 : isStory ? 600 : 510;
    const ph = isSquare ? 320 : isStory ? 600 : 440;
    const px = (w - pw) / 2;
    const py = topY + (isStory ? 66 : 46);

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'arch', px, py, pw, ph, 6);
    ctx.clip();
    drawPhotoCover(ctx, photoImg, px, py, pw, ph, state.photoZoom, state.photoOffsetY, getFilterById(state.photoFilterId).css);
    ctx.restore();

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'arch', px, py, pw, ph, 6);
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
    titleY = py + ph + (isStory ? 94 : isSquare ? 64 : 78);
  } else {
    const ey = isStory ? 520 : isSquare ? 310 : 382;
    const er = isStory ? 104 : isSquare ? 74 : 90;
    // Stepped diamond halo
    ctx.save();
    ctx.translate(w / 2, ey);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = p.accentSoft;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-er * 1.05, -er * 1.05, er * 2.1, er * 2.1);
    ctx.strokeRect(-er * 1.22, -er * 1.22, er * 2.44, er * 2.44);
    ctx.restore();
    drawEmblem(ctx, state.emblemId, w / 2, ey, er * 0.92, p.accent, '#fff1c9', state.sender);
    titleY = ey + er * 1.7 + (isStory ? 96 : isSquare ? 64 : 80);
  }

  const titleText = formatDisplayTitle(state.title, occ);
  const decoFont = state.fontStyleId === 'editorial' ? '"Cinzel", "Cormorant Garamond", serif' : fonts.display;
  const titleSize = fitTitleFontSize(ctx, titleText, decoFont, isSquare ? 68 : isStory ? 86 : 76, w - 200, 700);
  ctx.fillStyle = p.textPrimary;
  ctx.font = `700 ${titleSize}px ${decoFont}`;
  ctx.fillText(titleText, w / 2, titleY);

  // Geometric stepped divider
  const divY = titleY + (isSquare ? 50 : 60);
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 140, divY);
  ctx.lineTo(w / 2 - 22, divY);
  ctx.moveTo(w / 2 + 22, divY);
  ctx.lineTo(w / 2 + 140, divY);
  ctx.stroke();
  ctx.save();
  ctx.translate(w / 2, divY);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = p.accent;
  ctx.fillRect(-7, -7, 14, 14);
  ctx.restore();

  const bodySize = isSquare ? 26 : isStory ? 32 : 29;
  ctx.fillStyle = p.textSecondary;
  ctx.font = `400 ${bodySize}px ${fonts.body}`;
  const lines = wrapLines(ctx, state.message, w - 240, hasPhoto ? 4 : 6);
  let y = divY + (isStory ? 62 : 48);
  for (const line of lines) {
    ctx.fillText(line, w / 2, y);
    y += Math.round(bodySize * 1.54);
  }

  const footY = h - (isStory ? 148 : 114);
  if (state.sender) {
    ctx.fillStyle = p.accent;
    ctx.font = `600 40px ${fonts.signature}`;
    ctx.fillText(`— ${state.sender}`, w / 2, footY - 40);
  }
  if (state.footer) {
    ctx.fillStyle = p.textMuted;
    ctx.font = `500 18px ${fonts.body}`;
    drawTrackedText(ctx, state.footer.toUpperCase(), w / 2, footY + 14, 3);
  }
}

function renderCartaManuscrita(ctx, w, h, state, photoImg, template, p, fonts, occ) {
  const isStory = state.formatId === 'story';
  const isSquare = state.formatId === 'square';
  const hasPhoto = Boolean(photoImg);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, p.bgTop);
  bg.addColorStop(1, p.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const grain = getGrainPattern(ctx);
  if (grain) {
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, w, h);
  }

  // Subtle vertical laid-paper border & left margin guide
  const m = 54;
  ctx.strokeStyle = p.accentSoft;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(m, m, w - m * 2, h - m * 2);

  const leftX = m + 58;
  const rightX = w - m - 58;

  // Top stationery header
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = p.accent;
  ctx.font = `700 18px ${fonts.body}`;
  drawTrackedText(ctx, occ.label.toUpperCase(), leftX, m + 54, 4);

  ctx.textAlign = 'right';
  ctx.fillStyle = p.textMuted;
  ctx.font = `500 18px ${fonts.body}`;
  ctx.fillText(state.footer || 'Con todo cariño', rightX, m + 54);

  ctx.strokeStyle = p.accentSoft;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(leftX, m + 82);
  ctx.lineTo(rightX, m + 82);
  ctx.stroke();

  let contentY = m + (isStory ? 150 : 128);
  if (hasPhoto) {
    const pw = rightX - leftX;
    const ph = isSquare ? 280 : isStory ? 540 : 390;
    ctx.save();
    ctx.shadowColor = 'rgba(42, 34, 27, 0.14)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#ffffff';
    roundRectPath(ctx, leftX - 10, contentY - 10, pw + 20, ph + 20, 8);
    ctx.fill();
    ctx.restore();

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'rounded', leftX, contentY, pw, ph, 4);
    ctx.clip();
    drawPhotoCover(ctx, photoImg, leftX, contentY, pw, ph, state.photoZoom, state.photoOffsetY, getFilterById(state.photoFilterId).css);
    ctx.restore();
    contentY += ph + (isStory ? 76 : 56);
  }

  // Salutation
  ctx.textAlign = 'left';
  ctx.fillStyle = p.textMuted;
  ctx.font = `600 22px ${fonts.body}`;
  ctx.fillText(`${state.recipient || 'Querido/a'},`, leftX, contentY);

  const titleText = formatDisplayTitle(state.title, occ);
  const letterTitleFont = state.fontStyleId === 'editorial' ? '"Caveat", cursive' : fonts.display;
  const titleSize = fitTitleFontSize(ctx, titleText, letterTitleFont, isSquare ? 74 : isStory ? 96 : 86, rightX - leftX, 700);
  ctx.fillStyle = p.textPrimary;
  ctx.font = `700 ${titleSize}px ${letterTitleFont}`;
  ctx.fillText(titleText, leftX, contentY + (isSquare ? 68 : 80));

  // Ruled letter body
  const bodySize = isSquare ? 28 : isStory ? 34 : 31;
  const lineH = Math.round(bodySize * 1.85);
  ctx.fillStyle = p.textSecondary;
  ctx.font = `400 ${bodySize}px ${fonts.body}`;
  const lines = wrapLines(ctx, state.message, rightX - leftX, hasPhoto ? 4 : 7);
  const ruledCount = hasPhoto ? Math.max(lines.length, 3) : Math.max(lines.length, isSquare ? 5 : isStory ? 8 : 6);
  let y = contentY + (isSquare ? 148 : 176);
  for (let i = 0; i < ruledCount; i++) {
    if (lines[i]) ctx.fillText(lines[i], leftX, y);
    ctx.strokeStyle = 'rgba(77, 65, 54, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(leftX, y + bodySize * 0.72);
    ctx.lineTo(rightX, y + bodySize * 0.72);
    ctx.stroke();
    y += lineH;
  }

  // Bottom handwritten signature + real wax seal on right
  const sigY = h - m - (isStory ? 124 : 96);
  if (state.sender) {
    ctx.fillStyle = p.accent;
    ctx.font = `700 50px ${fonts.signature}`;
    ctx.textAlign = 'left';
    ctx.fillText(state.sender, leftX, sigY);
  }
  drawWaxSeal(ctx, rightX - 54, sigY - 4, isSquare ? 40 : 48, state);
}

function renderKintsugiOro(ctx, w, h, state, photoImg, template, p, fonts, occ) {
  const isStory = state.formatId === 'story';
  const isSquare = state.formatId === 'square';
  const hasPhoto = Boolean(photoImg);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, p.bgTop);
  bg.addColorStop(1, p.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const grain = getGrainPattern(ctx);
  if (grain) {
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, w, h);
  }

  // Sculptural organic gold-leaf Kintsugi fracture veins
  const drawVein = (pts, width, alpha = 0.8) => {
    ctx.save();
    ctx.strokeStyle = p.accent;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.stroke();
    ctx.restore();
  };

  drawVein([[0, h * 0.16], [w * 0.12, h * 0.19], [w * 0.21, h * 0.12], [w * 0.34, h * 0.08], [w * 0.41, 0]], 3.2, 0.72);
  drawVein([[w * 0.21, h * 0.12], [w * 0.28, h * 0.19], [w * 0.39, h * 0.21]], 1.6, 0.48);
  drawVein([[w, h * 0.76], [w * 0.86, h * 0.81], [w * 0.76, h * 0.89], [w * 0.68, h]], 3.2, 0.72);
  drawVein([[w * 0.86, h * 0.81], [w * 0.78, h * 0.76], [w * 0.69, h * 0.78]], 1.5, 0.45);
  drawVein([[0, h * 0.82], [w * 0.1, h * 0.86], [w * 0.18, h]], 2.2, 0.55);

  const m = 60;
  ctx.strokeStyle = p.accentSoft;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(m, m, w - m * 2, h - m * 2);

  const topY = isStory ? 180 : isSquare ? 124 : 142;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = p.accent;
  ctx.font = `700 20px ${fonts.body}`;
  drawTrackedText(ctx, (state.recipient || occ.label).toUpperCase(), w / 2, topY, 6);

  let titleY;
  if (hasPhoto) {
    const pw = isSquare ? 430 : isStory ? 620 : 540;
    const ph = isSquare ? 330 : isStory ? 610 : 450;
    const px = (w - pw) / 2;
    const py = topY + (isStory ? 68 : 48);

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'rounded', px, py, pw, ph, 14);
    ctx.clip();
    drawPhotoCover(ctx, photoImg, px, py, pw, ph, state.photoZoom, state.photoOffsetY, getFilterById(state.photoFilterId).css);
    ctx.restore();

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'rounded', px, py, pw, ph, 14);
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
    titleY = py + ph + (isStory ? 96 : isSquare ? 68 : 84);
  } else {
    const ey = isStory ? 515 : isSquare ? 310 : 385;
    const er = isStory ? 106 : isSquare ? 78 : 94;
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(w / 2, ey, er * 1.4, 0, Math.PI * 2);
    ctx.stroke();
    drawEmblem(ctx, state.emblemId, w / 2, ey, er, p.accent, p.textPrimary, state.sender);
    titleY = ey + er * 1.4 + (isStory ? 108 : isSquare ? 68 : 88);
  }

  const titleText = formatDisplayTitle(state.title, occ);
  const titleSize = fitTitleFontSize(ctx, titleText, fonts.display, isSquare ? 76 : isStory ? 96 : 86, w - 190, 600);
  ctx.fillStyle = p.textPrimary;
  ctx.font = `600 ${titleSize}px ${fonts.display}`;
  ctx.fillText(titleText, w / 2, titleY);

  const bodySize = isSquare ? 27 : isStory ? 33 : 30;
  ctx.fillStyle = p.textSecondary;
  ctx.font = `400 ${bodySize}px ${fonts.body}`;
  const lines = wrapLines(ctx, state.message, w - 230, hasPhoto ? 4 : 6);
  let y = titleY + (isStory ? 88 : 70);
  for (const line of lines) {
    ctx.fillText(line, w / 2, y);
    y += Math.round(bodySize * 1.54);
  }

  const footY = h - (isStory ? 148 : 114);
  if (state.sender) {
    ctx.fillStyle = p.textPrimary;
    ctx.font = `600 42px ${fonts.signature}`;
    ctx.fillText(`— ${state.sender}`, w / 2, footY - 40);
  }
  if (state.footer) {
    ctx.fillStyle = p.textMuted;
    ctx.font = `500 18px ${fonts.body}`;
    drawTrackedText(ctx, state.footer.toUpperCase(), w / 2, footY + 14, 3);
  }
}

function renderPolaroidInvernal(ctx, w, h, state, photoImg, template, p, fonts, occ) {
  const isStory = state.formatId === 'story';
  const isSquare = state.formatId === 'square';

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, p.bgTop);
  bg.addColorStop(1, p.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const bokeh = [[130, 140, 64, 0.14], [930, 190, 80, 0.12], [200, h - 180, 72, 0.1], [880, h - 220, 90, 0.12], [540, 110, 48, 0.11]];
  for (const [bx, by, br, ba] of bokeh) {
    const g = ctx.createRadialGradient(bx, by, 2, bx, by, br);
    g.addColorStop(0, `rgba(245, 211, 134, ${ba})`);
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(bx - br, by - br, br * 2, br * 2);
  }
  drawStarField(ctx, w, h, 40, '#f5ecd8', 211, 2.0);

  const cardW = isSquare ? 680 : isStory ? 810 : 760;
  const photoPad = 36;
  const photoW = cardW - photoPad * 2;
  const photoH = isSquare ? 460 : isStory ? 740 : 580;
  const chinH = isSquare ? 148 : 176;
  const cardH = photoPad + photoH + chinH;
  const cardX = (w - cardW) / 2;
  const cardY = isSquare ? 78 : isStory ? 190 : 112;

  ctx.save();
  ctx.translate(cardX + cardW / 2, cardY + cardH / 2);
  ctx.rotate(-0.022);

  ctx.shadowColor = p.paperShadow || 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 48;
  ctx.shadowOffsetY = 24;
  ctx.fillStyle = p.paper || '#faf6ee';
  roundRectPath(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 10);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  const px = -cardW / 2 + photoPad;
  const py = -cardH / 2 + photoPad;

  ctx.save();
  roundRectPath(ctx, px, py, photoW, photoH, 4);
  ctx.clip();

  if (photoImg) {
    drawPhotoCover(ctx, photoImg, px, py, photoW, photoH, state.photoZoom, state.photoOffsetY, getFilterById(state.photoFilterId).css);
  } else {
    const night = ctx.createLinearGradient(px, py, px, py + photoH);
    night.addColorStop(0, '#132436');
    night.addColorStop(1, '#1d3646');
    ctx.fillStyle = night;
    ctx.fillRect(px, py, photoW, photoH);
    drawStarField(ctx, photoW, photoH, 45, '#fff4d4', 99, 2.2);
    drawEmblem(ctx, state.emblemId, px + photoW / 2, py + photoH / 2, Math.min(photoW, photoH) * 0.24, p.accent, '#c2414b', state.sender);
  }
  ctx.restore();

  ctx.save();
  ctx.fillStyle = 'rgba(230, 199, 124, 0.36)';
  ctx.translate(0, -cardH / 2 - 4);
  ctx.rotate(0.04);
  ctx.fillRect(-76, -16, 152, 34);
  ctx.restore();

  const titleText = formatDisplayTitle(state.title, occ);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = p.textPrimary;
  const polaroidFont = state.fontStyleId === 'editorial' ? '"Caveat", cursive' : fonts.display;
  const titleSize = fitTitleFontSize(ctx, titleText, polaroidFont, isSquare ? 54 : 62, photoW - 30, 700);
  ctx.font = `700 ${titleSize}px ${polaroidFont}`;
  ctx.fillText(titleText, 0, py + photoH + chinH * 0.42);

  ctx.fillStyle = p.textSecondary;
  ctx.font = `600 22px ${fonts.body}`;
  drawTrackedText(ctx, (state.recipient || occ.label).toUpperCase(), 0, py + photoH + chinH * 0.78, 3.5);
  ctx.restore();

  const msgStartY = cardY + cardH + (isSquare ? 68 : isStory ? 120 : 88);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = p.textOnBg || '#f3eee4';
  const bodySize = isSquare ? 26 : isStory ? 34 : 29;
  ctx.font = `400 ${bodySize}px ${fonts.body}`;
  const lines = wrapLines(ctx, state.message, w - 180, isSquare ? 3 : isStory ? 6 : 4);
  let y = msgStartY;
  for (const line of lines) {
    ctx.fillText(line, w / 2, y);
    y += Math.round(bodySize * 1.48);
  }

  const bottomY = h - (isStory ? 130 : isSquare ? 54 : 78);
  const sigText = [state.sender ? `De ${state.sender}` : '', state.footer].filter(Boolean).join('  ·  ');
  ctx.fillStyle = p.textOnBgMuted || '#a6b5ac';
  ctx.font = `500 21px ${fonts.body}`;
  ctx.fillText(sigText, w / 2, bottomY);
}

function renderCorreoPolar(ctx, w, h, state, photoImg, template, p, fonts, occ) {
  const isStory = state.formatId === 'story';
  const isSquare = state.formatId === 'square';
  const hasPhoto = Boolean(photoImg);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, p.bgTop);
  bg.addColorStop(1, p.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const grain = getGrainPattern(ctx);
  if (grain) {
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, w, h);
  }

  const stripeW = 22;
  const drawStripesEdge = (x, y, len, horizontal) => {
    ctx.save();
    ctx.beginPath();
    if (horizontal) ctx.rect(x, y, len, stripeW);
    else ctx.rect(x, y, stripeW, len);
    ctx.clip();
    const step = 44;
    for (let i = -len; i < len * 2; i += step) {
      ctx.fillStyle = Math.floor(i / step) % 2 === 0 ? p.accent : p.accentSecondary || '#1d4d3e';
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(x + i, y);
        ctx.lineTo(x + i + 22, y);
        ctx.lineTo(x + i + 8, y + stripeW);
        ctx.lineTo(x + i - 14, y + stripeW);
      } else {
        ctx.moveTo(x, y + i);
        ctx.lineTo(x + stripeW, y + i - 14);
        ctx.lineTo(x + stripeW, y + i + 8);
        ctx.lineTo(x, y + i + 22);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  const pad = 28;
  drawStripesEdge(pad, pad, w - pad * 2, true);
  drawStripesEdge(pad, h - pad - stripeW, w - pad * 2, true);
  drawStripesEdge(pad, pad, h - pad * 2, false);
  drawStripesEdge(w - pad - stripeW, pad, h - pad * 2, false);

  const inner = pad + stripeW + 22;
  ctx.strokeStyle = 'rgba(36, 30, 25, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(inner, inner, w - inner * 2, h - inner * 2);

  const headerY = inner + 44;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = p.accent;
  ctx.font = `700 20px ${fonts.body}`;
  drawTrackedText(ctx, occ.stampLine1, inner + 36, headerY, 3.5);

  ctx.fillStyle = p.textMuted;
  ctx.font = `500 18px ${fonts.body}`;
  ctx.fillText(occ.stampLine2, inner + 36, headerY + 34);

  const stW = 128;
  const stH = 152;
  const stX = w - inner - stW - 34;
  const stY = inner + 28;

  ctx.save();
  ctx.fillStyle = '#fffdf8';
  ctx.shadowColor = 'rgba(36, 30, 25, 0.12)';
  ctx.shadowBlur = 12;
  ctx.fillRect(stX, stY, stW, stH);
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.strokeRect(stX + 6, stY + 6, stW - 12, stH - 12);
  ctx.setLineDash([]);

  ctx.fillStyle = p.accentSecondary || '#1d4d3e';
  ctx.fillRect(stX + 16, stY + 16, stW - 32, stH - 54);
  drawEmblem(ctx, state.emblemId, stX + stW / 2, stY + 16 + (stH - 54) / 2, 30, '#f7e9c7', p.accent, state.sender);

  ctx.fillStyle = p.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 15px ${fonts.body}`;
  ctx.fillText(occ.stampDate, stX + stW / 2, stY + stH - 20);
  ctx.restore();

  ctx.save();
  const pmX = stX - 66;
  const pmY = stY + 76;
  ctx.strokeStyle = 'rgba(36, 30, 25, 0.26)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(pmX, pmY, 50, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pmX, pmY, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(36, 30, 25, 0.36)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 11px ${fonts.body}`;
  ctx.fillText(occ.postmarkTop, pmX, pmY - 7);
  ctx.font = `700 13px ${fonts.body}`;
  ctx.fillText(occ.postmarkBottom, pmX, pmY + 11);
  ctx.restore();

  let bodyTop;
  if (hasPhoto) {
    const pw = w - (inner + 42) * 2;
    const ph = isSquare ? 310 : isStory ? 620 : 420;
    const px = inner + 42;
    const py = stY + stH + (isStory ? 54 : 30);

    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(36, 30, 25, 0.14)';
    ctx.shadowBlur = 18;
    ctx.fillRect(px - 10, py - 10, pw + 20, ph + 20);
    ctx.restore();

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'rounded', px, py, pw, ph, 4);
    ctx.clip();
    drawPhotoCover(ctx, photoImg, px, py, pw, ph, state.photoZoom, state.photoOffsetY, getFilterById(state.photoFilterId).css);
    ctx.restore();

    bodyTop = py + ph + (isStory ? 84 : 58);
  } else {
    bodyTop = stY + stH + (isStory ? 180 : isSquare ? 78 : 120);
  }

  const leftX = inner + 44;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = p.accentSecondary || '#1d4d3e';
  ctx.font = `700 22px ${fonts.body}`;
  drawTrackedText(ctx, `PARA: ${(state.recipient || 'TI').toUpperCase()}`, leftX, bodyTop, 3);

  const titleText = formatDisplayTitle(state.title, occ);
  const titleSize = fitTitleFontSize(ctx, titleText, fonts.display, isSquare ? 72 : isStory ? 92 : 82, w - leftX * 2, 700);
  ctx.fillStyle = p.textPrimary;
  ctx.font = `700 ${titleSize}px ${fonts.display}`;
  ctx.fillText(titleText, leftX, bodyTop + (isSquare ? 62 : 76));

  const msgYStart = bodyTop + (isSquare ? 138 : 164);
  const bodySize = isSquare ? 28 : isStory ? 34 : 30;
  const lineH = Math.round(bodySize * 1.72);
  ctx.fillStyle = p.textSecondary;
  ctx.font = `400 ${bodySize}px ${fonts.body}`;
  const lines = wrapLines(ctx, state.message, w - leftX * 2, hasPhoto ? 4 : 6);
  const totalRuledLines = hasPhoto ? lines.length : Math.max(lines.length, isSquare ? 4 : isStory ? 7 : 6);

  let y = msgYStart;
  for (let i = 0; i < totalRuledLines; i++) {
    if (lines[i]) ctx.fillText(lines[i], leftX, y);
    ctx.strokeStyle = 'rgba(36, 30, 25, 0.12)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(leftX, y + bodySize * 0.72);
    ctx.lineTo(w - leftX, y + bodySize * 0.72);
    ctx.stroke();
    y += lineH;
  }

  if (!hasPhoto && !isSquare) {
    ctx.save();
    ctx.globalAlpha = 0.12;
    drawEmblem(ctx, state.emblemId, w - leftX - 96, h - inner - 190, 74, p.accentSecondary || '#1d4d3e', p.accent, state.sender);
    ctx.restore();
  }

  const footY = h - inner - 56;
  if (state.sender) {
    ctx.fillStyle = p.accent;
    ctx.font = `700 44px ${fonts.signature}`;
    ctx.textAlign = 'left';
    ctx.fillText(`Con cariño, ${state.sender}`, leftX, footY - 12);
  }
  if (state.footer) {
    ctx.fillStyle = p.textMuted;
    ctx.font = `500 18px ${fonts.body}`;
    ctx.textAlign = 'right';
    ctx.fillText(state.footer, w - leftX, footY);
  }
}

function renderBovedaEstelar(ctx, w, h, state, photoImg, template, p, fonts, occ) {
  const isStory = state.formatId === 'story';
  const isSquare = state.formatId === 'square';
  const hasPhoto = Boolean(photoImg);

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, p.bgTop);
  bg.addColorStop(1, p.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.28, 20, w * 0.5, h * 0.34, w * 0.7);
  glow.addColorStop(0, p.glow);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  const pts = [[150, 180], [290, 120], [430, 195], [790, 150], [920, 235], [850, 360]];
  ctx.save();
  ctx.strokeStyle = 'rgba(214, 227, 248, 0.14)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  ctx.lineTo(pts[1][0], pts[1][1]);
  ctx.lineTo(pts[2][0], pts[2][1]);
  ctx.moveTo(pts[3][0], pts[3][1]);
  ctx.lineTo(pts[4][0], pts[4][1]);
  ctx.lineTo(pts[5][0], pts[5][1]);
  ctx.stroke();
  for (const [x, y] of pts) drawFourPointSparkle(ctx, x, y, 7, p.accent, 0.65);
  ctx.restore();

  drawStarField(ctx, w, h, 85, p.accent, 313, 2.1);

  const m = 48;
  ctx.strokeStyle = 'rgba(214, 227, 248, 0.18)';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, m, m, w - m * 2, h - m * 2, 28);
  ctx.stroke();

  const topY = isStory ? 165 : isSquare ? 116 : 132;
  const badgeText = (state.recipient || occ.label).toUpperCase();
  ctx.font = `600 20px ${fonts.body}`;
  const textW = ctx.measureText(badgeText).width + badgeText.length * 4;
  const pillW = Math.min(textW + 64, w - 180);
  ctx.fillStyle = 'rgba(214, 227, 248, 0.08)';
  ctx.strokeStyle = 'rgba(214, 227, 248, 0.22)';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, w / 2 - pillW / 2, topY - 24, pillW, 48, 999);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = p.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawTrackedText(ctx, badgeText, w / 2, topY, 4);

  let titleY;
  if (hasPhoto) {
    const r = isSquare ? 185 : isStory ? 285 : 235;
    const cy = topY + (isStory ? 355 : isSquare ? 235 : 292);
    const px = w / 2 - r;
    const py = cy - r;

    ctx.strokeStyle = p.accentGold || p.accent;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2;
    tracePhotoFramePath(ctx, state.photoFrameId, 'circle', px - 14, py - 14, r * 2 + 28, r * 2 + 28, 28);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'circle', px, py, r * 2, r * 2, 22);
    ctx.clip();
    drawPhotoCover(ctx, photoImg, px, py, r * 2, r * 2, state.photoZoom, state.photoOffsetY, getFilterById(state.photoFilterId).css);
    ctx.restore();

    titleY = cy + r + (isStory ? 112 : isSquare ? 78 : 94);
  } else {
    const cy = isStory ? 540 : isSquare ? 315 : 395;
    const r = isStory ? 115 : isSquare ? 80 : 96;
    ctx.strokeStyle = 'rgba(214, 227, 248, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(w / 2, cy, r * 1.55, 0, Math.PI * 2);
    ctx.stroke();
    drawEmblem(ctx, state.emblemId, w / 2, cy, r, p.accentGold || p.accent, p.accent, state.sender);
    titleY = cy + r * 1.55 + (isStory ? 112 : isSquare ? 68 : 88);
  }

  const titleText = formatDisplayTitle(state.title, occ);
  const titleSize = fitTitleFontSize(ctx, titleText, fonts.display, isSquare ? 76 : isStory ? 96 : 86, w - 180, 600);
  ctx.fillStyle = p.textPrimary;
  ctx.font = `600 ${titleSize}px ${fonts.display}`;
  ctx.fillText(titleText, w / 2, titleY);

  const bodySize = isSquare ? 28 : isStory ? 33 : 30;
  const lineH = Math.round(bodySize * 1.54);
  ctx.fillStyle = p.textSecondary;
  ctx.font = `400 ${bodySize}px ${fonts.body}`;
  const lines = wrapLines(ctx, state.message, w - 220, hasPhoto ? 4 : 6);
  let y = titleY + (isStory ? 92 : 76);
  for (const line of lines) {
    ctx.fillText(line, w / 2, y);
    y += lineH;
  }

  const footY = h - (isStory ? 148 : 114);
  if (state.sender) {
    ctx.fillStyle = p.accentGold || p.accent;
    ctx.font = `600 42px ${fonts.signature}`;
    ctx.fillText(`Con cariño, ${state.sender}`, w / 2, footY - 40);
  }
  if (state.footer) {
    ctx.fillStyle = p.textMuted;
    ctx.font = `500 19px ${fonts.body}`;
    drawTrackedText(ctx, state.footer.toUpperCase(), w / 2, footY + 14, 3);
  }
}

/* ==========================================================================
   3 New Luxury & Multi-Photo Templates (v3.0)
   ========================================================================== */

function renderPapelRasgado(ctx, w, h, state, photoImg, template, p, fonts, occ) {
  const isStory = state.formatId === 'story';
  const isSquare = state.formatId === 'square';
  const hasPhoto = Boolean(photoImg);

  // Velvet dark backdrop
  const stage = ctx.createLinearGradient(0, 0, w, h);
  stage.addColorStop(0, p.stageTop || '#1a1513');
  stage.addColorStop(1, p.stageBottom || '#0c0a09');
  ctx.fillStyle = stage;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.48, w * 0.72);
  glow.addColorStop(0, p.glow);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  drawStarField(ctx, w, h, 38, '#e8cfa0', 811, 1.8);

  // Handmade deckle-edge cotton sheet floating with deep soft cast shadow
  const sx = 64;
  const sy = isStory ? 112 : 64;
  const sw = w - sx * 2;
  const sh = h - sy * 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.56)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 22;
  const paperGrad = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
  paperGrad.addColorStop(0, p.bgTop);
  paperGrad.addColorStop(1, p.bgBottom);
  ctx.fillStyle = paperGrad;
  deckleRectPath(ctx, sx, sy, sw, sh, 6);
  ctx.fill();
  ctx.restore();

  ctx.save();
  deckleRectPath(ctx, sx, sy, sw, sh, 6);
  ctx.clip();
  const grain = getGrainPattern(ctx);
  if (grain) {
    ctx.fillStyle = grain;
    ctx.fillRect(sx, sy, sw, sh);
  }
  ctx.strokeStyle = p.accentSoft;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(sx + 34, sy + 34, sw - 68, sh - 68);
  ctx.restore();

  const topY = sy + (isStory ? 112 : isSquare ? 78 : 88);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = p.accent;
  ctx.font = `700 19px ${fonts.body}`;
  drawTrackedText(ctx, (state.recipient || occ.label).toUpperCase(), w / 2, topY, 5.5);

  let titleY;
  if (hasPhoto) {
    const pw = isSquare ? 410 : isStory ? 590 : 510;
    const ph = isSquare ? 290 : isStory ? 560 : 410;
    const px = (w - pw) / 2;
    const py = topY + (isStory ? 58 : 42);

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'arch', px, py, pw, ph, 12);
    ctx.clip();
    drawPhotoCover(ctx, photoImg, px, py, pw, ph, state.photoZoom, state.photoOffsetY, getFilterById(state.photoFilterId).css);
    ctx.restore();

    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, 'arch', px, py, pw, ph, 12);
    ctx.strokeStyle = p.accent;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
    titleY = py + ph + (isStory ? 88 : isSquare ? 62 : 76);
  } else {
    const ey = sy + (isStory ? 410 : isSquare ? 245 : 310);
    const er = isStory ? 100 : isSquare ? 72 : 88;
    ctx.strokeStyle = p.accentSoft;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(w / 2, ey, er * 1.4, 0, Math.PI * 2);
    ctx.stroke();
    drawEmblem(ctx, state.emblemId, w / 2, ey, er, p.accent, p.accentSecondary || '#7e1e26', state.sender);
    titleY = ey + er * 1.4 + (isStory ? 96 : isSquare ? 60 : 78);
  }

  const titleText = formatDisplayTitle(state.title, occ);
  const titleSize = fitTitleFontSize(ctx, titleText, fonts.display, isSquare ? 72 : isStory ? 92 : 84, sw - 130, 700);
  ctx.fillStyle = p.textPrimary;
  ctx.font = `700 ${titleSize}px ${fonts.display}`;
  ctx.fillText(titleText, w / 2, titleY);

  const bodySize = isSquare ? 26 : isStory ? 32 : 29;
  ctx.fillStyle = p.textSecondary;
  ctx.font = `400 ${bodySize}px ${fonts.body}`;
  const lines = wrapLines(ctx, state.message, sw - 160, hasPhoto ? 4 : 5);
  let y = titleY + (isStory ? 80 : 62);
  for (const line of lines) {
    ctx.fillText(line, w / 2, y);
    y += Math.round(bodySize * 1.52);
  }

  const sealY = sy + sh - (isStory ? 178 : isSquare ? 114 : 154);
  drawWaxSeal(ctx, w / 2, sealY, isSquare ? 34 : 40, state);
  if (state.sender) {
    ctx.fillStyle = p.textPrimary;
    ctx.font = `600 38px ${fonts.signature}`;
    ctx.fillText(state.sender, w / 2, sealY + (isSquare ? 54 : 66));
  }
}

function renderTiraFotos(ctx, w, h, state, photosArr, template, p, fonts, occ) {
  const isStory = state.formatId === 'story';
  const isSquare = state.formatId === 'square';
  const filterCss = getFilterById(state.photoFilterId).css;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, p.bgTop);
  bg.addColorStop(1, p.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.65, h * 0.4, 30, w * 0.6, h * 0.45, w * 0.75);
  glow.addColorStop(0, p.glow);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Filmstrip layout: Left strip + right editorial column on 4:5 / 1:1; Top horizontal 3-strip on 9:16
  if (isStory) {
    const stripX = 76;
    const stripY = 126;
    const stripW = w - stripX * 2;
    const stripH = 880;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = p.stripBg || '#f6f1e6';
    roundRectPath(ctx, stripX, stripY, stripW, stripH, 16);
    ctx.fill();
    ctx.restore();

    const slotW = stripW - 116;
    const slotH = 248;
    for (let i = 0; i < 3; i++) {
      const fx = stripX + 58;
      const fy = stripY + 42 + i * (slotH + 26);
      // Sprocket holes left & right
      ctx.fillStyle = '#18181c';
      for (let s = 0; s < 3; s++) {
        roundRectPath(ctx, stripX + 18, fy + 24 + s * 86, 20, 32, 4);
        ctx.fill();
        roundRectPath(ctx, stripX + stripW - 38, fy + 24 + s * 86, 20, 32, 4);
        ctx.fill();
      }
      const img = photosArr[i] || photosArr[0] || null;
      ctx.save();
      roundRectPath(ctx, fx, fy, slotW, slotH, 6);
      ctx.clip();
      if (img) {
        drawPhotoCover(ctx, img, fx, fy, slotW, slotH, state.photoZoom, state.photoOffsetY, filterCss);
      } else {
        const fg = ctx.createLinearGradient(fx, fy, fx + slotW, fy + slotH);
        fg.addColorStop(0, '#1e212a');
        fg.addColorStop(1, '#12141a');
        ctx.fillStyle = fg;
        ctx.fillRect(fx, fy, slotW, slotH);
        drawEmblem(ctx, state.emblemId, fx + slotW / 2, fy + slotH / 2, 48, p.accent, '#ffffff', state.sender);
      }
      ctx.restore();
    }

    // Editorial copy below strip
    const textTop = stripY + stripH + 110;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = p.accent;
    ctx.font = `700 21px ${fonts.body}`;
    drawTrackedText(ctx, (state.recipient || occ.label).toUpperCase(), w / 2, textTop, 5);

    const titleText = formatDisplayTitle(state.title, occ);
    const titleSize = fitTitleFontSize(ctx, titleText, fonts.display, 90, w - 160, 700);
    ctx.fillStyle = p.textPrimary;
    ctx.font = `700 ${titleSize}px ${fonts.display}`;
    ctx.fillText(titleText, w / 2, textTop + 82);

    ctx.fillStyle = p.textSecondary;
    ctx.font = `400 32px ${fonts.body}`;
    const lines = wrapLines(ctx, state.message, w - 200, 5);
    let y = textTop + 174;
    for (const line of lines) {
      ctx.fillText(line, w / 2, y);
      y += 48;
    }

    if (state.sender) {
      ctx.fillStyle = p.accent;
      ctx.font = `600 46px ${fonts.signature}`;
      ctx.fillText(`— ${state.sender}`, w / 2, h - 146);
    }
    if (state.footer) {
      ctx.fillStyle = p.textMuted;
      ctx.font = `500 19px ${fonts.body}`;
      drawTrackedText(ctx, state.footer.toUpperCase(), w / 2, h - 86, 3);
    }
    return;
  }

  // 4:5 and 1:1 — Vertical Photobooth Strip on Left, Luxury Editorial Block on Right
  const stripX = 64;
  const stripY = isSquare ? 68 : 78;
  const stripW = isSquare ? 388 : 420;
  const stripH = h - stripY * 2;

  ctx.save();
  ctx.translate(stripX + stripW / 2, stripY + stripH / 2);
  ctx.rotate(-0.018);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 20;
  ctx.fillStyle = p.stripBg || '#f6f1e6';
  roundRectPath(ctx, -stripW / 2, -stripH / 2, stripW, stripH, 12);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  const padX = 46;
  const frameW = stripW - padX * 2;
  const totalFramesH = stripH - 126;
  const gap = 22;
  const frameH = (totalFramesH - gap * 2) / 3;

  for (let i = 0; i < 3; i++) {
    const fx = -stripW / 2 + padX;
    const fy = -stripH / 2 + 34 + i * (frameH + gap);

    // Film sprocket holes on both sides
    ctx.fillStyle = '#19191d';
    for (let s = 0; s < 3; s++) {
      const sy = fy + 16 + s * ((frameH - 52) / 2);
      roundRectPath(ctx, -stripW / 2 + 13, sy, 18, 22, 4);
      ctx.fill();
      roundRectPath(ctx, stripW / 2 - 31, sy, 18, 22, 4);
      ctx.fill();
    }

    const img = photosArr[i] || photosArr[0] || null;
    ctx.save();
    roundRectPath(ctx, fx, fy, frameW, frameH, 4);
    ctx.clip();
    if (img) {
      drawPhotoCover(ctx, img, fx, fy, frameW, frameH, state.photoZoom, state.photoOffsetY, filterCss);
    } else {
      const fg = ctx.createLinearGradient(fx, fy, fx + frameW, fy + frameH);
      fg.addColorStop(0, i === 1 ? '#26231d' : '#1b1e26');
      fg.addColorStop(1, '#121318');
      ctx.fillStyle = fg;
      ctx.fillRect(fx, fy, frameW, frameH);
      drawEmblem(ctx, state.emblemId, fx + frameW / 2, fy + frameH / 2, Math.min(frameW, frameH) * 0.28, p.accent, '#fff5dc', state.sender);
    }
    ctx.restore();
  }

  ctx.fillStyle = p.stripInk || '#24201c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 16px ${fonts.body}`;
  drawTrackedText(ctx, '01 · 02 · 03   LUMIÉ FILM', 0, stripH / 2 - 42, 3);
  ctx.restore();

  // Right editorial typography column
  const colX = stripX + stripW + 58;
  const colW = w - colX - 64;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const recY = isSquare ? 210 : 280;
  ctx.fillStyle = p.accent;
  ctx.font = `700 19px ${fonts.body}`;
  drawTrackedText(ctx, (state.recipient || occ.label).toUpperCase(), colX, recY, 4.5);

  const titleText = formatDisplayTitle(state.title, occ);
  const titleSize = fitTitleFontSize(ctx, titleText, fonts.display, isSquare ? 68 : 78, colW, 700);
  ctx.fillStyle = p.textPrimary;
  ctx.font = `700 ${titleSize}px ${fonts.display}`;
  const titleLines = wrapLines(ctx, titleText, colW, 2);
  let ty = recY + 76;
  for (const tl of titleLines) {
    ctx.fillText(tl, colX, ty);
    ty += Math.round(titleSize * 1.08);
  }

  ctx.fillStyle = p.accent;
  ctx.fillRect(colX, ty + 6, 68, 3);

  const bodySize = isSquare ? 25 : 27;
  ctx.fillStyle = p.textSecondary;
  ctx.font = `400 ${bodySize}px ${fonts.body}`;
  const lines = wrapLines(ctx, state.message, colW, 7);
  let my = ty + 56;
  for (const line of lines) {
    ctx.fillText(line, colX, my);
    my += Math.round(bodySize * 1.54);
  }

  const footY = h - (isSquare ? 116 : 150);
  if (state.sender) {
    ctx.fillStyle = p.accent;
    ctx.font = `600 44px ${fonts.signature}`;
    ctx.fillText(`— ${state.sender}`, colX, footY);
  }
  if (state.footer) {
    ctx.fillStyle = p.textMuted;
    ctx.font = `500 17px ${fonts.body}`;
    drawTrackedText(ctx, state.footer.toUpperCase(), colX, footY + 46, 2.5);
  }
}

function renderCollagePolaroid(ctx, w, h, state, photosArr, template, p, fonts, occ) {
  const isStory = state.formatId === 'story';
  const isSquare = state.formatId === 'square';
  const filterCss = getFilterById(state.photoFilterId).css;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, p.bgTop);
  bg.addColorStop(1, p.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  drawSurfacePattern(ctx, 'linen', w, h, '#e8d8b8', false);

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.35, 30, w * 0.5, h * 0.38, w * 0.72);
  glow.addColorStop(0, p.glow);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  const drawMiniPolaroid = (cx, cy, pw, ph, rot, img, caption) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    const pad = 22;
    const chin = 78;
    const cw = pw + pad * 2;
    const ch = ph + pad + chin;

    ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
    ctx.shadowBlur = 38;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = p.paper || '#faf6ee';
    roundRectPath(ctx, -cw / 2, -ch / 2, cw, ch, 8);
    ctx.fill();
    ctx.shadowColor = 'transparent';

    const fx = -cw / 2 + pad;
    const fy = -ch / 2 + pad;
    ctx.save();
    roundRectPath(ctx, fx, fy, pw, ph, 4);
    ctx.clip();
    if (img) {
      drawPhotoCover(ctx, img, fx, fy, pw, ph, state.photoZoom, state.photoOffsetY, filterCss);
    } else {
      const g = ctx.createLinearGradient(fx, fy, fx + pw, fy + ph);
      g.addColorStop(0, '#1d2730');
      g.addColorStop(1, '#12181f');
      ctx.fillStyle = g;
      ctx.fillRect(fx, fy, pw, ph);
      drawEmblem(ctx, state.emblemId, fx + pw / 2, fy + ph / 2, Math.min(pw, ph) * 0.25, p.accent, '#f8e6ba', state.sender);
    }
    ctx.restore();

    // Translucent gold washi tape
    ctx.fillStyle = 'rgba(228, 190, 104, 0.38)';
    ctx.fillRect(-52, -ch / 2 - 12, 104, 24);

    ctx.fillStyle = '#3d3730';
    ctx.font = `700 32px ${fonts.signature}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(caption, 0, fy + ph + chin * 0.52);
    ctx.restore();
  };

  const pSizeW = isSquare ? 360 : isStory ? 440 : 410;
  const pSizeH = isSquare ? 320 : isStory ? 460 : 390;
  const topMidY = isStory ? 470 : isSquare ? 305 : 375;

  drawMiniPolaroid(w * 0.33, topMidY - 26, pSizeW, pSizeH, -0.07, photosArr[0] || null, occ.label);
  drawMiniPolaroid(w * 0.67, topMidY + 52, pSizeW, pSizeH, 0.065, photosArr[1] || photosArr[0] || null, state.sender || 'Recuerdo');

  const textY = topMidY + pSizeH / 2 + (isStory ? 220 : isSquare ? 155 : 185);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = p.accent;
  ctx.font = `700 20px ${fonts.body}`;
  drawTrackedText(ctx, (state.recipient || 'PARA TI').toUpperCase(), w / 2, textY, 5);

  const titleText = formatDisplayTitle(state.title, occ);
  const titleSize = fitTitleFontSize(ctx, titleText, fonts.display, isSquare ? 68 : isStory ? 90 : 80, w - 160, 700);
  ctx.fillStyle = p.textPrimary;
  ctx.font = `700 ${titleSize}px ${fonts.display}`;
  ctx.fillText(titleText, w / 2, textY + (isSquare ? 58 : 72));

  const bodySize = isSquare ? 25 : isStory ? 32 : 28;
  ctx.fillStyle = p.textSecondary;
  ctx.font = `400 ${bodySize}px ${fonts.body}`;
  const lines = wrapLines(ctx, state.message, w - 200, isSquare ? 3 : 4);
  let y = textY + (isSquare ? 122 : 148);
  for (const line of lines) {
    ctx.fillText(line, w / 2, y);
    y += Math.round(bodySize * 1.48);
  }

  const footY = h - (isStory ? 110 : isSquare ? 52 : 76);
  if (state.footer) {
    ctx.fillStyle = p.textMuted;
    ctx.font = `500 18px ${fonts.body}`;
    drawTrackedText(ctx, state.footer.toUpperCase(), w / 2, footY, 3);
  }
}

/* ==========================================================================
   Boutique Illustrated Card Renderer (Watercolor, Gouache & Photo Frames)
   ========================================================================== */

function renderIllustratedCard(ctx, w, h, state, photoImg, template, p, fonts, occ, options = {}) {
  // Base tinted paper fallback while WebP decodes (first ~20ms)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, p.bgTop || '#faf5ed');
  bgGrad.addColorStop(1, p.bgBottom || '#f1e9da');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  const artImg = getArtworkImage(template.artSrc, options.onArtReady);

  // Compute exact cover-crop transform for the 3:4 artwork onto any canvas aspect ratio
  let imgX = 0;
  let imgY = 0;
  let drawW = w;
  let drawH = h;

  if (artImg && artImg.naturalWidth > 0) {
    const iw = artImg.naturalWidth;
    const ih = artImg.naturalHeight;
    const scale = Math.max(w / iw, h / ih);
    drawW = iw * scale;
    drawH = ih * scale;
    imgX = (w - drawW) / 2;
    if (template.artAnchor === 'bottom') {
      // Anchor bottom illustrations (cake, puppy, cat, birds, meadow, champagne) so they never get cropped!
      imgY = h - drawH;
    } else {
      imgY = (h - drawH) / 2;
    }
    ctx.drawImage(artImg, imgX, imgY, drawW, drawH);
  }

  const isSquare = state.formatId === 'square';
  const isStory = state.formatId === 'story';
  const hasEventMeta = Boolean(
    (state.eventDate && state.eventDate.trim()) ||
    (state.eventTime && state.eventTime.trim()) ||
    (state.eventPlace && state.eventPlace.trim())
  );

  const recipientText = (state.recipient || '').trim();
  const titleText = formatDisplayTitle(state.title, occ);
  const messageText = (state.message || '').trim();
  const senderText = (state.sender || '').trim();
  const footerText = (state.footer || '').trim();

  const drawOrnamentDivider = (cx, y, width) => {
    ctx.save();
    ctx.strokeStyle = p.accentSoft || p.accent;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - width / 2, y);
    ctx.lineTo(cx - 14, y);
    ctx.moveTo(cx + 14, y);
    ctx.lineTo(cx + width / 2, y);
    ctx.stroke();

    ctx.fillStyle = p.accent;
    ctx.beginPath();
    ctx.moveTo(cx, y - 5.5);
    ctx.lineTo(cx + 5.5, y);
    ctx.lineTo(cx, y + 5.5);
    ctx.lineTo(cx - 5.5, y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  /* ---- LAYOUT A: ILLUSTRATED PHOTO FRAME ('photo') ---- */
  if (template.artLayout === 'photo' && template.photoBox) {
    const pb = template.photoBox;
    const px = imgX + pb.x * drawW;
    const py = imgY + pb.y * drawH;
    const pw = pb.w * drawW;
    const ph = pb.h * drawH;
    const filter = getFilterById(state.photoFilterId);

    // Draw photo or refined empty mat inside the watercolor window
    ctx.save();
    tracePhotoFramePath(ctx, state.photoFrameId, pb.shape || 'arch', px, py, pw, ph, 20);
    if (photoImg) {
      ctx.save();
      ctx.clip();
      drawPhotoCover(ctx, photoImg, px, py, pw, ph, state.photoZoom, state.photoOffsetY, filter.css);
      ctx.restore();

      // Subtle inner vignette + fine editorial border
      ctx.strokeStyle = p.accentSoft || 'rgba(154, 110, 36, 0.35)';
      ctx.lineWidth = 2.4;
      tracePhotoFramePath(ctx, state.photoFrameId, pb.shape || 'arch', px, py, pw, ph, 20);
      ctx.stroke();
    } else {
      ctx.fillStyle = template.isLight ? 'rgba(255, 252, 246, 0.72)' : 'rgba(20, 24, 34, 0.55)';
      ctx.fill();
      ctx.setLineDash([8, 7]);
      ctx.strokeStyle = p.accentSoft || p.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);

      // Tasteful centerpiece emblem (+ subtle hint in live preview only)
      drawEmblem(ctx, state.emblemId, px + pw / 2, py + ph * 0.45, Math.min(pw, ph) * 0.14, p.accent, p.bgTop, state.sender);
      if (!options.isExport) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = p.textMuted;
        ctx.font = `600 22px ${fonts.body}`;
        ctx.fillText('Tu foto o video (hasta 45 s)', px + pw / 2, py + ph * 0.62);
      }
    }
    ctx.restore();

    // Bottom Typography Zone beneath the photo frame (pure clean cotton paper — no grey gradient haze!)
    const zoneTop = Math.min(py + ph + (isSquare ? 24 : 36), h * 0.725);
    const zoneBottom = h - (hasEventMeta ? (isSquare ? 155 : 210) : (isSquare ? 34 : 52));
    const maxTextW = w * 0.8;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let cursorY = zoneTop + 14;
    if (recipientText) {
      ctx.fillStyle = p.accent;
      ctx.font = `600 ${isSquare ? 21 : 23}px ${fonts.body}`;
      drawTrackedText(ctx, recipientText.toUpperCase(), w / 2, cursorY, 3.2);
      cursorY += isSquare ? 42 : 48;
    }

    const baseTitleSz = isSquare ? 56 : 66;
    const titleSz = fitTitleFontSize(ctx, titleText, fonts.display, baseTitleSz, maxTextW, 700);
    ctx.fillStyle = p.textPrimary;
    ctx.font = `700 ${titleSz}px ${fonts.display}`;
    ctx.fillText(titleText, w / 2, cursorY);
    cursorY += titleSz * 0.68 + 14;

    if (messageText) {
      const msgSize = isSquare ? 24 : 27;
      ctx.fillStyle = p.textSecondary;
      ctx.font = `500 ${msgSize}px ${fonts.body}`;
      const lines = wrapLines(ctx, messageText, maxTextW, isSquare ? 2 : 3);
      const lineH = msgSize * 1.38;
      lines.forEach((line) => {
        ctx.fillText(line, w / 2, cursorY);
        cursorY += lineH;
      });
    }

    if (senderText || footerText) {
      cursorY = Math.min(cursorY + 12, zoneBottom - 10);
      if (senderText) {
        ctx.fillStyle = p.accent;
        ctx.font = `700 ${isSquare ? 34 : 40}px ${fonts.signature}`;
        ctx.fillText(`— ${senderText}`, w / 2, cursorY);
        cursorY += isSquare ? 30 : 34;
      }
      if (footerText && cursorY < h - 22) {
        ctx.fillStyle = p.textMuted;
        ctx.font = `500 ${isSquare ? 18 : 20}px ${fonts.body}`;
        ctx.fillText(footerText, w / 2, cursorY);
      }
    }
    return;
  }

  /* ---- LAYOUT B: UPPER BREATHING ZONE ('top' — character/cake/meadow below) ---- */
  if (template.artLayout === 'top') {
    const hasTopBunting = template.id === 'pastel-fiesta';
    const topStart = hasTopBunting
      ? h * (isStory ? 0.145 : isSquare ? 0.16 : 0.15)
      : h * (isStory ? 0.08 : isSquare ? 0.055 : 0.06);
    const zoneEnd = h * (isStory ? 0.48 : isSquare ? 0.44 : 0.445);
    const zoneH = zoneEnd - topStart;
    const maxTextW = w * 0.8;

    // Pre-measure vertical block to center cleanly inside the airy upper space
    const baseTitleSz = isSquare ? 62 : isStory ? 80 : 72;
    const titleSz = fitTitleFontSize(ctx, titleText, fonts.display, baseTitleSz, maxTextW, 700);
    const msgSize = isSquare ? 24 : isStory ? 30 : 27;
    ctx.font = `500 ${msgSize}px ${fonts.body}`;
    const msgLines = wrapLines(ctx, messageText, maxTextW, isSquare ? 3 : 4);
    const msgLineH = msgSize * 1.4;

    const blockH =
      (recipientText ? 38 : 0) +
      titleSz * 0.88 +
      32 +
      msgLines.length * msgLineH +
      (senderText ? 46 : 0) +
      (footerText ? 24 : 0);

    let y = topStart + Math.max(4, (zoneH - blockH) / 2);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (recipientText) {
      ctx.fillStyle = p.accent;
      ctx.font = `600 ${isSquare ? 20 : 22}px ${fonts.body}`;
      drawTrackedText(ctx, recipientText.toUpperCase(), w / 2, y + 10, 3.6);
      y += 40;
    }

    ctx.fillStyle = p.textPrimary;
    ctx.font = `700 ${titleSz}px ${fonts.display}`;
    ctx.fillText(titleText, w / 2, y + titleSz * 0.42);
    y += titleSz * 0.86 + 14;

    drawOrnamentDivider(w / 2, y, 150);
    y += 24;

    if (msgLines.length) {
      ctx.fillStyle = p.textSecondary;
      ctx.font = `500 ${msgSize}px ${fonts.body}`;
      msgLines.forEach((line) => {
        ctx.fillText(line, w / 2, y + msgLineH * 0.35);
        y += msgLineH;
      });
      y += 8;
    }

    if (senderText) {
      ctx.fillStyle = p.accent;
      ctx.font = `700 ${isSquare ? 36 : 44}px ${fonts.signature}`;
      ctx.fillText(`— ${senderText}`, w / 2, y + 18);
      y += 40;
    }

    if (footerText) {
      ctx.fillStyle = p.textMuted;
      ctx.font = `500 ${isSquare ? 18 : 20}px ${fonts.body}`;
      ctx.fillText(footerText, w / 2, y + 8);
    }
    return;
  }

  /* ---- LAYOUT C: CENTERED WREATH / BOTANICAL FRAME ('center') ---- */
  const maxTextW = w * (template.id === 'olivo-dorado' || template.id === 'corazon-acuarela' ? 0.62 : 0.68);
  const centerTop = h * (isStory ? 0.22 : isSquare ? 0.16 : 0.19);
  const centerBottom = h * (hasEventMeta ? 0.78 : isSquare ? 0.84 : 0.80);
  const zoneH = centerBottom - centerTop;

  const baseTitleSz = isSquare ? 64 : isStory ? 82 : 76;
  const titleSz = fitTitleFontSize(ctx, titleText, fonts.display, baseTitleSz, maxTextW, 700);
  const msgSize = isSquare ? 26 : isStory ? 31 : 29;
  ctx.font = `500 ${msgSize}px ${fonts.body}`;
  const msgLines = wrapLines(ctx, messageText, maxTextW, isSquare ? 4 : 6);
  const msgLineH = msgSize * 1.48;

  const blockH =
    60 + // subtle emblem
    (recipientText ? 44 : 0) +
    titleSz * 0.92 +
    44 +
    msgLines.length * msgLineH +
    (senderText ? 58 : 0) +
    (footerText ? 30 : 0);

  let y = centerTop + Math.max(8, (zoneH - blockH) / 2);

  // Subtle vector emblem crown
  drawEmblem(ctx, state.emblemId, w / 2, y + 22, 24, p.accent, p.bgTop, state.sender);
  y += 62;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (recipientText) {
    ctx.fillStyle = p.accent;
    ctx.font = `600 ${isSquare ? 22 : 24}px ${fonts.body}`;
    drawTrackedText(ctx, recipientText.toUpperCase(), w / 2, y + 10, 4.0);
    y += 44;
  }

  ctx.fillStyle = p.textPrimary;
  ctx.font = `700 ${titleSz}px ${fonts.display}`;
  ctx.fillText(titleText, w / 2, y + titleSz * 0.44);
  y += titleSz * 0.9 + 20;

  drawOrnamentDivider(w / 2, y, 168);
  y += 32;

  if (msgLines.length) {
    ctx.fillStyle = p.textSecondary;
    ctx.font = `500 ${msgSize}px ${fonts.body}`;
    msgLines.forEach((line) => {
      ctx.fillText(line, w / 2, y + msgLineH * 0.35);
      y += msgLineH;
    });
    y += 14;
  }

  if (senderText) {
    ctx.fillStyle = p.accent;
    ctx.font = `700 ${isSquare ? 42 : 50}px ${fonts.signature}`;
    ctx.fillText(`— ${senderText}`, w / 2, y + 22);
    y += 50;
  }

  if (footerText) {
    ctx.fillStyle = p.textMuted;
    ctx.font = `500 ${isSquare ? 19 : 21}px ${fonts.body}`;
    ctx.fillText(footerText, w / 2, y + 12);
  }
}

/* ==========================================================================
   Public Render Entrypoint (Supports Illustrated Cards, Multi-Photo, Foil & Stickers)
   ========================================================================== */

export function renderPostcard(canvas, state, photoInput = null, options = {}) {
  const format = getFormatById(state.formatId);
  const template = getTemplateById(state.templateId);
  const palette = resolveTemplatePalette(template, state.colorMoodId);
  const fonts = getFontPairingById(state.fontStyleId);
  const occ = getOccasionById(state.occasionId);
  const sealStyle = resolveSealStyle(state);

  const photosArr = Array.isArray(photoInput)
    ? photoInput.filter(Boolean)
    : photoInput
      ? [photoInput]
      : [];
  const primaryPhoto = photosArr[0] || null;

  if (canvas.width !== format.width || canvas.height !== format.height) {
    canvas.width = format.width;
    canvas.height = format.height;
  }

  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.clearRect(0, 0, format.width, format.height);

  // Apply metallic foil specular gradient cleanly (only when foilFinishId is active)
  const accentHex = palette.accent;
  const hasFoil = Boolean(state.foilFinishId && state.foilFinishId !== 'none');
  if (hasFoil) {
    const foilGrad = createFoilStyle(ctx, state.foilFinishId, 0, 0, format.width, format.height, accentHex);
    palette.accent = foilGrad;
    palette.accentSoft = foilGrad;
    if (palette.accentGold) palette.accentGold = foilGrad;
    if (!template.isLight) {
      palette.textPrimary = createFoilStyle(
        ctx,
        state.foilFinishId,
        format.width * 0.15,
        format.height * 0.3,
        format.width * 0.7,
        format.height * 0.35,
        palette.textPrimary
      );
    }
  }

  activeRenderState = state;

  if (template.artSrc) {
    renderIllustratedCard(ctx, format.width, format.height, state, primaryPhoto, template, palette, fonts, occ, options);
  } else {
    switch (template.id) {
      case 'papel-rasgado':
        renderPapelRasgado(ctx, format.width, format.height, state, primaryPhoto, template, palette, fonts, occ);
        break;
      case 'tira-fotos':
        renderTiraFotos(ctx, format.width, format.height, state, photosArr, template, palette, fonts, occ);
        break;
      case 'collage-polaroid':
        renderCollagePolaroid(ctx, format.width, format.height, state, photosArr, template, palette, fonts, occ);
        break;
      case 'portada-editorial':
        renderPortadaEditorial(ctx, format.width, format.height, state, primaryPhoto, template, palette, fonts, occ);
        break;
      case 'boleto-dorado':
        renderBoletoDorado(ctx, format.width, format.height, state, primaryPhoto, template, palette, fonts, occ);
        break;
      case 'papel-algodon':
        renderPapelAlgodon(ctx, format.width, format.height, state, primaryPhoto, template, palette, fonts, occ);
        break;
      case 'acuarela-botanica':
        renderAcuarelaBotanica(ctx, format.width, format.height, state, primaryPhoto, template, palette, fonts, occ);
        break;
      case 'cristal-nocturno':
        renderCristalNocturno(ctx, format.width, format.height, state, primaryPhoto, template, palette, fonts, occ);
        break;
      case 'polaroid-invernal':
        renderPolaroidInvernal(ctx, format.width, format.height, state, primaryPhoto, template, palette, fonts, occ);
        break;
      case 'art-deco':
        renderArtDeco(ctx, format.width, format.height, state, primaryPhoto, template, palette, fonts, occ);
        break;
      case 'correo-polar':
        renderCorreoPolar(ctx, format.width, format.height, state, primaryPhoto, template, palette, fonts, occ);
        break;
      case 'carta-manuscrita':
        renderCartaManuscrita(ctx, format.width, format.height, state, primaryPhoto, template, palette, fonts, occ);
        break;
      case 'boveda-estelar':
        renderBovedaEstelar(ctx, format.width, format.height, state, primaryPhoto, template, palette, fonts, occ);
        break;
      case 'kintsugi-oro':
        renderKintsugiOro(ctx, format.width, format.height, state, primaryPhoto, template, palette, fonts, occ);
        break;
      case 'noche-dorada':
      default:
        renderNocheDorada(ctx, format.width, format.height, state, primaryPhoto, template, palette, fonts, occ);
        break;
    }
  }

  // Subtle surface texture pattern
  drawSurfacePattern(ctx, state.bgPatternId, format.width, format.height, accentHex, Boolean(template.isLight));

  // Diagonal metallic light-catch sheen when foil finish is active
  if (hasFoil) {
    ctx.save();
    const sheen = ctx.createLinearGradient(0, 0, format.width, format.height);
    const sheenTint =
      state.foilFinishId === 'rose'
        ? '248, 214, 212'
        : state.foilFinishId === 'silver'
          ? '235, 244, 255'
          : '255, 242, 198';
    sheen.addColorStop(0, `rgba(${sheenTint}, 0)`);
    sheen.addColorStop(0.42, `rgba(${sheenTint}, 0.08)`);
    sheen.addColorStop(0.5, `rgba(${sheenTint}, 0.14)`);
    sheen.addColorStop(0.58, `rgba(${sheenTint}, 0.07)`);
    sheen.addColorStop(1, `rgba(${sheenTint}, 0)`);
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, format.width, format.height);
    ctx.restore();
  }

  // Optional Apple-Invites style Event Date/Time/Place pill bar
  const eventBarY = format.height - (state.formatId === 'story' ? 245 : state.formatId === 'square' ? 148 : 206);
  drawEventMetaBar(ctx, format.width, eventBarY, state, palette, fonts, Boolean(template.isLight));

  // Placed editorial vector stickers (+ live selection halo when editing)
  drawPlacedStickers(
    ctx,
    format.width,
    format.height,
    state,
    accentHex,
    sealStyle,
    options.selectedStickerId || null
  );

  activeRenderState = null;
  ctx.restore();
}
