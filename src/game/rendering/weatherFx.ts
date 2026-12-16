import { Container, Graphics, Sprite } from 'pixi.js';
import type { Texture } from 'pixi.js';
import type { Season } from '../core/time';
import { isoX, isoY } from './iso';
import { weatherProfileFor, weatherWind } from './weather';
import type { Weather } from './weather';

export interface Bounds2D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface WeatherFxContext {
  day: number;
  season: Season;
  weather: Weather;
  enabled: boolean;
  motion: boolean;
  dt: number;
  time: number;
  speedFactor: number;
  detail: 0 | 1 | 2;
  lowQuality: boolean;
  screenWidth: number;
  screenHeight: number;
  worldBounds: Bounds2D;
  waterTiles: readonly (readonly [number, number])[];
  forestTiles: readonly (readonly [number, number])[];
}

export type SharedTexFn = (key: string, draw: (g: Graphics) => void, res?: number) => { tex: Texture };

interface ScreenDrop {
  s: Sprite;
  x: number;
  y: number;
  vy: number;
  vxBias: number;
  phase: number;
  depth: number;
  kind: 'rain' | 'snow';
}

interface RainSplash {
  s: Sprite;
  life: number;
  maxLife: number;
  maxScale: number;
  onWater: boolean;
}

interface FallingLeaf {
  s: Sprite;
  x: number;
  y: number;
  vy: number;
  swayPhase: number;
  swayAmp: number;
  flutterPhase: number;
  flutterRate: number;
  rotBase: number;
  life: number;
  maxLife: number;
  baseScale: number;
  kind: 'leaf' | 'petal';
}

interface SnowDrift {
  s: Sprite;
  x: number;
  y: number;
  speed: number;
  phase: number;
  life: number;
  maxLife: number;
  baseScaleX: number;
  baseScaleY: number;
  baseAlpha: number;
}

const LEAF_COLORS: [number, number][] = [
  [0xe5a93c, 0xf8cf6c], // golden birch
  [0xd9732b, 0xf29f4b], // burnt amber
  [0xc43f2d, 0xe86b52], // crimson maple
  [0xa85527, 0xcf7b44], // warm russet
];

const PETAL_COLORS: [number, number][] = [
  [0xf9cdd8, 0xfff0f4], // sakura blush
  [0xfff4e6, 0xffffff], // apple blossom ivory
];

const lerp = (a: number, b: number, t: number): number => a + (b - a) * Math.min(1, Math.max(0, t));

/**
 * Dynamic, pooled isometric valley weather engine:
 * - Gentle rain showers (multi-depth wind-slanted streaks + world-space isometric impact ripples)
 * - Autumn falling leaves (4-colour fluttering & tumbling foliage drifting across the valley)
 * - Winter snow drifts (crystalline snowfall + ground-skimming isometric wind-blown spindrift wisps)
 * - Subtle spring blossom petals on breezy spring days
 */
export class DynamicWeatherFx {
  private rainDrops: ScreenDrop[] = [];
  private snowFlakes: ScreenDrop[] = [];
  private splashes: RainSplash[] = [];
  private leaves: FallingLeaf[] = [];
  private drifts: SnowDrift[] = [];

  private screenPool: Sprite[] = [];
  private groundPool: Sprite[] = [];
  private airPool: Sprite[] = [];

  private rainMix = 0;
  private snowMix = 0;
  private leafMix = 0;
  private driftMix = 0;
  private petalMix = 0;

  private splashAccum = 0;
  private leafAccum = 0;
  private driftAccum = 0;

  constructor(
    private worldGround: Container,
    private worldAir: Container,
    private screenFx: Container,
    private sharedTex: SharedTexFn,
  ) {}

  get particleCount(): number {
    return (
      this.rainDrops.length +
      this.snowFlakes.length +
      this.splashes.length +
      this.leaves.length +
      this.drifts.length
    );
  }

