import type { ElementType } from '../../types/game';

/**
 * Procedural Web Audio API sound effects & adaptive mythological soundtrack.
 * Uses oscillators, filtered noise, and harmonic intervals—zero external audio files.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private rhythmTimer: number | null = null;
  private muted = false;
  private volume = 0.55;
  private intenseMode = false;
  private stepIdx = 0;

  public init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;
    this.masterGain.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.22;
    this.musicGain.connect(this.masterGain);

    this.startAmbientDrone();
  }

  private startAmbientDrone(): void {
    if (!this.ctx || !this.musicGain) return;
    if (this.droneOsc1) return;

    // Tanpura-inspired Sa-Pa harmonic drone (D2 & A2)
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.connect(this.musicGain);

    const g1 = this.ctx.createGain();
    g1.gain.value = 0.18;
    g1.connect(filter);

    this.droneOsc1 = this.ctx.createOscillator();
    this.droneOsc1.type = 'sawtooth';
    this.droneOsc1.frequency.value = 73.42; // D2
    this.droneOsc1.connect(g1);
    this.droneOsc1.start();

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.13;
    g2.connect(filter);

    this.droneOsc2 = this.ctx.createOscillator();
    this.droneOsc2.type = 'triangle';
    this.droneOsc2.frequency.value = 110.0; // A2
    this.droneOsc2.connect(g2);
    this.droneOsc2.start();

    // Subtle tabla/mridangam pulse loop during combat
    this.rhythmTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
      if (!this.intenseMode) return;
      this.stepIdx = (this.stepIdx + 1) % 8;
      // Raga Bhairav-inspired pentatonic accents on beats 0, 3, 5
      if (this.stepIdx === 0 || this.stepIdx === 4) {
        this.playDrumHit(78, 0.14);
      } else if (this.stepIdx === 2 || this.stepIdx === 6) {
        this.playDrumHit(146, 0.08);
      }
      if (this.stepIdx === 0 || this.stepIdx === 3 || this.stepIdx === 5) {
        const notes = [293.66, 311.13, 369.99, 440.0, 466.16, 587.33];
        const freq = notes[(this.stepIdx * 2 + Math.floor(Math.random() * 2)) % notes.length];
        this.playPluck(freq, 0.045);
      }
    }, 240);
  }

  public setCombatIntensity(active: boolean): void {
    this.intenseMode = active;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playDrumHit(freq: number, gainAmt: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.4, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.65, now + 0.14);

    g.gain.setValueAtTime(gainAmt, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  private playPluck(freq: number, gainAmt: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, now);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq * 2.5, now);
    filter.Q.value = 2.5;

    g.gain.setValueAtTime(gainAmt, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playAttack(kind: 'light' | 'heavy' | 'special' | 'chariot', element: ElementType): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (kind === 'light') {
      this.playNoiseBurst(0.11, element === 'fire' ? 1100 : 1800, 0.16);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = element === 'lightning' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.11);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.13);
    } else if (kind === 'heavy') {
      this.playNoiseBurst(0.24, 900, 0.28);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.26);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (kind === 'special') {
      // Divine Shankha / Elemental surge
      const chord = element === 'healing' ? [440, 554.37, 659.25] : [293.66, 440, 587.33];
      chord.forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = element === 'lightning' ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.03);
        osc.frequency.exponentialRampToValueAtTime(f * 1.15, now + 0.45);
        g.gain.setValueAtTime(0.12, now + idx * 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + idx * 0.03);
        osc.stop(now + 0.58);
      });
      this.playNoiseBurst(0.35, 1600, 0.18);
    } else {
      // Chariot roar / hoof thunder
      this.playNoiseBurst(0.42, 650, 0.3);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.linearRampToValueAtTime(165, now + 0.2);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.45);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.48);
    }
  }

  public playVahanaStrike(element: ElementType, intensity: 'assist' | 'strike' = 'strike'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const vol = intensity === 'strike' ? 1.0 : 0.48;
    const cutoff =
      element === 'lightning' || element === 'solar'
        ? 1950
        : element === 'water' || element === 'wind'
        ? 1350
        : 980;
    this.playNoiseBurst(intensity === 'strike' ? 0.18 : 0.11, cutoff, 0.17 * vol);

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = element === 'lightning' || element === 'fire' ? 'sawtooth' : 'triangle';
    const startFreq = intensity === 'strike' ? 260 : 320;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + (intensity === 'strike' ? 0.2 : 0.12));
    g.gain.setValueAtTime(0.16 * vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (intensity === 'strike' ? 0.22 : 0.13));
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (intensity === 'strike' ? 0.24 : 0.14));
  }

  public playHit(weakness: boolean, blocked: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    if (blocked) {
      osc.type = 'square';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.09);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    } else {
      osc.type = weakness ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(weakness ? 480 : 180, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.14);
      g.gain.setValueAtTime(weakness ? 0.24 : 0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    }
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playDodge(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playNoiseBurst(0.16, 2200, 0.14);
  }

  public playPlayerHurt(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.2);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  public playShankhaFanfare(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = [293.66, 369.99, 440, 587.33];
    freqs.forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.09);
      g.gain.setValueAtTime(0.001, now + i * 0.09);
      g.gain.linearRampToValueAtTime(0.15, now + i * 0.09 + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.55);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.6);
    });
  }

  public playThunderclap(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playNoiseBurst(0.45, 520, 0.34);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.42);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.47);
  }

  public playShieldBreak(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playNoiseBurst(0.22, 2400, 0.25);
    [520, 780, 1040].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now + i * 0.02);
      osc.frequency.exponentialRampToValueAtTime(f * 0.45, now + 0.16);
      g.gain.setValueAtTime(0.09, now + i * 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.02);
      osc.stop(now + 0.19);
    });
  }

  public playEnemyDeath(isBoss: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playNoiseBurst(isBoss ? 0.85 : 0.26, isBoss ? 480 : 1200, isBoss ? 0.32 : 0.16);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isBoss ? 180 : 260, now);
    osc.frequency.exponentialRampToValueAtTime(isBoss ? 32 : 68, now + (isBoss ? 0.9 : 0.28));
    g.gain.setValueAtTime(isBoss ? 0.26 : 0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isBoss ? 0.95 : 0.3));
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isBoss ? 0.98 : 0.32));
  }

  public playMountToggle(mounting: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(mounting ? 220 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(mounting ? 480 : 190, now + 0.24);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  private playNoiseBurst(duration: number, cutoffHz: number, gainAmt: number): void {
    if (!this.ctx || !this.masterGain) return;
    const sampleCount = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoffHz;
    filter.Q.value = 1.2;

    const g = this.ctx.createGain();
    g.gain.value = gainAmt;

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start();
  }

  public dispose(): void {
    if (this.rhythmTimer !== null) {
      window.clearInterval(this.rhythmTimer);
      this.rhythmTimer = null;
    }
    if (this.droneOsc1) {
      try {
        this.droneOsc1.stop();
      } catch {}
      this.droneOsc1 = null;
    }
    if (this.droneOsc2) {
      try {
        this.droneOsc2.stop();
      } catch {}
      this.droneOsc2 = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
