// audio.js — every sound in DRIFTLIGHT is synthesized with WebAudio:
// oscillators and filtered noise, no audio files, no assets. The engine
// is created lazily on the first user gesture (autoplay policy).

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.screechGain = null;
    this.musicTimer = 0;
    this.chordStep = 0;
  }

  /** Create the context and the looping engine/screech voices. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(ctx.destination);

    // engine: two detuned saws through a lowpass, pitch follows speed
    this.engineOsc = [ctx.createOscillator(), ctx.createOscillator()];
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 400;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    for (const osc of this.engineOsc) {
      osc.type = 'sawtooth';
      osc.connect(this.engineFilter);
      osc.start();
    }
    this.engineOsc[1].detune.value = 1205; // a gritty octave-up shadow
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);

    // drift screech: looped noise through a bandpass
    const noise = this.noiseSource();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    bp.Q.value = 2.5;
    this.screechGain = ctx.createGain();
    this.screechGain.gain.value = 0;
    noise.connect(bp);
    bp.connect(this.screechGain);
    this.screechGain.connect(this.master);
    noise.start();
  }

  /** A looping buffer of white noise, the raw material for tyre sounds. */
  noiseSource() {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    return src;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.9;
  }

  /** Per-frame: engine pitch/gain from speed, screech gain from slip. */
  updateEngine(speedNorm, basePitch, slipAmount, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 50 * basePitch + speedNorm * 165 * basePitch;
    this.engineOsc[0].frequency.setTargetAtTime(rpm, t, 0.05);
    this.engineOsc[1].frequency.setTargetAtTime(rpm, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(300 + speedNorm * 1400, t, 0.08);
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 + speedNorm * 0.075 : 0.0, t, 0.09);
    this.screechGain.gain.setTargetAtTime(Math.min(0.16, slipAmount * 0.22), t, 0.03);
  }

  /** A short tone blip: countdown beeps, UI clicks, lap chimes. */
  beep(freq, dur = 0.12, type = 'square', gain = 0.12, when = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Metallic scrape burst while a car kisses a barrier. */
  scrape() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const src = this.noiseSource();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.10, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.master);
    src.start();
    src.stop(ctx.currentTime + 0.1);
  }

  /** The finish fanfare: a short original brass-ish arpeggio. */
  fanfare() {
    const notes = [392, 523, 659, 784, 659, 784];
    notes.forEach((f, i) => this.beep(f, 0.22, 'triangle', 0.16, i * 0.11));
  }

  /**
   * Quiet procedural music: warm detuned-triangle pad chords over a soft
   * pulsing bass, an original progression, scheduled from update().
   */
  updateMusic(dt, active) {
    if (!this.ctx || !active) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer = 1.9;
    const chords = [
      [220.0, 261.6, 329.6],
      [174.6, 220.0, 261.6],
      [196.0, 246.9, 293.7],
      [164.8, 196.0, 246.9],
    ];
    const chord = chords[this.chordStep % chords.length];
    this.chordStep++;
    for (const f of chord) {
      this.beep(f, 1.8, 'triangle', 0.028);
      this.beep(f * 1.003, 1.8, 'triangle', 0.02);
    }
    this.beep(chord[0] / 2, 0.5, 'sine', 0.05);
    this.beep(chord[0] / 2, 0.5, 'sine', 0.04, 0.95);
  }
}