  update(ctx: WeatherFxContext): void {
    const profile = weatherProfileFor(ctx.season, ctx.weather, ctx.enabled && ctx.motion);
    const fade = Math.min(1, ctx.dt / 950);

    this.rainMix = lerp(this.rainMix, profile.rain, fade);
    this.snowMix = lerp(this.snowMix, profile.snow, fade);
    this.leafMix = lerp(this.leafMix, profile.autumnLeaves, fade);
    this.driftMix = lerp(this.driftMix, profile.snowDrifts, fade);
    this.petalMix = lerp(this.petalMix, profile.springPetals, fade);

    if (this.rainMix < 0.01) this.rainMix = 0;
    if (this.snowMix < 0.01) this.snowMix = 0;
    if (this.leafMix < 0.01) this.leafMix = 0;
    if (this.driftMix < 0.01) this.driftMix = 0;
    if (this.petalMix < 0.01) this.petalMix = 0;

    if (!ctx.motion) {
      this.clearAll();
      return;
    }

    const wind = weatherWind(ctx.time, ctx.weather, ctx.season);
    const qualityScale = ctx.lowQuality ? 0.55 : ctx.detail === 0 ? 0.45 : ctx.detail === 1 ? 0.78 : 1;
    const speed = Math.max(0.55, Math.min(2.1, ctx.speedFactor));

    this.updateRain(ctx, wind.x, wind.gust, qualityScale, speed);
    this.updateRainSplashes(ctx, qualityScale, speed);
    this.updateSnow(ctx, wind.x, wind.gust, qualityScale, speed);
    this.updateSnowDrifts(ctx, wind.x, wind.y, wind.gust, qualityScale, speed);
    this.updateFoliage(ctx, wind.x, wind.gust, qualityScale, speed);
  }

  destroy(): void {
    this.rainDrops.length = 0;
    this.snowFlakes.length = 0;
    this.splashes.length = 0;
    this.leaves.length = 0;
    this.drifts.length = 0;
    this.screenPool.length = 0;
    this.groundPool.length = 0;
    this.airPool.length = 0;
  }

  private clearAll(): void {
    this.releaseScreenList(this.rainDrops);
    this.releaseScreenList(this.snowFlakes);
    while (this.splashes.length) {
      const sp = this.splashes.pop()!;
      sp.s.visible = false;
      this.groundPool.push(sp.s);
    }
    while (this.leaves.length) {
      const lf = this.leaves.pop()!;
      lf.s.visible = false;
      this.airPool.push(lf.s);
    }
    while (this.drifts.length) {
      const dr = this.drifts.pop()!;
      dr.s.visible = false;
      this.airPool.push(dr.s);
    }
  }

  private releaseScreenList(list: ScreenDrop[]): void {
    while (list.length) {
      const d = list.pop()!;
      d.s.visible = false;
      this.screenPool.push(d.s);
    }
  }

  private allocSprite(container: Container, pool: Sprite[], tex: Texture): Sprite {
    let s = pool.pop();
    if (!s) {
      s = new Sprite(tex);
      s.anchor.set(0.5);
      container.addChild(s);
    } else {
      s.texture = tex;
      s.visible = true;
      s.rotation = 0;
      s.alpha = 1;
      s.scale.set(1);
    }
    return s;
  }

  // --------------------------------------------------------- 1. Gentle Rain Showers
  private updateRain(
    ctx: WeatherFxContext,
    windX: number,
    gust: number,
    quality: number,
    speed: number,
  ): void {
    const { screenWidth: w, screenHeight: h, dt } = ctx;
    const areaCount = Math.round((w * h) / 7200);
    const want = this.rainMix > 0.02 ? Math.min(185, Math.max(18, Math.round(areaCount * quality * this.rainMix))) : 0;

    if (want > this.rainDrops.length) {
      const texNear = this.sharedTex('fx|rain-near', (g) => {
        g.moveTo(0, -7).lineTo(0, 7).stroke({ color: 0xe2f2ff, width: 1.25, alpha: 0.62, cap: 'round' });
        g.moveTo(0, 1).lineTo(0, 7).stroke({ color: 0xffffff, width: 0.85, alpha: 0.45, cap: 'round' });
      }).tex;
      const texFar = this.sharedTex('fx|rain-far', (g) => {
        g.moveTo(0, -5).lineTo(0, 5).stroke({ color: 0xc2def4, width: 0.9, alpha: 0.36, cap: 'round' });
      }).tex;

      while (this.rainDrops.length < want) {
        const near = Math.random() > 0.46;
        const s = this.allocSprite(this.screenFx, this.screenPool, near ? texNear : texFar);
        const depth = near ? 1 : 0.64;
        s.scale.set(depth * (0.85 + Math.random() * 0.35), depth * (0.9 + Math.random() * 0.45));
        const d: ScreenDrop = {
          s,
          x: Math.random() * (w + 80) - 40,
          y: Math.random() * h,
          vy: (0.48 + Math.random() * 0.24) * (near ? 1.15 : 0.82),
          vxBias: 0.85 + Math.random() * 0.3,
          phase: Math.random() * 6.28,
          depth,
          kind: 'rain',
        };
        s.position.set(d.x, d.y);
        this.rainDrops.push(d);
      }
    }
    while (this.rainDrops.length > want) {
      const d = this.rainDrops.pop()!;
      d.s.visible = false;
      this.screenPool.push(d.s);
    }

    if (!this.rainDrops.length) return;
    // Gentle rain slant driven by valley wind gusts
    const vxBase = (-0.11 - gust * 0.09 + windX * 0.04) * dt * speed;
    const slantAngle = Math.atan2(-vxBase, 0.56 * dt * speed);

    for (const d of this.rainDrops) {
      d.y += d.vy * dt * speed;
      d.x += vxBase * d.vxBias * d.depth;
      if (d.y > h + 18) {
        d.y = -18 - Math.random() * 24;
        d.x = Math.random() * (w + 120) - 60;
      }
      if (d.x < -40) d.x = w + 30;
      else if (d.x > w + 40) d.x = -30;
      d.s.position.set(d.x, d.y);
      d.s.rotation = slantAngle;
      d.s.alpha = this.rainMix * (0.55 + d.depth * 0.35);
    }
  }

