/* ==========================================================================
   Multi-Instrument Offline Audio, Foley SFX & Voice Note Engine — Lacre Studio v4.5
   Native HTML5 <audio> Synchronous PCM-WAV Synthesizer (100% Safari / iOS / WhatsApp safe)
   + Web Audio Helpers for MP4/WebM Video Export
   ========================================================================== */

const NOTES = {
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
  A5: 880.0,
};

const MELODIES = {
  birthday: {
    label: 'Cumpleaños Feliz',
    beatMs: 390,
    phrase: [
      ['G4', 'C4', 0.65], ['G4', null, 0.35], ['A4', 'C4', 1.0], ['G4', null, 1.0], ['C5', 'E4', 1.0], ['B4', 'G4', 2.0],
      ['G4', 'G4', 0.65], ['G4', null, 0.35], ['A4', 'G4', 1.0], ['G4', null, 1.0], ['D5', 'G4', 1.0], ['C5', 'C4', 2.0],
      ['G4', 'C4', 0.65], ['G4', null, 0.35], ['G5', 'C4', 1.0], ['E5', 'E4', 1.0], ['C5', 'F4', 1.0], ['B4', null, 1.0], ['A4', 'F4', 1.8],
      ['F5', 'F4', 0.65], ['F5', null, 0.35], ['E5', 'C4', 1.0], ['C5', 'G4', 1.0], ['D5', 'G4', 1.0], ['C5', 'C4', 2.8],
    ],
  },
  romance: {
    label: 'Vals de Aniversario',
    beatMs: 410,
    phrase: [
      ['E4', 'C4', 1.0], ['G4', null, 1.0], ['C5', 'E4', 1.0], ['B4', 'G4', 1.5], ['A4', null, 0.5], ['G4', null, 1.0],
      ['A4', 'F4', 1.0], ['C5', null, 1.0], ['E5', 'F4', 1.0], ['D5', 'G4', 2.0], ['B4', null, 1.0],
      ['C5', 'A4', 1.0], ['E5', null, 1.0], ['G5', 'C4', 1.5], ['E5', null, 0.5], ['D5', 'G4', 1.0], ['C5', 'C4', 3.0],
    ],
  },
  celebration: {
    label: 'Fanfarria Elegante',
    beatMs: 360,
    phrase: [
      ['C4', 'C4', 0.6], ['E4', null, 0.6], ['G4', 'C4', 0.8], ['C5', 'E4', 1.5], ['B4', null, 0.5], ['C5', 'F4', 1.0], ['D5', 'G4', 1.0],
      ['E5', 'C4', 1.5], ['D5', null, 0.5], ['C5', 'A4', 1.0], ['D5', 'F4', 1.0], ['E5', 'G4', 1.0], ['G5', 'C4', 1.5], ['E5', 'G4', 0.8], ['C5', 'C4', 2.8],
    ],
  },
  gratitude: {
    label: 'Acorde de Gratitud',
    beatMs: 420,
    phrase: [
      ['G4', 'C4', 1.0], ['E4', null, 0.5], ['G4', null, 0.5], ['C5', 'E4', 2.0], ['B4', 'G4', 1.0], ['A4', 'F4', 1.5], ['G4', null, 0.5], ['E4', 'C4', 2.0],
      ['F4', 'F4', 1.0], ['A4', null, 1.0], ['C5', 'F4', 1.0], ['B4', 'G4', 1.0], ['D5', 'G4', 1.0], ['C5', 'C4', 3.0],
    ],
  },
  love: {
    label: 'Serenata Nocturna',
    beatMs: 440,
    phrase: [
      ['E4', 'A4', 1.0], ['A4', null, 1.0], ['C5', 'E4', 1.5], ['B4', null, 0.5], ['A4', 'F4', 1.0], ['G4', 'C4', 2.0],
      ['A4', 'F4', 1.0], ['C5', null, 1.0], ['E5', 'C4', 1.5], ['D5', 'G4', 1.0], ['B4', null, 0.5], ['C5', 'C4', 3.0],
    ],
  },
  lullaby: {
    label: 'Arrullo Estelar',
    beatMs: 430,
    phrase: [
      ['E4', 'C4', 0.5], ['E4', null, 0.5], ['G4', 'C4', 2.0], ['E4', null, 0.5], ['E4', null, 0.5], ['G4', 'E4', 2.0],
      ['E4', 'C4', 0.5], ['G4', null, 0.5], ['C5', 'F4', 1.0], ['B4', 'G4', 1.0], ['A4', 'F4', 1.0], ['A4', null, 1.0], ['G4', 'C4', 2.2],
      ['D4', 'G4', 0.5], ['E4', null, 0.5], ['F4', 'G4', 1.0], ['D4', null, 1.0], ['E4', 'C4', 2.6],
    ],
  },
  hope: {
    label: 'Amanecer Cálido',
    beatMs: 400,
    phrase: [
      ['C4', 'C4', 0.8], ['G4', null, 0.8], ['E5', 'C4', 1.4], ['D5', 'G4', 1.0], ['C5', 'A4', 1.0], ['G4', null, 1.0],
      ['A4', 'F4', 1.0], ['B4', null, 0.8], ['C5', 'C4', 1.2], ['D5', 'G4', 1.0], ['E5', 'C4', 1.6], ['C5', 'C4', 2.6],
    ],
  },
  christmas: {
    label: 'Noche de Paz',
    beatMs: 430,
    phrase: [
      ['G4', 'C4', 1.5], ['A4', null, 0.5], ['G4', null, 1.0], ['E4', 'C4', 3.0],
      ['G4', 'C4', 1.5], ['A4', null, 0.5], ['G4', null, 1.0], ['E4', 'C4', 3.0],
      ['D5', 'G4', 2.0], ['D5', null, 1.0], ['B4', 'G4', 3.0],
      ['C5', 'C4', 2.0], ['C5', null, 1.0], ['G4', 'E4', 3.0],
      ['A4', 'F4', 2.0], ['A4', null, 1.0], ['C5', 'F4', 1.5], ['B4', null, 0.5], ['A4', null, 1.0],
      ['G4', 'C4', 1.5], ['A4', null, 0.5], ['G4', null, 1.0], ['E4', 'C4', 3.0],
      ['D5', 'G4', 2.0], ['D5', null, 1.0], ['F5', 'G4', 1.5], ['D5', null, 0.5], ['B4', null, 1.0],
      ['C5', 'C4', 3.0], ['E5', 'G4', 3.0],
      ['C5', 'C4', 1.5], ['G4', null, 0.5], ['E4', null, 1.0], ['G4', 'G4', 1.5], ['F4', null, 0.5], ['D4', null, 1.0], ['C4', 'C4', 4.5],
    ],
  },
};

