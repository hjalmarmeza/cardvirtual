/* ==========================================================================
   Multi-Instrument Offline Audio, Foley SFX & Voice Note Engine — Lacre Studio v4.4
   4 Instruments (Music Box, Warm Piano, Harp, Cinema Pad) · 8 Melodies · Foley SFX
   Safari/iOS Audio Unlock · Dynamics Compressor · Async-Safe Scheduler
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

// Minimal valid 1-sample silent WAV data URI to wake iOS Safari playback category
const SILENT_WAV_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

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

export function createAudioContextUnlocked() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    if (typeof navigator !== 'undefined' && navigator.audioSession) {
      navigator.audioSession.type = 'playback';
    }
  } catch {
    // Ignore unsupported audioSession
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
    // Ignore unlock errors
  }
  return ctx;
}

/**
 * Shared 4-instrument synthesizer used for both live preview and video export.
 * Balanced for clear, rich, audible playback on phone speakers and headphones.
 */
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
    // Default: warm celesta music box with crystalline bell overtone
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

/**
 * Synthesizes tactile Foley sound effects (wax seal pop, cotton paper slide, reveal chime)
 * directly onto an AudioContext destination — 100% offline, zero external files.
 */
export function scheduleFoleySfx(ctx, destination, startTime, scale = 1) {
  if (!ctx || !destination) return;

  // 1. Subtle warm wax-seal pop / ribbon untie around t = 1.6s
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

  // 2. Soft heavy cotton paper glide rustle around t = 2.45s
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

  // 3. Delicate ascending sparkle chime as card lands center stage around t = 3.65s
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

class MusicBox {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sessionBus = null;
    this.compressor = null;
    this.isPlaying = false;
    this.timerId = null;
    this.stepIndex = 0;
    this.sessionId = 0;
    this.melodyId = 'birthday';
    this.instrumentId = 'musicbox';
    this._iosUnlocked = false;
    this.onChange = null;
  }

  _wakeIosAudio() {
    if (this._iosUnlocked) return;
    this._iosUnlocked = true;
    try {
      if (typeof navigator !== 'undefined' && navigator.audioSession) {
        navigator.audioSession.type = 'playback';
      }
    } catch {
      // Ignore
    }
    try {
      const a = new Audio(SILENT_WAV_URI);
      a.setAttribute('playsinline', '');
      a.volume = 0.01;
      const p = a.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      // Ignore
    }
  }

  unlock() {
    this._wakeIosAudio();
    this._ensureContext();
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
    this._wakeIosAudio();
    const resumePromise = this._ensureContext();
    if (!resumePromise) return;
    const playChord = () => {
      if (!this.ctx || !this.master) return;
      const now = this.ctx.currentTime + 0.02;
      [523.25, 659.25, 783.99].forEach((hz, idx) => {
        scheduleInstrumentNote(this.ctx, this.master, this.instrumentId, now + idx * 0.11, hz, 0.58, 0.85);
      });
    };
    if (this.ctx.state === 'running') {
      playChord();
    } else {
      resumePromise.then(playChord).catch(() => {});
    }
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      // Gentle master limiter prevents clipping while keeping music full and loud
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-12, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.005, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.18, this.ctx.currentTime);

      this.master = this.ctx.createGain();
      this.master.gain.setValueAtTime(0.82, this.ctx.currentTime);

      this.master.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      // Silent 1-sample ping unlocks iOS WebKit audio hardware synchronously
      try {
        const buf = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch {
        // Ignore
      }
    }

    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      return this.ctx.resume().catch(() => {});
    }
    return Promise.resolve();
  }

  _createSessionBus() {
    if (!this.ctx || !this.master) return null;
    if (this.sessionBus) {
      try {
        const old = this.sessionBus;
        const now = this.ctx.currentTime;
        old.gain.cancelScheduledValues(now);
        old.gain.setValueAtTime(Math.max(old.gain.value, 0.001), now);
        old.gain.linearRampToValueAtTime(0.0001, now + 0.06);
        setTimeout(() => {
          try {
            old.disconnect();
          } catch {
            // Ignore
          }
        }, 120);
      } catch {
        // Ignore
      }
    }
    const bus = this.ctx.createGain();
    bus.gain.setValueAtTime(1.0, this.ctx.currentTime);
    bus.connect(this.master);
    this.sessionBus = bus;
    return bus;
  }

  start(melodyId, instrumentId) {
    if (melodyId && MELODIES[melodyId]) this.melodyId = melodyId;
    if (instrumentId) this.instrumentId = instrumentId;
    if (this.isPlaying) return true;

    this._wakeIosAudio();
    const resumePromise = this._ensureContext();
    if (!resumePromise) return false;

    this.isPlaying = true;
    this.stepIndex = 0;
    this.sessionId += 1;
    const activeSession = this.sessionId;
    this._createSessionBus();
    if (typeof this.onChange === 'function') this.onChange(true);

    const begin = () => {
      if (!this.isPlaying || this.sessionId !== activeSession) return;
      this._scheduleNext(activeSession);
    };

    if (this.ctx.state === 'running') {
      begin();
    } else {
      resumePromise.then(begin).catch(() => {});
    }
    return true;
  }

  _scheduleNext(activeSession) {
    if (!this.isPlaying || this.sessionId !== activeSession || !this.ctx || !this.sessionBus) return;
    const def = MELODIES[this.melodyId] || MELODIES.birthday;
    const [melody, harmony, beats] = def.phrase[this.stepIndex];
    const durationMs = beats * def.beatMs;
    const durationSec = durationMs / 1000;
    const at = this.ctx.currentTime + 0.025;

    if (melody && NOTES[melody]) {
      scheduleInstrumentNote(this.ctx, this.sessionBus, this.instrumentId, at, NOTES[melody], durationSec, 1.0);
    }
    if (harmony && NOTES[harmony]) {
      scheduleInstrumentNote(this.ctx, this.sessionBus, this.instrumentId, at, NOTES[harmony] * 0.5, durationSec * 1.15, 0.58);
    }

    this.stepIndex += 1;
    if (this.stepIndex >= def.phrase.length) {
      // Loop gently after a short breath so music keeps playing until user silences it
      this.stepIndex = 0;
      this.timerId = window.setTimeout(() => this._scheduleNext(activeSession), durationMs + 1100);
      return;
    }
    this.timerId = window.setTimeout(() => this._scheduleNext(activeSession), durationMs);
  }

  stop() {
    this.isPlaying = false;
    this.sessionId += 1;
    if (this.timerId) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (this.sessionBus && this.ctx) {
      try {
        const old = this.sessionBus;
        const now = this.ctx.currentTime;
        old.gain.cancelScheduledValues(now);
        old.gain.setValueAtTime(Math.max(old.gain.value, 0.001), now);
        old.gain.linearRampToValueAtTime(0.0001, now + 0.06);
        this.sessionBus = null;
        setTimeout(() => {
          try {
            old.disconnect();
          } catch {
            // Ignore
          }
        }, 120);
      } catch {
        this.sessionBus = null;
      }
    }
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
