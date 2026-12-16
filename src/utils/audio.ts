// Procedural Retro Audio Engine (Web Audio API — zero external assets, zero low-freq drone)

const MUSIC_BOX_NOTES = [
  523.25, // C5
  659.25, // E5
  783.99, // G5
  987.77, // B5
  659.25, // E5
  783.99, // G5
  587.33, // D5
  659.25, // E5
  440.0, // A4
  523.25, // C5
  659.25, // E5
  880.0, // A5
  587.33, // D5
  698.46, // F5
  783.99, // G5
  659.25, // E5
];

class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private unlocked = false;
  private loopTimer: number | null = null;
  private noteIndex = 0;
  private visibilityBound = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopMusicLoop();
    } else if (this.unlocked && typeof document !== 'undefined' && !document.hidden) {
      this.startMusicLoop();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlockAndStart(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.unlocked = true;
    this.bindVisibilityHandler();

    if (!this.muted) {
      this.startMusicLoop();
    }
  }

  private bindVisibilityHandler(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) {
        this.stopMusicLoop();
        if (this.ctx.state === 'running') {
          void this.ctx.suspend();
        }
      } else if (this.unlocked) {
        if (this.ctx.state === 'suspended') {
          void this.ctx.resume();
        }
        if (!this.muted) {
          this.startMusicLoop();
        }
      }
    });
  }

  private startMusicLoop(): void {
    if (this.loopTimer !== null || this.muted || !this.ctx) return;
    this.loopTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || document.hidden) return;
      const freq = MUSIC_BOX_NOTES[this.noteIndex % MUSIC_BOX_NOTES.length];
      this.noteIndex++;
      this.pluckMusicBoxNote(freq);
    }, 360);
  }

  private stopMusicLoop(): void {
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  private pluckMusicBoxNote(freq: number): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    // Soft plucked music-box envelope — short decay, zero continuous buzz
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.026, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    peakGain: number,
    delaySec = 0,
  ): void {
    if (!this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    const start = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), start + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peakGain, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.015);
  }

  public playTap(): void {
    this.playTone(760, 520, 0.032, 'square', 0.045);
  }

  public playSelect(): void {
    this.playTone(620, 860, 0.045, 'triangle', 0.06);
  }

  public playLock(): void {
    this.playTone(230, 145, 0.065, 'triangle', 0.09);
    this.playTone(680, 680, 0.03, 'square', 0.04, 0.015);
  }

  public playTick(): void {
    this.playTone(1180, 960, 0.022, 'square', 0.035);
  }

  public playSniperReady(): void {
    this.playTone(784, 784, 0.075, 'triangle', 0.075, 0);
    this.playTone(1174.66, 1174.66, 0.13, 'triangle', 0.085, 0.065);
  }

  public playGood(): void {
    this.playTone(523.25, 523.25, 0.07, 'triangle', 0.07, 0);
    this.playTone(659.25, 659.25, 0.11, 'triangle', 0.075, 0.06);
  }

  public playCopySuccess(): void {
    this.playTone(659.25, 659.25, 0.065, 'triangle', 0.08, 0);
    this.playTone(987.77, 987.77, 0.12, 'triangle', 0.085, 0.065);
  }

  public playWin(): void {
    this.playTone(523.25, 523.25, 0.07, 'triangle', 0.08, 0);
    this.playTone(659.25, 659.25, 0.07, 'triangle', 0.08, 0.065);
    this.playTone(783.99, 783.99, 0.16, 'triangle', 0.09, 0.13);
  }

  public playBullseye(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n, idx === 3 ? 0.22 : 0.07, 'triangle', 0.095, idx * 0.065);
    });
  }

  public playMiss(): void {
    this.playTone(310, 245, 0.085, 'sawtooth', 0.055, 0);
    this.playTone(230, 165, 0.14, 'triangle', 0.07, 0.08);
  }
}

export const retroAudio = new RetroAudioEngine();