export const MELODY_OPTIONS = [
  { id: 'auto', label: 'Automática (según categoría)' },
  ...Object.entries(MELODIES).map(([id, def]) => ({ id, label: def.label })),
];

/* ---------- Synchronous Studio-Grade PCM-WAV Synthesizer ---------- */

const WAV_SAMPLE_RATE = 24000;
const TWO_PI = Math.PI * 2;

function mixPcmNote(buffer, sampleRate, instrumentId, startSec, freq, durationSec, velocity = 1) {
  if (!freq || freq <= 0) return;
  const startIdx = Math.max(0, Math.floor(startSec * sampleRate));
  const tailSec =
    instrumentId === 'harp'
      ? Math.max(durationSec * 2.0, 1.5)
      : instrumentId === 'pad'
        ? Math.max(durationSec * 1.55, 1.35)
        : Math.max(durationSec * 1.55, 1.15);
  const len = Math.floor(tailSec * sampleRate);
  const endIdx = Math.min(buffer.length, startIdx + len);
  const w1 = (TWO_PI * freq) / sampleRate;

  if (instrumentId === 'piano') {
    const attackSmp = Math.max(1, Math.floor(0.01 * sampleRate));
    const decayRate = 3.2 / tailSec;
    const brightRate = 7.5 / tailSec;
    const wDetune = w1 * 1.0018;
    for (let i = startIdx; i < endIdx; i++) {
      const n = i - startIdx;
      const t = n / sampleRate;
      const env = (n < attackSmp ? n / attackSmp : 1) * Math.exp(-t * decayRate);
      const bright = Math.exp(-t * brightRate);
      const sample =
        0.58 * Math.sin(w1 * n) +
        0.24 * Math.sin(wDetune * n) +
        0.28 * bright * Math.sin(w1 * 2 * n) +
        0.14 * bright * Math.sin(w1 * 3 * n) +
        0.06 * bright * bright * Math.sin(w1 * 4 * n);
      buffer[i] += sample * env * 0.48 * velocity;
    }
  } else if (instrumentId === 'harp') {
    const attackSmp = Math.max(1, Math.floor(0.005 * sampleRate));
    const decayRate = 2.8 / tailSec;
    const shimmerRate = 9.0 / tailSec;
    for (let i = startIdx; i < endIdx; i++) {
      const n = i - startIdx;
      const t = n / sampleRate;
      const env = (n < attackSmp ? n / attackSmp : 1) * Math.exp(-t * decayRate);
      const shimmer = Math.exp(-t * shimmerRate);
      const sample =
        0.65 * Math.sin(w1 * n) +
        0.28 * shimmer * Math.sin(w1 * 2 * n) +
        0.22 * shimmer * Math.sin(w1 * 3 * n) +
        0.08 * shimmer * Math.sin(w1 * 4 * n);
      buffer[i] += sample * env * 0.5 * velocity;
    }
  } else if (instrumentId === 'pad') {
    const attackSec = Math.min(0.24, durationSec * 0.42);
    const attackSmp = Math.max(1, Math.floor(attackSec * sampleRate));
    const releaseStart = Math.floor(tailSec * 0.55 * sampleRate);
    const wSub = w1 * 0.5;
    const wChorusA = w1 * 1.0025;
    const wChorusB = w1 * 0.9975;
    for (let i = startIdx; i < endIdx; i++) {
      const n = i - startIdx;
      let env = 1;
      if (n < attackSmp) {
        env = n / attackSmp;
      } else if (n > releaseStart) {
        const rel = (n - releaseStart) / Math.max(1, len - releaseStart);
        env = Math.cos(rel * Math.PI * 0.5);
        env = env * env;
      }
      const sample =
        0.42 * Math.sin(w1 * n) +
        0.26 * Math.sin(wSub * n) +
        0.2 * Math.sin(wChorusA * n) +
        0.2 * Math.sin(wChorusB * n) +
        0.08 * Math.sin(w1 * 2 * n);
      buffer[i] += sample * env * 0.42 * velocity;
    }
  } else {
    // Celesta Music Box: pure crystalline bell tone with delicate 2x & 3x chime sparkle
    const attackSmp = Math.max(1, Math.floor(0.008 * sampleRate));
    const decayRate = 3.4 / tailSec;
    const bellRate = 10.5 / tailSec;
    for (let i = startIdx; i < endIdx; i++) {
      const n = i - startIdx;
      const t = n / sampleRate;
      const env = (n < attackSmp ? n / attackSmp : 1) * Math.exp(-t * decayRate);
      const bell = Math.exp(-t * bellRate);
      const sample =
        0.68 * Math.sin(w1 * n) +
        0.34 * bell * Math.sin(w1 * 2 * n) +
        0.12 * bell * Math.sin(w1 * 3 * n);
      buffer[i] += sample * env * 0.52 * velocity;
    }
  }
}

