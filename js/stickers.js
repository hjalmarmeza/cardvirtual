/* ==========================================================================
   Editorial Vector Stickers & Metallic Foil Helpers — Lacre Studio v3.0
   10 Crisp Draggable Vector Stickers + Specular Foil Gradients + Surface Patterns
   ========================================================================== */

export function createFoilStyle(ctx, finishId, x, y, w, h, fallbackColor) {
  if (!finishId || finishId === 'none') return fallbackColor;
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  if (finishId === 'rose') {
    grad.addColorStop(0, '#a8646a');
    grad.addColorStop(0.28, '#f5d4d2');
    grad.addColorStop(0.55, '#c68287');
    grad.addColorStop(0.8, '#fae0dd');
    grad.addColorStop(1, '#945258');
    return grad;
  }
  if (finishId === 'silver') {
    grad.addColorStop(0, '#7c8697');
    grad.addColorStop(0.3, '#f2f6fc');
    grad.addColorStop(0.58, '#a6b1c2');
    grad.addColorStop(0.82, '#ffffff');
    grad.addColorStop(1, '#6f798a');
    return grad;
  }
  // Gold foil specular sheen
  grad.addColorStop(0, '#9c7224');
  grad.addColorStop(0.26, '#fbf0b2');
  grad.addColorStop(0.52, '#c89b3e');
  grad.addColorStop(0.78, '#fff4bf');
  grad.addColorStop(1, '#8c631c');
  return grad;
}

