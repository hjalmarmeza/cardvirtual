/* ==========================================================================
   Multi-Occasion Ambient Particle Overlay — Lacre Studio
   Supports: snow | confetti | petals | sparkles
   ========================================================================== */

const CONFETTI_COLORS = [
  'rgba(229, 193, 104, ALPHA)', // warm gold
  'rgba(246, 232, 200, ALPHA)', // champagne cream
  'rgba(214, 128, 134, ALPHA)', // muted rose
  'rgba(182, 206, 232, ALPHA)', // soft silver-blue
];

const PETAL_COLORS = [
  'rgba(232, 175, 178, ALPHA)', // warm rose blush
  'rgba(240, 208, 152, ALPHA)', // soft gold
  'rgba(252, 236, 224, ALPHA)', // ivory cream
];

export class SnowOverlay {
  constructor(canvas, density = 42) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.density = density;
    this.mode = 'snow';
    this.particles = [];
    this.running = false;
    this.rafId = null;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._resizeBound = () => this.resize();
  }

  setMode(mode = 'snow') {
    if (this.mode === mode) return;
    this.mode = mode;
    if (this.running) {
      this._initParticles();
    }
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(rect.width, 1);
    this.height = Math.max(rect.height, 1);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _initParticles() {
    this.particles = Array.from({ length: this.density }, (_, i) => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      r: 1.2 + Math.random() * 2.5,
      w: 3.5 + Math.random() * 4.5,
      h: 2.0 + Math.random() * 3.0,
      speedY: this.mode === 'sparkles' ? -(0.18 + Math.random() * 0.4) : 0.35 + Math.random() * 0.8,
      driftAmp: 0.25 + Math.random() * 0.65,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.045,
      alpha: 0.24 + Math.random() * 0.46,
      colorIdx: i,
    }));
  }

  start() {
    if (this.reducedMotion || this.running) return;
    this.running = true;
    this.resize();
    this._initParticles();
    window.addEventListener('resize', this._resizeBound);
    this._loop();
  }

  stop() {
    this.running = false;
    window.removeEventListener('resize', this._resizeBound);
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.ctx.clearRect(0, 0, this.width || 0, this.height || 0);
  }

  _drawSparkle(ctx, x, y, size, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = `rgba(236, 206, 132, ${alpha})`;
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

  _loop() {
    if (!this.running) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    for (const p of this.particles) {
      p.phase += 0.014;
      p.y += p.speedY;
      p.x += Math.sin(p.phase) * p.driftAmp;
      p.rot += p.rotSpeed;

      if (this.mode === 'sparkles') {
        if (p.y < -10) {
          p.y = this.height + 10;
          p.x = Math.random() * this.width;
        }
      } else if (p.y > this.height + 10) {
        p.y = -10;
        p.x = Math.random() * this.width;
      }

      if (p.x < -12) p.x = this.width + 12;
      if (p.x > this.width + 12) p.x = -12;

      if (this.mode === 'confetti') {
        const col = CONFETTI_COLORS[p.colorIdx % CONFETTI_COLORS.length].replace('ALPHA', p.alpha.toFixed(2));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = col;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      } else if (this.mode === 'petals') {
        const col = PETAL_COLORS[p.colorIdx % PETAL_COLORS.length].replace('ALPHA', (p.alpha * 0.85).toFixed(2));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.w * 0.65, p.h * 0.9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (this.mode === 'sparkles') {
        const twinkle = p.alpha * (0.45 + 0.55 * Math.sin(p.phase * 2.4));
        this._drawSparkle(ctx, p.x, p.y, p.r * 2.1, twinkle);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 250, 240, ${p.alpha})`;
        ctx.fill();
      }
    }

    this.rafId = requestAnimationFrame(() => this._loop());
  }
}