function applyWarmReverbAndNormalize(buf, sampleRate) {
  // Subtle 3-tap warm studio room ambience
  const taps = [
    { delay: Math.floor(0.058 * sampleRate), gain: 0.16 },
    { delay: Math.floor(0.112 * sampleRate), gain: 0.1 },
    { delay: Math.floor(0.178 * sampleRate), gain: 0.06 },
  ];
  const wet = new Float32Array(buf.length);
  for (let i = 0; i < buf.length; i++) {
    let v = buf[i];
    for (let t = 0; t < taps.length; t++) {
      const prev = i - taps[t].delay;
      if (prev >= 0) v += buf[prev] * taps[t].gain;
    }
    wet[i] = v;
  }

  // Peak normalize with soft analog warmth saturation
  let peak = 0;
  for (let i = 0; i < wet.length; i++) {
    const a = Math.abs(wet[i]);
    if (a > peak) peak = a;
  }
  const scale = peak > 0.0001 ? 0.88 / peak : 1;
  for (let i = 0; i < wet.length; i++) {
    wet[i] = Math.tanh(wet[i] * scale * 1.12);
  }
  return wet;
}

function encodeWavBlobUrl(floatSamples, sampleRate) {
  const numSamples = floatSamples.length;
  const dataBytes = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, floatSamples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

function buildMelodyWavUrl(melodyId, instrumentId) {
  const def = MELODIES[melodyId] || MELODIES.birthday;
  const beatSec = def.beatMs / 1000;
  let totalSec = 0.08;
  for (const [, , beats] of def.phrase) totalSec += beats * beatSec;
  totalSec += 1.35; // gentle breath before loop

  const pcm = new Float32Array(Math.ceil(totalSec * WAV_SAMPLE_RATE));
  let cursor = 0.04;
  for (const [mel, harm, beats] of def.phrase) {
    const dur = beats * beatSec;
    if (mel && NOTES[mel]) {
      mixPcmNote(pcm, WAV_SAMPLE_RATE, instrumentId, cursor, NOTES[mel], dur, 1.0);
    }
    if (harm && NOTES[harm]) {
      mixPcmNote(pcm, WAV_SAMPLE_RATE, instrumentId, cursor, NOTES[harm] * 0.5, dur * 1.15, 0.56);
    }
    cursor += dur;
  }

  const master = applyWarmReverbAndNormalize(pcm, WAV_SAMPLE_RATE);
  return encodeWavBlobUrl(master, WAV_SAMPLE_RATE);
}

function buildPreviewChordWavUrl(instrumentId) {
  const pcm = new Float32Array(Math.ceil(1.55 * WAV_SAMPLE_RATE));
  const chord = [523.25, 659.25, 783.99, 1046.5];
  chord.forEach((hz, idx) => {
    mixPcmNote(pcm, WAV_SAMPLE_RATE, instrumentId, 0.02 + idx * 0.11, hz, 0.65, idx === 3 ? 0.72 : 0.9);
  });
  const master = applyWarmReverbAndNormalize(pcm, WAV_SAMPLE_RATE);
  return encodeWavBlobUrl(master, WAV_SAMPLE_RATE);
}

/* ---------- Web Audio Helpers (used by MP4/WebM Video Exporter) ---------- */

export function createAudioContextUnlocked() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    if (typeof navigator !== 'undefined' && navigator.audioSession) {
      navigator.audioSession.type = 'playback';
    }
  } catch {
    // Ignore
  }
  const ctx = new AudioCtx();
  try {
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      ctx.resume().catch(() => {});
    }
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // Ignore
  }
  return ctx;
}

