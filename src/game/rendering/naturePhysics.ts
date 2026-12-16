import type { Season } from '../core/time';
import type { Weather } from './weather';

export interface WindSample {
  /** Normalized horizontal wind force (-2..+2), positive blows upper-left to lower-right. */
  force: number;
  /** Traveling gust surge intensity (0..1). */
  gust: number;
  /** High-frequency leaf/water flutter (-1..+1). */
  flutter: number;
}

export interface TreeBend {
  /** Horizontal canopy shear skew (radians) for PixiJS skew.x. */
  skewX: number;
  /** Subtle trunk lean rotation (radians). */
  rotation: number;
  /** Tiny vertical compression during strong wind gusts (0.96..1.01). */
  scaleY: number;
}

export interface WaveSample {
  /** Vertical water surface elevation in pixels. */
  elevation: number;
  /** Horizontal wave crest drift in pixels. */
  driftX: number;
  /** Local surface slope (-1..+1), drives vessel pitch & sunlit facet tilt. */
  slope: number;
  /** Whitecap / breaking foam likelihood (0..1). */
  whitecap: number;
  /** Specular sun/moon glint peak (0..1). */
  glint: number;
}

export interface BoatBuoyancy {
  /** Vertical heave in pixels matching underlying water surface. */
  heaveY: number;
  /** Gentle hull pitch/roll angle in radians. */
  pitchRad: number;
}

/** Wind speed multiplier driven by active sky weather and season. */
export function weatherWindScale(weather: Weather, season: Season): number {
  const weatherBase =
    weather === 'rain' ? 1.65 : weather === 'snow' ? 1.4 : weather === 'overcast' ? 1.12 : 0.65;
  const seasonMul = season === 'autumn' ? 1.15 : season === 'winter' ? 1.1 : 1.0;
  return weatherBase * seasonMul;
}

/**
 * Coherent spatially-varying valley wind field.
 * Traveling diagonal gust fronts sweep smoothly across forests, mountain mist, and open water.
 */
export function sampleWindField(
  wx: number,
  wy: number,
  timeSec: number,
  weather: Weather,
  season: Season,
): WindSample {
  const scale = weatherWindScale(weather, season);
  // Diagonal gust wave moving across the valley from NW to SE
  const frontA = Math.sin(timeSec * 0.85 - wx * 0.0052 - wy * 0.0044);
  const frontB = Math.sin(timeSec * 1.42 - wx * 0.0095 + wy * 0.0031);
  const gust = Math.max(0, Math.min(1, 0.5 + 0.34 * frontA + 0.22 * frontB));
  const flutter = Math.sin(timeSec * 3.8 + wx * 0.041 + wy * 0.037) * 0.65 +
    Math.cos(timeSec * 5.3 - wx * 0.029 + wy * 0.051) * 0.35;
  // Prevailing positive breeze + pulsing gust front
  const force = (0.28 + gust * 0.82 + flutter * 0.14) * scale;
  return { force, gust, flutter };
}

/**
 * Elastic tree canopy bending driven by the traveling valley wind field.
 * `stiffness` varies per tree species/height (0.7 = supple sapling/birch, 1.0 = oak, 1.35 = stiff pine/cypress).
 */
export function treeBendAt(
  wx: number,
  wy: number,
  timeSec: number,
  weather: Weather,
  season: Season,
  stiffness = 1,
  phase = 0,
): TreeBend {
  const wind = sampleWindField(wx, wy, timeSec, weather, season);
  const flex = 1 / Math.max(0.5, stiffness);
  // Subtle natural harmonic bounce unique to each tree
  const resonance = Math.sin(timeSec * (1.75 + (phase % 3) * 0.28) + phase * 1.7) * 0.22;
  const bend = (wind.force * 0.68 + wind.flutter * 0.16 + resonance * (0.45 + wind.gust * 0.55)) * flex;
  const skewX = Math.max(-0.15, Math.min(0.16, bend * 0.068));
  const rotation = Math.max(-0.08, Math.min(0.09, bend * 0.032));
  const scaleY = 1 - Math.min(0.035, Math.abs(skewX) * 0.18);
  return { skewX, rotation, scaleY };
}

/**
 * Multi-directional Gerstner-inspired sea & lake surface wave sampler.
 * Combines primary ocean swell, diagonal cross-chop, and weather-driven wind ripples.
 */
export function sampleWaveHeight(
  tileX: number,
  tileY: number,
  timeSec: number,
  lake: boolean,
  weather: Weather,
): WaveSample {
  const windFactor = weather === 'rain' ? 1.55 : weather === 'overcast' ? 1.2 : weather === 'snow' ? 1.15 : 0.9;
  const ampScale = (lake ? 0.52 : 1.0) * windFactor;
  const speedScale = lake ? 0.72 : 1.08;

  // Wave train 1: primary rolling ocean swell
  const p1 = timeSec * 1.45 * speedScale + tileX * 0.58 + tileY * 0.82;
  // Wave train 2: oblique cross-swell for organic non-repeating motion
  const p2 = timeSec * 1.05 * speedScale - tileX * 0.44 + tileY * 0.68;
  // Wave train 3: short wind chop
  const p3 = timeSec * 2.35 * speedScale + tileX * 1.15 - tileY * 0.92;

  const s1 = Math.sin(p1);
  const s2 = Math.sin(p2);
  const s3 = Math.sin(p3);

  const elevation = (s1 * 1.65 + s2 * 0.85 + s3 * 0.35) * ampScale;
  const driftX = (Math.cos(p1) * 2.2 + Math.cos(p2) * 1.1) * ampScale;
  const rawSlope = (Math.cos(p1) * 0.58 + Math.cos(p2) * 0.28 + Math.cos(p3) * 0.14) * ampScale;
  const slope = Math.max(-1, Math.min(1, rawSlope));

  // Whitecaps form on open sea crests when swells constructively interfere, especially in rough weather
  const crestPeak = Math.max(0, (s1 * 0.65 + s2 * 0.35) * windFactor - (lake ? 1.05 : 0.72));
  const whitecap = Math.max(0, Math.min(1, crestPeak * 1.65));

  const glintBase = Math.max(0, Math.sin(timeSec * 2.1 + tileX * 1.7 + tileY * 2.3) * 0.65 + s1 * 0.35);
  const glint = Math.pow(glintBase, 5);

  return { elevation, driftX, slope, whitecap, glint };
}

/**
 * Physical buoyancy for boats & vessels riding the live sea/lake wave field.
 */
export function boatBuoyancy(
  tileX: number,
  tileY: number,
  timeSec: number,
  lake: boolean,
  weather: Weather,
): BoatBuoyancy {
  const wave = sampleWaveHeight(tileX, tileY, timeSec, lake, weather);
  return {
    heaveY: wave.elevation * 0.58,
    pitchRad: Math.max(-0.11, Math.min(0.11, wave.slope * (lake ? 0.045 : 0.075))),
  };
}