  // ----------------------------------------- 2. Isometric Raindrop Impact Ripples
  private updateRainSplashes(ctx: WeatherFxContext, quality: number, speed: number): void {
    const { dt, worldBounds: b, waterTiles } = ctx;
    const maxSplashes = this.rainMix > 0.08 ? Math.round(44 * quality * this.rainMix) : 0;

    if (maxSplashes > 0 && this.splashes.length < maxSplashes) {
      this.splashAccum += dt * speed * this.rainMix * quality;
      const interval = 38;
      const texWater = this.sharedTex('fx|rain-splash-water', (g) => {
        g.ellipse(0, 0, 10, 5).stroke({ color: 0xe6f7ff, width: 1.35, alpha: 0.78 });
        g.ellipse(0, 0, 5.5, 2.75).stroke({ color: 0xffffff, width: 0.9, alpha: 0.52 });
      }).tex;
      const texLand = this.sharedTex('fx|rain-splash-land', (g) => {
        g.ellipse(0, 0, 7, 3.5).stroke({ color: 0xd9edf8, width: 1.1, alpha: 0.48 });
      }).tex;

      let spawns = 0;
      while (this.splashAccum >= interval && this.splashes.length < maxSplashes && spawns < 4) {
        this.splashAccum -= interval;
        spawns++;
        let sx = 0;
        let sy = 0;
        let onWater = false;

        // Bias ~45% of splashes onto visible water tiles for realistic rain-on-water ripples
        if (waterTiles.length > 0 && Math.random() < 0.45) {
          for (let tries = 0; tries < 3; tries++) {
            const pick = waterTiles[Math.floor(Math.random() * waterTiles.length)]!;
            const wx = isoX(pick[0] + Math.random(), pick[1] + Math.random());
            const wy = isoY(pick[0] + Math.random(), pick[1] + Math.random());
            if (wx >= b.minX && wx <= b.maxX && wy >= b.minY && wy <= b.maxY) {
              sx = wx;
              sy = wy;
              onWater = true;
              break;
            }
          }
        }
        if (!onWater) {
          sx = b.minX + Math.random() * (b.maxX - b.minX);
          sy = b.minY + Math.random() * (b.maxY - b.minY);
        }

        const s = this.allocSprite(this.worldGround, this.groundPool, onWater ? texWater : texLand);
        s.position.set(sx, sy);
        s.scale.set(0.2);
        const maxLife = onWater ? 520 + Math.random() * 240 : 340 + Math.random() * 180;
        this.splashes.push({
          s,
          life: maxLife,
          maxLife,
          maxScale: onWater ? 0.78 + Math.random() * 0.42 : 0.52 + Math.random() * 0.28,
          onWater,
        });
      }
    }

    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const sp = this.splashes[i]!;
      sp.life -= dt * speed;
      if (sp.life <= 0) {
        sp.s.visible = false;
        this.groundPool.push(sp.s);
        this.splashes.splice(i, 1);
        continue;
      }
      const p = 1 - sp.life / sp.maxLife;
      const easeOut = 1 - (1 - p) * (1 - p);
      sp.s.scale.set(0.18 + easeOut * sp.maxScale);
      const fadeIn = Math.min(1, p * 4);
      const fadeOut = 1 - p;
      sp.s.alpha = fadeIn * fadeOut * (sp.onWater ? 0.72 : 0.42) * Math.max(0.25, this.rainMix);
    }
  }

  // -------------------------------------------------------- 3. Layered Snowfall
  private updateSnow(
    ctx: WeatherFxContext,
    windX: number,
    gust: number,
    quality: number,
    speed: number,
  ): void {
    const { screenWidth: w, screenHeight: h, dt, time } = ctx;
    const areaCount = Math.round((w * h) / 8600);
    const want = this.snowMix > 0.02 ? Math.min(170, Math.max(20, Math.round(areaCount * quality * this.snowMix))) : 0;

    if (want > this.snowFlakes.length) {
      const texCrystal = this.sharedTex('fx|snow-crystal', (g) => {
        g.circle(0, 0, 3.2).fill({ color: 0xe6f4ff, alpha: 0.26 });
        for (let k = 0; k < 3; k++) {
          const a = (k * Math.PI) / 3;
          const dx = Math.cos(a) * 2.6;
          const dy = Math.sin(a) * 2.6;
          g.moveTo(-dx, -dy).lineTo(dx, dy).stroke({ color: 0xffffff, width: 0.9, alpha: 0.92, cap: 'round' });
        }
        g.circle(0, 0, 1.1).fill({ color: 0xffffff, alpha: 0.95 });
      }).tex;
      const texSoft = this.sharedTex('fx|snow-soft', (g) => {
        g.circle(0, 0, 3.0).fill({ color: 0xf0f8ff, alpha: 0.28 });
        g.circle(0, 0, 1.6).fill({ color: 0xffffff, alpha: 0.88 });
      }).tex;

      while (this.snowFlakes.length < want) {
        const foreground = Math.random() > 0.62;
        const s = this.allocSprite(this.screenFx, this.screenPool, foreground ? texCrystal : texSoft);
        const depth = foreground ? 1 : 0.6;
        const sc = foreground ? 0.85 + Math.random() * 0.55 : 0.5 + Math.random() * 0.4;
        s.scale.set(sc);
        const d: ScreenDrop = {
          s,
          x: Math.random() * w,
          y: Math.random() * h,
          vy: (0.032 + Math.random() * 0.036) * (foreground ? 1.25 : 0.85),
          vxBias: 0.7 + Math.random() * 0.6,
          phase: Math.random() * 6.28,
          depth,
          kind: 'snow',
        };
        s.position.set(d.x, d.y);
        this.snowFlakes.push(d);
      }
    }
    while (this.snowFlakes.length > want) {
      const d = this.snowFlakes.pop()!;
      d.s.visible = false;
      this.screenPool.push(d.s);
    }

    if (!this.snowFlakes.length) return;
    for (const d of this.snowFlakes) {
      const sway = Math.sin(time / 820 + d.phase) * 0.028 * d.depth;
      const driftX = (windX * 0.048 * (1 + gust * 0.65) + sway) * d.vxBias;
      d.y += d.vy * dt * speed;
      d.x += driftX * dt * speed;
      if (d.y > h + 12) {
        d.y = -12;
        d.x = Math.random() * w;
      }
      if (d.x < -14) d.x = w + 12;
      else if (d.x > w + 14) d.x = -12;
      d.s.position.set(d.x, d.y);
      d.s.rotation += 0.0007 * dt * (d.depth > 0.8 ? 1 : -1);
      d.s.alpha = this.snowMix * (0.48 + d.depth * 0.44);
    }
  }

  // -------------------------- 4. World-Space Isometric Winter Snow Drifts (Spindrift)
  private updateSnowDrifts(
    ctx: WeatherFxContext,
    windX: number,
    windY: number,
    gust: number,
    quality: number,
    speed: number,
  ): void {
    const { dt, worldBounds: b, time } = ctx;
    const maxDrifts = this.driftMix > 0.04 ? Math.round(28 * quality * this.driftMix) : 0;

    if (maxDrifts > 0 && this.drifts.length < maxDrifts) {
      this.driftAccum += dt * speed * this.driftMix;
      const interval = 210;
      const texDrift = this.sharedTex('fx|snow-drift', (g) => {
        // Multi-lobe silky translucent snow-drift wisp aligned to 2:1 isometric slope
        g.ellipse(0, 0, 34, 6.2).fill({ color: 0xeef7ff, alpha: 0.22 });
        g.ellipse(-10, -2, 22, 4.2).fill({ color: 0xf7fbff, alpha: 0.34 });
        g.ellipse(12, 1.5, 18, 3.6).fill({ color: 0xffffff, alpha: 0.28 });
        g.moveTo(-28, -1).quadraticCurveTo(0, -4.5, 28, 1.2)
          .stroke({ color: 0xffffff, width: 1.5, alpha: 0.36, cap: 'round' });
      }, 1).tex;

      let spawns = 0;
      while (this.driftAccum >= interval && this.drifts.length < maxDrifts && spawns < 3) {
        this.driftAccum -= interval;
        spawns++;
        const s = this.allocSprite(this.worldAir, this.airPool, texDrift);
        const spanW = Math.max(200, b.maxX - b.minX);
        const spanH = Math.max(200, b.maxY - b.minY);
        const x = b.minX + Math.random() * spanW;
        const y = b.minY + Math.random() * spanH;
        const baseScaleX = 0.8 + Math.random() * 1.15;
        const baseScaleY = 0.65 + Math.random() * 0.7;
        const maxLife = 2800 + Math.random() * 2400;
        s.position.set(x, y);
        s.scale.set(baseScaleX, baseScaleY);
        s.alpha = 0;
        this.drifts.push({
          s,
          x,
          y,
          speed: 0.055 + Math.random() * 0.05,
          phase: Math.random() * 6.28,
          life: maxLife,
          maxLife,
          baseScaleX,
          baseScaleY,
          baseAlpha: 0.32 + Math.random() * 0.34,
        });
      }
    }

    const isoAngle = Math.atan2(windY * 0.52, windX);
    for (let i = this.drifts.length - 1; i >= 0; i--) {
      const dr = this.drifts[i]!;
      dr.life -= dt * speed;
      if (dr.life <= 0 || this.driftMix <= 0.01) {
        dr.s.visible = false;
        this.airPool.push(dr.s);
        this.drifts.splice(i, 1);
        continue;
      }
      const boost = 0.75 + gust * 0.95;
      dr.x += windX * dr.speed * boost * dt * speed;
      dr.y += (windY * 0.52 * dr.speed * boost + Math.sin(time / 700 + dr.phase) * 0.008) * dt * speed;
      const p = 1 - dr.life / dr.maxLife;
      // Smooth sine arch fade-in and fade-out across the valley floor
      const envelope = Math.sin(p * Math.PI);
      const stretch = 1 + gust * 0.35 + Math.sin(time / 600 + dr.phase) * 0.08;
      dr.s.position.set(dr.x, dr.y);
      dr.s.rotation = isoAngle;
      dr.s.scale.set(dr.baseScaleX * stretch, dr.baseScaleY);
      dr.s.alpha = envelope * dr.baseAlpha * this.driftMix * (0.72 + gust * 0.45);
    }
  }

  // ------------------------- 5. World-Space Autumn Falling Leaves & Spring Petals
  private updateFoliage(
    ctx: WeatherFxContext,
    windX: number,
    gust: number,
    quality: number,
    speed: number,
  ): void {
    const { dt, worldBounds: b, forestTiles, time } = ctx;
    const activeMix = Math.max(this.leafMix, this.petalMix);
    const isAutumn = this.leafMix >= this.petalMix;
    const maxCount = activeMix > 0.03 ? Math.round((isAutumn ? 56 : 30) * quality * activeMix) : 0;

    if (maxCount > 0 && this.leaves.length < maxCount) {
      this.leafAccum += dt * speed * activeMix;
      const interval = isAutumn ? 115 : 180;
      let spawns = 0;

      while (this.leafAccum >= interval && this.leaves.length < maxCount && spawns < 3) {
        this.leafAccum -= interval;
        spawns++;
        const kind: 'leaf' | 'petal' = isAutumn ? 'leaf' : 'petal';
        const tex =
          kind === 'leaf'
            ? this.leafTexture(Math.floor(Math.random() * LEAF_COLORS.length))
            : this.petalTexture(Math.floor(Math.random() * PETAL_COLORS.length));

        let sx = 0;
        let sy = 0;
        let fromForest = false;

        // Spawn ~50% of autumn leaves & petals near visible forest canopies so they visibly detach from trees
        if (forestTiles.length > 0 && Math.random() < 0.5) {
          for (let tries = 0; tries < 3; tries++) {
            const pick = forestTiles[Math.floor(Math.random() * forestTiles.length)]!;
            const fx = isoX(pick[0] + Math.random(), pick[1] + Math.random());
            const fy = isoY(pick[0] + Math.random(), pick[1] + Math.random()) - 18 - Math.random() * 24;
            if (fx >= b.minX && fx <= b.maxX && fy >= b.minY && fy <= b.maxY) {
              sx = fx;
              sy = fy;
              fromForest = true;
              break;
            }
          }
        }
        if (!fromForest) {
          sx = b.minX + Math.random() * (b.maxX - b.minX);
          sy = b.minY + Math.random() * (b.maxY - b.minY) - 24;
        }

        const s = this.allocSprite(this.worldAir, this.airPool, tex);
        const baseScale = kind === 'leaf' ? 0.72 + Math.random() * 0.45 : 0.65 + Math.random() * 0.35;
        const maxLife = 3600 + Math.random() * 2600;
        s.position.set(sx, sy);
        s.scale.set(baseScale);
        s.alpha = 0;
        this.leaves.push({
          s,
          x: sx,
          y: sy,
          vy: kind === 'leaf' ? 0.015 + Math.random() * 0.014 : 0.011 + Math.random() * 0.01,
          swayPhase: Math.random() * 6.28,
          swayAmp: 0.022 + Math.random() * 0.022,
          flutterPhase: Math.random() * 6.28,
          flutterRate: 0.0028 + Math.random() * 0.0022,
          rotBase: Math.random() * 6.28,
          life: maxLife,
          maxLife,
          baseScale,
          kind,
        });
      }
    }

    for (let i = this.leaves.length - 1; i >= 0; i--) {
      const lf = this.leaves[i]!;
      const mixForKind = lf.kind === 'leaf' ? this.leafMix : this.petalMix;
      lf.life -= dt * speed;
      if (lf.life <= 0 || mixForKind <= 0.01) {
        lf.s.visible = false;
        this.airPool.push(lf.s);
        this.leaves.splice(i, 1);
        continue;
      }
      const p = 1 - lf.life / lf.maxLife;
      const sway = Math.sin(time / 540 + lf.swayPhase) * lf.swayAmp;
      const lift = Math.cos(time / 480 + lf.flutterPhase) * 0.006 * (1 + gust);
      lf.x += (windX * 0.028 * (0.8 + gust * 0.9) + sway) * dt * speed;
      lf.y += Math.max(0.004, lf.vy - lift) * dt * speed;

      // 3D tumble illusion: leaf flips smoothly edge-on as it glides down
      const flip = Math.cos(time * lf.flutterRate + lf.flutterPhase);
      const scaleX = lf.baseScale * (0.28 + Math.abs(flip) * 0.72) * (flip < 0 ? -1 : 1);
      const rot = lf.rotBase + Math.sin(time / 420 + lf.swayPhase) * 0.75 + p * 2.2;
      const fadeIn = Math.min(1, p * 5);
      const fadeOut = Math.min(1, (1 - p) * 3.5);

      lf.s.position.set(lf.x, lf.y);
      lf.s.scale.set(scaleX, lf.baseScale);
      lf.s.rotation = rot;
      lf.s.alpha = fadeIn * fadeOut * mixForKind * (lf.kind === 'leaf' ? 0.92 : 0.8);
    }
  }

  private leafTexture(variant: number): Texture {
    const [base, hi] = LEAF_COLORS[variant % LEAF_COLORS.length]!;
    return this.sharedTex(`fx|leaf-${variant}`, (g) => {
      // Curved maple/birch autumn leaf with warm sunlit lobe & central vein
      g.poly([-4.2, 0.2, -1.2, -2.5, 2.2, -1.8, 4.4, 0, 1.8, 2.2, -1.6, 2.1]).fill(base);
      g.poly([-2.8, -0.2, -0.6, -2.0, 2.1, -1.2, 3.2, -0.1, 0.2, 0.2]).fill({ color: hi, alpha: 0.72 });
      g.moveTo(-4.8, 0.3).lineTo(3.4, -0.1).stroke({ color: 0x5c2d12, width: 0.75, alpha: 0.65 });
    }).tex;
  }

  private petalTexture(variant: number): Texture {
    const [base, hi] = PETAL_COLORS[variant % PETAL_COLORS.length]!;
    return this.sharedTex(`fx|petal-${variant}`, (g) => {
      g.ellipse(0, 0, 3.1, 1.9).fill(base);
      g.ellipse(-0.6, -0.4, 1.7, 1.0).fill({ color: hi, alpha: 0.85 });
    }).tex;
  }
}