export function scheduleInstrumentNote(ctx, destination, instrumentId, at, freq, durationSec, velocity = 1) {
  if (!ctx || !destination || !freq) return;
  const startAt = Math.max(at, ctx.currentTime);

  if (instrumentId === 'piano') {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, startAt);
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(freq, startAt);
    osc2.detune.setValueAtTime(3.5, startAt);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(freq * 5.0, 3400), startAt);
    filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.5, 520), startAt + Math.max(durationSec, 0.8));

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.28;

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(0.58 * velocity, startAt + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0008, startAt + Math.max(durationSec * 1.55, 1.15));

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(gain);
    gain.connect(destination);

    const stopAt = startAt + Math.max(durationSec * 1.65, 1.3);
    osc1.start(startAt);
    osc2.start(startAt);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  } else if (instrumentId === 'harp') {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const overGain = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, startAt);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 3, startAt);

    overGain.gain.setValueAtTime(0.16 * velocity, startAt);
    overGain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.28);

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(0.55 * velocity, startAt + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0007, startAt + Math.max(durationSec * 2.0, 1.6));

    osc1.connect(gain);
    osc2.connect(overGain);
    overGain.connect(gain);
    gain.connect(destination);

    const stopAt = startAt + Math.max(durationSec * 2.1, 1.75);
    osc1.start(startAt);
    osc2.start(startAt);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  } else if (instrumentId === 'pad') {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startAt);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 0.5, startAt);
    osc2.detune.setValueAtTime(-5, startAt);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, startAt);

    const attack = Math.min(0.22, durationSec * 0.4);
    const total = Math.max(durationSec * 1.6, 1.4);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(0.44 * velocity, startAt + attack);
    gain.gain.exponentialRampToValueAtTime(0.0008, startAt + total);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(destination);

    osc1.start(startAt);
    osc2.start(startAt);
    osc1.stop(startAt + total + 0.1);
    osc2.stop(startAt + total + 0.1);
  } else {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const overtoneGain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startAt);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, startAt);

    overtoneGain.gain.setValueAtTime(0.22 * velocity, startAt);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.42);

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(0.54 * velocity, startAt + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, startAt + Math.max(durationSec * 1.45, 1.15));

    osc1.connect(gain);
    osc2.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(destination);

    const stopAt = startAt + Math.max(durationSec * 1.55, 1.3);
    osc1.start(startAt);
    osc2.start(startAt);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }
}

