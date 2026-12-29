import { AudioMotionPrefs, DEFAULT_AUDIO_PREFS } from './storage';

/**
 * Scene BGM playback with mute and first-gesture unlock.
 * Short-loop tracks live under public/assets/audio/.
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

const BGM_DIR = `${import.meta.env.BASE_URL}assets/audio/`;
const SFX_DIR = `${BGM_DIR}sfx/`;

export type SfxKind =
  | 'paper'
  | 'inspect'
  | 'collect'
  | 'scan'
  | 'contradiction'
  | 'stamp';

const SFX_URLS: Record<SfxKind, string> = {
  paper: `${SFX_DIR}01-paper-turn.wav`,
  inspect: `${SFX_DIR}03-close-inspect.wav`,
  collect: `${SFX_DIR}04-collect-evidence.wav`,
  scan: `${SFX_DIR}05-lab-scan.wav`,
  contradiction: `${SFX_DIR}06-contradiction-success.wav`,
  stamp: `${SFX_DIR}07-verdict-stamp.mp3`,
};

const PHONE_RING_URL = `${SFX_DIR}02-mobile-phone-ring.mp3`;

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
  private prefs: AudioMotionPrefs = { ...DEFAULT_AUDIO_PREFS };
  private unlocked = false;
  private unlockListenersBound = false;
  private visibilityBound = false;
  private isHidden = false;
  private desiredScene: AudioScene = 'none';
  private activeBgm: BgmSlot | null = null;
  private fadingBgm: Set<BgmSlot> = new Set();
  private bgmUrls: Partial<Record<AudioScene, string>> = { ...BGM_TRACK_URLS };
  private unlockListeners = new Set<(unlocked: boolean) => void>();
  private activeSfx: Set<HTMLAudioElement> = new Set();
  private phoneRingWanted = false;
  private phoneRingTimer: number | null = null;
  private phoneRingEl: HTMLAudioElement | null = null;

  public configure(prefs: AudioMotionPrefs): void {
    this.prefs = { ...prefs };
    this.applyGainTargets();
    if (this.prefs.muted) {
      this.stopPhoneRing(false);
      this.stopActiveSfx();
    } else if (this.phoneRingWanted && this.unlocked && !this.isHidden) {
      this.startPhoneRingLoop();
    }
    if (
      !this.prefs.muted &&
      this.unlocked &&
      !this.isHidden &&
      this.desiredScene !== 'none' &&
      !this.activeBgm
    ) {
      this.switchBgm(this.desiredScene);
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
      // Keep singleton alive across React strict-mode re-mounts.
    };
  }

  /**
   * Call from the first user gesture or whenever clicking controls.
   * Safe to call repeatedly; never throws or blocks UI.
   */
  public unlock(): void {
    try {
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

  public stopAllTransient(): void {
    try {
      this.stopPhoneRing(false);
      this.stopActiveSfx();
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
    if (this.phoneRingEl) {
      try {
        this.phoneRingEl.pause();
        this.phoneRingEl.currentTime = 0;
      } catch {
        // ignore
      }
      this.phoneRingEl = null;
    }
  }

  public playSfx(kind: SfxKind): void {
    try {
      if (!this.unlocked || this.prefs.muted || this.prefs.sfxVolume <= 0.001 || this.isHidden) {
        return;
      }
      this.playFile(SFX_URLS[kind], this.prefs.sfxVolume);
    } catch {
      // silent fail-safe
    }
  }

  private applyGainTargets(): void {
    try {
      const muted = this.prefs.muted || this.isHidden;
      const bgmTarget = muted ? 0 : this.prefs.bgmVolume;
      const sfxTarget = muted ? 0 : this.prefs.sfxVolume;

      if (this.activeBgm) {
        this.activeBgm.el.volume = Math.max(0, Math.min(1, bgmTarget));
      }
      for (const fading of this.fadingBgm) {
        if (muted) {
          fading.el.volume = 0;
        }
      }
      for (const el of this.activeSfx) {
        el.volume = Math.max(0, Math.min(1, sfxTarget));
      }
      if (this.phoneRingEl) {
        this.phoneRingEl.volume = Math.max(0, Math.min(1, sfxTarget));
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
        this.applyGainTargets();
        this.activeBgm?.el.pause();
        this.stopPhoneRing(false);
        this.stopActiveSfx();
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

  private playFile(url: string, volume: number): HTMLAudioElement | null {
    try {
      const el = new Audio(url);
      el.preload = 'auto';
      el.volume = Math.max(0, Math.min(1, volume));
      this.activeSfx.add(el);
      const cleanup = () => {
        this.activeSfx.delete(el);
      };
      el.addEventListener('ended', cleanup, { once: true });
      el.addEventListener('error', cleanup, { once: true });
      void el.play().catch(() => {
        cleanup();
      });
      return el;
    } catch {
      return null;
    }
  }

  private stopActiveSfx(): void {
    for (const el of this.activeSfx) {
      try {
        el.pause();
      } catch {
        // ignore
      }
    }
    this.activeSfx.clear();
  }

  private startPhoneRingLoop(): void {
    if (this.phoneRingTimer !== null) return;
    const playOnce = () => {
      if (!this.phoneRingWanted || !this.unlocked || this.prefs.muted || this.isHidden) {
        return;
      }
      try {
        if (this.phoneRingEl) {
          this.phoneRingEl.pause();
        }
        const el = new Audio(PHONE_RING_URL);
        el.preload = 'auto';
        el.volume = Math.max(0, Math.min(1, this.prefs.sfxVolume));
        this.phoneRingEl = el;
        void el.play().catch(() => {});
      } catch {
        // ignore
      }
      this.phoneRingTimer = window.setTimeout(() => {
        this.phoneRingTimer = null;
        playOnce();
      }, 3200);
    };
    playOnce();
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
}

export const soundManager = new SoundManager();
