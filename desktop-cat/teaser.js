// The same damped wand and pendulum used by the desktop companion.
window.DesktopCatTeaser = class {
  constructor(scene) {
    this.scene = scene;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'teaser-cursor';
    this.canvas.width = 280; this.canvas.height = 220; this.canvas.hidden = true;
    this.canvas.setAttribute('aria-hidden', 'true');
    scene.append(this.canvas);
    this.context = this.canvas.getContext('2d');
    this.handle = { x: 120, y: 110 };
    this.pointer = { x: 0, y: 0 }; this.tip = { x: 0, y: 0 };
    this.angle = 0.25; this.velocity = 0; this.tilt = 0; this.wandVelocity = 0;
    this.stretch = 0; this.stretchVelocity = 0; this.flash = 0; this.active = false;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    scene.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return;
      const box = scene.getBoundingClientRect();
      this.pointer = { x: event.clientX - box.left, y: event.clientY - box.top };
      if (!this.active) {
        this.previous = { ...this.pointer }; this.active = true;
        this.angle = 0.25; this.velocity = this.wandVelocity = this.stretchVelocity = 0;
        this.stretch = this.tilt = 0;
        scene.classList.add('teaser-active');
      }
      this.step(0);
    });
    scene.addEventListener('pointerleave', () => this.hide());
    window.addEventListener('blur', () => this.hide());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.hide(); });
  }

  hide() {
    this.active = false; this.scene.classList.remove('teaser-active');
    this.canvas.hidden = true;
  }

  swat(fromLeft) {
    this.velocity += fromLeft ? 5.5 : -5.5;
    this.wandVelocity += fromLeft ? -0.5 : 0.5;
    this.flash = 1;
  }

  step(seconds, catX) {
    if (!this.active) return;
    const dt = Math.min(0.05, Math.max(0, seconds));
    const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
    const previous = this.previous || this.pointer;
    const dx = clamp(this.pointer.x - previous.x, -80, 80);
    const dy = clamp(this.pointer.y - previous.y, -80, 80);
    const rest = catX !== undefined && catX < this.pointer.x - 20 ? Math.PI / 2 : 0;
    if (!this.reduced.matches) {
      this.velocity -= dx * 0.045 * Math.cos(this.angle) + dy * 0.03 * Math.sin(this.angle);
      this.wandVelocity += dx * 0.018 + dy * 0.009;
      this.stretchVelocity += (dy * Math.cos(this.angle) - dx * Math.sin(this.angle)) * 0.2;
      this.wandVelocity += -70 * (this.tilt - rest) * dt;
      this.wandVelocity *= Math.exp(-9 * dt);
      this.tilt = clamp(this.tilt + this.wandVelocity * dt, -0.3, Math.PI / 2 + 0.3);
      this.stretchVelocity += -65 * this.stretch * dt;
      this.stretchVelocity = clamp(this.stretchVelocity * Math.exp(-5 * dt), -160, 160);
      this.stretch = clamp(this.stretch + this.stretchVelocity * dt, -10, 10);
      this.velocity += -22 * Math.sin(this.angle) * dt;
      this.velocity = clamp(this.velocity * Math.exp(-2.5 * dt), -12, 12);
      this.angle += this.velocity * dt;
      if (Math.abs(this.angle) > 1.35) { this.angle = clamp(this.angle, -1.35, 1.35); this.velocity *= -0.3; }
    } else { this.angle = 0.15; this.tilt = rest; this.stretch = 0; }
    this.previous = { ...this.pointer };
    this.flash = Math.max(0, this.flash - dt * 5);
    const end = {
      x: this.handle.x + Math.cos(Math.PI / 4 + this.tilt) * 50,
      y: this.handle.y - Math.sin(Math.PI / 4 + this.tilt) * 50
    };
    const tip = {
      x: end.x + Math.sin(this.angle) * (56 + this.stretch),
      y: end.y + Math.cos(this.angle) * (56 + this.stretch)
    };
    this.tip = { x: this.pointer.x + tip.x - this.handle.x, y: this.pointer.y + tip.y - this.handle.y };
    this.canvas.hidden = false;
    this.canvas.style.transform = `translate3d(${Math.round(this.pointer.x - this.handle.x)}px,${Math.round(this.pointer.y - this.handle.y)}px,0)`;
    this.canvas.dataset.tipX = this.tip.x.toFixed(1); this.canvas.dataset.tipY = this.tip.y.toFixed(1);
    const ctx = this.context;
    ctx.clearRect(0, 0, 280, 220);
    const pixel = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
    const dark = '#4d3d54';
    for (let i = 0; i <= 32; i++) {
      const t = i / 32, x = this.handle.x + (end.x - this.handle.x) * t, y = this.handle.y + (end.y - this.handle.y) * t;
      pixel(x - 2, y - 2, 4, 4, dark); pixel(x - 1, y - 1, 2, 2, '#ef79a5');
    }
    for (let i = 0; i <= 64; i++) {
      const t = i / 64;
      pixel(end.x + (tip.x - end.x) * t, end.y + (tip.y - end.y) * t + 3 * Math.sin(t * Math.PI), 1, 1, dark);
    }
    for (const side of [-1, 1]) {
      pixel(tip.x + side * 4 - 3, tip.y - 6, 6, 6, '#f38ab9');
      pixel(tip.x + side * 6 - 2, tip.y - 8, 5, 4, '#75c8c4');
      pixel(tip.x + side * 3 - 2, tip.y, 5, 5, '#b985cd');
      pixel(tip.x + side * 5 - 1, tip.y - 6, 1, 2, '#fff');
    }
    pixel(tip.x - 1, tip.y - 6, 2, 10, dark);
    if (this.flash > 0) for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, d = 10 + (1 - this.flash) * 10;
      pixel(tip.x + Math.cos(a) * d, tip.y + Math.sin(a) * d, 2, 2, '#efbf62');
    }
  }
};
