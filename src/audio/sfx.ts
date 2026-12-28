/**
 * Procedural Web Audio synthesizer for zero-latency booth arcade SFX.
 * Requires zero external MP3 assets and gracefully no-ops when muted or unavailable.
 */
export class ArcadeAudio {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(opts: {
    type: OscillatorType;
    freqStart: number;
    freqEnd: number;
    duration: number;
    gain: number;
    delay?: number;
  }): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), now + opts.duration);

    gainNode.gain.setValueAtTime(opts.gain, now);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + opts.duration);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + opts.duration + 0.02);
  }

  playShot(overdrive: boolean): void {
    this.playTone({
      type: overdrive ? 'sawtooth' : 'triangle',
      freqStart: overdrive ? 980 : 720,
      freqEnd: overdrive ? 240 : 180,
      duration: 0.08,
      gain: 0.12,
    });
  }

  playHit(combo: number, headshot: boolean): void {
    const pitchBoost = Math.min(480, combo * 24);
    this.playTone({
      type: headshot ? 'sine' : 'triangle',
      freqStart: (headshot ? 660 : 440) + pitchBoost,
      freqEnd: (headshot ? 1180 : 620) + pitchBoost,
      duration: headshot ? 0.13 : 0.08,
      gain: headshot ? 0.18 : 0.12,
    });
    if (headshot) {
      this.playTone({
        type: 'sine',
        freqStart: 1320 + pitchBoost * 0.5,
        freqEnd: 1760 + pitchBoost * 0.5,
        duration: 0.1,
        gain: 0.12,
        delay: 0.035,
      });
    }
  }

  playShieldBlock(): void {
    this.playTone({
      type: 'square',
      freqStart: 220,
      freqEnd: 120,
      duration: 0.09,
      gain: 0.08,
    });
  }

  playAbility(kind: 'pulse' | 'aegis' | 'stratus'): void {
    if (kind === 'pulse') {
      this.playTone({ type: 'sine', freqStart: 320, freqEnd: 1440, duration: 0.25, gain: 0.16 });
    } else if (kind === 'aegis') {
      this.playTone({ type: 'triangle', freqStart: 260, freqEnd: 520, duration: 0.28, gain: 0.16 });
      this.playTone({
        type: 'sine',
        freqStart: 520,
        freqEnd: 780,
        duration: 0.22,
        gain: 0.12,
        delay: 0.07,
      });
    } else {
      this.playTone({ type: 'sawtooth', freqStart: 880, freqEnd: 95, duration: 0.36, gain: 0.2 });
    }
  }

  playBreach(): void {
    this.playTone({ type: 'sawtooth', freqStart: 180, freqEnd: 58, duration: 0.28, gain: 0.2 });
  }

  playShotcallPrompt(): void {
    this.playTone({ type: 'sine', freqStart: 523.25, freqEnd: 523.25, duration: 0.09, gain: 0.12 });
    this.playTone({
      type: 'sine',
      freqStart: 659.25,
      freqEnd: 659.25,
      duration: 0.11,
      gain: 0.12,
      delay: 0.09,
    });
  }

  playShotcallResult(correct: boolean): void {
    if (correct) {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        this.playTone({
          type: 'triangle',
          freqStart: freq,
          freqEnd: freq * 1.02,
          duration: 0.14,
          gain: 0.14,
          delay: i * 0.055,
        });
      });
    } else {
      this.playTone({ type: 'sawtooth', freqStart: 240, freqEnd: 140, duration: 0.22, gain: 0.14 });
    }
  }

  playFinish(victory: boolean): void {
    const notes = victory ? [523.25, 659.25, 783.99, 1046.5] : [349.23, 311.13, 261.63];
    notes.forEach((freq, i) => {
      this.playTone({
        type: victory ? 'triangle' : 'sawtooth',
        freqStart: freq,
        freqEnd: freq,
        duration: 0.2,
        gain: 0.15,
        delay: i * 0.09,
      });
    });
  }
}
