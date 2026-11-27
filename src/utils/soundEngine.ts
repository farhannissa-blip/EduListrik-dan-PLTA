/**
 * Procedural Web Audio API SFX + Real Recorded Voiceover Audio Player with automatic ambient ducking.
 */

export interface VoiceoverCallbacks {
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onEnded?: () => void;
  onError?: () => void;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private waterGain: GainNode | null = null;
  private humGain: GainNode | null = null;
  private humOsc: OscillatorNode | null = null;
  private birdMasterGain: GainNode | null = null;
  private birdTimerId: number | null = null;
  private initialized = false;

  // Dedicated real voiceover audio element
  private voAudio: HTMLAudioElement | null = null;
  private voPlaying = false;
  private explanationActive = false;
  private birdAmbientEnabled = true;
  private lastWaterLevel = 0;
  private lastHumLevel = 0;
  private lastHumFreq = 100;

  private ensureContext(): AudioContext | null {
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
    if (!this.initialized && this.ctx) {
      this.setupAmbientNodes(this.ctx);
      this.initialized = true;
    }
    return this.ctx;
  }

  private setupAmbientNodes(ctx: AudioContext) {
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.7;

    const waterGain = ctx.createGain();
    waterGain.gain.value = 0;

    noise.connect(filter);
    filter.connect(waterGain);
    waterGain.connect(ctx.destination);
    noise.start();
    this.waterGain = waterGain;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 100;

    const humGain = ctx.createGain();
    humGain.gain.value = 0;

    osc.connect(humGain);
    humGain.connect(ctx.destination);
    osc.start();
    this.humOsc = osc;
    this.humGain = humGain;

    // Master gain for gentle outdoor chirping birds (instantly silenced during explanations/voiceover)
    const birdMaster = ctx.createGain();
    birdMaster.gain.value = 1;
    birdMaster.connect(ctx.destination);
    this.birdMasterGain = birdMaster;
    this.scheduleNextBirdChirp(1100);
  }

  private canChirpNow(): boolean {
    return (
      !this.muted &&
      this.birdAmbientEnabled &&
      !this.voPlaying &&
      !this.explanationActive &&
      !!this.ctx &&
      this.ctx.state === 'running' &&
      !!this.birdMasterGain
    );
  }

  private scheduleNextBirdChirp(delayMs?: number) {
    if (typeof window === 'undefined') return;
    if (this.birdTimerId !== null) {
      window.clearTimeout(this.birdTimerId);
    }
    const wait = delayMs ?? 2100 + Math.random() * 2900;
    this.birdTimerId = window.setTimeout(() => {
      if (this.canChirpNow()) {
        this.playBirdCall();
      }
      this.scheduleNextBirdChirp();
    }, wait);
  }

