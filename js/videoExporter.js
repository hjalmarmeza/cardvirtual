/* ==========================================================================
   4-Scene Cinematic Video Exporter — Lacre Studio v3.0
   Scenes: Sobre Deluxe · Caja Regalo · Tarjeta Plegada 3D · Intro de Cine
   Audio: 4 Instruments · Foley SFX · Personal Voice Note / Audio Mix (100% Client-Side)
   ========================================================================== */

import { getOccasionById, getVideoPaceById, resolveEnvelopeStyle } from './templates.js';
import { getShortVideoMelody, scheduleInstrumentNote, scheduleFoleySfx } from './audio.js';
import { drawEmblem } from './renderer.js';

const VIDEO_DIMENSIONS = {
  portrait: { width: 768, height: 960 },
  story: { width: 720, height: 1280 },
  square: { width: 800, height: 800 },
};

const VIDEO_CONFETTI_COLORS = [
  'rgba(229, 193, 104, ALPHA)',
  'rgba(246, 232, 200, ALPHA)',
  'rgba(218, 128, 134, ALPHA)',
  'rgba(182, 206, 232, ALPHA)',
];

const VIDEO_PETAL_COLORS = [
  'rgba(232, 175, 178, ALPHA)',
  'rgba(240, 208, 152, ALPHA)',
  'rgba(252, 236, 224, ALPHA)',
];

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t) {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function easeInOutCubic(t) {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutBack(t) {
  const x = clamp01(t);
  const c1 = 1.25;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function pickBestMimeType(includeAudio) {
  const candidates = includeAudio
    ? [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ]
    : [
        'video/mp4;codecs=avc1.42E01E',
        'video/mp4;codecs=avc1',
        'video/mp4',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
      ];

  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

async function createSilentAudioTrack({
  audioContext,
  durationSec,
  scale,
  melodyId,
  instrumentId,
  includeMusic,
  includeFoley,
  voiceArrayBuffer,
  personalVideoEl = null,
  videoStartOffsetSec = 3.2,
  muteMusicDuringVideo = false,
}) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx && !audioContext) return null;
  if (!includeMusic && !includeFoley && !voiceArrayBuffer && !personalVideoEl) {
    if (audioContext) {
      try {
        audioContext.close();
      } catch {
        // ignore
      }
    }
    return null;
  }

  const ctx = audioContext || new AudioCtx();
  if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
    await ctx.resume().catch(() => {});
  }
  const dest = ctx.createMediaStreamDestination();

  // Gentle limiter keeps video audio rich and loud without clipping
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-10, ctx.currentTime);
  compressor.knee.setValueAtTime(16, ctx.currentTime);
  compressor.ratio.setValueAtTime(4, ctx.currentTime);
  compressor.attack.setValueAtTime(0.005, ctx.currentTime);
  compressor.release.setValueAtTime(0.16, ctx.currentTime);

  const master = ctx.createGain();
  master.gain.setValueAtTime(1.0, ctx.currentTime);
  master.connect(compressor);
  compressor.connect(dest);

  // Subtle -72dB carrier keeps Chrome/Safari MediaRecorder audio clock alive from frame 0
  const keepAliveOsc = ctx.createOscillator();
  const keepAliveGain = ctx.createGain();
  keepAliveOsc.frequency.setValueAtTime(40, ctx.currentTime);
  keepAliveGain.gain.setValueAtTime(0.0002, ctx.currentTime);
  keepAliveOsc.connect(keepAliveGain);
  keepAliveGain.connect(dest);
  keepAliveOsc.start(ctx.currentTime);

  // Route personal video spoken audio straight into the export mix (zero speaker echo)
  let videoAudioSrc = null;
  if (personalVideoEl) {
    try {
      videoAudioSrc = ctx.createMediaElementSource(personalVideoEl);
      const videoGain = ctx.createGain();
      videoGain.gain.setValueAtTime(1.0, ctx.currentTime);
      videoAudioSrc.connect(videoGain);
      videoGain.connect(master);
    } catch {
      videoAudioSrc = null;
    }
  }

  // Decode optional personal voice note / uploaded audio clip BEFORE computing start time
  let decodedVoice = null;
  if (voiceArrayBuffer && !personalVideoEl) {
    try {
      decodedVoice = await ctx.decodeAudioData(voiceArrayBuffer.slice(0));
    } catch {
      decodedVoice = null;
    }
  }

  const startPlayback = () => {
    const start = ctx.currentTime + 0.04;
    master.gain.setValueAtTime(1.0, start);
    master.gain.setValueAtTime(1.0, start + Math.max(durationSec - 0.85, 0.5));
    master.gain.linearRampToValueAtTime(0.001, start + durationSec);

    // Background instrument melody (ducks smoothly when person starts speaking in video)
    if (includeMusic) {
      const musicBus = ctx.createGain();
      if (personalVideoEl) {
        musicBus.gain.setValueAtTime(0.82, start);
        musicBus.gain.setValueAtTime(0.82, start + Math.max(0.2, videoStartOffsetSec - 0.15));
        musicBus.gain.linearRampToValueAtTime(
          muteMusicDuringVideo ? 0.0001 : 0.12,
          start + videoStartOffsetSec + 0.45
        );
      } else {
        musicBus.gain.setValueAtTime(decodedVoice ? 0.28 : 0.85, start);
      }
      musicBus.connect(master);

      const singlePhrase = getShortVideoMelody(melodyId, 16);
      const phraseLen =
        singlePhrase.length > 0
          ? singlePhrase[singlePhrase.length - 1][0] + singlePhrase[singlePhrase.length - 1][3] + 0.85
          : 7.5;
      const musicLimit = personalVideoEl && muteMusicDuringVideo ? videoStartOffsetSec + 0.6 : durationSec - 0.35;
      for (let loopOffset = 0; loopOffset < musicLimit; loopOffset += Math.max(phraseLen, 3.5)) {
        for (const [offset, melody, harmony, dur] of singlePhrase) {
          const tNote = loopOffset + offset;
          if (tNote > musicLimit) break;
          if (melody) scheduleInstrumentNote(ctx, musicBus, instrumentId, start + tNote, melody, dur, 1.0);
          if (harmony) scheduleInstrumentNote(ctx, musicBus, instrumentId, start + tNote, harmony * 0.5, dur * 1.15, 0.58);
        }
      }
    }

    // Synthesized tactile Foley SFX (seal pop, paper glide, reveal chime)
    if (includeFoley) {
      const foleyBus = ctx.createGain();
      foleyBus.gain.setValueAtTime(decodedVoice || personalVideoEl ? 0.55 : 0.95, start);
      foleyBus.connect(master);
      scheduleFoleySfx(ctx, foleyBus, start, scale);
    }

    // Personal voice note / custom audio clip
    if (decodedVoice) {
      const voiceSrc = ctx.createBufferSource();
      voiceSrc.buffer = decodedVoice;
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(0.95, start);
      voiceSrc.connect(voiceGain);
      voiceGain.connect(master);
      voiceSrc.start(start + 0.35);
    }
  };

  return {
    track: dest.stream.getAudioTracks()[0],
    startPlayback,
    cleanup: () => {
      try {
        if (videoAudioSrc) videoAudioSrc.disconnect();
      } catch {
        // Ignore
      }
      try {
        keepAliveOsc.stop();
      } catch {
        // Ignore
      }
      try {
        ctx.close();
      } catch {
        // Ignore close errors
      }
    },
  };
}

