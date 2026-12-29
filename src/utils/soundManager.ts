import { AudioMotionPrefs, DEFAULT_AUDIO_PREFS } from './storage';

/**
 * Audio scenes mapped to the game's screens.
 * - Web Audio handles ambient textures (rain, room tone, subtle lab hum, clock tick)
 *   and crisp mid-band SFX.
 * - Short-loop real-instrument BGM tracks (piano / upright bass .ogg/.mp3) can be
 *   plugged into BGM_TRACK_URLS or via registerBgmTrack() without touching callers.
 */
export type AudioScene =
  | 'none'
  | 'title'
  | 'office'
  | 'scene'
  | 'lab'
  | 'police'
  | 'verdict_solved'
  | 'verdict_failed';

export type SfxKind =
  | 'click'
  | 'paper'
  | 'shutter'
  | 'bag'
  | 'scan'
  | 'stamp'
  | 'match_chime'
  | 'neutral_retry'
  | 'penalty_thud'
  | 'phone_pickup';

const BGM_DIR = `${import.meta.env.BASE_URL}assets/audio/`;

/**
 * Scene BGM map. Office, scene, and lab share the same investigation loop.
 * Paths stay under Vite's public folder so GitHub Pages can serve them.
 */
export const BGM_TRACK_URLS: Partial<Record<AudioScene, string>> = {
  title: `${BGM_DIR}rain-over-lantern-glass.mp3`,
  office: `${BGM_DIR}quiet-case-notes.mp3`,
  scene: `${BGM_DIR}quiet-case-notes.mp3`,
  lab: `${BGM_DIR}quiet-case-notes.mp3`,
  police: `${BGM_DIR}under-the-lamp.mp3`,
  verdict_solved: `${BGM_DIR}case-closed-quietly.mp3`,
  verdict_failed: `${BGM_DIR}unresolved-aftermath.mp3`,
};

type BgmSlot = {
  scene: AudioScene;
  el: HTMLAudioElement;
  fadeTimer: number | null;
};

