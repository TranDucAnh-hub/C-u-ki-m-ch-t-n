/**
 * 100% Procedural Web Audio Synthesizer for Wuxia / Xianxia soundscape:
 * - Chinese pentatonic Guqin/Guzheng plucked chords (D4, E4, F#4, A4, B4, D5, E5, A5)
 * - Steel sword whooshes & metallic resonance
 * - Qinggong wind rush & Flash Step shimmer
 * - Nine Heavens Thunder Tribulation crack & sub-bass rumble
 * - Temple gong telegraph & Realm Breakthrough fanfare
 */

const PENTATONIC_HZ = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0];

export class XianxiaAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.42;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.02);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private jitter(base: number, amount = 0.08): number {
    return base * (1 + (Math.random() * 2 - 1) * amount);
  }

  private pluckGuqin(freq: number, startOffset: number, duration: number, vol = 0.22): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t0 = ctx.currentTime + startOffset;

    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t0);
    harm.type = 'sine';
    harm.frequency.setValueAtTime(freq * 2.0, t0);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 5.2, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 1.15), t0 + duration);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);

    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.32;

    osc.connect(filter);
    harm.connect(harmGain);
    harmGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(t0);
    harm.start(t0);
    osc.stop(t0 + duration + 0.03);
    harm.stop(t0 + duration + 0.03);
  }

  public playSwordSlash(comboStep: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const t0 = ctx.currentTime;

    // Air whoosh
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const startFreq = this.jitter(comboStep === 2 ? 1750 : 1200 + comboStep * 220);
    bp.frequency.setValueAtTime(startFreq, t0);
    bp.frequency.exponentialRampToValueAtTime(340, t0 + 0.16);
    bp.Q.value = 2.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(comboStep === 2 ? 0.34 : 0.24, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    src.start(t0);
    src.stop(t0 + 0.2);

    // Subtle steel ring harmonic
    const ring = ctx.createOscillator();
    const ringGain = ctx.createGain();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(this.jitter(comboStep === 2 ? 1480 : 1120), t0);
    ring.frequency.exponentialRampToValueAtTime(640, t0 + 0.15);
    ringGain.gain.setValueAtTime(0.08, t0);
    ringGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
    ring.connect(ringGain);
    ringGain.connect(this.masterGain);
    ring.start(t0);
    ring.stop(t0 + 0.17);
  }

  public playHitImpact(heavy = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t0 = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(this.jitter(heavy ? 185 : 240), t0);
    osc.frequency.exponentialRampToValueAtTime(48, t0 + (heavy ? 0.19 : 0.11));

    gain.gain.setValueAtTime(heavy ? 0.36 : 0.24, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + (heavy ? 0.2 : 0.12));

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = heavy ? 720 : 950;

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t0);
    osc.stop(t0 + 0.22);

    if (heavy) {
      this.pluckGuqin(this.jitter(880, 0.05), 0.01, 0.22, 0.14);
    }
  }

  public playMyriadSwords(): void {
    [587.33, 659.25, 739.99, 880.0, 1174.66].forEach((freq, idx) => {
      this.pluckGuqin(this.jitter(freq, 0.02), idx * 0.045, 0.45, 0.18);
    });
  }

  public playThunderTribulation(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const t0 = ctx.currentTime;

    // Sub-bass thunder boom
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(118, t0);
    sub.frequency.exponentialRampToValueAtTime(34, t0 + 0.65);
    subGain.gain.setValueAtTime(0.48, t0);
    subGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.68);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(t0);
    sub.stop(t0 + 0.7);

    // Crackling lightning burst
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2200, t0);
    hp.frequency.exponentialRampToValueAtTime(380, t0 + 0.52);
    hp.Q.value = 1.4;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.36, t0);
    nGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
    src.connect(hp);
    hp.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(t0);
    src.stop(t0 + 0.58);
  }

  public playBaguaShield(): void {
    this.pluckGuqin(293.66, 0, 0.9, 0.24);
    this.pluckGuqin(440.0, 0.07, 0.9, 0.22);
    this.pluckGuqin(587.33, 0.14, 1.0, 0.2);
  }

  public playQinggongJump(isAirJump = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const t0 = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isAirJump ? 680 : 460, t0);
    bp.frequency.exponentialRampToValueAtTime(isAirJump ? 1850 : 1220, t0 + 0.18);
    bp.Q.value = 2.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(0.2, t0 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(t0);
    src.stop(t0 + 0.22);

    if (isAirJump) {
      this.pluckGuqin(this.jitter(659.25, 0.04), 0, 0.32, 0.12);
    }
  }

  public playDash(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, t0);
    osc.frequency.exponentialRampToValueAtTime(280, t0 + 0.14);
    gain.gain.setValueAtTime(0.16, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.15);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t0);
    osc.stop(t0 + 0.16);
  }

  public playEnemyTelegraph(isBoss = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isBoss ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isBoss ? 140 : 280, t0);
    osc.frequency.linearRampToValueAtTime(isBoss ? 220 : 460, t0 + 0.28);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = isBoss ? 520 : 900;
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(isBoss ? 0.24 : 0.14, t0 + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t0);
    osc.stop(t0 + 0.32);
  }

  public playPlayerHurt(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t0);
    osc.frequency.exponentialRampToValueAtTime(62, t0 + 0.22);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 480;
    gain.gain.setValueAtTime(0.32, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t0);
    osc.stop(t0 + 0.25);
  }

  public playPickupLotus(): void {
    this.pluckGuqin(587.33, 0, 0.45, 0.2);
    this.pluckGuqin(880.0, 0.08, 0.6, 0.2);
  }

  public playSealCleansed(): void {
    [293.66, 369.99, 440.0, 587.33, 739.99].forEach((f, i) => {
      this.pluckGuqin(f, i * 0.085, 1.1, 0.22);
    });
  }

  public playBreakthrough(): void {
    [293.66, 329.63, 440.0, 587.33, 659.25, 880.0].forEach((f, i) => {
      this.pluckGuqin(f, i * 0.07, 1.35, 0.24);
    });
  }

  public playStartChime(): void {
    this.pluckGuqin(PENTATONIC_HZ[0], 0, 0.9, 0.22);
    this.pluckGuqin(PENTATONIC_HZ[3], 0.09, 1.0, 0.2);
    this.pluckGuqin(PENTATONIC_HZ[5], 0.18, 1.1, 0.18);
  }

  public playVictoryFanfare(): void {
    const notes = [293.66, 369.99, 440.0, 587.33, 659.25, 880.0, 1174.66];
    notes.forEach((f, i) => this.pluckGuqin(f, i * 0.1, 1.5, 0.24));
  }

  public playDefeatSting(): void {
    const notes = [369.99, 329.63, 293.66, 220.0];
    notes.forEach((f, i) => this.pluckGuqin(f, i * 0.16, 1.1, 0.22));
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
