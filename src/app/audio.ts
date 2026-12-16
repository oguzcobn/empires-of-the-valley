/**
 * Layered procedural Web Audio sound effects (no external audio files; fully silent when muted).
 * Combines pitched acoustic voices, filtered noise bursts, and subtle pitch jitter for organic AAA feel.
 */
export type Sfx = 'click' | 'place' | 'road' | 'upgrade' | 'demolish' | 'error' | 'complete' | 'quest' | 'photo';

let ctx: AudioContext | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = false;
const VOLUME_KEY = 'eov-sfx-volume-v1';
let volume = 60;

/** Sound-effect volume is independent of mute and of the gameplay save format. */
export function getSfxVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) volume = Math.max(0, Math.min(100, Math.round(parsed)));
    }
  } catch {
    /* blocked storage is harmless */
  }
  return volume;
}

export function setSfxVolume(next: number): void {
  if (!Number.isFinite(next)) return;
  volume = Math.max(0, Math.min(100, Math.round(next)));
  try {
    localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    /* blocked storage is harmless */
  }
}

export const setMuted = (value: boolean): void => {
  muted = value;
};

export function getSharedAudioContext(): AudioContext {
  ctx ??= new AudioContext();
  return ctx;
}

function getNoiseBuffer(ac: AudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === ac.sampleRate) return noiseBuf;
  const len = Math.max(1, Math.floor(ac.sampleRate * 0.45));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  noiseBuf = buf;
  return buf;
}

function playTone(
  ac: AudioContext,
  startTime: number,
  freqStart: number,
  freqEnd: number,
  dur: number,
  type: OscillatorType,
  peakGain: number,
  filterHz = 3600,
): void {
  const osc = ac.createOscillator();
  const filter = ac.createBiquadFilter();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(30, freqStart), startTime);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), startTime + dur);
  }
  filter.type = 'lowpass';
  filter.frequency.value = filterHz;
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakGain), startTime + Math.min(0.012, dur * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
  osc.connect(filter).connect(gain).connect(ac.destination);
  osc.start(startTime);
  osc.stop(startTime + dur + 0.02);
}

function playNoise(
  ac: AudioContext,
  startTime: number,
  dur: number,
  filterType: BiquadFilterType,
  freq: number,
  q: number,
  peakGain: number,
): void {
  const src = ac.createBufferSource();
  src.buffer = getNoiseBuffer(ac);
  const filter = ac.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakGain), startTime + Math.min(0.01, dur * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(startTime);
  src.stop(startTime + dur + 0.02);
}

export function playSfx(name: Sfx): void {
  if (muted || volume === 0) return;
  try {
    const ac = getSharedAudioContext();
    if (ac.state === 'suspended') void ac.resume();
    const t = ac.currentTime;
    const v = volume / 100;
    const jitter = 0.96 + Math.random() * 0.08;

    switch (name) {
      case 'click': {
        // Soft parchment-wood tactile tap
        playTone(ac, t, 640 * jitter, 510 * jitter, 0.038, 'triangle', 0.045 * v, 2400);
        playNoise(ac, t, 0.02, 'bandpass', 1800, 1.4, 0.02 * v);
        break;
      }
      case 'place': {
        // Warm low timber/stone seat + subtle dust puff + crisp confirmation chime
        playTone(ac, t, 145 * jitter, 76, 0.11, 'sine', 0.11 * v, 600);
        playNoise(ac, t, 0.075, 'bandpass', 620, 0.9, 0.055 * v);
        playTone(ac, t + 0.035, 392 * jitter, 440 * jitter, 0.095, 'triangle', 0.06 * v, 2200);
        break;
      }
      case 'road': {
        // Tactile stone/gravel tap
        playNoise(ac, t, 0.055, 'bandpass', 1150 * jitter, 1.1, 0.055 * v);
        playTone(ac, t, 230 * jitter, 155, 0.06, 'triangle', 0.05 * v, 1100);
        break;
      }
      case 'upgrade': {
        // Ascending warm architectural chord
        const chord = [440, 554.37, 659.25, 880];
        chord.forEach((f, idx) => {
          playTone(ac, t + idx * 0.055, f, f * 1.005, 0.22, 'triangle', (0.055 - idx * 0.005) * v, 3200);
        });
        break;
      }
      case 'complete': {
        // Warm acoustic completion chime (C5 -> E5 -> G5)
        playTone(ac, t, 523.25, 523.25, 0.16, 'triangle', 0.06 * v, 2800);
        playTone(ac, t + 0.07, 659.25, 659.25, 0.2, 'triangle', 0.065 * v, 3000);
        playTone(ac, t + 0.14, 783.99, 783.99, 0.28, 'sine', 0.055 * v, 3400);
        break;
      }
      case 'quest': {
        // Regal four-voice celebration fanfare
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((f, idx) => {
          const at = t + idx * 0.075;
          playTone(ac, at, f, f, idx === 3 ? 0.36 : 0.16, 'triangle', 0.062 * v, 3600);
          playTone(ac, at, f * 0.5, f * 0.5, idx === 3 ? 0.34 : 0.14, 'sine', 0.032 * v, 1400);
        });
        break;
      }
      case 'demolish': {
        // Earthy rumble + timber/stone debris crackle
        playTone(ac, t, 128 * jitter, 52, 0.19, 'sine', 0.11 * v, 420);
        playNoise(ac, t, 0.17, 'lowpass', 780, 0.7, 0.075 * v);
        playNoise(ac, t + 0.04, 0.09, 'bandpass', 1450 * jitter, 1.3, 0.04 * v);
        break;
      }
      case 'photo': {
        // Crisp mechanical shutter click
        playNoise(ac, t, 0.028, 'highpass', 2400, 0.9, 0.065 * v);
        playTone(ac, t, 1400, 720, 0.025, 'triangle', 0.04 * v, 3200);
        playNoise(ac, t + 0.048, 0.022, 'bandpass', 1900, 1.2, 0.045 * v);
        break;
      }
      case 'error': {
        // Muted wooden double-knock (clear, never harsh)
        playTone(ac, t, 196, 154, 0.085, 'triangle', 0.065 * v, 900);
        playTone(ac, t + 0.075, 162, 128, 0.11, 'triangle', 0.06 * v, 750);
        break;
      }
    }
  } catch {
    /* audio unavailable: stay silent */
  }
}
