// Synthesised sound: engine hum tied to throttle, wind, chimes, thumps.
// No audio files, everything is WebAudio oscillators and filtered noise.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
  }

  unlock() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(ctx.destination);

    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    const osc2 = ctx.createOscillator();
    osc2.type = "square";
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(filter); osc2.connect(filter);
    filter.connect(gain); gain.connect(this.master);
    osc.start(); osc2.start();

    const noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf; noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass"; windFilter.frequency.value = 900;
    const windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(this.master);
    noise.start();

    this.engine = { osc, osc2, filter, gain, windGain, windFilter };
  }

  setEngine(throttle, speed, flying) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const rpm = 52 + throttle * 88;
    this.engine.osc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engine.osc2.frequency.setTargetAtTime(rpm * 1.5 + 3, t, 0.08);
    this.engine.filter.frequency.setTargetAtTime(320 + throttle * 720, t, 0.1);
    this.engine.gain.gain.setTargetAtTime(flying && !this.muted ? 0.028 + throttle * 0.05 : 0, t, 0.12);
    this.engine.windGain.gain.setTargetAtTime(flying && !this.muted ? Math.min(0.05, speed / 2600) : 0, t, 0.2);
    this.engine.windFilter.frequency.setTargetAtTime(600 + speed * 9, t, 0.2);
  }

  tone(freq, dur, type = "sine", vol = 0.16, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = ctx.currentTime + when;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(start); osc.stop(start + dur + 0.05);
  }

  ring(combo) {
    const base = 660 + Math.min(combo, 8) * 55;
    this.tone(base, 0.32, "sine", 0.18);
    this.tone(base * 1.5, 0.42, "sine", 0.13, 0.07);
  }

  drop() { this.tone(320, 0.25, "triangle", 0.14); this.tone(210, 0.4, "triangle", 0.1, 0.12); }
  delivered() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.4, "triangle", 0.15, i * 0.09)); }
  thump(hard) { this.tone(hard ? 58 : 84, 0.35, "sine", hard ? 0.4 : 0.22); }
  alarm() { this.tone(980, 0.14, "square", 0.05); this.tone(980, 0.14, "square", 0.05, 0.18); }
  fanfare() { [392, 523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.55, "triangle", 0.16, i * 0.12)); }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
