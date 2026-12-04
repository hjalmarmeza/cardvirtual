/* ==========================================================================
   Export & Sharing Helpers — Lacre Studio v4.0
   Interactive Envelope Link (#p=...) · HD PNG Download · WhatsApp Text
   ========================================================================== */

import { getOccasionById, getDefaultState } from './templates.js';

function utf8ToBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(b64) {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Encodes postcard text + style + envelope + scene state into a compact URL hash (#p=...)
 * Photos and voice notes are excluded so links stay short and reliable in WhatsApp.
 */
export function buildShareUrl(state) {
  const payload = {
    o: state.occasionId || 'cumpleanos',
    t: state.templateId,
    f: state.formatId || 'portrait',
    e: state.emblemId || 'star',
    fn: state.fontStyleId || 'editorial',
    cm: state.colorMoodId || 'auto',
    fl: state.foilFinishId || 'none',
    bp: state.bgPatternId || 'none',
    ec: state.envelopeColorId || 'auto',
    el: state.envelopeLinerId || 'stars',
    sc: state.sealColorId || 'auto',
    vs: state.videoSceneId || 'envelope',
    in: state.instrumentId || 'musicbox',
    r: state.recipient || '',
    h: state.title || '',
    m: state.message || '',
    s: state.sender || '',
    ft: state.footer || '',
    ts: state.titleScale && state.titleScale !== 1 ? state.titleScale : undefined,
    tu: state.titleUppercase ? 1 : undefined,
    ed: state.eventDate || undefined,
    et: state.eventTime || undefined,
    ep: state.eventPlace || undefined,
    st:
      Array.isArray(state.stickers) && state.stickers.length
        ? state.stickers.slice(0, 12).map((s) => [
            s.type,
            Math.round((s.x || 0.5) * 1000) / 1000,
            Math.round((s.y || 0.5) * 1000) / 1000,
            Math.round((s.scale || 1) * 100) / 100,
            Math.round((s.rot || 0) * 100) / 100,
          ])
        : undefined,
    sn: state.snow ? 1 : 0,
    mu: state.music ? 1 : 0,
  };
  // Strip undefined fields to keep links super compact
  Object.keys(payload).forEach((k) => {
    if (payload[k] === undefined) delete payload[k];
  });
  const encoded = utf8ToBase64Url(JSON.stringify(payload));
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#p=${encoded}`;
}

export function parseShareUrl(hash = window.location.hash) {
  if (!hash || !hash.startsWith('#p=')) return null;
  try {
    const raw = hash.slice(3);
    const data = JSON.parse(base64UrlToUtf8(raw));
    if (!data || typeof data !== 'object') return null;
    const occ = getOccasionById(data.o || 'cumpleanos');
    const base = getDefaultState(occ.id);
    return {
      ...base,
      occasionId: occ.id,
      templateId: data.t || occ.defaultTemplateId,
      formatId: data.f || 'portrait',
      emblemId: data.e || occ.defaultEmblemId,
      fontStyleId: data.fn || 'editorial',
      colorMoodId: data.cm || 'auto',
      foilFinishId: data.fl || 'none',
      bgPatternId: data.bp || 'none',
      envelopeColorId: data.ec || 'auto',
      envelopeLinerId: data.el || 'stars',
      sealColorId: data.sc || 'auto',
      videoSceneId: data.vs || 'envelope',
      instrumentId: data.in || 'musicbox',
      recipient: typeof data.r === 'string' ? data.r : base.recipient,
      title: typeof data.h === 'string' ? data.h : occ.defaultContent.title,
      message: typeof data.m === 'string' ? data.m : '',
      sender: typeof data.s === 'string' ? data.s : '',
      footer: typeof data.ft === 'string' ? data.ft : '',
      titleScale: typeof data.ts === 'number' ? data.ts : 1,
      titleUppercase: data.tu === 1,
      eventDate: typeof data.ed === 'string' ? data.ed : '',
      eventTime: typeof data.et === 'string' ? data.et : '',
      eventPlace: typeof data.ep === 'string' ? data.ep : '',
      stickers: Array.isArray(data.st)
        ? data.st
            .filter((item) => Array.isArray(item) && typeof item[0] === 'string')
            .slice(0, 12)
            .map((item, idx) => ({
              id: `st-shared-${idx}`,
              type: item[0],
              x: typeof item[1] === 'number' ? Math.max(0.05, Math.min(0.95, item[1])) : 0.5,
              y: typeof item[2] === 'number' ? Math.max(0.05, Math.min(0.95, item[2])) : 0.5,
              scale: typeof item[3] === 'number' ? Math.max(0.4, Math.min(2.5, item[3])) : 1,
              rot: typeof item[4] === 'number' ? item[4] : 0,
            }))
        : [],
      snow: data.sn !== 0,
      music: data.mu !== 0,
    };
  } catch {
    return null;
  }
}

export function buildWhatsAppText(state, includeLink = false) {
  const occ = getOccasionById(state.occasionId);
  const parts = [];
  if (state.recipient) parts.push(`${occ.emoji} ${state.recipient}:`);
  parts.push(`✨ *${state.title || occ.defaultContent.title}*`);
  if (state.message) parts.push(state.message);
  if (state.sender) parts.push(`— ${state.sender}`);
  if (includeLink && window.location.protocol.startsWith('http')) {
    parts.push(`💌 Abre tu sobre interactivo aquí:\n${buildShareUrl(state)}`);
  }
  return parts.join('\n\n');
}

function slugifyFileName(text) {
  return (text || 'tarjeta-lacre')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36) || 'tarjeta-lacre';
}

export function canvasToBlob(canvas) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 1.0);
  });
}

export async function downloadPostcardPng(canvas, state) {
  const blob = await canvasToBlob(canvas);
  if (!blob) return false;
  const filename = `tarjeta-${slugifyFileName(state.recipient || state.title)}.png`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return true;
}

export async function sharePostcardNativeOrDownload(canvas, state) {
  const blob = await canvasToBlob(canvas);
  if (!blob) return { mode: 'error' };
  const filename = `tarjeta-${slugifyFileName(state.recipient || state.title)}.png`;
  const file = new File([blob], filename, { type: 'image/png' });
  const text = buildWhatsAppText(state);

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: state.title || 'Lacre Studio',
        text,
        files: [file],
      });
      return { mode: 'shared' };
    } catch (err) {
      if (err && err.name === 'AbortError') return { mode: 'cancelled' };
    }
  }

  await downloadPostcardPng(canvas, state);
  return { mode: 'downloaded' };
}