export function scheduleFoleySfx(ctx, destination, startTime, scale = 1) {
  if (!ctx || !destination) return;

  const popAt = Math.max(ctx.currentTime, startTime + 1.58 * scale);
  const popOsc = ctx.createOscillator();
  const popGain = ctx.createGain();
  popOsc.type = 'sine';
  popOsc.frequency.setValueAtTime(240, popAt);
  popOsc.frequency.exponentialRampToValueAtTime(72, popAt + 0.08);
  popGain.gain.setValueAtTime(0.0001, popAt);
  popGain.gain.linearRampToValueAtTime(0.32, popAt + 0.008);
  popGain.gain.exponentialRampToValueAtTime(0.001, popAt + 0.11);
  popOsc.connect(popGain);
  popGain.connect(destination);
  popOsc.start(popAt);
  popOsc.stop(popAt + 0.12);

  const slideAt = Math.max(ctx.currentTime, startTime + 2.42 * scale);
  const slideDur = 0.62 * scale;
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * slideDur));
  const noiseBuf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < sampleCount; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.04 * white) / 1.04;
    data[i] = last * 3.2;
  }
  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = noiseBuf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(950, slideAt);
  bp.frequency.exponentialRampToValueAtTime(2100, slideAt + slideDur);
  bp.Q.value = 1.4;

  const slideGain = ctx.createGain();
  slideGain.gain.setValueAtTime(0.0001, slideAt);
  slideGain.gain.linearRampToValueAtTime(0.2, slideAt + slideDur * 0.3);
  slideGain.gain.exponentialRampToValueAtTime(0.0008, slideAt + slideDur);

  noiseSrc.connect(bp);
  bp.connect(slideGain);
  slideGain.connect(destination);
  noiseSrc.start(slideAt);

  const chimeAt = Math.max(ctx.currentTime, startTime + 3.62 * scale);
  const sparkleNotes = [523.25, 659.25, 783.99, 1046.5];
  sparkleNotes.forEach((hz, idx) => {
    scheduleInstrumentNote(ctx, destination, 'harp', chimeAt + idx * 0.075, hz, 0.7, 0.42);
  });
}

export function getShortVideoMelody(melodyId = 'birthday', maxSec = 7.1) {
  const def = MELODIES[melodyId] || MELODIES.birthday;
  const beatSec = def.beatMs / 1000;
  const out = [];
  let cursor = 0.14;

  for (const [mel, harm, beats] of def.phrase) {
    const dur = beats * beatSec;
    if (cursor > maxSec - 0.45) break;
    out.push([
      cursor,
      mel ? NOTES[mel] : null,
      harm ? NOTES[harm] : null,
      Math.min(dur, maxSec - cursor + 0.45),
    ]);
    cursor += dur;
  }

  return out;
}

/* ---------- Native HTML5 <audio> MusicBox (Zero-Delay, Safari/iOS/WhatsApp Proof) ---------- */

class MusicBox {
  constructor() {
    this.isPlaying = false;
    this.melodyId = 'birthday';
    this.instrumentId = 'musicbox';
    this.melodyCache = new Map();
    this.previewCache = new Map();
    this.audioEl = null;
    this.previewEl = null;
    this.onChange = null;
  }

  _ensureAudioElements() {
    try {
      if (typeof navigator !== 'undefined' && navigator.audioSession) {
        navigator.audioSession.type = 'playback';
      }
    } catch {
      // Ignore
    }
    if (!this.audioEl) {
      const a = new Audio();
      a.loop = true;
      a.preload = 'auto';
      a.volume = 0.92;
      a.setAttribute('playsinline', '');
      a.setAttribute('webkit-playsinline', '');
      this.audioEl = a;
    }
    if (!this.previewEl) {
      const p = new Audio();
      p.loop = false;
      p.preload = 'auto';
      p.volume = 0.88;
      p.setAttribute('playsinline', '');
      p.setAttribute('webkit-playsinline', '');
      p.addEventListener('ended', () => {
        if (!this.isPlaying) {
          this._releaseElement(p);
          this._clearMediaSession();
        }
      });
      this.previewEl = p;
    }
  }

