import { MUSIC_TRACKS, MusicTrack, MusicTrackId, SynthStyle, TRACK_MAP, midiToFreq } from './soundtrack';
import { StageDefinition } from './types';

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 256;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicDuck: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private guitarCurve: Float32Array<ArrayBuffer> | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private musicTimer: number | null = null;
  private musicStep = 0;
  private nextNoteTime = 0;
  private activeTrack: MusicTrack | null = null;
  private lastMood: StageDefinition['musicMood'] | null = null;
  private preferredBattleTrack: MusicTrackId | 'auto' = 'auto';
  private trackListeners = new Set<(track: MusicTrack | null) => void>();

  public volume = 0.55;
  public sfxEnabled = true;
  public musicEnabled = true;

  public unlock() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.volume;
      master.connect(ctx.destination);
      this.masterGain = master;

      const sfx = ctx.createGain();
      sfx.gain.value = 1;
      sfx.connect(master);
      this.sfxBus = sfx;

      // Compressor glues bass, drums, guitars, and leads into a punchy arcade mix
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.14;
      comp.connect(master);

      const duck = ctx.createGain();
      duck.gain.value = 1;
      duck.connect(comp);
      this.musicDuck = duck;

      const music = ctx.createGain();
      music.gain.value = 0.72;
      // Subtle warmth EQ rolloff above 8.5kHz so synths stay smooth & punchy
      const musicLowpass = ctx.createBiquadFilter();
      musicLowpass.type = 'lowpass';
      musicLowpass.frequency.value = 8800;
      musicLowpass.Q.value = 0.4;
      music.connect(musicLowpass);
      musicLowpass.connect(duck);
      this.musicBus = music;

      // Algorithmic stereo hall impulse response for lush arcade depth
      const reverb = ctx.createConvolver();
      const irLen = Math.floor(ctx.sampleRate * 1.15);
      const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const data = ir.getChannelData(ch);
        for (let i = 0; i < irLen; i++) {
          const decay = Math.pow(1 - i / irLen, 2.7);
          data[i] = (Math.random() * 2 - 1) * decay * 0.45;
        }
      }
      reverb.buffer = ir;
      const revSend = ctx.createGain();
      revSend.gain.value = 0.24;
      revSend.connect(reverb);
      reverb.connect(duck);
      this.reverbSend = revSend;

      // Cached distortion curve & white noise buffer for zero GC hiccups
      this.guitarCurve = makeDistortionCurve(34);
      const nLen = ctx.sampleRate * 1.0;
      const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
      const nData = nBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) {
        nData[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = nBuf;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    // If a track was requested before audio unlocked, start scheduling smoothly
    if (this.musicEnabled && this.activeTrack && this.musicTimer === null) {
      this.beginScheduler(this.activeTrack);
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
      this.stopScheduler();
    } else if (this.activeTrack) {
      this.beginScheduler(this.activeTrack);
    } else if (this.lastMood) {
      this.startMusic(this.lastMood);
    }
  }

  public getPreferredBattleTrack(): MusicTrackId | 'auto' {
    return this.preferredBattleTrack;
  }

  public setPreferredBattleTrack(track: MusicTrackId | 'auto') {
    this.preferredBattleTrack = track;
    if (track !== 'auto') {
      this.startTrack(track);
    } else if (this.lastMood) {
      this.startTrack(this.lastMood);
    }
  }

  public getCurrentTrack(): MusicTrack | null {
    return this.activeTrack;
  }

  public getAllTracks(): MusicTrack[] {
    return MUSIC_TRACKS;
  }

  public onTrackChange(cb: (track: MusicTrack | null) => void): () => void {
    this.trackListeners.add(cb);
    return () => {
      this.trackListeners.delete(cb);
    };
  }

  private emitTrack(track: MusicTrack | null) {
    this.trackListeners.forEach((cb) => cb(track));
  }

  public nextTrack(): MusicTrack {
    const idx = this.activeTrack ? MUSIC_TRACKS.findIndex((t) => t.id === this.activeTrack!.id) : -1;
    const next = MUSIC_TRACKS[(idx + 1) % MUSIC_TRACKS.length];
    this.preferredBattleTrack = next.id;
    this.startTrack(next.id, true);
    return next;
  }

  public prevTrack(): MusicTrack {
    const idx = this.activeTrack ? MUSIC_TRACKS.findIndex((t) => t.id === this.activeTrack!.id) : 0;
    const prev = MUSIC_TRACKS[(idx - 1 + MUSIC_TRACKS.length) % MUSIC_TRACKS.length];
    this.preferredBattleTrack = prev.id;
    this.startTrack(prev.id, true);
    return prev;
  }

  private duckMusic(depth: number, holdSec: number) {
    if (!this.ctx || !this.musicDuck) return;
    const t = this.ctx.currentTime;
    this.musicDuck.gain.cancelScheduledValues(t);
    this.musicDuck.gain.setValueAtTime(this.musicDuck.gain.value, t);
    this.musicDuck.gain.linearRampToValueAtTime(depth, t + 0.03);
    this.musicDuck.gain.linearRampToValueAtTime(1, t + holdSec);
  }

  private getSfxCtx(): { ctx: AudioContext; out: GainNode } | null {
    if (!this.ctx || !this.sfxBus) return null;
    if (this.ctx.state === 'suspended') return null;
    return { ctx: this.ctx, out: this.sfxBus };
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    gainVal: number,
    delay = 0,
  ) {
    const audio = this.getSfxCtx();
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
    const audio = this.getSfxCtx();
    if (!audio || !this.noiseBuffer) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime + delay;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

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

  // ==================== SFX ====================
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
    this.duckMusic(0.35, 0.72);
    this.playTone(140, 55, 0.52, 'sawtooth', 0.28);
    this.playTone(isSdm ? 523 : 440, isSdm ? 1568 : 1175, 0.36, 'square', 0.14);
    this.playTone(isSdm ? 784 : 659, isSdm ? 2093 : 1760, 0.44, 'triangle', 0.16, 0.06);
    this.playNoise(0.35, 2200, 0.25);
  }

  public playKo() {
    if (!this.sfxEnabled) return;
    this.duckMusic(0.25, 1.2);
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

  // ==================== MUSIC ENGINE ====================
  public startMusic(mood: StageDefinition['musicMood']) {
    this.lastMood = mood;
    const chosen: MusicTrackId = this.preferredBattleTrack === 'auto' ? mood : this.preferredBattleTrack;
    this.startTrack(chosen);
  }

  public startTrack(trackId: MusicTrackId, forceRestart = false) {
    const track = TRACK_MAP[trackId] ?? TRACK_MAP.urban;
    if (!forceRestart && this.activeTrack?.id === track.id && this.musicTimer !== null) {
      return;
    }
    this.activeTrack = track;
    this.emitTrack(track);
    this.stopScheduler();
    if (!this.musicEnabled) return;
    if (!this.ctx || this.ctx.state === 'suspended') return;
    this.beginScheduler(track);
  }

  private beginScheduler(track: MusicTrack) {
    this.stopScheduler();
    if (!this.ctx) return;
    this.musicStep = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.04;

    const lookaheadSec = 0.12;
    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state === 'suspended') return;
      if (!this.activeTrack) return;

      const stepSec = 60 / this.activeTrack.bpm / 4; // 16th notes!
      while (this.nextNoteTime < this.ctx.currentTime + lookaheadSec) {
        const swingOffset = this.musicStep % 2 === 1 ? stepSec * this.activeTrack.swing : 0;
        this.scheduleStep(this.activeTrack, this.musicStep, this.nextNoteTime + swingOffset, stepSec);
        this.nextNoteTime += stepSec;
        this.musicStep = (this.musicStep + 1) % 64;
      }
    }, 25);
  }

  private stopScheduler() {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public stopMusic() {
    this.stopScheduler();
    this.activeTrack = null;
    this.emitTrack(null);
  }

  private scheduleStep(track: MusicTrack, step: number, t: number, stepSec: number) {
    if (!this.ctx || !this.musicBus) return;
    const style = track.style;

    // 1. Half-bar pad chords (every 8 steps)
    if (step % 8 === 0) {
      const chordIdx = Math.floor(step / 8) % track.chords.length;
      this.synthPad(track.chords[chordIdx], t, stepSec * 7.9, style);
    }

    // 2. Driving Bass
    const bassMidi = track.bass[step];
    if (bassMidi > 0) {
      this.synthBass(bassMidi, t, stepSec * 0.92, style);
    }

    // 3. Overdriven Rock Guitar Power Chord / Funk Clav Stab
    const gtrMidi = track.guitar[step];
    if (gtrMidi !== 0) {
      const muted = gtrMidi < 0;
      this.synthGuitar(Math.abs(gtrMidi), t, muted ? stepSec * 0.45 : stepSec * 1.4, muted, style);
    }

    // 4. Sparkling Arp / Koto / Organ / Synth Pulse
    const arpMidi = track.arp[step];
    if (arpMidi > 0) {
      this.synthArp(arpMidi, t, stepSec * 0.85, style);
    }

    // 5. Lead melody (with legato/hold support via -1)
    const leadMidi = track.lead[step];
    if (leadMidi > 0) {
      let holdSteps = 1;
      for (let k = 1; k < 8; k++) {
        if (track.lead[(step + k) % 64] === -1) holdSteps++;
        else break;
      }
      this.synthLead(leadMidi, t, stepSec * (holdSteps + 0.15), style, 1.0);
    }

    // 6. Harmony / Twin-Lead / Brass Answer
    const harmMidi = track.harmony[step];
    if (harmMidi > 0) {
      let holdSteps = 1;
      for (let k = 1; k < 6; k++) {
        if (track.harmony[(step + k) % 64] === -1) holdSteps++;
        else break;
      }
      this.synthLead(harmMidi, t, stepSec * (holdSteps + 0.1), style, 0.56);
    }

    // 7. Arcade Rock Drum Kit
    const kickCh = track.kick[step];
    if (kickCh === 'x' || kickCh === 'X') {
      this.synthKick(t, kickCh === 'X' ? 1.0 : 0.72);
    }
    const snareCh = track.snare[step];
    if (snareCh === 'x' || snareCh === 'X') {
      this.synthSnare(t, snareCh === 'X' ? 1.0 : 0.42);
    }
    const hatCh = track.hat[step];
    if (hatCh === 'x' || hatCh === 'o') {
      this.synthHat(t, hatCh === 'o');
    }
    const crashCh = track.crash[step];
    if (crashCh === 'X') {
      this.synthCrash(t);
    }
    const tomCh = track.tom[step];
    if (tomCh === 'x' || tomCh === 'X') {
      this.synthTom(t, step % 8 < 4 ? 175 : 130, tomCh === 'X' ? 1.0 : 0.7);
    }
  }

  private synthBass(midi: number, t: number, dur: number, style: SynthStyle) {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;
    const freq = midiToFreq(midi);

    const osc1 = ctx.createOscillator();
    osc1.type = style === 'funk' || style === 'brazil' ? 'square' : 'sawtooth';
    osc1.frequency.setValueAtTime(freq, t);

    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(freq * 0.5, t);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const peakCutoff = style === 'cyber' ? 1500 : style === 'funk' ? 1900 : 1200;
    filter.frequency.setValueAtTime(peakCutoff, t);
    filter.frequency.exponentialRampToValueAtTime(240, t + dur);
    filter.Q.value = style === 'funk' || style === 'cyber' ? 4.2 : 2.2;

    const g = ctx.createGain();
    const vol = style === 'symphonic' ? 0.14 : 0.16;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.02);

    osc1.connect(filter);
    sub.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);

    osc1.start(t);
    sub.start(t);
    osc1.stop(t + dur + 0.03);
    sub.stop(t + dur + 0.03);
  }

  private synthGuitar(midi: number, t: number, dur: number, muted: boolean, style: SynthStyle) {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;
    const isFunk = style === 'funk' || style === 'brazil';
    const root = midiToFreq(midi);
    const ratios = isFunk ? [1, 1.25, 1.5, 2] : [1, 1.498, 2]; // crisp chord vs crunchy power fifth

    const g = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    if (isFunk) {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600, t);
      filter.Q.value = 1.1;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.075, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    } else {
      const shaper = ctx.createWaveShaper();
      if (this.guitarCurve) shaper.curve = this.guitarCurve;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(muted ? 1150 : 2650, t);
      filter.Q.value = 1.2;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(muted ? 0.048 : 0.068, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      filter.connect(shaper);
      shaper.connect(g);
    }

    ratios.forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      osc.type = isFunk ? 'sawtooth' : idx === 0 ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(root * ratio, t);
      osc.detune.value = (idx - 1) * 4;
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + dur + 0.04);
    });

    if (isFunk) filter.connect(g);
    g.connect(this.musicBus);
    if (!muted && this.reverbSend && !isFunk) {
      const send = ctx.createGain();
      send.gain.value = 0.25;
      g.connect(send);
      send.connect(this.reverbSend);
    }
  }

  private synthLead(midi: number, t: number, dur: number, style: SynthStyle, gainScale: number) {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;
    const freq = midiToFreq(midi);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    if (style === 'cyber' || style === 'symphonic') {
      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc2.detune.value = 11;
    } else if (style === 'mystic') {
      osc1.type = 'triangle';
      osc2.type = 'square';
      osc2.detune.value = 6;
    } else if (style === 'funk' || style === 'brazil' || style === 'victory') {
      osc1.type = 'sawtooth';
      osc2.type = 'square';
      osc2.detune.value = 7;
    } else {
      // KOF twin rock lead
      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc2.detune.value = 9;
    }
    osc1.frequency.setValueAtTime(freq, t);
    osc2.frequency.setValueAtTime(freq, t);

    // Subtle expressive vibrato on sustained notes
    if (dur > 0.19) {
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 5.6;
      lfoGain.gain.value = style === 'mystic' ? 8 : 4.5;
      lfo.connect(lfoGain);
      lfoGain.connect(osc1.detune);
      lfoGain.connect(osc2.detune);
      lfo.start(t + 0.06);
      lfo.stop(t + dur + 0.04);
    }

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3800, t);
    filter.frequency.exponentialRampToValueAtTime(1950, t + dur);
    filter.Q.value = 1.6;

    const g = ctx.createGain();
    const peak = 0.092 * gainScale;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.01);
    g.gain.setValueAtTime(peak * 0.86, t + Math.max(0.015, dur * 0.72));
    g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.04);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);

    if (this.reverbSend) {
      const rev = ctx.createGain();
      rev.gain.value = style === 'symphonic' || style === 'mystic' ? 0.55 : 0.34;
      g.connect(rev);
      rev.connect(this.reverbSend);
    }

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + dur + 0.06);
    osc2.stop(t + dur + 0.06);
  }

  private synthArp(midi: number, t: number, dur: number, style: SynthStyle) {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;
    const freq = midiToFreq(midi);

    const osc = ctx.createOscillator();
    osc.type = style === 'mystic' ? 'triangle' : style === 'cyber' ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(freq, t);

    // Light FM-like harmonic shimmer on mystic/symphonic/victory bells
    let mod: OscillatorNode | null = null;
    if (style === 'mystic' || style === 'symphonic' || style === 'victory') {
      mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      mod.frequency.setValueAtTime(freq * 2, t);
      modGain.gain.setValueAtTime(freq * 0.55, t);
      modGain.gain.exponentialRampToValueAtTime(1, t + dur * 0.85);
      mod.connect(modGain);
      modGain.connect(osc.frequency);
    }

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 340;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(style === 'cyber' ? 0.035 : 0.044, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    if (this.reverbSend) {
      const r = ctx.createGain();
      r.gain.value = 0.42;
      g.connect(r);
      r.connect(this.reverbSend);
    }

    osc.start(t);
    osc.stop(t + dur + 0.02);
    if (mod) {
      mod.start(t);
      mod.stop(t + dur + 0.02);
    }
  }

  private synthPad(chord: number[], t: number, dur: number, style: SynthStyle) {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = style === 'symphonic' ? 1450 : style === 'cyber' ? 1700 : 1100;

    const g = ctx.createGain();
    const peak = style === 'symphonic' ? 0.036 : 0.024;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.14);
    g.gain.setValueAtTime(peak * 0.9, t + dur * 0.72);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    filter.connect(g);
    g.connect(this.musicBus);
    if (this.reverbSend) {
      const r = ctx.createGain();
      r.gain.value = 0.5;
      g.connect(r);
      r.connect(this.reverbSend);
    }

    chord.forEach((midi, idx) => {
      const osc = ctx.createOscillator();
      osc.type = style === 'symphonic' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midi), t);
      osc.detune.value = (idx % 2 === 0 ? -5 : 5);
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    });
  }

  private synthKick(t: number, intensity: number) {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.28 * intensity, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);

    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  private synthSnare(t: number, intensity: number) {
    if (!this.ctx || !this.musicBus || !this.noiseBuffer) return;
    const ctx = this.ctx;
    // Crisp body tone
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(210, t);
    body.frequency.exponentialRampToValueAtTime(115, t + 0.08);
    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.14 * intensity, t);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    body.connect(bodyGain);
    bodyGain.connect(this.musicBus);
    body.start(t);
    body.stop(t + 0.11);

    // Snare wire snap
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, t);
    filter.Q.value = 0.85;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.18 * intensity, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    noise.connect(filter);
    filter.connect(ng);
    ng.connect(this.musicBus);
    if (this.reverbSend) {
      const r = ctx.createGain();
      r.gain.value = 0.35;
      ng.connect(r);
      r.connect(this.reverbSend);
    }
    noise.start(t);
    noise.stop(t + 0.16);
  }

  private synthHat(t: number, open: boolean) {
    if (!this.ctx || !this.musicBus || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const dur = open ? 0.13 : 0.036;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(open ? 6200 : 7800, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(open ? 0.055 : 0.038, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    noise.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    noise.start(t);
    noise.stop(t + dur + 0.02);
  }

  private synthCrash(t: number) {
    if (!this.ctx || !this.musicBus || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(4800, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
    noise.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    if (this.reverbSend) {
      const r = ctx.createGain();
      r.gain.value = 0.5;
      g.connect(r);
      r.connect(this.reverbSend);
    }
    noise.start(t);
    noise.stop(t + 0.72);
  }

  private synthTom(t: number, startFreq: number, intensity: number) {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 0.48, t + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.17 * intensity, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(t);
    osc.stop(t + 0.18);
  }
}

export const arcadeAudio = new ArcadeAudio();
