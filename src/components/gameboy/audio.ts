import type { SoundCue } from './types.ts';

interface ToneStep {
  freq: number;
  endFreq?: number;
  duration: number;
  delay?: number;
  gain?: number;
  wave?: OscillatorType;
}

const CUES: Record<SoundCue, ToneStep[]> = {
  boot: [
    { freq: 1046.5, duration: 0.09, gain: 0.08, wave: 'square' },
    {
      freq: 2093,
      duration: 0.24,
      delay: 0.085,
      gain: 0.08,
      wave: 'square',
    },
  ],
  blip: [{ freq: 880, duration: 0.045, gain: 0.05, wave: 'square' }],
  move: [{ freq: 440, duration: 0.025, gain: 0.025, wave: 'triangle' }],
  eat: [
    { freq: 587.3, duration: 0.055, gain: 0.06, wave: 'square' },
    {
      freq: 880,
      duration: 0.09,
      delay: 0.05,
      gain: 0.06,
      wave: 'square',
    },
  ],
  shoot: [
    {
      freq: 920,
      endFreq: 240,
      duration: 0.08,
      gain: 0.045,
      wave: 'square',
    },
  ],
  hit: [
    {
      freq: 210,
      endFreq: 75,
      duration: 0.14,
      gain: 0.07,
      wave: 'sawtooth',
    },
  ],
  clear: [
    { freq: 523.25, duration: 0.06, gain: 0.06, wave: 'square' },
    { freq: 659.25, duration: 0.06, delay: 0.06, gain: 0.06, wave: 'square' },
    { freq: 1046.5, duration: 0.14, delay: 0.12, gain: 0.065, wave: 'square' },
  ],
  gameover: [
    { freq: 392, duration: 0.12, gain: 0.06, wave: 'square' },
    { freq: 329.63, duration: 0.12, delay: 0.12, gain: 0.06, wave: 'square' },
    { freq: 261.63, duration: 0.26, delay: 0.24, gain: 0.065, wave: 'square' },
  ],
};

/** 8-bit 掌机方波/三角波音效合成器,纯 Web Audio 无需外链音频 */
export class RetroSynth {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  play(cue: SoundCue) {
    if (this.muted || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.ctx) this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      const now = this.ctx.currentTime;
      for (const step of CUES[cue]) {
        const start = now + (step.delay ?? 0);
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = step.wave ?? 'square';
        osc.frequency.setValueAtTime(step.freq, start);
        if (step.endFreq) {
          osc.frequency.exponentialRampToValueAtTime(
            Math.max(40, step.endFreq),
            start + step.duration,
          );
        }
        const peak = step.gain ?? 0.05;
        gain.gain.setValueAtTime(peak, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + step.duration);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(start);
        osc.stop(start + step.duration + 0.01);
      }
    } catch {
      // 浏览器策略或无声卡环境下静默跳过
    }
  }

  dispose() {
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {});
    }
    this.ctx = null;
  }
}
