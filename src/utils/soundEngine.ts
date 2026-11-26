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
  private initialized = false;

  // Dedicated real voiceover audio element
  private voAudio: HTMLAudioElement | null = null;
  private voPlaying = false;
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
  }

  private applyAmbientGains() {
    if (!this.ctx || !this.waterGain || !this.humGain || !this.humOsc) return;
    const now = this.ctx.currentTime;
    // Automatically duck background water/hum sound when voiceover is speaking
    const duckFactor = this.voPlaying ? 0.28 : 1.0;
    const targetWater = this.muted ? 0 : Math.max(0, Math.min(1, this.lastWaterLevel)) * 0.04 * duckFactor;
    const targetHum = this.muted ? 0 : Math.max(0, Math.min(1, this.lastHumLevel)) * 0.022 * duckFactor;
    this.waterGain.gain.setTargetAtTime(targetWater, now, 0.12);
    this.humGain.gain.setTargetAtTime(targetHum, now, 0.12);
    this.humOsc.frequency.setTargetAtTime(this.lastHumFreq, now, 0.15);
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
