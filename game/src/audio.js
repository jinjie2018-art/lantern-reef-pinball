// Lantern Reef Pinball — sound, synthesised live with WebAudio.
// No audio files: every effect is an oscillator (or a burst of filtered
// noise) shaped by an envelope, in keeping with the reef's glassy,
// underwater mood. Sound starts only after the player's first gesture.

export class ReefAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  tone(freqA, freqB, dur, type = 'sine', vol = 0.5, when = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqA, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqB), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, vol = 0.3, freq = 1200, when = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const len = Math.max(1, (dur * this.ctx.sampleRate) | 0);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  flipper() {
    this.noise(0.05, 0.25, 2400);
    this.tone(220, 140, 0.05, 'square', 0.12);
  }

  bumper(hue) {
    // Each jellyfish has its own pitch, from its colour wheel position.
    const base = 380 + (hue % 360);
    this.tone(base, base * 1.6, 0.14, 'sine', 0.5);
    this.tone(base * 2, base * 2.4, 0.09, 'triangle', 0.25);
  }

  sling() {
    this.tone(180, 320, 0.08, 'square', 0.22);
    this.noise(0.04, 0.15, 1800);
  }

  target() {
    this.tone(520, 240, 0.1, 'triangle', 0.4);
    this.noise(0.06, 0.2, 900);
  }

  lane() {
    this.tone(880, 880, 0.07, 'sine', 0.3);
    this.tone(1320, 1320, 0.09, 'sine', 0.25, 0.06);
  }

  star() {
    this.tone(1180, 1560, 0.06, 'sine', 0.2);
  }

  launch(power) {
    this.noise(0.28, 0.2 + power * 0.25, 500);
    this.tone(120, 480 + power * 500, 0.3, 'sawtooth', 0.1);
  }

  ramp() {
    // A little rising arpeggio, like bubbles climbing.
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((f, i) => this.tone(f, f, 0.16, 'sine', 0.3, i * 0.07));
  }

  fever() {
    const notes = [392, 523, 659, 784, 1046, 784, 1046, 1318];
    notes.forEach((f, i) => this.tone(f, f, 0.14, 'triangle', 0.3, i * 0.09));
  }

  saved() {
    this.tone(660, 660, 0.09, 'sine', 0.3);
    this.tone(990, 990, 0.12, 'sine', 0.3, 0.09);
  }

  drain() {
    this.tone(420, 70, 0.5, 'sawtooth', 0.2);
    this.noise(0.3, 0.12, 300, 0.05);
  }

  gameOver() {
    const notes = [523, 494, 440, 392];
    notes.forEach((f, i) => this.tone(f, f * 0.98, 0.22, 'triangle', 0.3, i * 0.16));
  }

  start() {
    const notes = [392, 523, 659];
    notes.forEach((f, i) => this.tone(f, f, 0.12, 'triangle', 0.28, i * 0.08));
  }
}