export function drawSurfacePattern(ctx, patternId, w, h, color, isLight) {
  if (!patternId || patternId === 'none') return;
  ctx.save();
  const ink = isLight ? 'rgba(130, 100, 56, 1)' : 'rgba(235, 206, 140, 1)';
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;

  if (patternId === 'linen') {
    ctx.globalAlpha = isLight ? 0.14 : 0.13;
    ctx.lineWidth = 1.2;
    const step = 16;
    ctx.beginPath();
    for (let x = 0; x < w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = 0; y < h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  } else if (patternId === 'damask') {
    ctx.globalAlpha = isLight ? 0.2 : 0.22;
    ctx.lineWidth = 1.2;
    const step = 88;
    for (let y = 44; y < h; y += step) {
      for (let x = 44; x < w; x += step) {
        const ox = Math.floor(y / step) % 2 === 0 ? 0 : step / 2;
        const px = x + ox;
        // Subtle diamond lattice + 4-point star
        ctx.beginPath();
        ctx.moveTo(px, y - 14);
        ctx.quadraticCurveTo(px, y, px + 14, y);
        ctx.quadraticCurveTo(px, y, px, y + 14);
        ctx.quadraticCurveTo(px, y, px - 14, y);
        ctx.quadraticCurveTo(px, y, px, y - 14);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (patternId === 'dots') {
    ctx.globalAlpha = isLight ? 0.24 : 0.26;
    const step = 54;
    for (let y = 27; y < h; y += step) {
      for (let x = 27; x < w; x += step) {
        ctx.beginPath();
        ctx.arc(x + ((y / step) % 2) * 27, y, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

export function drawEventMetaBar(ctx, w, y, state, palette, fonts, isLight) {
  const parts = [state.eventDate, state.eventTime, state.eventPlace]
    .map((v) => (v || '').trim())
    .filter(Boolean);
  if (!parts.length) return;

  const text = parts.join('   ·   ');
  ctx.save();
  ctx.font = `600 19px ${fonts.body}`;
  const tw = ctx.measureText(text).width;
  const pillW = Math.min(tw + 64, w - 150);
  const pillH = 46;
  const px = w / 2 - pillW / 2;
  const py = y - pillH / 2;

  ctx.fillStyle = isLight ? 'rgba(28, 24, 20, 0.06)' : 'rgba(255, 255, 255, 0.08)';
  ctx.strokeStyle = palette.accentSoft || 'rgba(226, 191, 106, 0.34)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(px, py, pillW, pillH, 999);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isLight ? palette.textPrimary : '#f6f2e8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, y + 1, pillW - 36);
  ctx.restore();
}

function drawSparkleStar(ctx, x, y, size) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x, y, x + size, y);
  ctx.quadraticCurveTo(x, y, x, y + size);
  ctx.quadraticCurveTo(x, y, x - size, y);
  ctx.quadraticCurveTo(x, y, x, y - size);
  ctx.closePath();
  ctx.fill();
}

export function drawSingleSticker(ctx, sticker, w, h, foilFinishId, accentColor, sealStyle) {
  const cx = sticker.x * w;
  const cy = sticker.y * h;
  const s = (sticker.scale || 1) * Math.min(w, h) * 0.072;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(sticker.rot || 0);

  const foil = createFoilStyle(ctx, foilFinishId === 'none' ? 'gold' : foilFinishId, -s, -s, s * 2, s * 2, accentColor);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;

  const type = sticker.type;
  if (type === 'seal-mini') {
    const grad = ctx.createRadialGradient(-s * 0.25, -s * 0.25, s * 0.1, 0, 0, s * 0.88);
    grad.addColorStop(0, sealStyle.top);
    grad.addColorStop(1, sealStyle.bottom);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.78, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.58, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = sealStyle.ink;
    drawSparkleStar(ctx, 0, 0, s * 0.3);
  } else if (type === 'tag-2026' || type === 'tag-vip' || type === 'tag-love' || type === 'tag-bravo') {
    const labelMap = {
      'tag-2026': 'EDICIÓN 2026',
      'tag-vip': 'PASE VIP',
      'tag-love': 'CON AMOR',
      'tag-bravo': '¡BRAVO!',
    };
    const label = labelMap[type];
    ctx.fillStyle = 'rgba(20, 18, 16, 0.88)';
    ctx.strokeStyle = foil;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-s * 1.15, -s * 0.46, s * 2.3, s * 0.92, 999);
    ctx.fill();
    ctx.stroke();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = foil;
    ctx.font = `700 ${Math.round(s * 0.34)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 2);
  } else if (type === 'sprig-gold') {
    ctx.strokeStyle = foil;
    ctx.fillStyle = foil;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-s * 0.9, s * 0.4);
    ctx.quadraticCurveTo(0, -s * 0.15, s * 0.9, -s * 0.35);
    ctx.stroke();
    for (let i = -2; i <= 2; i++) {
      const lx = i * s * 0.32;
      const ly = -i * s * 0.12;
      ctx.beginPath();
      ctx.ellipse(lx, ly - s * 0.2, s * 0.11, s * 0.24, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(lx + s * 0.08, ly + s * 0.2, s * 0.11, s * 0.24, 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (type === 'sparkle-cluster') {
    ctx.fillStyle = foil;
    drawSparkleStar(ctx, 0, 0, s * 0.62);
    drawSparkleStar(ctx, s * 0.68, -s * 0.42, s * 0.34);
    drawSparkleStar(ctx, -s * 0.56, s * 0.48, s * 0.26);
  } else if (type === 'stamp-air') {
    ctx.strokeStyle = foil;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.58, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = foil;
    ctx.font = `700 ${Math.round(s * 0.22)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CORREO', 0, -s * 0.14);
    ctx.fillText('ESPECIAL', 0, s * 0.16);
  } else if (type === 'bow-silk') {
    ctx.fillStyle = foil;
    ctx.strokeStyle = foil;
    ctx.lineWidth = 3;
    // Left & right silk bow loops
    ctx.beginPath();
    ctx.ellipse(-s * 0.48, -s * 0.08, s * 0.44, s * 0.26, -0.22, 0, Math.PI * 2);
    ctx.ellipse(s * 0.48, -s * 0.08, s * 0.44, s * 0.26, 0.22, 0, Math.PI * 2);
    ctx.fill();
    // Ribbon tails
    ctx.beginPath();
    ctx.moveTo(-s * 0.12, s * 0.08);
    ctx.lineTo(-s * 0.45, s * 0.72);
    ctx.moveTo(s * 0.12, s * 0.08);
    ctx.lineTo(s * 0.45, s * 0.72);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -s * 0.04, s * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'heart-foil') {
    ctx.fillStyle = foil;
    const hs = s * 0.68;
    ctx.beginPath();
    ctx.moveTo(0, hs * 0.85);
    ctx.bezierCurveTo(-hs * 1.18, hs * 0.18, -hs * 1.05, -hs * 0.82, 0, -hs * 0.24);
    ctx.bezierCurveTo(hs * 1.05, -hs * 0.82, hs * 1.18, hs * 0.18, 0, hs * 0.85);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

export function drawPlacedStickers(ctx, w, h, state, accentColor, sealStyle, selectedStickerId = null) {
  if (!state.stickers || !state.stickers.length) return;
  for (const st of state.stickers) {
    drawSingleSticker(ctx, st, w, h, state.foilFinishId, accentColor, sealStyle);
    if (selectedStickerId && st.id === selectedStickerId) {
      const cx = st.x * w;
      const cy = st.y * h;
      const r = (st.scale || 1) * Math.min(w, h) * 0.095;
      ctx.save();
      ctx.strokeStyle = '#e5c168';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}

export function hitTestSticker(state, normX, normY) {
  if (!state.stickers || !state.stickers.length) return null;
  for (let i = state.stickers.length - 1; i >= 0; i--) {
    const st = state.stickers[i];
    const hitR = 0.085 * (st.scale || 1);
    const dx = normX - st.x;
    const dy = normY - st.y;
    if (dx * dx + dy * dy <= hitR * hitR) {
      return st;
    }
  }
  return null;
}
