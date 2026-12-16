import { Container, Sprite, Texture } from 'pixi.js';
import type { Season } from '../core/time';
import type { BuildingInstance, Province } from '../core/types';
import { HEIGHT_PX } from '../data/balance';
import { tileAt } from '../systems/grid';
import { isoX, isoY } from './iso';
import { footprintOf } from './rotation';
import type { Weather } from './weather';
import type { Bounds2D, SharedTexFn } from './weatherFx';
import { sampleWindField } from './naturePhysics';

export type LightingPreset = 'live' | 'golden' | 'noon' | 'night';

export interface SolarLight {
  /** Horizontal cast-shadow offset in pixels per unit building height. */
  shadowDx: number;
  /** Vertical cast-shadow offset in pixels per unit building height. */
  shadowDy: number;
  /** Overall cast-shadow opacity (0..0.34). */
  shadowAlpha: number;
  /** Diagonal golden-hour sunbeam intensity (0..1). */
  sunbeamAlpha: number;
  /** Sunbeam tint (rose-gold at dawn, rich amber at sunset). */
  sunbeamColor: number;
  /** Cool silver-blue moonlit wash intensity at clear night (0..1). */
  moonGlowAlpha: number;
  /** Warm amber street/plaza light pool strength around lit buildings (0..1). */
  nightPoolAlpha: number;
  /** Optical cinematic edge vignette strength (0..0.32). */
  vignetteAlpha: number;
  /** Warm dusk/night firefly strength (0..1). */
  fireflyAlpha: number;
}

export interface CinematicBudget {
  castShadows: boolean;
  maxShadowBuildings: number;
  sunbeams: boolean;
  nightPools: boolean;
  maxNightPools: number;
  maxFireflies: number;
  maxActionParticles: number;
  vignette: boolean;
}

export interface CinematicContext {
  province: Province;
  hour: number;
  season: Season;
  weather: Weather;
  night: number;
  motion: boolean;
  dt: number;
  time: number;
  speedFactor: number;
  detail: 0 | 1 | 2;
  lowQuality: boolean;
  screenWidth: number;
  screenHeight: number;
  worldBounds: Bounds2D;
  forestTiles: readonly (readonly [number, number])[];
  mountainTiles?: readonly (readonly [number, number])[];
  mountainSummits?: readonly { x: number; y: number; height: number }[];
}

interface ActionParticle {
  s: Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  baseAlpha: number;
  spin: number;
  kind: 'dust' | 'spark' | 'ring' | 'debris' | 'flash';
}

interface Firefly {
  s: Sprite;
  anchorX: number;
  anchorY: number;
  phase: number;
  speed: number;
  radius: number;
  bobSpeed: number;
}

interface MountainMist {
  s: Sprite;
  anchorX: number;
  anchorY: number;
  phase: number;
  driftRange: number;
  baseScale: number;
}

const INDUSTRIAL_BUILDING_IDS = new Set([
  'factory',
  'shipyard',
  'quarry',
  'port',
  'bus_depot',
]);