function drawSparkle(ctx, x, y, size, color, alpha) {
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

function drawFoilSweep(ctx, cx, cy, cw, ch, progress) {
  if (progress <= 0 || progress >= 1) return;
  ctx.save();
  roundRect(ctx, cx, cy, cw, ch, 18);
  ctx.clip();
  const sweepX = cx - cw * 0.5 + progress * cw * 2.0;
  const g = ctx.createLinearGradient(sweepX - 110, cy, sweepX + 110, cy + ch * 0.7);
  g.addColorStop(0, 'rgba(255, 248, 224, 0)');
  g.addColorStop(0.5, 'rgba(255, 244, 205, 0.24)');
  g.addColorStop(1, 'rgba(255, 248, 224, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx, cy, cw, ch);
  ctx.restore();
}

function drawBurstParticles(ctx, originX, originY, progress, accent) {
  if (progress <= 0 || progress >= 1) return;
  const alpha = (1 - progress) * 0.9;
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2 + (i % 3) * 0.14;
    const dist = (38 + (i % 5) * 36) * easeOutCubic(progress);
    const px = originX + Math.cos(angle) * dist;
    const py = originY + Math.sin(angle) * dist - progress * 24;
    drawSparkle(ctx, px, py, (5 + (i % 3) * 3) * (1 - progress * 0.5), i % 2 === 0 ? accent : '#fff6de', alpha);
  }
}

function drawEnvelopeLiner(ctx, linerId, ex, ey, envW, envH, accent) {
  if (!linerId || linerId === 'solid') return;
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;

  if (linerId === 'stripes') {
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 2;
    for (let x = ex - envH; x < ex + envW + envH; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, ey - envH);
      ctx.lineTo(x + envH * 0.9, ey + envH);
      ctx.stroke();
    }
  } else if (linerId === 'stars') {
    for (let i = 0; i < 24; i++) {
      const sx = ex + ((i * 83) % Math.round(envW));
      const sy = ey - envH * 0.5 + ((i * 59) % Math.round(envH * 0.9));
      drawSparkle(ctx, sx, sy, 3.5 + (i % 3) * 1.6, accent, 0.36);
    }
  } else if (linerId === 'botanical') {
    ctx.globalAlpha = 0.24;
    for (let i = 0; i < 9; i++) {
      const bx = ex + 40 + (i * (envW - 80)) / 8;
      const by = ey - 10 - (i % 3) * 34;
      ctx.beginPath();
      ctx.ellipse(bx, by, 7, 16, 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(bx + 12, by + 6, 6, 14, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function isVideoExportSupported() {
  return (
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function' &&
    typeof MediaRecorder !== 'undefined'
  );
}

/**
 * Renders an instant high-craft visual preview of the chosen Cinema Opening Scene
 * (Sobre Deluxe + Liner, Caja Regalo, Tarjeta 3D, or Intro Cine) onto a mini canvas.
 */
export function renderSceneSnapshot(canvas, state) {
  if (!canvas) return;
  const W = 380;
  const H = 220;
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
  }
  const ctx = canvas.getContext('2d');
  const pal = resolveEnvelopeStyle(state);
  const occ = getOccasionById(state.occasionId);
  const sceneId = state.videoSceneId || 'envelope';

  // Background stage matching chosen envelope/scene palette
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, pal.bgTop);
  bg.addColorStop(1, pal.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, W * 0.52);
  glow.addColorStop(0, pal.glow);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  if (sceneId === 'giftbox') {
    const bw = 122;
    const bh = 96;
    const bx = W / 2 - bw / 2;
    const by = H / 2 - bh / 2 + 16;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 20;
    ctx.shadowOffsetY = 8;
    const bGrad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    bGrad.addColorStop(0, pal.envBody);
    bGrad.addColorStop(1, pal.envBodyDark);
    ctx.fillStyle = bGrad;
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.fill();
    ctx.restore();

    const rGrad = ctx.createLinearGradient(W / 2 - 10, by, W / 2 + 10, by);
    rGrad.addColorStop(0, '#9c7224');
    rGrad.addColorStop(0.5, '#fae6aa');
    rGrad.addColorStop(1, '#9c7224');
    ctx.fillStyle = rGrad;
    ctx.fillRect(W / 2 - 9, by, 18, bh);

    // Lid + Bow
    const lw = bw + 14;
    const lh = 26;
    ctx.fillStyle = pal.envFlap;
    roundRect(ctx, W / 2 - lw / 2, by - 14, lw, lh, 7);
    ctx.fill();
    ctx.strokeStyle = pal.envStroke;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = rGrad;
    ctx.fillRect(W / 2 - 9, by - 14, 18, lh);

    ctx.fillStyle = '#f2d382';
    ctx.beginPath();
    ctx.ellipse(W / 2 - 18, by - 22, 18, 9, -0.25, 0, Math.PI * 2);
    ctx.ellipse(W / 2 + 18, by - 22, 18, 9, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W / 2, by - 20, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (sceneId === 'foldcard') {
    const cw = 128;
    const ch = 166;
    const cx = W / 2 - cw / 2;
    const cy = H / 2 - ch / 2;

    // Back white page peeking right
    ctx.fillStyle = '#f4eee2';
    roundRect(ctx, cx + 12, cy + 4, cw, ch - 8, 10);
    ctx.fill();

    // Front linen cover
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    const cGrad = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
    cGrad.addColorStop(0, pal.envBody);
    cGrad.addColorStop(1, pal.envBodyDark);
    ctx.fillStyle = cGrad;
    roundRect(ctx, cx, cy, cw, ch, 10);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = pal.envStroke;
    ctx.lineWidth = 1.2;
    roundRect(ctx, cx + 9, cy + 9, cw - 18, ch - 18, 6);
    ctx.stroke();

    drawEmblem(ctx, state.emblemId, cx + cw / 2, cy + ch * 0.4, 24, pal.accent, '#fff2cb', state.sender);
    ctx.fillStyle = pal.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 15px "Cormorant Garamond", Georgia, serif';
    ctx.fillText((state.recipient || 'Para ti').slice(0, 18), cx + cw / 2, cy + ch * 0.68);
  } else if (sceneId === 'cinema') {
    // Anamorphic golden light-leak flare + kinetic title card
    const fl = ctx.createRadialGradient(W * 0.65, H * 0.45, 4, W * 0.65, H * 0.45, W * 0.46);
    fl.addColorStop(0, 'rgba(246, 214, 134, 0.34)');
    fl.addColorStop(1, 'transparent');
    ctx.fillStyle = fl;
    ctx.fillRect(0, 0, W, H);

    // Cinema letterbox bars
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(0, 0, W, 22);
    ctx.fillRect(0, H - 22, W, 22);

    drawEmblem(ctx, state.emblemId, W / 2, H * 0.34, 22, pal.accent, '#fff2cb', state.sender);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.accent;
    ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
    ctx.fillText((occ.pretitle || 'TARJETA ESPECIAL').toUpperCase(), W / 2, H * 0.55);
    ctx.fillStyle = pal.text;
    ctx.font = '600 26px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(state.recipient || 'Para ti', W / 2, H * 0.7);
  } else {
    // Sobre Deluxe with slightly open top flap peeking the chosen interior liner + ribbon + wax seal!
    const ew = 196;
    const eh = 122;
    const ex = W / 2 - ew / 2;
    const ey = H / 2 - eh / 2 + 20;

    // Open upper flap showing chosen liner pattern clearly!
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ex + 6, ey + 2);
    ctx.lineTo(ex + ew - 6, ey + 2);
    ctx.lineTo(W / 2, ey - 50);
    ctx.closePath();
    ctx.fillStyle = pal.envFlapBack;
    ctx.fill();
    ctx.clip();
    drawEnvelopeLiner(ctx, pal.linerId, ex, ey, ew, eh, pal.accent);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ex + 6, ey + 2);
    ctx.lineTo(ex + ew - 6, ey + 2);
    ctx.lineTo(W / 2, ey - 50);
    ctx.closePath();
    ctx.strokeStyle = pal.envStroke;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // Envelope body
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.48)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    const bGrad = ctx.createLinearGradient(ex, ey, ex + ew, ey + eh);
    bGrad.addColorStop(0, pal.envBody);
    bGrad.addColorStop(1, pal.envBodyDark);
    ctx.fillStyle = bGrad;
    roundRect(ctx, ex, ey, ew, eh, 12);
    ctx.fill();
    ctx.restore();

    // V-pocket
    ctx.save();
    roundRect(ctx, ex, ey, ew, eh, 12);
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(W / 2, ey + eh * 0.56);
    ctx.lineTo(ex + ew, ey);
    ctx.lineTo(ex + ew, ey + eh);
    ctx.lineTo(ex, ey + eh);
    ctx.closePath();
    ctx.fillStyle = pal.envPocket;
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = pal.envStroke;
    ctx.lineWidth = 1.2;
    roundRect(ctx, ex, ey, ew, eh, 12);
    ctx.stroke();

    // Silk ribbon band
    const rGrad = ctx.createLinearGradient(ex, ey + eh * 0.52 - 5, ex, ey + eh * 0.52 + 5);
    rGrad.addColorStop(0, '#a67b27');
    rGrad.addColorStop(0.5, '#fae6aa');
    rGrad.addColorStop(1, '#9c7224');
    ctx.fillStyle = rGrad;
    ctx.fillRect(ex + 1, ey + eh * 0.52 - 4, ew - 2, 8);

    // Real vector Wax Seal
    const sx = W / 2;
    const sy = ey + eh * 0.52;
    const sr = 20;
    const sGrad = ctx.createRadialGradient(sx - 5, sy - 5, 2, sx, sy, sr);
    sGrad.addColorStop(0, pal.sealTop);
    sGrad.addColorStop(1, pal.sealBottom);
    ctx.fillStyle = sGrad;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
    drawEmblem(ctx, state.emblemId, sx, sy, sr * 0.5, pal.sealInk, pal.sealInk, state.sender);
  }
}

export async function exportEnvelopeVideo({
  postcardCanvas,
  previewCanvas,
  state,
  voiceArrayBuffer = null,
  personalVideo = null,
  onVideoFrame = null,
  audioContext = null,
  onProgress,
  signal,
}) {
  if (!isVideoExportSupported()) {
    throw new Error('Tu navegador no soporta grabación de video local. Prueba en Chrome, Edge o Safari.');
  }

  const dims = VIDEO_DIMENSIONS[state.formatId] || VIDEO_DIMENSIONS.portrait;
  const W = dims.width;
  const H = dims.height;
  const pace = getVideoPaceById(state.videoPaceId);
  const hasPersonalVideo = Boolean(personalVideo && personalVideo.blob && personalVideo.trimDuration > 0);
  const VIDEO_INTRO_SEC = 3.2;
  const trimStart = hasPersonalVideo ? Math.max(0, Number(personalVideo.trimStart) || 0) : 0;
  const trimDuration = hasPersonalVideo ? Math.max(1, Math.min(45, Number(personalVideo.trimDuration) || 5)) : 0;
  const DURATION_SEC = hasPersonalVideo ? VIDEO_INTRO_SEC + trimDuration + 0.9 : pace.duration;
  const scale = hasPersonalVideo ? 1.0 : DURATION_SEC / 7.6;
  const sceneId = state.videoSceneId || 'envelope';

  // Prepare hidden clone <video> pre-seeked to trimStart when exporting a Video-Tarjeta
  let exportVideoEl = null;
  let exportVideoUrl = null;
  if (hasPersonalVideo) {
    exportVideoUrl = URL.createObjectURL(personalVideo.blob);
    exportVideoEl = document.createElement('video');
    exportVideoEl.src = exportVideoUrl;
    exportVideoEl.playsInline = true;
    exportVideoEl.setAttribute('playsinline', '');
    exportVideoEl.preload = 'auto';
    exportVideoEl.muted = false;
    exportVideoEl.volume = 1.0;

    await new Promise((res) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        res();
      };
      const seekToStart = () => {
        try {
          if (trimStart > 0.02 && Number.isFinite(exportVideoEl.duration)) {
            exportVideoEl.addEventListener('seeked', finish, { once: true });
            exportVideoEl.currentTime = Math.min(trimStart, Math.max(0, exportVideoEl.duration - 0.1));
          } else {
            finish();
          }
        } catch {
          finish();
        }
      };
      if (exportVideoEl.readyState >= 1) {
        seekToStart();
      } else {
        exportVideoEl.addEventListener('loadedmetadata', seekToStart, { once: true });
        exportVideoEl.addEventListener('error', finish, { once: true });
      }
      setTimeout(finish, 2500);
    });

    if (typeof onVideoFrame === 'function') {
      onVideoFrame(exportVideoEl);
    }
  }

  const canvas = previewCanvas || document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const occasion = getOccasionById(state.occasionId);
  const resolvedMelodyId = state.melodyId && state.melodyId !== 'auto' ? state.melodyId : occasion.melodyId;
  const particleMode = occasion.particleMode || 'snow';
  const pal = resolveEnvelopeStyle(state);
  const pretitleText = (occasion.pretitle || 'Tienes una tarjeta especial').toUpperCase();
  const cleanRecipient = (state.recipient || '').trim();
  const recipientHeading = !cleanRecipient
    ? 'Para ti'
    : /^para\b/i.test(cleanRecipient)
      ? cleanRecipient
      : `Para ${cleanRecipient}`;
  const senderSub = state.sender && state.sender.trim() ? `Enviada con cariño por ${state.sender.trim()}` : '';

  const flakes = Array.from({ length: 50 }, (_, i) => ({
    x: (i * 197.3) % W,
    y: (i * 113.7) % H,
    r: 1.4 + (i % 4) * 0.85,
    w: 5 + (i % 4) * 2.2,
    h: 3 + (i % 3) * 1.6,
    vy: 30 + (i % 5) * 15,
    phase: i * 0.9,
    rotSpeed: (i % 2 === 0 ? 1 : -1) * (1.2 + (i % 4) * 0.5),
    alpha: 0.28 + (i % 4) * 0.14,
    colorIdx: i,
  }));

  const stars = Array.from({ length: 42 }, (_, i) => ({
    x: (i * 239.1 + 43) % W,
    y: (i * 157.9 + 29) % H,
    r: 0.8 + (i % 3) * 0.65,
    phase: i * 1.1,
  }));

  const audioSetup = await createSilentAudioTrack({
    audioContext,
    durationSec: DURATION_SEC,
    scale,
    melodyId: resolvedMelodyId,
    instrumentId: state.instrumentId || 'musicbox',
    includeMusic: Boolean(state.music),
    includeFoley: state.foleyEnabled !== false,
    voiceArrayBuffer,
    personalVideoEl: exportVideoEl,
    videoStartOffsetSec: VIDEO_INTRO_SEC,
    muteMusicDuringVideo: Boolean(state.muteMusicDuringVideo),
  });

  if (signal && signal.aborted) {
    if (audioSetup) audioSetup.cleanup();
    throw new DOMException('Cancelado', 'AbortError');
  }

  return new Promise((resolve, reject) => {
    const videoStream = canvas.captureStream(30);
    const combinedStream = new MediaStream([...videoStream.getVideoTracks()]);
    if (audioSetup && audioSetup.track) {
      combinedStream.addTrack(audioSetup.track);
    }

    const mimeType = pickBestMimeType(Boolean(audioSetup));
    const recorderOpts = { videoBitsPerSecond: 3_600_000 };
    if (mimeType) recorderOpts.mimeType = mimeType;

    let recorder;
    try {
      recorder = new MediaRecorder(combinedStream, recorderOpts);
    } catch (err) {
      if (audioSetup) audioSetup.cleanup();
      reject(err);
      return;
    }

    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    let rafId = null;
    let cancelled = false;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (exportVideoEl) {
        try {
          exportVideoEl.pause();
          exportVideoEl.removeAttribute('src');
          exportVideoEl.load();
        } catch {
          // ignore
        }
      }
      if (exportVideoUrl) {
        try {
          URL.revokeObjectURL(exportVideoUrl);
        } catch {
          // ignore
        }
      }
      if (audioSetup) audioSetup.cleanup();
      combinedStream.getTracks().forEach((tr) => tr.stop());
    };

    if (signal) {
      signal.addEventListener(
        'abort',
        () => {
          cancelled = true;
          try {
            if (recorder.state !== 'inactive') recorder.stop();
          } catch {
            // ignore
          }
          cleanup();
          reject(new DOMException('Cancelado', 'AbortError'));
        },
        { once: true }
      );
    }

    recorder.onstop = () => {
      cleanup();
      if (cancelled) return;
      const finalMime = recorder.mimeType || mimeType || 'video/webm';
      const isMp4 = finalMime.includes('mp4');
      const extension = isMp4 ? 'mp4' : 'webm';
      const slug =
        (state.recipient || state.title || 'lumie')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 30) || 'lumie';

      const blob = new Blob(chunks, { type: finalMime });
      resolve({
        blob,
        mimeType: finalMime,
        extension,
        isMp4,
        filename: `sobre-${slug}.${extension}`,
      });
    };

    const cardRatio = postcardCanvas.width / postcardCanvas.height;
    const maxFinalW = W * 0.86;
    const maxFinalH = H * 0.86;
    let finalCardW = maxFinalW;
    let finalCardH = finalCardW / cardRatio;
    if (finalCardH > maxFinalH) {
      finalCardH = maxFinalH;
      finalCardW = finalCardH * cardRatio;
    }

    const drawSharedHeader = (headAlpha, baseY, headOffsetY) => {
      if (headAlpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = headAlpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.fillStyle = pal.accent;
      ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(pretitleText, W / 2, baseY - 118 + headOffsetY);

      ctx.fillStyle = pal.text;
      ctx.font = '600 48px "Cormorant Garamond", Georgia, serif';
      ctx.fillText(recipientHeading, W / 2, baseY - 70 + headOffsetY);

      if (senderSub) {
        ctx.fillStyle = pal.textMuted;
        ctx.font = '500 19px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(senderSub, W / 2, baseY - 30 + headOffsetY);
      }
      ctx.restore();
    };

    const drawSettledCard = (cx, cy, curW, curH, t, alpha = 1) => {
      ctx.save();
      ctx.globalAlpha = alpha;

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
      ctx.shadowBlur = 48;
      ctx.shadowOffsetY = 20;
      ctx.fillStyle = '#141210';
      roundRect(ctx, cx, cy, curW, curH, 18);
      ctx.fill();
      ctx.restore();

      ctx.save();
      roundRect(ctx, cx, cy, curW, curH, 18);
      ctx.clip();
      // Subtle living Ken Burns zoom breath once the card settles
      const kb = easeInOutCubic((t - 3.7) / 3.8) * 0.036;
      const drawW = curW * (1 + kb);
      const drawH = curH * (1 + kb);
      const drawX = cx - (drawW - curW) / 2;
      const drawY = cy - (drawH - curH) / 2;
      ctx.drawImage(postcardCanvas, drawX, drawY, drawW, drawH);
      ctx.restore();

      // Animated luxury metallic foil light-sweep across the revealed card!
      const sheenProgress = clamp01((t - 4.15) / 1.45);
      if (sheenProgress > 0 && sheenProgress < 1) {
        drawFoilSweep(ctx, cx, cy, curW, curH, sheenProgress);
      }

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1.5;
      roundRect(ctx, cx, cy, curW, curH, 18);
      ctx.stroke();

      if (t > 3.85) {
        const sp = Math.sin(clamp01((t - 3.85) / 1.9) * Math.PI);
        if (sp > 0.02) {
          drawSparkle(ctx, cx - 18, cy + 28, 12 * sp, pal.accent, sp * 0.8);
          drawSparkle(ctx, cx + curW + 18, cy + curH - 36, 13 * sp, pal.accent, sp * 0.8);
          drawSparkle(ctx, cx + curW + 14, cy + 44, 8 * sp, '#fff5db', sp * 0.7);
        }
      }
      ctx.restore();
    };

    function drawEnvelopeScene(t, rawT) {
      const envW = Math.round(W * 0.66);
      const envH = Math.round(envW / 1.48);
      const envCx = W / 2;
      const envCy = H * 0.54;

      const introAlpha = easeOutCubic(t / 0.65);
      const headerFadeOut = 1 - easeInOutCubic((t - 2.6) / 0.7);
      const ribbonOpen = easeInOutCubic((t - 1.05) / 0.52);
      const sealBreak = easeInOutCubic((t - 1.55) / 0.42);
      const flapOpen = easeInOutCubic((t - 1.85) / 0.72);
      const cardSlideOut = easeInOutCubic((t - 2.45) / 0.82);
      const envelopeFadeOut = 1 - easeInOutCubic((t - 3.15) / 0.65);
      const cardGrow = easeOutBack((t - 3.15) / 0.9);
      const cardZoomRaw = easeInOutCubic((t - 3.15) / 0.85);

      const headOffsetY = (1 - introAlpha) * 14 - (1 - headerFadeOut) * 20;
      drawSharedHeader(introAlpha * headerFadeOut, envCy - envH / 2, headOffsetY);

      const envAlpha = introAlpha * envelopeFadeOut;
      const gentleFloat = Math.sin(rawT * 2.2) * 3.5;
      const envFloatY = gentleFloat + (1 - envelopeFadeOut) * 65 + (1 - introAlpha) * 24;
      const ex = envCx - envW / 2;
      const ey = envCy - envH / 2 + envFloatY;
      const baseEy = envCy - envH / 2 + gentleFloat;

      const miniCardW = envW * 0.84;
      const miniCardH = miniCardW / cardRatio;
      const miniStartY = ey + envH * 0.16;
      const miniEmergedY = baseEy - envH * 0.44;

      if (envAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = envAlpha;

        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = 42;
        ctx.shadowOffsetY = 20;
        const bodyGrad = ctx.createLinearGradient(ex, ey, ex + envW, ey + envH);
        bodyGrad.addColorStop(0, pal.envBody);
        bodyGrad.addColorStop(1, pal.envBodyDark);
        ctx.fillStyle = bodyGrad;
        roundRect(ctx, ex, ey, envW, envH, 18);
        ctx.fill();
        ctx.restore();

        const flapTipY = ey + envH * (0.58 - flapOpen * 1.06);
        if (flapOpen > 0.5) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(ex + 6, ey + 2);
          ctx.lineTo(ex + envW - 6, ey + 2);
          ctx.lineTo(envCx, flapTipY);
          ctx.closePath();
          ctx.fillStyle = pal.envFlapBack;
          ctx.fill();
          ctx.clip();
          drawEnvelopeLiner(ctx, pal.linerId, ex, ey, envW, envH, pal.accent);
          ctx.restore();

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(ex + 6, ey + 2);
          ctx.lineTo(ex + envW - 6, ey + 2);
          ctx.lineTo(envCx, flapTipY);
          ctx.closePath();
          ctx.strokeStyle = pal.envStroke;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();
        }

        if (cardZoomRaw <= 0.01 && flapOpen > 0.35) {
          const curY = miniStartY + (miniEmergedY - miniStartY) * cardSlideOut;
          ctx.save();
          ctx.beginPath();
          ctx.rect(ex - 20, 0, envW + 40, ey + envH - 8);
          ctx.clip();
          roundRect(ctx, envCx - miniCardW / 2, curY, miniCardW, miniCardH, 10);
          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.32)';
          ctx.shadowBlur = 18;
          ctx.fillStyle = '#141210';
          ctx.fill();
          ctx.restore();
          ctx.save();
          roundRect(ctx, envCx - miniCardW / 2, curY, miniCardW, miniCardH, 10);
          ctx.clip();
          ctx.drawImage(postcardCanvas, envCx - miniCardW / 2, curY, miniCardW, miniCardH);
          ctx.restore();
          ctx.restore();
        }

        // Front V-pocket
        ctx.save();
        roundRect(ctx, ex, ey, envW, envH, 18);
        ctx.clip();
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(envCx, ey + envH * 0.58);
        ctx.lineTo(ex + envW, ey);
        ctx.lineTo(ex + envW, ey + envH);
        ctx.lineTo(ex, ey + envH);
        ctx.closePath();
        ctx.fillStyle = pal.envPocket;
        ctx.fill();

        ctx.strokeStyle = pal.envStroke;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ex, ey + envH);
        ctx.lineTo(envCx, ey + envH * 0.55);
        ctx.lineTo(ex + envW, ey + envH);
        ctx.stroke();

        if (pal.airmail) {
          ctx.strokeStyle = 'rgba(155, 34, 38, 0.45)';
          ctx.lineWidth = 5;
          ctx.setLineDash([14, 12]);
          ctx.strokeRect(ex + 12, ey + 12, envW - 24, envH - 24);
          ctx.setLineDash([]);
        }
        ctx.restore();

        ctx.strokeStyle = pal.envStroke;
        ctx.lineWidth = 1.5;
        roundRect(ctx, ex, ey, envW, envH, 18);
        ctx.stroke();

        if (flapOpen <= 0.5) {
          ctx.save();
          roundRect(ctx, ex, ey, envW, envH, 18);
          ctx.clip();
          ctx.beginPath();
          ctx.moveTo(ex, ey);
          ctx.lineTo(ex + envW, ey);
          ctx.lineTo(envCx, flapTipY);
          ctx.closePath();
          ctx.fillStyle = pal.envFlap;
          ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
          ctx.shadowBlur = 16;
          ctx.shadowOffsetY = 6;
          ctx.fill();
          ctx.restore();
        }

        // Deluxe Silk Satin Ribbon that unties smoothly before seal cracks
        const ribbonAlpha = 1 - ribbonOpen;
        if (ribbonAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = envAlpha * ribbonAlpha;
          const ry = ey + envH * 0.54;
          const rGrad = ctx.createLinearGradient(ex, ry - 9, ex, ry + 9);
          rGrad.addColorStop(0, '#c29842');
          rGrad.addColorStop(0.5, '#fae6aa');
          rGrad.addColorStop(1, '#9c7224');
          ctx.fillStyle = rGrad;
          const splitGap = ribbonOpen * (envW * 0.48);
          ctx.fillRect(ex + 2, ry - 7, Math.max(0, envW / 2 - splitGap), 14);
          ctx.fillRect(envCx + splitGap, ry - 7, Math.max(0, envW / 2 - splitGap - 2), 14);
          ctx.restore();
        }

        // Wax Seal + Sparkle Dust Burst
        const sealAlpha = 1 - sealBreak;
        const sx = envCx;
        const sy = ey + envH * 0.54;
        if (sealAlpha > 0.01) {
          const sr = 37 * (1 - sealBreak * 0.3);
          ctx.save();
          ctx.globalAlpha = envAlpha * sealAlpha;
          ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
          ctx.shadowBlur = 18;
          ctx.shadowOffsetY = 6;
          const sGrad = ctx.createRadialGradient(sx - sr * 0.3, sy - sr * 0.3, 4, sx, sy, sr);
          sGrad.addColorStop(0, pal.sealTop);
          sGrad.addColorStop(1, pal.sealBottom);
          ctx.fillStyle = sGrad;
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.strokeStyle = 'rgba(255, 232, 198, 0.38)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sx, sy, sr * 0.78, 0, Math.PI * 2);
          ctx.stroke();
          drawEmblem(ctx, state.emblemId, sx, sy, sr * 0.46, pal.sealInk, pal.sealInk, state.sender);
          ctx.restore();
        }

        drawBurstParticles(ctx, sx, sy, clamp01((t - 1.55) / 0.85), pal.accent);
        ctx.restore();
      }

      if (cardZoomRaw > 0.01) {
        const curW = miniCardW + (finalCardW - miniCardW) * cardGrow;
        const curH = miniCardH + (finalCardH - miniCardH) * cardGrow;
        const curCy = (miniEmergedY + miniCardH / 2) + (H / 2 - (miniEmergedY + miniCardH / 2)) * cardZoomRaw;
        drawSettledCard(W / 2 - curW / 2, curCy - curH / 2, curW, curH, t);
      }
    }

    function drawGiftBoxScene(t, rawT) {
      const boxW = Math.round(W * 0.46);
      const boxH = Math.round(boxW * 0.86);
      const bx = W / 2 - boxW / 2;
      const by = H * 0.56 - boxH / 2 + Math.sin(rawT * 2.2) * 3;

      const introAlpha = easeOutCubic(t / 0.6);
      const headerFade = 1 - easeInOutCubic((t - 2.3) / 0.65);
      const lidLift = easeInOutCubic((t - 1.45) / 0.95);
      const boxFade = 1 - easeInOutCubic((t - 2.95) / 0.65);
      const cardPop = easeOutBack((t - 2.15) / 1.15);
      const cardZoom = easeInOutCubic((t - 2.15) / 1.05);

      drawSharedHeader(introAlpha * headerFade, by - 28, (1 - introAlpha) * 14 - (1 - headerFade) * 18);

      // Golden light beam radiating upward when lid opens
      const beamAlpha = easeOutCubic((t - 1.55) / 0.55) * boxFade;
      if (beamAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = beamAlpha * 0.6;
        const beam = ctx.createLinearGradient(W / 2, by + 10, W / 2, by - 360);
        beam.addColorStop(0, 'rgba(246, 214, 128, 0.85)');
        beam.addColorStop(1, 'transparent');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(bx + 18, by + 10);
        ctx.lineTo(bx + boxW - 18, by + 10);
        ctx.lineTo(W / 2 + boxW * 0.82, by - 340);
        ctx.lineTo(W / 2 - boxW * 0.82, by - 340);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Gift Box Base
      const envAlpha = introAlpha * boxFade;
      if (envAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = envAlpha;
        const dropY = (1 - boxFade) * 70;
        const curBy = by + dropY;

        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = 40;
        ctx.shadowOffsetY = 20;
        const bGrad = ctx.createLinearGradient(bx, curBy, bx + boxW, curBy + boxH);
        bGrad.addColorStop(0, pal.envBody);
        bGrad.addColorStop(1, pal.envBodyDark);
        ctx.fillStyle = bGrad;
        roundRect(ctx, bx, curBy, boxW, boxH, 16);
        ctx.fill();
        ctx.shadowColor = 'transparent';

        // Vertical gold ribbon on box base
        const rGrad = ctx.createLinearGradient(W / 2 - 20, curBy, W / 2 + 20, curBy);
        rGrad.addColorStop(0, '#9c7224');
        rGrad.addColorStop(0.5, '#fae6aa');
        rGrad.addColorStop(1, '#9c7224');
        ctx.fillStyle = rGrad;
        ctx.fillRect(W / 2 - 18, curBy, 36, boxH);

        ctx.strokeStyle = pal.envStroke;
        ctx.lineWidth = 1.5;
        roundRect(ctx, bx, curBy, boxW, boxH, 16);
        ctx.stroke();

        // Lid + Sculpted Satin Bow lifting off!
        const lidAlpha = 1 - clamp01((lidLift - 0.55) / 0.45);
        if (lidAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = envAlpha * lidAlpha;
          ctx.translate(W / 2, curBy - 10 - lidLift * 180);
          ctx.rotate(-lidLift * 0.16);
          const lidW = boxW + 26;
          const lidH = 56;
          ctx.fillStyle = pal.envFlap;
          roundRect(ctx, -lidW / 2, -lidH / 2, lidW, lidH, 12);
          ctx.fill();
          ctx.strokeStyle = pal.envStroke;
          ctx.stroke();
          ctx.fillStyle = rGrad;
          ctx.fillRect(-18, -lidH / 2, 36, lidH);

          // Bow loops on top of lid
          ctx.fillStyle = '#f2d382';
          ctx.beginPath();
          ctx.ellipse(-36, -lidH / 2 - 14, 34, 18, -0.25, 0, Math.PI * 2);
          ctx.ellipse(36, -lidH / 2 - 14, 34, 18, 0.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(0, -lidH / 2 - 10, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        drawBurstParticles(ctx, W / 2, by, clamp01((t - 1.65) / 1.0), pal.accent);
        ctx.restore();
      }

      // Card rising from box into full focus
      if (cardZoom > 0.01) {
        const curW = boxW * 0.72 + (finalCardW - boxW * 0.72) * cardPop;
        const curH = curW / cardRatio;
        const startCy = by + 20;
        const curCy = startCy + (H / 2 - startCy) * cardZoom;
        drawSettledCard(W / 2 - curW / 2, curCy - curH / 2, curW, curH, t, clamp01(cardZoom * 1.8));
      }
    }

    function drawFoldCardScene(t, rawT) {
      const introAlpha = easeOutCubic(t / 0.6);
      const openAngle = easeInOutCubic((t - 1.45) / 1.45) * Math.PI; // 0 -> PI
      const settle = easeInOutCubic((t - 2.65) / 0.95);

      const closedW = finalCardW * 0.76;
      const closedH = closedW / cardRatio;
      const curW = closedW + (finalCardW - closedW) * settle;
      const curH = closedH + (finalCardH - closedH) * settle;
      const cardX = W / 2 - curW / 2;
      const cardY = H / 2 - curH / 2 + Math.sin(rawT * 2.0) * (1 - settle) * 4;

      // Inside card revealed behind swinging cover
      if (openAngle > 0.05) {
        drawSettledCard(cardX, cardY, curW, curH, t, introAlpha);
      }

      // Swinging 3D Front Linen Cover anchored on left spine
      const cosA = Math.cos(openAngle);
      const coverAlpha = introAlpha * (1 - clamp01((openAngle - Math.PI * 0.65) / (Math.PI * 0.35)));
      if (coverAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = coverAlpha;
        ctx.translate(cardX, cardY);
        ctx.scale(Math.max(0.02, Math.abs(cosA)), 1);

        const drawX = cosA >= 0 ? 0 : -curW;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
        ctx.shadowBlur = 38;
        ctx.shadowOffsetY = 18;
        const cGrad = ctx.createLinearGradient(drawX, 0, drawX + curW, curH);
        cGrad.addColorStop(0, cosA >= 0 ? pal.envBody : pal.envFlapBack);
        cGrad.addColorStop(1, pal.envBodyDark);
        ctx.fillStyle = cGrad;
        roundRect(ctx, drawX, 0, curW, curH, 18);
        ctx.fill();
        ctx.shadowColor = 'transparent';

        ctx.strokeStyle = pal.envStroke;
        ctx.lineWidth = 2;
        roundRect(ctx, drawX + 18, 18, curW - 36, curH - 36, 12);
        ctx.stroke();

        if (cosA > 0.06) {
          drawEmblem(ctx, state.emblemId, curW / 2, curH * 0.38, 66, pal.accent, '#fff3d4', state.sender);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = pal.accent;
          ctx.font = '600 17px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(pretitleText, curW / 2, curH * 0.58);
          ctx.fillStyle = pal.text;
          ctx.font = '600 44px "Cormorant Garamond", Georgia, serif';
          ctx.fillText(recipientHeading, curW / 2, curH * 0.66);
          if (senderSub) {
            ctx.fillStyle = pal.textMuted;
            ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
            ctx.fillText(senderSub, curW / 2, curH * 0.74);
          }
        }
        ctx.restore();
      }
    }

    function drawCinemaScene(t, rawT) {
      const introIn = easeOutCubic(t / 0.85);
      const introOut = 1 - easeInOutCubic((t - 2.15) / 0.75);
      const titleAlpha = introIn * introOut;

      // Anamorphic golden light-leak flare sweeping horizontally
      const flareX = W * (0.1 + clamp01(t / 3.4) * 0.8);
      const flareAlpha = Math.sin(clamp01(t / 3.4) * Math.PI) * 0.38;
      if (flareAlpha > 0.01) {
        const fl = ctx.createRadialGradient(flareX, H * 0.48, 10, flareX, H * 0.48, W * 0.58);
        fl.addColorStop(0, `rgba(246, 214, 134, ${flareAlpha})`);
        fl.addColorStop(1, 'transparent');
        ctx.fillStyle = fl;
        ctx.fillRect(0, 0, W, H);
      }

      if (titleAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = titleAlpha;
        const driftY = (1 - introIn) * 20 - (1 - introOut) * 24;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        drawEmblem(ctx, state.emblemId, W / 2, H * 0.39 + driftY, 52, pal.accent, '#fff3d4', state.sender);

        ctx.fillStyle = pal.accent;
        ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(pretitleText, W / 2, H * 0.50 + driftY);

        ctx.fillStyle = pal.text;
        ctx.font = '600 58px "Cormorant Garamond", Georgia, serif';
        ctx.fillText(recipientHeading, W / 2, H * 0.57 + driftY);

        if (senderSub) {
          ctx.fillStyle = pal.textMuted;
          ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(senderSub, W / 2, H * 0.64 + driftY);
        }
        ctx.restore();
      }

      const cardReveal = easeOutCubic((t - 2.45) / 1.15);
      if (cardReveal > 0.01) {
        const s = 0.86 + 0.14 * cardReveal;
        const curW = finalCardW * s;
        const curH = finalCardH * s;
        const curY = H / 2 - curH / 2 + (1 - cardReveal) * 42;
        drawSettledCard(W / 2 - curW / 2, curY, curW, curH, t, cardReveal);
      }
    }

    function drawFrame(rawT) {
      let t = rawT / scale;
      if (hasPersonalVideo && rawT > 4.4) {
        // Hold card gracefully centered while personal video plays
        t = 4.4 + ((rawT - 4.4) / Math.max(1, DURATION_SEC - 4.4)) * 3.1;
      }

      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, pal.bgTop);
      bg.addColorStop(1, pal.bgBottom);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      const glow = ctx.createRadialGradient(W * 0.5, H * 0.45, 20, W * 0.5, H * 0.48, W * 0.72);
      glow.addColorStop(0, pal.glow);
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      for (const s of stars) {
        const a = 0.14 + 0.28 * (0.5 + 0.5 * Math.sin(rawT * 2.2 + s.phase));
        ctx.fillStyle = `rgba(255, 248, 232, ${a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (sceneId === 'giftbox') drawGiftBoxScene(t, rawT);
      else if (sceneId === 'foldcard') drawFoldCardScene(t, rawT);
      else if (sceneId === 'cinema') drawCinemaScene(t, rawT);
      else drawEnvelopeScene(t, rawT);

      // Foreground Particles
      if (state.snow) {
        for (const f of flakes) {
          const dirY = particleMode === 'sparkles' ? -0.55 : 1;
          const fy = (((f.y + rawT * f.vy * dirY) % (H + 24)) + (H + 24)) % (H + 24) - 12;
          const fx = (f.x + Math.sin(rawT * 1.4 + f.phase) * 20 + W) % W;

          if (particleMode === 'confetti') {
            const col = VIDEO_CONFETTI_COLORS[f.colorIdx % VIDEO_CONFETTI_COLORS.length].replace('ALPHA', f.alpha.toFixed(2));
            ctx.save();
            ctx.translate(fx, fy);
            ctx.rotate(rawT * f.rotSpeed + f.phase);
            ctx.fillStyle = col;
            ctx.fillRect(-f.w / 2, -f.h / 2, f.w, f.h);
            ctx.restore();
          } else if (particleMode === 'petals') {
            const col = VIDEO_PETAL_COLORS[f.colorIdx % VIDEO_PETAL_COLORS.length].replace('ALPHA', (f.alpha * 0.85).toFixed(2));
            ctx.save();
            ctx.translate(fx, fy);
            ctx.rotate(rawT * f.rotSpeed * 0.6 + f.phase);
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.ellipse(0, 0, f.w * 0.55, f.h * 0.85, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else if (particleMode === 'sparkles') {
            const twinkle = f.alpha * (0.4 + 0.6 * Math.sin(rawT * 3.1 + f.phase));
            drawSparkle(ctx, fx, fy, f.r * 2.4, pal.accent, twinkle);
          } else {
            ctx.fillStyle = `rgba(255, 250, 240, ${f.alpha})`;
            ctx.beginPath();
            ctx.arc(fx, fy, f.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    const startMs = performance.now();
    if (audioSetup && typeof audioSetup.startPlayback === 'function') {
      audioSetup.startPlayback();
    }
    recorder.start(200);

    let personalVideoStarted = false;
    let personalVideoPaused = false;

    function tick(now) {
      if (cancelled) return;
      const elapsedSec = (now - startMs) / 1000;
      const clampedT = Math.min(elapsedSec, DURATION_SEC);

      if (hasPersonalVideo && exportVideoEl) {
        if (!personalVideoStarted && elapsedSec >= VIDEO_INTRO_SEC) {
          personalVideoStarted = true;
          const p = exportVideoEl.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
        if (personalVideoStarted && !personalVideoPaused && elapsedSec >= VIDEO_INTRO_SEC + trimDuration) {
          personalVideoPaused = true;
          exportVideoEl.pause();
        }
        if (personalVideoStarted && typeof onVideoFrame === 'function' && exportVideoEl.readyState >= 2) {
          onVideoFrame(exportVideoEl);
        }
      }

      drawFrame(clampedT);

      if (onProgress) {
        const pct = Math.min(100, Math.round((clampedT / DURATION_SEC) * 100));
        let stageText = 'Preparando escena cinematográfica...';
        if (hasPersonalVideo) {
          if (elapsedSec < VIDEO_INTRO_SEC) {
            stageText = 'Abriendo sobre y revelando tu Video-Tarjeta...';
          } else if (elapsedSec < VIDEO_INTRO_SEC + trimDuration) {
            const played = Math.min(Math.ceil(elapsedSec - VIDEO_INTRO_SEC), Math.ceil(trimDuration));
            stageText = `Grabando tu mensaje en video (${played} s / ${Math.round(trimDuration)} s)...`;
          } else {
            stageText = 'Finalizando video MP4 HD...';
          }
        } else {
          const normT = clampedT / scale;
          if (normT >= 1.4 && normT < 2.6) {
            stageText =
              sceneId === 'giftbox'
                ? 'Abriendo caja de regalo...'
                : sceneId === 'foldcard'
                  ? 'Desplegando tarjeta 3D...'
                  : sceneId === 'cinema'
                    ? 'Proyectando intro de cine...'
                    : 'Desatando lazo y sello...';
          } else if (normT >= 2.6 && normT < 4.2) {
            stageText = 'Revelando tu tarjeta con brillo foil...';
          } else if (normT >= 4.2) {
            stageText = 'Mezclando audio y finalizando video HD...';
          }
        }
        onProgress(pct, stageText);
      }

      if (elapsedSec < DURATION_SEC) {
        rafId = requestAnimationFrame(tick);
      } else {
        try {
          if (recorder.state !== 'inactive') recorder.stop();
        } catch {
          // ignore
        }
      }
    }

    rafId = requestAnimationFrame(tick);
  });
}
