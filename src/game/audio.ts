import { StageDefinition } from './types';

class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private currentMood: StageDefinition['musicMood'] | null = null;
  public volume = 0.55;
  public sfxEnabled = true;
  public musicEnabled = true;

  public unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain) {
      this.masterGain.gain.value = this.volume;
    }
  }

  public setSfxEnabled(enabled: boolean) {
    this.sfxEnabled = enabled;
  }

  public setMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.stopMusic();
    } else if (this.currentMood) {
      this.startMusic(this.currentMood);
    }
  }

  private getCtx(): { ctx: AudioContext; out: GainNode } | null {
    if (!this.ctx || !this.masterGain) return null;
    if (this.ctx.state === 'suspended') return null;
    return { ctx: this.ctx, out: this.masterGain };
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    gainVal: number,
    delay = 0,
  ) {
    const audio = this.getCtx();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + duration);
    }
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(gainVal, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private playNoise(duration: number, filterFreq: number, gainVal: number, delay = 0, q = 1.2) {
    const audio = this.getCtx();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime + delay;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, t);
    filter.Q.setValueAtTime(q, t);

    const g = ctx.createGain();
    g.gain.setValueAtTime(gainVal, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);

    noise.connect(filter);
    filter.connect(g);
    g.connect(out);
    noise.start(t);
    noise.stop(t + duration + 0.02);
  }

  public playUiMove() {
    if (!this.sfxEnabled) return;
    this.unlock();
    this.playTone(580, 740, 0.05, 'square', 0.07);
  }

  public playUiConfirm() {
    if (!this.sfxEnabled) return;
    this.unlock();
    this.playTone(523.25, 523.25, 0.07, 'triangle', 0.14);
    this.playTone(783.99, 1046.5, 0.14, 'triangle', 0.16, 0.055);
  }

  public playUiBack() {
    if (!this.sfxEnabled) return;
    this.unlock();
    this.playTone(340, 210, 0.09, 'sawtooth', 0.08);
  }

  public playWhoosh(heavy = false) {
    if (!this.sfxEnabled) return;
    this.playNoise(heavy ? 0.14 : 0.08, heavy ? 700 : 1250, heavy ? 0.14 : 0.08, 0, 1.5);
  }

  public playHit(strength: 'light' | 'heavy' | 'super' | 'counter') {
    if (!this.sfxEnabled) return;
    if (strength === 'light') {
      this.playTone(190, 58, 0.09, 'triangle', 0.25);
      this.playNoise(0.06, 1800, 0.22);
    } else if (strength === 'heavy') {
      this.playTone(160, 42, 0.16, 'sawtooth', 0.28);
      this.playTone(95, 34, 0.18, 'triangle', 0.26);
      this.playNoise(0.11, 1100, 0.3);
    } else if (strength === 'counter') {
      this.playTone(420, 68, 0.22, 'sawtooth', 0.32);
      this.playTone(880, 220, 0.16, 'square', 0.14);
      this.playNoise(0.16, 2200, 0.34);
    } else {
      this.playTone(220, 38, 0.28, 'sawtooth', 0.34);
      this.playTone(540, 110, 0.24, 'square', 0.16);
      this.playNoise(0.22, 1600, 0.36);
    }
  }

  public playBlock() {
    if (!this.sfxEnabled) return;
    this.playTone(920, 410, 0.08, 'square', 0.13);
    this.playTone(1380, 720, 0.06, 'triangle', 0.12);
    this.playNoise(0.06, 3000, 0.14, 0, 3);
  }

  public playGuardCrush() {
    if (!this.sfxEnabled) return;
    this.playTone(320, 60, 0.42, 'sawtooth', 0.32);
    this.playNoise(0.32, 2400, 0.34, 0, 1.0);
    this.playTone(1100, 300, 0.25, 'square', 0.14, 0.04);
  }

  public playJump() {
    if (!this.sfxEnabled) return;
    this.playTone(180, 340, 0.09, 'triangle', 0.09);
  }

  public playRoll() {
    if (!this.sfxEnabled) return;
    this.playNoise(0.14, 650, 0.12, 0, 1.4);
  }

  public playFireball() {
    if (!this.sfxEnabled) return;
    this.playTone(520, 160, 0.22, 'sawtooth', 0.16);
    this.playNoise(0.22, 950, 0.18, 0, 2.0);
  }

  public playMaxActivate() {
    if (!this.sfxEnabled) return;
    this.playTone(220, 880, 0.34, 'sawtooth', 0.2);
    this.playTone(330, 1320, 0.38, 'triangle', 0.18, 0.05);
    this.playNoise(0.3, 1800, 0.22);
  }

  public playSuperFlash(isSdm = false) {
    if (!this.sfxEnabled) return;
    this.playTone(140, 55, 0.52, 'sawtooth', 0.28);
    this.playTone(isSdm ? 523 : 440, isSdm ? 1568 : 1175, 0.36, 'square', 0.14);
    this.playTone(isSdm ? 784 : 659, isSdm ? 2093 : 1760, 0.44, 'triangle', 0.16, 0.06);
    this.playNoise(0.35, 2200, 0.25);
  }

  public playKo() {
    if (!this.sfxEnabled) return;
    this.playTone(180, 28, 0.72, 'sawtooth', 0.38);
    this.playTone(110, 22, 0.85, 'triangle', 0.34);
    this.playNoise(0.55, 580, 0.38);
  }

  public playRoundStart() {
    if (!this.sfxEnabled) return;
    this.playTone(440, 440, 0.12, 'triangle', 0.15);
    this.playTone(554, 554, 0.12, 'triangle', 0.15, 0.11);
    this.playTone(659, 880, 0.26, 'sawtooth', 0.16, 0.22);
  }

  public playVsClash() {
    if (!this.sfxEnabled) return;
    this.unlock();
    this.playTone(120, 38, 0.46, 'sawtooth', 0.28);
    this.playNoise(0.34, 1500, 0.26);
  }

  public startMusic(mood: StageDefinition['musicMood']) {
    this.currentMood = mood;
    if (!this.musicEnabled) return;
    this.stopMusic();
    this.musicStep = 0;

    // 138-152 BPM energetic late-90s arcade FM-style groove
    const patterns: Record<StageDefinition['musicMood'], { bpm: number; bass: number[]; lead: number[] }> = {
      urban: {
        bpm: 138,
        bass: [110, 0, 110, 130.8, 146.8, 0, 110, 98, 110, 0, 110, 164.8, 146.8, 0, 130.8, 98],
        lead: [440, 0, 523.2, 440, 0, 659.2, 587.3, 0, 523.2, 0, 440, 392, 440, 0, 0, 0],
      },
      sunset: {
        bpm: 142,
        bass: [130.8, 0, 130.8, 146.8, 164.8, 0, 146.8, 110, 130.8, 0, 164.8, 196, 174.6, 0, 146.8, 130.8],
        lead: [523.2, 0, 659.2, 784, 659.2, 0, 587.3, 0, 523.2, 587.3, 659.2, 0, 784, 0, 0, 0],
      },
      mystic: {
        bpm: 134,
        bass: [98, 0, 98, 116.5, 130.8, 0, 98, 87.3, 98, 0, 146.8, 130.8, 116.5, 0, 98, 73.4],
        lead: [392, 466.1, 587.3, 0, 523.2, 466.1, 392, 0, 440, 523.2, 587.3, 0, 698.4, 0, 587.3, 0],
      },
      final: {
        bpm: 152,
        bass: [82.4, 82.4, 164.8, 82.4, 98, 82.4, 123.5, 110, 82.4, 82.4, 164.8, 196, 146.8, 130.8, 123.5, 110],
        lead: [329.6, 0, 493.8, 440, 493.8, 0, 659.2, 587.3, 493.8, 0, 440, 392, 493.8, 587.3, 659.2, 0],
      },
    };

    const p = patterns[mood];
    const stepMs = Math.round((60 / p.bpm / 2) * 1000);

    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled) return;
      const audio = this.getCtx();
      if (!audio) return;
      const i = this.musicStep % 16;
      const bass = p.bass[i];
      const lead = p.lead[i];

      if (bass > 0) {
        this.playTone(bass, bass * 0.98, 0.14, 'sawtooth', 0.055);
      }
      if (lead > 0) {
        this.playTone(lead, lead, 0.13, 'square', 0.032);
      }
      // Subtle kick / snare arcade beat
      if (i % 4 === 0) {
        this.playTone(135, 42, 0.09, 'sine', 0.075);
      }
      if (i % 4 === 2) {
        this.playNoise(0.05, 1900, 0.045, 0, 1.4);
      }
      if (i % 2 === 1) {
        this.playNoise(0.025, 6500, 0.02, 0, 2.5);
      }

      this.musicStep++;
    }, stepMs);
  }

  public stopMusic() {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const arcadeAudio = new ArcadeAudio();