/** Returns true for industrial & heavy workshop buildings that emit active welding sparks. */
export function isIndustrialBuilding(definitionId: string): boolean {
  return INDUSTRIAL_BUILDING_IDS.has(definitionId);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function bell(x: number, center: number, radius: number): number {
  const d = Math.abs(x - center) / radius;
  if (d >= 1) return 0;
  const t = 1 - d;
  return t * t * (3 - 2 * t);
}

/** Resolves the effective lighting clock hour from either live game time or a Photo Mode preview preset. */
export function resolveEffectiveHour(liveHour: number, preset: LightingPreset = 'live'): number {
  if (preset === 'golden') return 18.35;
  if (preset === 'noon') return 12.5;
  if (preset === 'night') return 22.5;
  return liveHour;
}

/**
 * Pure solar & atmospheric lighting profile derived from clock hour, sky weather, and smoothed night factor.
 * Drives dynamic cast shadows, golden-hour sunbeams, night city light pools, fireflies, and optical vignette.
 */
export function solarLightFor(hour: number, weather: Weather, night: number): SolarLight {
  const h = ((hour % 24) + 24) % 24;
  const wet = weather === 'rain' || weather === 'snow';
  const overcast = weather === 'overcast';
  const sunVisibility = wet ? 0.18 : overcast ? 0.45 : 1;

  // Solar progression across daylight (05:30 -> 19:30 mapped to -1..+1)
  const dayProgress = clamp((h - 5.5) / 14, 0, 1);
  const azimuth = (dayProgress - 0.5) * 2; // -1 dawn (west shadow) .. 0 noon .. +1 dusk (east shadow)
  const elevation = Math.sin(dayProgress * Math.PI); // 0 at horizon, 1 at solar noon

  const shadowStretch = 0.55 + (1 - elevation) * 1.15;
  const shadowDx = azimuth * 18 * shadowStretch;
  const shadowDy = (4.5 + (1 - elevation) * 5.2);
  const daylight = clamp(1 - night * 1.25, 0, 1);
  const shadowAlpha = daylight * sunVisibility * (0.14 + elevation * 0.15) + night * (weather === 'clear' ? 0.08 : 0.03);

  const dawnBeam = bell(h, 6.4, 2.0);
  const duskBeam = bell(h, 18.2, 2.1);
  const beamStrength = Math.max(dawnBeam * 0.85, duskBeam);
  const sunbeamAlpha = wet ? 0 : (overcast ? 0.25 : 1) * beamStrength;
  const sunbeamColor = dawnBeam >= duskBeam ? 0xffd2a4 : 0xffb36b;

  const moonGlowAlpha = weather === 'clear' ? clamp((night - 0.35) / 0.65, 0, 1) * 0.42 : 0;
  const nightPoolAlpha = clamp((night - 0.12) / 0.78, 0, 1);
  const fireflyAlpha = wet ? 0 : clamp(Math.max(duskBeam * 0.65, night * 0.9), 0, 1);
  const vignetteAlpha = 0.11 + sunbeamAlpha * 0.06 + night * 0.12 + (wet ? 0.05 : 0);

  return {
    shadowDx,
    shadowDy,
    shadowAlpha: clamp(shadowAlpha, 0, 0.34),
    sunbeamAlpha: clamp(sunbeamAlpha, 0, 1),
    sunbeamColor,
    moonGlowAlpha: clamp(moonGlowAlpha, 0, 1),
    nightPoolAlpha,
    vignetteAlpha: clamp(vignetteAlpha, 0, 0.34),
    fireflyAlpha,
  };
}

/**
 * Adaptive AAA effect budget: delivers ultra cinematic depth on desktop High/Ultra
 * while keeping mobile Medium/Low locked at a smooth 60 FPS.
 */
export function cinematicBudgetFor(detail: 0 | 1 | 2, lowQuality: boolean): CinematicBudget {
  if (detail === 0) {
    return {
      castShadows: false,
      maxShadowBuildings: 0,
      sunbeams: false,
      nightPools: false,
      maxNightPools: 0,
      maxFireflies: 0,
      maxActionParticles: 24,
      vignette: true,
    };
  }
  if (detail === 1) {
    return {
      castShadows: true,
      maxShadowBuildings: 48,
      sunbeams: false,
      nightPools: true,
      maxNightPools: 28,
      maxFireflies: 14,
      maxActionParticles: 52,
      vignette: true,
    };
  }
  if (lowQuality) {
    return {
      castShadows: true,
      maxShadowBuildings: 88,
      sunbeams: true,
      nightPools: true,
      maxNightPools: 56,
      maxFireflies: 28,
      maxActionParticles: 96,
      vignette: true,
    };
  }
  return {
    castShadows: true,
    maxShadowBuildings: 160,
    sunbeams: true,
    nightPools: true,
    maxNightPools: 110,
    maxFireflies: 48,
    maxActionParticles: 150,
    vignette: true,
  };
}

/**
 * Pooled AAA cinematic visual engine:
 *  - Dynamic solar directional cast shadows under buildings
 *  - Additive warm amber night city light pools around lit civic & residential buildings
 *  - Golden-hour diagonal sunbeams, moonlit atmospheric wash, and subtle optical vignette
 *  - World-space construction/upgrade/demolition dust rings, golden sparks, and summer fireflies
 */
export class CinematicFx {
  private readonly shadowPool: Sprite[] = [];
  private readonly glowPool: Sprite[] = [];
  private readonly fireflies: Firefly[] = [];
  private readonly mountainMist: MountainMist[] = [];
  private readonly particles: ActionParticle[] = [];
  private readonly dustFree: Sprite[] = [];
  private readonly sparkFree: Sprite[] = [];
  private readonly ringFree: Sprite[] = [];
  private readonly flashFree: Sprite[] = [];

  private sunbeamSprite: Sprite | null = null;
  private vignetteSprite: Sprite | null = null;
  private readonly ownedTextures: Texture[] = [];
  private lastScreenW = 0;
  private lastScreenH = 0;
  private lastForestRef: readonly (readonly [number, number])[] | null = null;
  private lastMountainRef: readonly (readonly [number, number])[] | null = null;
  private lastSummitRef: readonly { x: number; y: number; height: number }[] | null = null;
  private constructionTimer = 0;
  private weldingTimer = 0;

  constructor(
    private readonly worldShadows: Container,
    private readonly worldNightGlow: Container,
    private readonly worldActionFx: Container,
    private readonly screenAtmosphere: Container,
    private readonly sharedTexture: SharedTexFn,
  ) {}

  get activeParticleCount(): number {
    return this.particles.length + this.fireflies.filter((f) => f.s.visible).length;
  }

  /** Emits a crisp isometric dust ring and rising flecks when a building is placed. */
  emitPlacementBurst(wx: number, wy: number, footprintSpan = 1, budget = 80): void {
    const scale = 0.85 + Math.min(2.2, footprintSpan * 0.45);
    this.spawnParticle('ring', wx, wy + 2, 0, 0, 0, 0.42, 0.35 * scale, 1.35 * scale, 0.48, 0, 0xe8ddc2, budget);
    const count = Math.min(12, Math.max(5, Math.round(6 * scale)));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = 22 + Math.random() * 26;
      this.spawnParticle(
        'dust',
        wx + Math.cos(a) * 6 * scale,
        wy + Math.sin(a) * 3 * scale,
        Math.cos(a) * spd,
        Math.sin(a) * spd * 0.48 - 10 - Math.random() * 14,
        18,
        0.48 + Math.random() * 0.28,
        0.55 + Math.random() * 0.3,
        1.45 + Math.random() * 0.45,
        0.55,
        0,
        i % 3 === 0 ? 0xd9cbb0 : 0xefe7d4,
        budget,
      );
    }
  }

  /** Emits celebratory rising golden sparks and a luminous halo when construction finishes or upgrades. */
  emitCompletionBurst(wx: number, wy: number, footprintSpan = 1, budget = 80): void {
    const scale = 0.9 + Math.min(2.0, footprintSpan * 0.4);
    this.spawnParticle('ring', wx, wy, 0, 0, 0, 0.58, 0.3 * scale, 1.55 * scale, 0.62, 0, 0xffe082, budget);
    const sparks = Math.min(16, Math.max(8, Math.round(9 * scale)));
    for (let i = 0; i < sparks; i++) {
      const a = (i / sparks) * Math.PI * 2 + Math.random() * 0.4;
      const vx = Math.cos(a) * (14 + Math.random() * 22);
      const vy = -30 - Math.random() * 42;
      this.spawnParticle(
        'spark',
        wx + Math.cos(a) * 8 * scale,
        wy - 6 + Math.sin(a) * 4 * scale,
        vx,
        vy,
        58,
        0.65 + Math.random() * 0.4,
        0.75 + Math.random() * 0.45,
        0.15,
        0.95,
        (Math.random() - 0.5) * 6,
        i % 2 === 0 ? 0xffe484 : 0xfff8d6,
        budget,
      );
    }
  }

  /** Emits earthy debris and dust puffs when clearing terrain or demolishing a building. */
  emitDemolishBurst(wx: number, wy: number, footprintSpan = 1, budget = 80): void {
    const scale = 0.8 + Math.min(2.0, footprintSpan * 0.42);
    this.spawnParticle('ring', wx, wy + 2, 0, 0, 0, 0.45, 0.3 * scale, 1.25 * scale, 0.42, 0, 0xb89d79, budget);
    const count = Math.min(14, Math.max(6, Math.round(7 * scale)));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 18 + Math.random() * 34;
      const isDebris = i % 3 === 0;
      this.spawnParticle(
        isDebris ? 'debris' : 'dust',
        wx + (Math.random() - 0.5) * 14 * scale,
        wy - 4 + (Math.random() - 0.5) * 6 * scale,
        Math.cos(a) * spd,
        -22 - Math.random() * 34,
        isDebris ? 115 : 14,
        0.52 + Math.random() * 0.34,
        isDebris ? 0.7 : 0.75,
        isDebris ? 0.35 : 1.7,
        isDebris ? 0.85 : 0.52,
        isDebris ? (Math.random() - 0.5) * 9 : 0,
        isDebris ? 0x8b6f4e : 0xcbb898,
        budget,
      );
    }
  }

  /** Emits subtle road or paving dust along newly built tiles. */
  emitRoadPuff(wx: number, wy: number, paved: boolean, budget = 80): void {
    for (let i = 0; i < 3; i++) {
      this.spawnParticle(
        'dust',
        wx + (Math.random() - 0.5) * 14,
        wy + (Math.random() - 0.5) * 6,
        (Math.random() - 0.5) * 18,
        -8 - Math.random() * 14,
        10,
        0.34 + Math.random() * 0.2,
        0.45,
        1.1,
        0.42,
        0,
        paved ? 0xd2d8de : 0xdccaa8,
        budget,
      );
    }
  }

  /** Emits billowing earthy construction dust plumes and sawdust flecks around active scaffolding. */
  emitConstructionDust(wx: number, wy: number, staffed: boolean, footprintSpan = 1, budget = 100): void {
    const spread = 10 + Math.min(18, footprintSpan * 7);
    const puffs = staffed ? 3 : 2;
    const dustPalette = [0xe8dac0, 0xdac6a3, 0xf0e6d2];
    for (let i = 0; i < puffs; i++) {
      const ox = (Math.random() - 0.5) * spread;
      const oy = (Math.random() - 0.5) * (spread * 0.42);
      this.spawnParticle(
        'dust',
        wx + ox,
        wy + oy,
        4 + (Math.random() - 0.5) * 14,
        -12 - Math.random() * 14,
        5,
        0.58 + Math.random() * 0.34,
        0.42 + Math.random() * 0.22,
        1.35 + Math.random() * 0.45,
        staffed ? 0.5 : 0.34,
        0,
        dustPalette[i % dustPalette.length]!,
        budget,
      );
    }
    if (staffed) {
      // Fine timber/stone chips kicked up by active builders
      this.spawnParticle(
        'debris',
        wx + (Math.random() - 0.5) * spread * 0.6,
        wy - 5,
        (Math.random() - 0.5) * 28,
        -22 - Math.random() * 18,
        96,
        0.42 + Math.random() * 0.16,
        0.58,
        0.22,
        0.82,
        (Math.random() - 0.5) * 8,
        0xb89668,
        budget,
      );
    }
  }

  /** Emits a crisp burst of electric arc-welding sparks and brief cyan-white arc flash on industrial buildings. */
  emitWeldingSparks(wx: number, wy: number, budget = 100): void {
    // Brief incandescent electric arc flash at the weld point
    this.spawnParticle('flash', wx, wy, 0, 0, 0, 0.14, 0.45, 1.15, 0.85, 0, 0xcff2ff, budget);
    const dir = Math.random() < 0.5 ? -1 : 1;
    const count = 5 + Math.floor(Math.random() * 4);
    const sparkPalette = [0xe8f9ff, 0xffe28a, 0xffab42, 0xff7a26];
    for (let i = 0; i < count; i++) {
      const vx = dir * (14 + Math.random() * 34) + (Math.random() - 0.5) * 18;
      const vy = -26 - Math.random() * 38;
      this.spawnParticle(
        'spark',
        wx + (Math.random() - 0.5) * 4,
        wy + (Math.random() - 0.5) * 3,
        vx,
        vy,
        145,
        0.34 + Math.random() * 0.28,
        0.72 + Math.random() * 0.35,
        0.12,
        0.96,
        (Math.random() - 0.5) * 12,
        sparkPalette[i % sparkPalette.length]!,
        budget,
      );
    }
  }

  update(ctx: CinematicContext): void {
    const budget = cinematicBudgetFor(ctx.detail, ctx.lowQuality);
    const light = solarLightFor(ctx.hour, ctx.weather, ctx.night);

    this.updateScreenAtmosphere(ctx, light, budget);
    this.updateBuildingShadowsAndNightPools(ctx, light, budget);
    this.updateFireflies(ctx, light, budget);
    this.updateMountainMist(ctx, budget);
    this.updateConstructionActivity(ctx, budget);
    this.updateIndustrialSparks(ctx, budget);
    this.updateActionParticles(ctx.dt, ctx.motion);
  }

  private makeSmoothCanvasTexture(size: number, paint: (ctx: CanvasRenderingContext2D, s: number) => void): Texture | null {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    paint(ctx, size);
    const tex = Texture.from(canvas);
    this.ownedTextures.push(tex);
    return tex;
  }

  private ensureScreenSprites(width: number, height: number): void {
    if (!this.sunbeamSprite) {
      const tex =
        this.makeSmoothCanvasTexture(256, (ctx, s) => {
          // Soft, seamless golden-hour directional warmth from upper-left with zero hard edges or rings
          const wash = ctx.createLinearGradient(0, 0, s * 0.85, s * 0.85);
          wash.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
          wash.addColorStop(0.45, 'rgba(255, 255, 255, 0.08)');
          wash.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = wash;
          ctx.fillRect(0, 0, s, s);
        }) ??
        this.sharedTexture('cine|sunbeams', (g) => {
          g.rect(0, 0, 256, 256).fill({ color: 0xffffff, alpha: 0.08 });
        }, 1).tex;
      this.sunbeamSprite = new Sprite(tex);
      this.sunbeamSprite.blendMode = 'add';
      this.screenAtmosphere.addChild(this.sunbeamSprite);
    }

    if (!this.vignetteSprite) {
      const tex =
        this.makeSmoothCanvasTexture(256, (ctx, s) => {
          // Feather-soft corner darkening with completely clear center (no rings or hard frames)
          const half = s / 2;
          const grad = ctx.createRadialGradient(half, half, half * 0.58, half, half, half * 1.38);
          grad.addColorStop(0, 'rgba(11, 18, 28, 0)');
          grad.addColorStop(0.55, 'rgba(11, 18, 28, 0.06)');
          grad.addColorStop(1, 'rgba(11, 18, 28, 0.32)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, s, s);
        }) ??
        this.sharedTexture('cine|vignette', (g) => {
          g.rect(0, 0, 256, 256).fill({ color: 0x0b121c, alpha: 0.08 });
        }, 1).tex;
      this.vignetteSprite = new Sprite(tex);
      this.screenAtmosphere.addChild(this.vignetteSprite);
    }

    if (width !== this.lastScreenW || height !== this.lastScreenH) {
      this.lastScreenW = width;
      this.lastScreenH = height;
      this.sunbeamSprite.width = width;
      this.sunbeamSprite.height = height;
      this.vignetteSprite.width = width;
      this.vignetteSprite.height = height;
    }
  }

  private updateScreenAtmosphere(ctx: CinematicContext, light: SolarLight, budget: CinematicBudget): void {
    this.ensureScreenSprites(ctx.screenWidth, ctx.screenHeight);
    if (this.sunbeamSprite) {
      const showBeams = budget.sunbeams && light.sunbeamAlpha > 0.03;
      this.sunbeamSprite.visible = showBeams;
      if (showBeams) {
        const pulse = ctx.motion ? 0.92 + 0.08 * Math.sin(ctx.time / 2200) : 1;
        this.sunbeamSprite.tint = light.sunbeamColor;
        this.sunbeamSprite.alpha = light.sunbeamAlpha * 0.45 * pulse;
      }
    }
    if (this.vignetteSprite) {
      this.vignetteSprite.visible = budget.vignette && light.vignetteAlpha > 0.01;
      this.vignetteSprite.alpha = light.vignetteAlpha;
    }
  }

  private updateBuildingShadowsAndNightPools(ctx: CinematicContext, light: SolarLight, budget: CinematicBudget): void {
    const p = ctx.province;
    const bounds = ctx.worldBounds;

    // 1. Dynamic directional cast shadows under buildings
    let shadowUsed = 0;
    const drawShadows = budget.castShadows && light.shadowAlpha > 0.025;
    this.worldShadows.visible = drawShadows;
    if (drawShadows) {
      const shadowTex = this.sharedTexture('cine|bshadow', (g) => {
        g.ellipse(0, 0, 30, 15).fill({ color: 0x0d1620, alpha: 0.44 });
        g.ellipse(0, 0, 21, 10).fill({ color: 0x0d1620, alpha: 0.36 });
      }, 1);

      for (const b of p.buildings) {
        if (shadowUsed >= budget.maxShadowBuildings) break;
        const [bw, bh] = footprintOf(b);
        const cx = b.x + bw / 2;
        const cy = b.y + bh / 2;
        const lift = (tileAt(p, b.x, b.y)?.height ?? 0) * HEIGHT_PX;
        const wx = isoX(cx, cy);
        const wy = isoY(cx, cy) - lift;
        if (wx < bounds.minX - 60 || wx > bounds.maxX + 60 || wy < bounds.minY - 60 || wy > bounds.maxY + 60) {
          continue;
        }
        const heightFactor = b.state === 'construction' ? 0.55 : 0.85 + Math.min(1.3, (b.level ?? 0) * 0.22 + (bw + bh - 2) * 0.16);
        let sp = this.shadowPool[shadowUsed];
        if (!sp) {
          sp = new Sprite(shadowTex.tex);
          sp.anchor.set(0.5);
          this.worldShadows.addChild(sp);
          this.shadowPool.push(sp);
        }
        sp.visible = true;
        sp.position.set(wx + light.shadowDx * heightFactor, wy + light.shadowDy * heightFactor);
        const span = (bw + bh) * 0.5;
        sp.scale.set(span * (0.95 + Math.abs(light.shadowDx) * 0.015), span * 0.92);
        sp.alpha = light.shadowAlpha;
        shadowUsed++;
      }
    }
    for (let i = shadowUsed; i < this.shadowPool.length; i++) {
      this.shadowPool[i]!.visible = false;
    }

    // 2. Additive warm amber night city light pools around lit active buildings
    let glowUsed = 0;
    const drawPools = budget.nightPools && light.nightPoolAlpha > 0.03;
    this.worldNightGlow.visible = drawPools;
    if (drawPools) {
      const glowTex = this.sharedTexture('cine|nightpool', (g) => {
        g.ellipse(0, 0, 44, 22).fill({ color: 0xffa83b, alpha: 0.16 });
        g.ellipse(0, 0, 28, 14).fill({ color: 0xffc666, alpha: 0.24 });
        g.ellipse(0, 0, 14, 7).fill({ color: 0xffe9a8, alpha: 0.34 });
      }, 1);

      for (const b of p.buildings) {
        if (glowUsed >= budget.maxNightPools) break;
        if (b.state !== 'active' || !b.connected) continue;
        const [bw, bh] = footprintOf(b);
        const cx = b.x + bw / 2;
        const cy = b.y + bh / 2;
        const lift = (tileAt(p, b.x, b.y)?.height ?? 0) * HEIGHT_PX;
        const wx = isoX(cx, cy);
        const wy = isoY(cx, cy) - lift;
        if (wx < bounds.minX - 80 || wx > bounds.maxX + 80 || wy < bounds.minY - 80 || wy > bounds.maxY + 80) {
          continue;
        }
        let sp = this.glowPool[glowUsed];
        if (!sp) {
          sp = new Sprite(glowTex.tex);
          sp.anchor.set(0.5);
          sp.blendMode = 'add';
          this.worldNightGlow.addChild(sp);
          this.glowPool.push(sp);
        }
        const isCivic =
          b.definitionId === 'town_center' ||
          b.definitionId === 'market' ||
          b.definitionId === 'inn' ||
          b.definitionId === 'hotel' ||
          b.definitionId === 'trabzon_stadium' ||
          b.definitionId === 'park';
        const span = (bw + bh) * 0.52 * (isCivic ? 1.28 : 0.96);
        const flicker = ctx.motion ? 0.93 + 0.07 * Math.sin(ctx.time / 680 + b.x * 1.7 + b.y * 2.3) : 1;
        sp.visible = true;
        sp.position.set(wx, wy + 2);
        sp.scale.set(span, span);
        sp.alpha = light.nightPoolAlpha * (isCivic ? 0.62 : 0.36) * flicker;
        glowUsed++;
      }
    }
    for (let i = glowUsed; i < this.glowPool.length; i++) {
      this.glowPool[i]!.visible = false;
    }
  }

  private updateFireflies(ctx: CinematicContext, light: SolarLight, budget: CinematicBudget): void {
    const activeSeason = ctx.season !== 'winter';
    const want =
      activeSeason && ctx.motion && light.fireflyAlpha > 0.05 && ctx.forestTiles.length > 0
        ? Math.min(budget.maxFireflies, Math.max(4, Math.ceil(ctx.forestTiles.length / 2.5)))
        : 0;

    // Re-anchor fireflies cleanly whenever trees are cleared or forest tiles refresh
    const forestChanged = this.lastForestRef !== ctx.forestTiles;
    if (forestChanged) {
      this.lastForestRef = ctx.forestTiles;
      if (ctx.forestTiles.length > 0) {
        for (let i = 0; i < this.fireflies.length; i++) {
          const tile = ctx.forestTiles[(i * 13) % ctx.forestTiles.length]!;
          const lift = (tileAt(ctx.province, tile[0], tile[1])?.height ?? 0) * HEIGHT_PX;
          const f = this.fireflies[i]!;
          f.anchorX = isoX(tile[0] + 0.5, tile[1] + 0.5);
          f.anchorY = isoY(tile[0] + 0.5, tile[1] + 0.5) - lift - 14;
        }
      }
    }

    if (want > this.fireflies.length) {
      const tex = this.sharedTexture('cine|firefly', (g) => {
        g.circle(0, 0, 6.2).fill({ color: 0xb9ff4d, alpha: 0.16 });
        g.circle(0, 0, 3.6).fill({ color: 0xf4ff8a, alpha: 0.36 });
        g.circle(0, 0, 1.5).fill({ color: 0xffffea, alpha: 0.98 });
      }, 2);
      while (this.fireflies.length < want) {
        const i = this.fireflies.length;
        const idx = (i * 13) % ctx.forestTiles.length;
        const tile = ctx.forestTiles[idx]!;
        const lift = (tileAt(ctx.province, tile[0], tile[1])?.height ?? 0) * HEIGHT_PX;
        const s = new Sprite(tex.tex);
        s.anchor.set(0.5);
        s.blendMode = 'add';
        this.worldActionFx.addChild(s);
        this.fireflies.push({
          s,
          anchorX: isoX(tile[0] + 0.5, tile[1] + 0.5),
          anchorY: isoY(tile[0] + 0.5, tile[1] + 0.5) - lift - 14,
          phase: i * 1.37,
          speed: 0.55 + (i % 5) * 0.2,
          radius: 10 + (i % 4) * 4.5,
          bobSpeed: 1.0 + (i % 3) * 0.35,
        });
      }
    }

    const t = ctx.time / 1000;
    for (let i = 0; i < this.fireflies.length; i++) {
      const f = this.fireflies[i]!;
      if (i >= want) {
        f.s.visible = false;
        continue;
      }
      const x = f.anchorX + Math.sin(t * f.speed + f.phase) * f.radius;
      const y =
        f.anchorY +
        Math.cos(t * f.speed * 0.72 + f.phase * 1.4) * (f.radius * 0.44) -
        Math.sin(t * f.bobSpeed + f.phase) * 3.8;
      const inView =
        x >= ctx.worldBounds.minX &&
        x <= ctx.worldBounds.maxX &&
        y >= ctx.worldBounds.minY &&
        y <= ctx.worldBounds.maxY;
      f.s.visible = inView;
      if (!inView) continue;
      const blink = Math.pow(0.5 + 0.5 * Math.sin(t * 2.1 + f.phase * 2.1), 2);
      f.s.position.set(x, y);
      f.s.alpha = light.fireflyAlpha * (0.22 + 0.78 * blink);
      f.s.scale.set(0.75 + blink * 0.52);
    }
  }

  private updateMountainMist(ctx: CinematicContext, budget: CinematicBudget): void {
    const summits = ctx.mountainSummits ?? [];
    const peaks = ctx.mountainTiles ?? [];
    const useSummits = summits.length > 0;
    const maxMist = ctx.detail === 0 ? 0 : ctx.detail === 1 ? 6 : ctx.lowQuality ? 10 : 18;
    const want =
      ctx.motion && budget.vignette && (useSummits || peaks.length > 0)
        ? Math.min(maxMist, useSummits ? summits.length * 2 : Math.ceil(peaks.length / 3))
        : 0;

    const anchorFor = (i: number): { ax: number; ay: number; scaleBoost: number } => {
      if (useSummits) {
        const sm = summits[i % summits.length]!;
        const tier = Math.floor(i / summits.length) % 2;
        return {
          ax: sm.x + (tier === 0 ? -14 : 18),
          ay: sm.y + sm.height * (tier === 0 ? 0.22 : 0.44),
          scaleBoost: 1.35 + Math.min(0.65, sm.height / 210),
        };
      }
      const tile = peaks[(i * 7) % peaks.length]!;
      const lift = (tileAt(ctx.province, tile[0], tile[1])?.height ?? 0) * HEIGHT_PX;
      return {
        ax: isoX(tile[0] + 0.5, tile[1] + 0.5),
        ay: isoY(tile[0] + 0.5, tile[1] + 0.5) - lift - 26,
        scaleBoost: 1,
      };
    };

    if (this.lastMountainRef !== peaks || this.lastSummitRef !== summits) {
      this.lastMountainRef = peaks;
      this.lastSummitRef = summits;
      if (useSummits || peaks.length > 0) {
        for (let i = 0; i < this.mountainMist.length; i++) {
          const a = anchorFor(i);
          const m = this.mountainMist[i]!;
          m.anchorX = a.ax;
          m.anchorY = a.ay;
          m.baseScale = (0.72 + (i % 3) * 0.22) * a.scaleBoost;
        }
      }
    }

    if (want > this.mountainMist.length) {
      const tex =
        this.makeSmoothCanvasTexture(128, (c, s) => {
          const g = c.createRadialGradient(s * 0.5, s * 0.5, s * 0.04, s * 0.5, s * 0.5, s * 0.48);
          g.addColorStop(0, 'rgba(244, 249, 255, 0.34)');
          g.addColorStop(0.5, 'rgba(235, 244, 252, 0.16)');
          g.addColorStop(1, 'rgba(235, 244, 252, 0)');
          c.fillStyle = g;
          c.fillRect(0, 0, s, s);
        }) ??
        this.sharedTexture('cine|mtnmist', (g) => {
          g.ellipse(0, 0, 32, 12).fill({ color: 0xf0f6fc, alpha: 0.16 });
        }, 1).tex;

      while (this.mountainMist.length < want) {
        const i = this.mountainMist.length;
        const a = anchorFor(i);
        const s = new Sprite(tex);
        s.anchor.set(0.5);
        this.worldActionFx.addChild(s);
        this.mountainMist.push({
          s,
          anchorX: a.ax,
          anchorY: a.ay,
          phase: i * 1.9,
          driftRange: 22 + (i % 4) * 9,
          baseScale: (0.72 + (i % 3) * 0.22) * a.scaleBoost,
        });
      }
    }

    const t = ctx.time / 1000;
    const h = ((ctx.hour % 24) + 24) % 24;
    const morningMist = bell(h, 6.8, 3.0);
    const weatherBoost = ctx.weather === 'rain' || ctx.weather === 'overcast' ? 1.55 : ctx.weather === 'snow' ? 1.35 : 0.85;
    const mistAlphaBase = Math.min(0.45, (0.16 + morningMist * 0.18) * weatherBoost) * (1 - ctx.night * 0.45);

    for (let i = 0; i < this.mountainMist.length; i++) {
      const m = this.mountainMist[i]!;
      if (i >= want || mistAlphaBase <= 0.02) {
        m.s.visible = false;
        continue;
      }
      const wind = sampleWindField(m.anchorX, m.anchorY, t * 0.45, ctx.weather, ctx.season);
      const drift = Math.sin(t * 0.22 + m.phase) * m.driftRange + wind.force * 8;
      const x = m.anchorX + drift;
      const y = m.anchorY + Math.cos(t * 0.17 + m.phase) * 3.5;
      const inView =
        x >= ctx.worldBounds.minX - 60 &&
        x <= ctx.worldBounds.maxX + 60 &&
        y >= ctx.worldBounds.minY - 60 &&
        y <= ctx.worldBounds.maxY + 60;
      m.s.visible = inView;
      if (!inView) continue;
      m.s.position.set(x, y);
      m.s.scale.set(m.baseScale * 1.15, m.baseScale * 0.44);
      m.s.alpha = mistAlphaBase * (0.68 + 0.32 * Math.sin(t * 0.38 + m.phase));
    }
  }

  private updateConstructionActivity(ctx: CinematicContext, budget: CinematicBudget): void {
    if (!ctx.motion || ctx.speedFactor <= 0) return;
    this.constructionTimer += ctx.dt * Math.min(2, ctx.speedFactor);
    if (this.constructionTimer < 260) return;
    this.constructionTimer = 0;

    let emitted = 0;
    for (const site of ctx.province.buildings) {
      if (site.state !== 'construction' && site.state !== 'upgrading') continue;
      const [bw, bh] = footprintOf(site);
      const lift = (tileAt(ctx.province, site.x, site.y)?.height ?? 0) * HEIGHT_PX;
      const wx = isoX(site.x + bw / 2, site.y + bh / 2);
      const wy = isoY(site.x + bw / 2, site.y + bh / 2) - lift - 4;
      if (wx < ctx.worldBounds.minX || wx > ctx.worldBounds.maxX || wy < ctx.worldBounds.minY || wy > ctx.worldBounds.maxY) {
        continue;
      }
      this.emitConstructionDust(wx, wy, site.workers > 0, (bw + bh) * 0.5, budget.maxActionParticles);
      emitted++;
      if (emitted >= 3) break;
    }
  }

  private updateIndustrialSparks(ctx: CinematicContext, budget: CinematicBudget): void {
    if (!ctx.motion || ctx.speedFactor <= 0 || budget.maxActionParticles < 32) return;
    this.weldingTimer += ctx.dt * Math.min(2, ctx.speedFactor);
    if (this.weldingTimer < 340) return;
    this.weldingTimer = 0;

    const industrialSites: BuildingInstance[] = [];
    for (const b of ctx.province.buildings) {
      if (b.state !== 'active' || !b.connected || b.workers <= 0) continue;
      if (!isIndustrialBuilding(b.definitionId)) continue;
      const [bw, bh] = footprintOf(b);
      const lift = (tileAt(ctx.province, b.x, b.y)?.height ?? 0) * HEIGHT_PX;
      const wx = isoX(b.x + bw / 2, b.y + bh / 2);
      const wy = isoY(b.x + bw / 2, b.y + bh / 2) - lift - 12;
      if (wx < ctx.worldBounds.minX || wx > ctx.worldBounds.maxX || wy < ctx.worldBounds.minY || wy > ctx.worldBounds.maxY) {
        continue;
      }
      industrialSites.push(b);
    }
    if (!industrialSites.length) return;

    // Bursty arc-welding cadence across up to 2 visible industrial buildings per cycle
    const bursts = Math.min(2, industrialSites.length);
    for (let i = 0; i < bursts; i++) {
      const b = industrialSites[Math.floor(Math.random() * industrialSites.length)]!;
      const [bw, bh] = footprintOf(b);
      const lift = (tileAt(ctx.province, b.x, b.y)?.height ?? 0) * HEIGHT_PX;
      const wx = isoX(b.x + bw / 2, b.y + bh / 2) + (Math.random() - 0.5) * 16;
      const wy = isoY(b.x + bw / 2, b.y + bh / 2) - lift - 10 - Math.random() * 10;
      this.emitWeldingSparks(wx, wy, budget.maxActionParticles);
    }
  }

  private acquireSprite(kind: ActionParticle['kind']): Sprite {
    if (kind === 'ring') {
      const reused = this.ringFree.pop();
      if (reused) return reused;
      const tex = this.sharedTexture('cine|ring', (g) => {
        g.ellipse(0, 0, 26, 13).stroke({ color: 0xffffff, width: 2.2, alpha: 0.9 });
      }, 2);
      const s = new Sprite(tex.tex);
      s.anchor.set(0.5);
      this.worldActionFx.addChild(s);
      return s;
    }
    if (kind === 'flash') {
      const reused = this.flashFree.pop();
      if (reused) return reused;
      const tex = this.sharedTexture('cine|weldflash', (g) => {
        g.circle(0, 0, 8.5).fill({ color: 0x99e6ff, alpha: 0.25 });
        g.circle(0, 0, 4.4).fill({ color: 0xe6faff, alpha: 0.55 });
        g.circle(0, 0, 1.8).fill({ color: 0xffffff, alpha: 0.98 });
      }, 2);
      const s = new Sprite(tex.tex);
      s.anchor.set(0.5);
      this.worldActionFx.addChild(s);
      return s;
    }
    if (kind === 'spark' || kind === 'debris') {
      const reused = this.sparkFree.pop();
      if (reused) return reused;
      const tex = this.sharedTexture('cine|spark', (g) => {
        g.poly([0, -3.5, 2.2, 0, 0, 3.5, -2.2, 0]).fill(0xffffff);
      }, 2);
      const s = new Sprite(tex.tex);
      s.anchor.set(0.5);
      this.worldActionFx.addChild(s);
      return s;
    }
    const reused = this.dustFree.pop();
    if (reused) return reused;
    const tex = this.sharedTexture('cine|dust', (g) => {
      g.circle(0, 0, 6.5).fill({ color: 0xffffff, alpha: 0.45 });
      g.circle(0, 0, 3.6).fill({ color: 0xffffff, alpha: 0.65 });
    }, 1);
    const s = new Sprite(tex.tex);
    s.anchor.set(0.5);
    this.worldActionFx.addChild(s);
    return s;
  }

  private releaseSprite(p: ActionParticle): void {
    p.s.visible = false;
    if (p.kind === 'ring') this.ringFree.push(p.s);
    else if (p.kind === 'flash') this.flashFree.push(p.s);
    else if (p.kind === 'spark' || p.kind === 'debris') this.sparkFree.push(p.s);
    else this.dustFree.push(p.s);
  }

  private spawnParticle(
    kind: ActionParticle['kind'],
    x: number,
    y: number,
    vx: number,
    vy: number,
    gravity: number,
    maxLife: number,
    startScale: number,
    endScale: number,
    baseAlpha: number,
    spin: number,
    tint: number,
    budget: number,
  ): void {
    if (this.particles.length >= budget) return;
    const s = this.acquireSprite(kind);
    s.visible = true;
    s.tint = tint;
    s.blendMode = kind === 'spark' || kind === 'flash' ? 'add' : 'normal';
    s.position.set(x, y);
    s.scale.set(startScale);
    s.alpha = baseAlpha;
    s.rotation = 0;
    this.particles.push({
      s,
      x,
      y,
      vx,
      vy,
      gravity,
      life: 0,
      maxLife,
      startScale,
      endScale,
      baseAlpha,
      spin,
      kind,
    });
  }

  private updateActionParticles(dtMs: number, motion: boolean): void {
    if (!this.particles.length) return;
    const dt = motion ? Math.min(dtMs, 80) / 1000 : 0.05;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.releaseSprite(p);
        this.particles.splice(i, 1);
        continue;
      }
      const u = p.life / p.maxLife;
      const ease = 1 - (1 - u) * (1 - u);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.vx *= Math.exp(-2.8 * dt);
      p.s.position.set(p.x, p.y);
      p.s.scale.set(p.startScale + (p.endScale - p.startScale) * ease);
      p.s.alpha = p.baseAlpha * (1 - u * u);
      if (p.spin !== 0) p.s.rotation += p.spin * dt;
    }
  }

  destroy(): void {
    for (const sp of this.shadowPool) sp.destroy();
    for (const sp of this.glowPool) sp.destroy();
    for (const f of this.fireflies) f.s.destroy();
    for (const m of this.mountainMist) m.s.destroy();
    for (const p of this.particles) p.s.destroy();
    for (const s of this.dustFree) s.destroy();
    for (const s of this.sparkFree) s.destroy();
    for (const s of this.ringFree) s.destroy();
    for (const s of this.flashFree) s.destroy();
    this.sunbeamSprite?.destroy();
    this.vignetteSprite?.destroy();
    for (const tex of this.ownedTextures) tex.destroy(true);
    this.ownedTextures.length = 0;
    this.shadowPool.length = 0;
    this.glowPool.length = 0;
    this.fireflies.length = 0;
    this.mountainMist.length = 0;
    this.particles.length = 0;
    this.dustFree.length = 0;
    this.sparkFree.length = 0;
    this.ringFree.length = 0;
    this.flashFree.length = 0;
    this.lastForestRef = null;
    this.lastMountainRef = null;
    this.lastSummitRef = null;
    this.sunbeamSprite = null;
    this.vignetteSprite = null;
  }
}