class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private prefs: AudioMotionPrefs = { ...DEFAULT_AUDIO_PREFS };
  private unlocked = false;
  private unlockListenersBound = false;
  private visibilityBound = false;
  private isHidden = false;
  private desiredScene: AudioScene = 'none';
  private ambientNoiseBuffer: AudioBuffer | null = null;
  private activeBgm: BgmSlot | null = null;
  private fadingBgm: Set<BgmSlot> = new Set();
  private bgmUrls: Partial<Record<AudioScene, string>> = { ...BGM_TRACK_URLS };
  private activeTransientStops: Set<() => void> = new Set();
  private phoneRingTimer: number | null = null;
  private phoneRingWanted = false;
  private unlockListeners = new Set<(unlocked: boolean) => void>();

  public configure(prefs: AudioMotionPrefs): void {
    this.prefs = { ...prefs };
    this.applyGainTargets();
    if (this.prefs.muted) {
      this.stopPhoneRing(false);
    } else if (this.phoneRingWanted && this.unlocked && !this.isHidden) {
      this.startPhoneRingLoop();
    }
  }

  public registerBgmTrack(scene: AudioScene, url: string): void {
    this.bgmUrls[scene] = url;
    if (this.desiredScene === scene && this.unlocked && !this.isHidden) {
      this.switchBgm(scene);
    }
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public onUnlockChange(listener: (unlocked: boolean) => void): () => void {
    this.unlockListeners.add(listener);
    return () => {
      this.unlockListeners.delete(listener);
    };
  }

  public initLifecycle(): () => void {
    this.bindUnlockListeners();
    this.bindVisibilityListener();
    return () => {
      // Keep singleton alive across React strict-mode re-mounts; clean transient audio only.
      this.stopAllTransient();
    };
  }

  /**
   * Call from the first user gesture or whenever clicking controls.
   * Safe to call repeatedly; never throws or blocks UI.
   */
  public unlock(): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {
          // silently ignore autoplay blocks
        });
      }

      if (!this.unlocked) {
        this.unlocked = true;
        this.notifyUnlock();
        this.applyGainTargets();
        if (!this.isHidden && this.desiredScene !== 'none') {
          this.switchBgm(this.desiredScene);
        }
        if (this.phoneRingWanted && !this.prefs.muted && !this.isHidden) {
          this.startPhoneRingLoop();
        }
      }
    } catch {
      // silent fail-safe
    }
  }

  public setScene(scene: AudioScene): void {
    try {
      const changed = scene !== this.desiredScene;
      this.desiredScene = scene;
      if (changed) {
        this.stopAllTransient();
      }
      if (!this.unlocked || this.isHidden) {
        if (scene === 'none') {
          this.stopBgm();
        }
        return;
      }
      if (changed) {
        this.switchBgm(scene);
      }
    } catch {
      // silent fail-safe
    }
  }

  /**
   * Immediately halts short-lived SFX (e.g., scan sweeps) and phone ring loops.
   * Call on route/location changes, modal teardown, case reset, or going back to title.
   */
  public stopAllTransient(): void {
    try {
      this.stopPhoneRing(false);
      const stops = Array.from(this.activeTransientStops);
      this.activeTransientStops.clear();
      for (const stop of stops) {
        try {
          stop();
        } catch {
          // ignore
        }
      }
    } catch {
      // silent fail-safe
    }
  }

  public stopAll(): void {
    try {
      this.stopAllTransient();
      this.phoneRingWanted = false;
      this.stopBgm();
    } catch {
      // silent fail-safe
    }
  }

  public startPhoneRing(): void {
    this.phoneRingWanted = true;
    if (!this.unlocked || this.prefs.muted || this.isHidden) return;
    this.startPhoneRingLoop();
  }

  public stopPhoneRing(clearWanted = true): void {
    if (clearWanted) {
      this.phoneRingWanted = false;
    }
    if (this.phoneRingTimer !== null) {
      window.clearTimeout(this.phoneRingTimer);
      this.phoneRingTimer = null;
    }
  }

  public playSfx(kind: SfxKind): void {
    try {
      if (this.prefs.muted || this.prefs.sfxVolume <= 0.001 || this.isHidden) return;
      this.unlock();
      const ctx = this.ensureContext();
      if (!ctx || !this.sfxBus) return;
      if (ctx.state !== 'running') {
        void ctx.resume().catch(() => {});
      }

      switch (kind) {
        case 'click':
          this.playTone(ctx, 780, 560, 0.045, 'triangle', 0.12);
          break;
        case 'paper':
          this.playFilteredNoise(ctx, 0.11, 1400, 1.2, 0.16);
          break;
        case 'shutter':
          this.playFilteredNoise(ctx, 0.045, 2200, 1.8, 0.22);
          this.playTone(ctx, 920, 420, 0.05, 'square', 0.05, 0.03);
          break;
        case 'bag':
          this.playFilteredNoise(ctx, 0.16, 950, 0.9, 0.16);
          this.playTone(ctx, 480, 620, 0.07, 'sine', 0.08, 0.07);
          break;
        case 'scan':
          this.playTone(ctx, 460, 980, 0.42, 'sine', 0.12);
          this.playTone(ctx, 690, 1180, 0.28, 'triangle', 0.05, 0.12);
          break;
        case 'stamp':
          // Phone-speaker-friendly punch in the mid-low range (130-260Hz) + paper slap
          this.playTone(ctx, 210, 118, 0.14, 'triangle', 0.28);
          this.playFilteredNoise(ctx, 0.09, 1150, 1.0, 0.24);
          break;
        case 'match_chime':
          this.playTone(ctx, 523.25, 523.25, 0.18, 'sine', 0.12);
          this.playTone(ctx, 659.25, 659.25, 0.26, 'sine', 0.11, 0.09);
          break;
        case 'neutral_retry':
          // Soft, non-punitive wooden tap for zero-AP combine retries
          this.playTone(ctx, 420, 340, 0.08, 'triangle', 0.12);
          break;
        case 'penalty_thud':
          // Reserved strictly for AP-penalty rejections (irrelevant evidence / failed accusation)
          this.playTone(ctx, 185, 112, 0.22, 'sawtooth', 0.14);
          this.playTone(ctx, 145, 96, 0.24, 'triangle', 0.22);
          this.playFilteredNoise(ctx, 0.12, 420, 1.1, 0.15);
          break;
        case 'phone_pickup':
          this.playTone(ctx, 620, 440, 0.06, 'triangle', 0.14);
          this.playFilteredNoise(ctx, 0.05, 1500, 1.6, 0.12, 0.03);
          break;
      }
    } catch {
      // silent fail-safe
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const master = ctx.createGain();
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      // Gently roll off sub-bass (<105Hz) so audio translates cleanly on small phone speakers
      highpass.frequency.value = 105;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -20;
      compressor.knee.value = 16;
      compressor.ratio.value = 3;
      compressor.attack.value = 0.01;
      compressor.release.value = 0.18;

      const bgmBus = ctx.createGain();
      const sfxBus = ctx.createGain();

      bgmBus.connect(highpass);
      sfxBus.connect(highpass);
      highpass.connect(compressor);
      compressor.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.bgmBus = bgmBus;
      this.sfxBus = sfxBus;
      this.applyGainTargets();
      return ctx;
    } catch {
      return null;
    }
  }

  private applyGainTargets(): void {
    try {
      const now = this.ctx?.currentTime ?? 0;
      const muted = this.prefs.muted || this.isHidden;
      const bgmTarget = muted ? 0 : this.prefs.bgmVolume;
      const sfxTarget = muted ? 0 : this.prefs.sfxVolume;

      if (this.ctx && this.bgmBus && this.sfxBus && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, now, 0.04);
        this.bgmBus.gain.setTargetAtTime(bgmTarget, now, 0.08);
        this.sfxBus.gain.setTargetAtTime(sfxTarget, now, 0.03);
      }

      if (this.activeBgm) {
        this.activeBgm.el.volume = Math.max(0, Math.min(1, bgmTarget));
      }
      for (const fading of this.fadingBgm) {
        if (muted) {
          fading.el.volume = 0;
        }
      }
    } catch {
      // silent fail-safe
    }
  }

  private bindUnlockListeners(): void {
    if (this.unlockListenersBound || typeof window === 'undefined') return;
    this.unlockListenersBound = true;
    const handleFirstGesture = () => {
      this.unlock();
      if (this.unlocked) {
        window.removeEventListener('pointerdown', handleFirstGesture);
        window.removeEventListener('touchstart', handleFirstGesture);
        window.removeEventListener('keydown', handleFirstGesture);
      }
    };
    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('touchstart', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });
  }

  private bindVisibilityListener(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      this.isHidden = document.hidden;
      if (this.isHidden) {
        this.stopAllTransient();
        this.applyGainTargets();
        this.activeBgm?.el.pause();
      } else {
        this.applyGainTargets();
        if (this.unlocked && !this.prefs.muted) {
          if (this.desiredScene !== 'none') {
            if (this.activeBgm && this.activeBgm.scene === this.desiredScene) {
              void this.activeBgm.el.play().catch(() => {});
            } else {
              this.switchBgm(this.desiredScene);
            }
          }
          if (this.phoneRingWanted) {
            this.startPhoneRingLoop();
          }
        }
      }
    });
  }

  private notifyUnlock(): void {
    for (const listener of this.unlockListeners) {
      try {
        listener(this.unlocked);
      } catch {
        // ignore
      }
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.ambientNoiseBuffer && this.ambientNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.ambientNoiseBuffer;
    }
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Soft pink-ish noise so rain/paper feel warm rather than harsh hiss
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.18) * 0.5;
    }
    this.ambientNoiseBuffer = buf;
    return buf;
  }

  private switchBgm(scene: AudioScene): void {
    const url = this.bgmUrls[scene];
    if (this.activeBgm?.scene === scene) return;
    if (url && this.activeBgm && this.bgmUrls[this.activeBgm.scene] === url) {
      this.activeBgm.scene = scene;
      return;
    }

    this.fadeOutActiveBgm();
    if (!url || this.prefs.muted || this.isHidden) return;

    try {
      const el = new Audio(url);
      el.loop = scene !== 'verdict_solved' && scene !== 'verdict_failed';
      el.preload = 'auto';
      el.volume = 0;

      const slot: BgmSlot = { scene, el, fadeTimer: null };
      this.activeBgm = slot;

      const onError = () => {
        if (this.activeBgm === slot) {
          this.activeBgm = null;
        }
        el.pause();
      };
      el.addEventListener('error', onError, { once: true });

      void el
        .play()
        .then(() => {
          if (this.activeBgm !== slot) {
            el.pause();
            return;
          }
          this.fadeElementVolume(slot, this.prefs.muted || this.isHidden ? 0 : this.prefs.bgmVolume, 550);
        })
        .catch(() => {
          if (this.activeBgm === slot) {
            this.activeBgm = null;
          }
        });
    } catch {
      // silent fail-safe
    }
  }

  private fadeOutActiveBgm(): void {
    const prev = this.activeBgm;
    this.activeBgm = null;
    if (!prev) return;
    this.fadingBgm.add(prev);
    this.fadeElementVolume(prev, 0, 420, () => {
      this.fadingBgm.delete(prev);
      try {
        prev.el.pause();
        prev.el.currentTime = 0;
      } catch {
        // ignore
      }
    });
  }

  private stopBgm(): void {
    this.fadeOutActiveBgm();
    for (const slot of this.fadingBgm) {
      if (slot.fadeTimer !== null) {
        window.clearInterval(slot.fadeTimer);
        slot.fadeTimer = null;
      }
      try {
        slot.el.pause();
      } catch {
        // ignore
      }
    }
    this.fadingBgm.clear();
  }

  private fadeElementVolume(
    slot: BgmSlot,
    target: number,
    durationMs: number,
    onDone?: () => void
  ): void {
    if (slot.fadeTimer !== null) {
      window.clearInterval(slot.fadeTimer);
      slot.fadeTimer = null;
    }
    const steps = 12;
    const stepMs = Math.max(20, Math.round(durationMs / steps));
    const startVol = slot.el.volume;
    let idx = 0;
    slot.fadeTimer = window.setInterval(() => {
      idx += 1;
      const ratio = Math.min(1, idx / steps);
      try {
        slot.el.volume = Math.max(0, Math.min(1, startVol + (target - startVol) * ratio));
      } catch {
        // ignore
      }
      if (ratio >= 1) {
        if (slot.fadeTimer !== null) {
          window.clearInterval(slot.fadeTimer);
          slot.fadeTimer = null;
        }
        onDone?.();
      }
    }, stepMs);
  }

  private startPhoneRingLoop(): void {
    this.stopPhoneRing(false);
    const playDoubleRing = () => {
      if (!this.phoneRingWanted || this.prefs.muted || this.isHidden) return;
      try {
        const ctx = this.ensureContext();
        if (!ctx || !this.sfxBus) return;
        // Soft vintage desk-phone cadence in mid-band (620/760Hz)
        this.playRingBurst(ctx, 0);
        this.playRingBurst(ctx, 0.36);
      } catch {
        // ignore
      }
      this.phoneRingTimer = window.setTimeout(playDoubleRing, 3200);
    };
    this.phoneRingTimer = window.setTimeout(playDoubleRing, 350);
  }

  private playRingBurst(ctx: AudioContext, delaySec: number): void {
    const start = ctx.currentTime + delaySec;
    const dur = 0.24;
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const g = ctx.createGain();
    oscA.type = 'sine';
    oscB.type = 'sine';
    oscA.frequency.setValueAtTime(620, start);
    oscB.frequency.setValueAtTime(760, start);

    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(0.09, start + 0.02);
    g.gain.setValueAtTime(0.09, start + dur - 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    oscA.connect(g);
    oscB.connect(g);
    g.connect(this.sfxBus!);

    const stopFn = () => {
      try {
        oscA.stop();
        oscB.stop();
        oscA.disconnect();
        oscB.disconnect();
        g.disconnect();
      } catch {
        // ignore
      }
    };
    this.activeTransientStops.add(stopFn);
    oscA.onended = () => {
      this.activeTransientStops.delete(stopFn);
    };

    oscA.start(start);
    oscB.start(start);
    oscA.stop(start + dur + 0.02);
    oscB.stop(start + dur + 0.02);
  }

  private playTone(
    ctx: AudioContext,
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    peakGain: number,
    delaySec = 0
  ): void {
    if (!this.sfxBus) return;
    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), start + durationSec);
    }

    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain), start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(g);
    g.connect(this.sfxBus);

    const stopFn = () => {
      try {
        osc.stop();
        osc.disconnect();
        g.disconnect();
      } catch {
        // ignore
      }
    };
    this.activeTransientStops.add(stopFn);
    osc.onended = () => {
      this.activeTransientStops.delete(stopFn);
    };

    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  }

  private playFilteredNoise(
    ctx: AudioContext,
    durationSec: number,
    centerFreq: number,
    q: number,
    peakGain: number,
    delaySec = 0
  ): void {
    if (!this.sfxBus) return;
    const start = ctx.currentTime + delaySec;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(centerFreq, start);
    bp.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain), start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);

    const stopFn = () => {
      try {
        src.stop();
        src.disconnect();
        bp.disconnect();
        g.disconnect();
      } catch {
        // ignore
      }
    };
    this.activeTransientStops.add(stopFn);
    src.onended = () => {
      this.activeTransientStops.delete(stopFn);
    };

    src.start(start);
    src.stop(start + durationSec + 0.02);
  }
}

export const soundManager = new SoundManager();