  _releaseElement(el) {
    if (!el) return;
    try {
      el.pause();
      el.removeAttribute('src');
      el.load();
    } catch {
      // Ignore
    }
  }

  _updateMediaSession(playing) {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      if (playing) {
        const def = MELODIES[this.melodyId] || MELODIES.birthday;
        if (typeof MediaMetadata !== 'undefined') {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: def.label,
            artist: 'Lumié',
            artwork: [
              { src: './assets/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
              { src: './assets/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            ],
          });
        }
        navigator.mediaSession.playbackState = 'playing';
        navigator.mediaSession.setActionHandler('pause', () => this.stop());
        navigator.mediaSession.setActionHandler('stop', () => this.stop());
      } else {
        this._clearMediaSession();
      }
    } catch {
      // Ignore unsupported mediaSession actions
    }
  }

  _clearMediaSession() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = 'none';
      navigator.mediaSession.metadata = null;
    } catch {
      // Ignore
    }
  }

  _getMelodyUrl(melodyId, instrumentId) {
    const key = `${melodyId}:${instrumentId}`;
    let url = this.melodyCache.get(key);
    if (!url) {
      url = buildMelodyWavUrl(melodyId, instrumentId);
      this.melodyCache.set(key, url);
    }
    return url;
  }

  _getPreviewUrl(instrumentId) {
    let url = this.previewCache.get(instrumentId);
    if (!url) {
      url = buildPreviewChordWavUrl(instrumentId);
      this.previewCache.set(instrumentId, url);
    }
    return url;
  }

  unlock() {
    // Only configure playback session safely; actual play() always runs synchronously inside click/tap
    try {
      if (typeof navigator !== 'undefined' && navigator.audioSession) {
        navigator.audioSession.type = 'playback';
      }
    } catch {
      // Ignore
    }
  }

  setMelody(melodyId) {
    if (!MELODIES[melodyId]) return;
    if (this.melodyId !== melodyId) {
      this.melodyId = melodyId;
      if (this.isPlaying) {
        this._playCurrentSource();
      }
    }
  }

  setInstrument(instrumentId) {
    const next = instrumentId || 'musicbox';
    if (this.instrumentId !== next) {
      this.instrumentId = next;
      if (this.isPlaying) {
        this._playCurrentSource();
      }
    }
  }

  previewInstrument(instrumentId) {
    this.instrumentId = instrumentId || 'musicbox';
    this._ensureAudioElements();
    if (this.isPlaying) {
      // Switch live melody immediately to the newly selected instrument
      this._playCurrentSource();
      return;
    }
    const url = this._getPreviewUrl(this.instrumentId);
    this.previewEl.pause();
    if (this.previewEl.src !== url) {
      this.previewEl.src = url;
    }
    this.previewEl.currentTime = 0;
    const p = this.previewEl.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }

  _playCurrentSource() {
    this._ensureAudioElements();
    if (this.previewEl) {
      this._releaseElement(this.previewEl);
    }
    const url = this._getMelodyUrl(this.melodyId, this.instrumentId);
    if (this.audioEl.src !== url) {
      this.audioEl.src = url;
    }
    this.audioEl.currentTime = 0;
    this._updateMediaSession(true);
    const playPromise = this.audioEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Browser blocked autoplay without user gesture — reflect actual paused state honestly
        this.isPlaying = false;
        this._releaseElement(this.audioEl);
        this._clearMediaSession();
        if (typeof this.onChange === 'function') this.onChange(false);
      });
    }
  }

  start(melodyId, instrumentId) {
    if (melodyId && MELODIES[melodyId]) this.melodyId = melodyId;
    if (instrumentId) this.instrumentId = instrumentId;
    this.isPlaying = true;
    this._playCurrentSource();
    if (typeof this.onChange === 'function') this.onChange(true);
    return true;
  }

  stop() {
    this.isPlaying = false;
    this._releaseElement(this.audioEl);
    this._releaseElement(this.previewEl);
    this._clearMediaSession();
    if (typeof this.onChange === 'function') this.onChange(false);
  }

  toggle(melodyId, instrumentId) {
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    return this.start(melodyId, instrumentId);
  }
}

export const musicBox = new MusicBox();
