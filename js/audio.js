/* ==========================================================================
   Multi-Instrument Offline Audio, Foley SFX & Voice Note Engine — Lacre Studio v3.0
   4 Instruments (Music Box, Warm Piano, Harp, Cinema Pad) · 8 Melodies · Foley SFX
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

/**
 * Shared 4-instrument synthesizer used for both live preview and silent video export.
 */
export function scheduleInstrumentNote(ctx, destination, instrumentId, at, freq, durationSec, velocity = 1) {
  if (!ctx || !destination || !freq) return;

  if (instrumentId === 'piano') {
    // Warm felt upright piano: triangle fundamental + mellow lowpass filtered sawtooth hammer
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, at);
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(freq, at);
    osc2.detune.setValueAtTime(3.5, at);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(freq * 4.5, 2800), at);
    filter.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.4, 420), at + Math.max(durationSec, 0.8));

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.24;

    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(0.36 * velocity, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, at + Math.max(durationSec * 1.55, 1.1));

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(gain);
    gain.connect(destination);

    const stopAt = at + Math.max(durationSec * 1.65, 1.25);
    osc1.start(at);
    osc2.start(at);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  } else if (instrumentId === 'harp') {
    // Ethereal plucked concert harp: crisp bright attack + long shimmering tail
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const overGain = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, at);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 3, at);

    overGain.gain.setValueAtTime(0.09 * velocity, at);
    overGain.gain.exponentialRampToValueAtTime(0.001, at + 0.25);

    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(0.34 * velocity, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0007, at + Math.max(durationSec * 2.0, 1.6));

    osc1.connect(gain);
    osc2.connect(overGain);
    overGain.connect(gain);
    gain.connect(destination);

    const stopAt = at + Math.max(durationSec * 2.1, 1.75);
    osc1.start(at);
    osc2.start(at);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  } else if (instrumentId === 'pad') {
    // Lush cinema synth pad: two detuned soft oscillators with slow bloom attack
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, at);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 0.5, at);
    osc2.detune.setValueAtTime(-5, at);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, at);

    const attack = Math.min(0.22, durationSec * 0.4);
    const total = Math.max(durationSec * 1.6, 1.4);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(0.24 * velocity, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0008, at + total);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(destination);

    osc1.start(at);
    osc2.start(at);
    osc1.stop(at + total + 0.1);
    osc2.stop(at + total + 0.1);
  } else {
    // Default: warm celesta music box
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const overtoneGain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, at);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, at);

    overtoneGain.gain.setValueAtTime(0.12 * velocity, at);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, at + 0.35);

    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(0.32 * velocity, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, at + Math.max(durationSec * 1.45, 1.1));

    osc1.connect(gain);
    osc2.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(destination);

    const stopAt = at + Math.max(durationSec * 1.55, 1.25);
    osc1.start(at);
    osc2.start(at);
    osc1.stop(stopAt);
    osc2.stop(stopAt);
  }
}

/**
 * Synthesizes tactile Foley sound effects (wax seal pop, cotton paper slide, reveal chime)
 * directly onto an AudioContext destination — 100% offline, zero external files.
 */
export function scheduleFoleySfx(ctx, destination, startTime, scale = 1) {
  if (!ctx || !destination) return;

  // 1. Subtle warm wax-seal pop / ribbon untie around t = 1.6s
  const popAt = startTime + 1.58 * scale;
  const popOsc = ctx.createOscillator();
  const popGain = ctx.createGain();
  popOsc.type = 'sine';
  popOsc.frequency.setValueAtTime(240, popAt);
  popOsc.frequency.exponentialRampToValueAtTime(72, popAt + 0.08);
  popGain.gain.setValueAtTime(0.0001, popAt);
  popGain.gain.linearRampToValueAtTime(0.24, popAt + 0.008);
  popGain.gain.exponentialRampToValueAtTime(0.001, popAt + 0.11);
  popOsc.connect(popGain);
  popGain.connect(destination);
  popOsc.start(popAt);
  popOsc.stop(popAt + 0.12);

  // 2. Soft heavy cotton paper glide rustle around t = 2.45s
  const slideAt = startTime + 2.42 * scale;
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
  slideGain.gain.linearRampToValueAtTime(0.14, slideAt + slideDur * 0.3);
  slideGain.gain.exponentialRampToValueAtTime(0.0008, slideAt + slideDur);

  noiseSrc.connect(bp);
  bp.connect(slideGain);
  slideGain.connect(destination);
  noiseSrc.start(slideAt);

  // 3. Delicate ascending sparkle chime as card lands center stage around t = 3.65s
  const chimeAt = startTime + 3.62 * scale;
  const sparkleNotes = [523.25, 659.25, 783.99, 1046.5];
  sparkleNotes.forEach((hz, idx) => {
    scheduleInstrumentNote(ctx, destination, 'harp', chimeAt + idx * 0.075, hz, 0.7, 0.36);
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

class MusicBox {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.isPlaying = false;
    this.timerId = null;
    this.stepIndex = 0;
    this.melodyId = 'birthday';
    this.instrumentId = 'musicbox';
  }

  setMelody(melodyId) {
    if (!MELODIES[melodyId]) return;
    const wasPlaying = this.isPlaying;
    if (this.melodyId !== melodyId) {
      this.melodyId = melodyId;
      if (wasPlaying) {
        this.stop();
        this.start(melodyId);
      }
    }
  }

  setInstrument(instrumentId) {
    this.instrumentId = instrumentId || 'musicbox';
  }

  previewInstrument(instrumentId) {
    this.instrumentId = instrumentId || 'musicbox';
    if (!this._ensureContext()) return;
    const now = this.ctx.currentTime + 0.02;
    [523.25, 659.25, 783.99].forEach((hz, idx) => {
      scheduleInstrumentNote(this.ctx, this.master, this.instrumentId, now + idx * 0.11, hz, 0.55, 0.75);
    });
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.24;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return true;
  }

  start(melodyId, instrumentId) {
    if (melodyId && MELODIES[melodyId]) this.melodyId = melodyId;
    if (instrumentId) this.instrumentId = instrumentId;
    if (this.isPlaying) return true;
    if (!this._ensureContext()) return false;
    this.isPlaying = true;
    this.stepIndex = 0;
    this._scheduleNext();
    return true;
  }

  _scheduleNext() {
    if (!this.isPlaying) return;
    const def = MELODIES[this.melodyId] || MELODIES.birthday;
    const [melody, harmony, beats] = def.phrase[this.stepIndex];
    const durationMs = beats * def.beatMs;
    const durationSec = durationMs / 1000;
    const now = this.ctx.currentTime;

    if (melody && NOTES[melody]) {
      scheduleInstrumentNote(this.ctx, this.master, this.instrumentId, now, NOTES[melody], durationSec, 1.0);
    }
    if (harmony && NOTES[harmony]) {
      scheduleInstrumentNote(this.ctx, this.master, this.instrumentId, now, NOTES[harmony] * 0.5, durationSec * 1.1, 0.52);
    }

    this.stepIndex += 1;
    if (this.stepIndex >= def.phrase.length) {
      this.stop();
      return;
    }
    this.timerId = window.setTimeout(() => this._scheduleNext(), durationMs);
  }

  stop() {
    this.isPlaying = false;
    if (this.timerId) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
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
