import type { Season } from '../core/time';

export type Weather = 'clear' | 'overcast' | 'rain' | 'snow';

/**
 * Visual-only weather, a pure function of the seed and the day so a reloaded game shows the same
 * sky. The economy never reads it (seasons already drive crops and consumption).
 */
export function weatherFor(seed: number, day: number, season: Season): Weather {
  let h = Math.imul((seed ^ 0x27d4eb2d) + day * 0x165667b1, 0x85ebca6b);
  h ^= h >>> 13;
  const r = ((h >>> 0) % 1000) / 1000;
  if (season === 'winter') return r < 0.38 ? 'snow' : r < 0.6 ? 'overcast' : 'clear';
  if (season === 'autumn') return r < 0.3 ? 'rain' : r < 0.55 ? 'overcast' : 'clear';
  if (season === 'spring') return r < 0.22 ? 'rain' : r < 0.4 ? 'overcast' : 'clear';
  return r < 0.1 ? 'rain' : r < 0.2 ? 'overcast' : 'clear';
}

/** 0 = daylight, 1 = darkness. Always uses the SAME hour as the HUD. */
export function nightFactor(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  // Sunrise starts at 05:00, daylight is established by 06:00.
  if (h >= 5 && h < 6) return 0.65 * (6 - h);
  if (h >= 6 && h < 19) return 0;
  // Sunset starts exactly at 19:00, true night by 20:00.
  if (h >= 19 && h < 20) return 0.32 + 0.68 * (h - 19);
  return 1;
}

export interface Atmosphere {
  /** 0..1 warm dawn/sunset tint strength. */
  warmth: number;
  /** Target RGB tint colour for dawn (rose-gold) vs dusk (amber-coral). */
  warmColor: number;
  /** 0..1 visibility of night stars in the sky backdrop. */
  starAlpha: number;
  /** 0..1 cloud-shadow visibility across the valley. */
  cloudAlpha: number;
}

/** Smooth bell curve peaking at 1 when x == center and falling to 0 at ±radius. */
function bell(x: number, center: number, radius: number): number {
  const d = Math.abs(x - center) / radius;
  if (d >= 1) return 0;
  const t = 1 - d;
  return t * t * (3 - 2 * t);
}

/**
 * Continuous atmospheric parameters derived purely from the clock hour, weather and smoothed
 * night factor. Avoids harsh tint snaps at 05:00/06:00/18:00/19:00 boundaries.
 */
export function atmosphereFor(hour: number, weather: Weather, night: number): Atmosphere {
  const h = ((hour % 24) + 24) % 24;
  const dawn = bell(h, 6.1, 1.8);
  const dusk = bell(h, 18.6, 1.9);
  const wet = weather === 'rain' || weather === 'snow';
  const overcast = weather === 'overcast';
  const warmth = wet ? 0 : (overcast ? 0.45 : 1) * Math.max(dawn * 0.24, dusk * 0.3);
  const warmColor = dawn >= dusk ? 0xffd5b0 : 0xffbe86;
  const starAlpha = weather === 'clear' ? Math.max(0, Math.min(1, (night - 0.45) / 0.5)) : 0;
  const daylight = Math.max(0, 1 - night * 1.35);
  const cloudAlpha =
    wet ? 0 : daylight * (overcast ? 0.1 : weather === 'clear' ? 0.055 : 0);
  return { warmth, warmColor, starAlpha, cloudAlpha };
}

export interface WindSample {
  /** Horizontal wind force (-1..1, negative blows SW-left, positive blows SE-right). */
  x: number;
  /** Isometric vertical shear component for ground-hugging drifts. */
  y: number;
  /** 0..1 rolling gust strength. */
  gust: number;
}

/** Smooth, organic valley breeze & gust model driven purely by elapsed visual time. */
export function weatherWind(timeMs: number, weather: Weather, season: Season): WindSample {
  const s = timeMs / 1000;
  const slowWave = Math.sin(s * 0.24) * 0.55 + Math.sin(s * 0.61 + 1.4) * 0.3 + Math.cos(s * 0.11 - 0.7) * 0.15;
  const gustWave = Math.pow(Math.max(0, (Math.sin(s * 0.37 + 0.8) + Math.sin(s * 0.89) * 0.55 + 1.1) / 2.65), 2);
  const baseStrength =
    weather === 'snow' ? 0.85
    : weather === 'rain' ? 0.62
    : season === 'winter' ? 0.52
    : season === 'autumn' ? 0.58
    : 0.32;
  const gust = Math.max(0, Math.min(1, gustWave * baseStrength));
  const dir = season === 'winter' ? -1 : 1;
  const x = dir * (0.28 + baseStrength * 0.45 + slowWave * 0.22 + gust * 0.35);
  const y = Math.abs(x) * 0.48; // 2:1 isometric ground-drift alignment
  return { x, y, gust };
}

export interface WeatherProfile {
  /** Gentle rain shower streak intensity (0..1). */
  rain: number;
  /** Isometric ground & water raindrop impact ripples (0..1). */
  rainSplashes: number;
  /** Falling snowflake intensity (0..1). */
  snow: number;
  /** Ground-skimming winter snow drifts across the isometric valley (0..1). */
  snowDrifts: number;
  /** Tumbling autumn falling leaves drifting across the valley (0..1). */
  autumnLeaves: number;
  /** Subtle spring blossom petals drifting on clear/overcast spring breezes (0..1). */
  springPetals: number;
}

/**
 * Target intensity (0..1) of every dynamic canvas weather layer for the active season and sky.
 * Pure visual helper — keeps simulation and economy untouched.
 */
export function weatherProfileFor(season: Season, weather: Weather, enabled = true): WeatherProfile {
  if (!enabled) {
    return { rain: 0, rainSplashes: 0, snow: 0, snowDrifts: 0, autumnLeaves: 0, springPetals: 0 };
  }
  const rain = weather === 'rain' ? (season === 'autumn' ? 0.92 : season === 'spring' ? 0.78 : 0.72) : 0;
  const rainSplashes = rain > 0 ? Math.min(1, rain * 1.05) : 0;
  const snow = weather === 'snow' ? 1 : 0;
  const snowDrifts =
    season === 'winter'
      ? weather === 'snow'
        ? 1
        : weather === 'overcast'
          ? 0.52
          : 0.28
      : 0;
  const autumnLeaves =
    season === 'autumn'
      ? weather === 'overcast'
        ? 0.95
        : weather === 'rain'
          ? 0.65
          : 0.82
      : 0;
  const springPetals =
    season === 'spring' && weather !== 'rain' && weather !== 'snow'
      ? weather === 'clear'
        ? 0.55
        : 0.32
      : 0;
  return { rain, rainSplashes, snow, snowDrifts, autumnLeaves, springPetals };
}