  private playBirdCall() {
    const ctx = this.ctx;
    const master = this.birdMasterGain;
    if (!ctx || !master || !this.canChirpNow()) return;

    const now = ctx.currentTime + 0.02;
    const pattern = Math.floor(Math.random() * 3);
    const pitchShift = 0.92 + Math.random() * 0.22;

    const triggerNote = (startOffset: number, dur: number, fStart: number, fPeak: number, fEnd: number, vol: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t0 = now + startOffset;
      const tMid = t0 + dur * 0.55;
      const t1 = t0 + dur;

      osc.frequency.setValueAtTime(fStart * pitchShift, t0);
      osc.frequency.exponentialRampToValueAtTime(fPeak * pitchShift, tMid);
      osc.frequency.exponentialRampToValueAtTime(fEnd * pitchShift, t1);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + dur * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);

      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t1 + 0.015);
    };

    if (pattern === 0) {
      // Bright two-note whistle: "chwee-chweet!"
      triggerNote(0.0, 0.11, 2450, 3650, 3200, 0.036);
      triggerNote(0.16, 0.13, 2750, 4250, 3550, 0.04);
    } else if (pattern === 1) {
      // Delicate 3-note sunlit warble: "trr-li-li!"
      triggerNote(0.0, 0.075, 3150, 3950, 3300, 0.032);
      triggerNote(0.095, 0.075, 3400, 4300, 3500, 0.035);
      triggerNote(0.19, 0.1, 3050, 3800, 2900, 0.03);
    } else {
      // Soft woodland call: "tee-yoo-weet!"
      triggerNote(0.0, 0.13, 3900, 3100, 2650, 0.034);
      triggerNote(0.19, 0.12, 2950, 4150, 3750, 0.038);
    }
  }

  private applyAmbientGains() {
    if (!this.ctx || !this.waterGain || !this.humGain || !this.humOsc) return;
    const now = this.ctx.currentTime;
    const isExplaining = this.voPlaying || this.explanationActive;
    // Automatically duck background water/hum sound when voiceover is speaking
    const duckFactor = isExplaining ? 0.28 : 1.0;
    const targetWater = this.muted ? 0 : Math.max(0, Math.min(1, this.lastWaterLevel)) * 0.045 * duckFactor;
    const targetHum = this.muted ? 0 : Math.max(0, Math.min(1, this.lastHumLevel)) * 0.022 * duckFactor;
    this.waterGain.gain.setTargetAtTime(targetWater, now, 0.12);
    this.humGain.gain.setTargetAtTime(targetHum, now, 0.12);
    this.humOsc.frequency.setTargetAtTime(this.lastHumFreq, now, 0.15);

    // Silence bird chirping immediately whenever voiceover/explanation is playing or muted
    if (this.birdMasterGain) {
      const targetBird = this.muted || isExplaining || !this.birdAmbientEnabled ? 0 : 1;
      this.birdMasterGain.gain.setTargetAtTime(targetBird, now, 0.04);
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.voAudio) {
      this.voAudio.muted = muted;
    }
    this.applyAmbientGains();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setExplanationActive(active: boolean) {
    this.explanationActive = active;
    this.applyAmbientGains();
  }

  public setBirdAmbientEnabled(enabled: boolean) {
    this.birdAmbientEnabled = enabled;
    this.applyAmbientGains();
  }

  public updateAmbient(waterLevel: number, humLevel: number, humFreq = 100) {
    this.lastWaterLevel = waterLevel;
    this.lastHumLevel = humLevel;
    this.lastHumFreq = humFreq;
    this.applyAmbientGains();
  }

  public unlock() {
    this.ensureContext();
  }

  public playClick() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(280, ctx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.055, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.065);
  }

  public playXrayToggle(active: boolean) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const startFreq = active ? 320 : 640;
    const endFreq = active ? 780 : 280;
    osc.frequency.setValueAtTime(startFreq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(endFreq, ctx.currentTime + 0.18);
    gain.gain.setValueAtTime(0.065, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.21);
  }

  public playQuizFeedback(correct: boolean) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = correct ? [523.25, 659.25, 783.99] : [260, 210];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = correct ? 'sine' : 'sawtooth';
      const t = ctx.currentTime + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(correct ? 0.08 : 0.04, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  /**
   * Play a real recorded voiceover WAV clip with timeupdate and ended hooks.
   */
  public playVoiceover(url: string, callbacks: VoiceoverCallbacks = {}) {
    this.stopVoiceover();
    if (typeof window === 'undefined') return;

    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.muted = this.muted;
    audio.volume = 1.0;

    audio.ontimeupdate = () => {
      callbacks.onTimeUpdate?.(audio.currentTime, Number.isFinite(audio.duration) ? audio.duration : 0);
    };

    audio.onended = () => {
      this.voPlaying = false;
      this.applyAmbientGains();
      callbacks.onEnded?.();
    };

    audio.onerror = () => {
      this.voPlaying = false;
      this.applyAmbientGains();
      callbacks.onError?.();
    };

    this.voAudio = audio;
    this.voPlaying = true;
    this.applyAmbientGains();

    audio.play().catch(() => {
      this.voPlaying = false;
      this.applyAmbientGains();
      callbacks.onError?.();
    });
  }

  public pauseVoiceover() {
    if (this.voAudio && !this.voAudio.paused) {
      this.voAudio.pause();
      this.voPlaying = false;
      this.applyAmbientGains();
    }
  }

  public resumeVoiceover() {
    if (this.voAudio && this.voAudio.paused) {
      this.voAudio.muted = this.muted;
      this.voAudio
        .play()
        .then(() => {
          this.voPlaying = true;
          this.applyAmbientGains();
        })
        .catch(() => {});
    }
  }

  public stopVoiceover() {
    if (this.voAudio) {
      this.voAudio.onended = null;
      this.voAudio.ontimeupdate = null;
      this.voAudio.onerror = null;
      this.voAudio.pause();
      this.voAudio.currentTime = 0;
      this.voAudio = null;
    }
    this.voPlaying = false;
    this.applyAmbientGains();
  }
}

export const soundEngine = new SoundEngine();
