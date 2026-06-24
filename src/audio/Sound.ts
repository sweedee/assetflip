/**
 * All SFX are synthesized via Web Audio (oscillators + a shared noise buffer) rather than
 * loaded sound files — keeps the bundle dependency-free while we're still in primitives-only
 * art mode. Swap in real samples later without touching call sites.
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  muted = false;

  /** AudioContext can only start on a user gesture — call this from the first pointerdown. */
  unlock(): void {
    if (this.ctx) return;
    this.ctx = new AudioContext();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.5;
    this.masterGain.connect(this.ctx.destination);
    this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain) this.masterGain.gain.value = muted ? 0 : 0.5;
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private tone(freq: number, duration: number, type: OscillatorType, gain: number, glideTo?: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    if (glideTo !== undefined) osc.frequency.linearRampToValueAtTime(glideTo, this.ctx.currentTime + duration);
    env.gain.setValueAtTime(gain, this.ctx.currentTime);
    env.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(env).connect(this.masterGain);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  private noiseBurst(duration: number, gain: number, filterFreq: number, filterType: BiquadFilterType = 'lowpass'): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, this.ctx.currentTime);
    env.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    src.connect(filter).connect(env).connect(this.masterGain);
    src.start();
    src.stop(this.ctx.currentTime + duration);
  }

  launch(power: number): void {
    this.tone(220 + power * 200, 0.18, 'sawtooth', 0.15, 440 + power * 400);
  }

  /** A heavier/duller thud for dense materials, a sharper tap for light ones. */
  thud(density: number): void {
    const heaviness = Math.min(density / 7.8, 1);
    this.noiseBurst(0.18, 0.3, 800 - heaviness * 600);
  }

  bounce(): void {
    this.tone(500, 0.08, 'sine', 0.15);
  }

  shatter(): void {
    this.noiseBurst(0.35, 0.35, 4000, 'highpass');
  }

  burn(): void {
    this.noiseBurst(0.4, 0.12, 2500, 'bandpass');
  }

  coin(): void {
    this.tone(880, 0.1, 'square', 0.12, 1320);
  }

  hoop(): void {
    this.tone(660, 0.22, 'triangle', 0.15, 990);
  }

  upright(): void {
    this.tone(440, 0.3, 'triangle', 0.18, 660);
  }
}
