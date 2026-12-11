import type { GodId, SkillSlot } from './gods';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const length = this.ctx.sampleRate * 1.2;
      const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private pitchJitter(base: number): number {
    return base * (0.93 + Math.random() * 0.14);
  }

  public playSkill(godId: GodId, slot: SkillSlot): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (slot === 'primary') {
      this.playSlash(ctx, now, godId);
      return;
    }

    if (godId === 'poseidon') {
      // Crashing surf & resonant water surge
      this.playFilteredNoise(ctx, now, slot === 'r' ? 0.95 : 0.45, 700, 180, 'bandpass', slot === 'r' ? 0.34 : 0.24);
      this.playTone(ctx, now, 'sine', this.pitchJitter(145), 55, slot === 'r' ? 0.8 : 0.36, 0.24);
    } else if (godId === 'zeus') {
      // High-voltage thunder crack + sub boom
      this.playFilteredNoise(ctx, now, slot === 'r' ? 0.85 : 0.32, 2800, 420, 'highpass', 0.26);
      this.playTone(ctx, now, 'sawtooth', this.pitchJitter(520), 95, 0.22, 0.16);
      this.playTone(ctx, now + 0.04, 'triangle', 95, 34, slot === 'r' ? 0.75 : 0.35, 0.28);
    } else if (godId === 'hades') {
      // Deep Stygian bell & dark resonant sweep
      this.playTone(ctx, now, 'sawtooth', this.pitchJitter(120), 48, slot === 'r' ? 0.9 : 0.45, 0.2);
      this.playTone(ctx, now, 'sine', this.pitchJitter(242), 185, slot === 'r' ? 0.85 : 0.42, 0.14);
      this.playFilteredNoise(ctx, now, 0.4, 900, 240, 'bandpass', 0.18);
    } else {
      // Ares molten slam & fire roar
      this.playFilteredNoise(ctx, now, slot === 'r' ? 0.9 : 0.48, 420, 110, 'lowpass', 0.32);
      this.playTone(ctx, now, 'sawtooth', this.pitchJitter(110), 38, slot === 'r' ? 0.7 : 0.38, 0.26);
    }
  }

  private playSlash(ctx: AudioContext, now: number, godId: GodId): void {
    const startFreq = godId === 'zeus' ? 1400 : godId === 'poseidon' ? 950 : godId === 'hades' ? 680 : 820;
    this.playFilteredNoise(ctx, now, 0.16, this.pitchJitter(startFreq), 220, 'bandpass', 0.18);
    this.playTone(ctx, now, 'triangle', this.pitchJitter(230), 82, 0.13, 0.12);
  }

  public playDash(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playFilteredNoise(ctx, now, 0.18, 1200, 320, 'bandpass', 0.17);
  }

  public playHit(isCrit: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 'triangle', this.pitchJitter(isCrit ? 190 : 140), 46, isCrit ? 0.18 : 0.11, isCrit ? 0.25 : 0.16);
    if (isCrit) {
      this.playTone(ctx, now, 'sine', this.pitchJitter(680), 420, 0.14, 0.12);
    }
  }

  public playTelegraph(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 'sine', 210, 380, 0.28, 0.08);
  }

  public playLevelUp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [261.6, 329.6, 392.0, 523.3];
    chord.forEach((freq, i) => {
      this.playTone(ctx, now + i * 0.06, 'triangle', freq, freq * 1.01, 0.55, 0.14);
    });
  }

  public playDefeat(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(ctx, now, 'sawtooth', 165, 58, 0.8, 0.2);
    this.playTone(ctx, now + 0.12, 'triangle', 123, 44, 0.9, 0.18);
  }

  private playTone(
    ctx: AudioContext,
    startTime: number,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    volume: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playFilteredNoise(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    freqStart: number,
    freqEnd: number,
    filterType: BiquadFilterType,
    volume: number
  ): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration + 0.03);
  }
}

export const soundEngine = new SoundEngine();
