import { Container, Graphics } from 'pixi.js';
import type { Season } from '../core/time';
import type { Province, Tile } from '../core/types';
import { HEIGHT_PX } from '../data/balance';
import { NEIGHBORS4, tileAt } from '../systems/grid';
import { isoX, isoY, shade } from './iso';
import { COLORS } from './palette';
import { markPerson } from './people';
import { boatBuoyancy } from './naturePhysics';

/**
 * Rich beach and lake life:
 *  - Summer sunbathers on striped beach loungers/towels beneath multi-panel umbrellas,
 *    kids' sandcastles and colourful beach balls;
 *  - Animated swimmers splashing with concentric expanding water ripples;
 *  - Detailed sailboats with shaded hulls, billowing sails, rigging and trailing V-wakes;
 *  - Graceful white swans & mallard ducks gliding serenely on lakes in spring/summer/autumn.
 */

const UMBRELLAS = [0xc94238, 0x2c6da4, 0xd99e32, 0x3b8662, 0xa84b6e, 0xd86b3a];
const SKINS = [0xf2cbb0, 0xe8b896, 0xd49c74, 0xc3845d];
const SWIMSUITS = [0xd8463e, 0x2f74b5, 0x35966a, 0xdf9f32, 0x7e4c8a];

const isWater = (t: Tile | undefined): boolean => !!t && (t.terrain === 'water' || t.terrain === 'lake') && !t.road;

/** Finds sandy shoreline tiles, shallows, and open water tiles. */
export function shoreTiles(p: Province): { beach: [number, number][]; shallows: [number, number][]; open: [number, number][] } {
  const beach: [number, number][] = [];
  const shallows: [number, number][] = [];
  const open: [number, number][] = [];
  for (let y = 0; y < p.height; y++) {
    for (let x = 0; x < p.width; x++) {
      const t = tileAt(p, x, y);
      if (!t || t.buildingId || t.road) continue;
      if (t.terrain === 'sand' && NEIGHBORS4.some(([dx, dy]) => isWater(tileAt(p, x + dx, y + dy)))) {
        beach.push([x, y]);
      } else if (isWater(t)) {
        const nearSand = NEIGHBORS4.some(([dx, dy]) => tileAt(p, x + dx, y + dy)?.terrain === 'sand');
        if (nearSand) shallows.push([x, y]);
        else if (NEIGHBORS4.every(([dx, dy]) => isWater(tileAt(p, x + dx, y + dy)))) open.push([x, y]);
      }
    }
  }
  return { beach, shallows, open };
}

interface Swimmer {
  c: Container;
  g: Graphics;
  x: number;
  y: number;
  phase: number;
  skin: number;
  cap: number;
}

interface Sailboat {
  c: Container;
  g: Graphics;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  angle: number;
  speed: number;
  hull: number;
  sail: number;
}

interface Waterfowl {
  c: Container;
  g: Graphics;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  angle: number;
  speed: number;
  swan: boolean;
  phase: number;
}

export class WaterLife {
  private readonly host: Container;
  private beach: Container[] = [];
  private swimmers: Swimmer[] = [];
  private boats: Sailboat[] = [];
  private fowl: Waterfowl[] = [];
  private tilesRef: readonly Tile[] | null = null;
  private modeKey = '';
  private spots = { beach: [] as [number, number][], shallows: [] as [number, number][], open: [] as [number, number][] };
  private time = 0;
  private tint = 0xffffff;

  constructor(host: Container) {
    this.host = host;
  }

  /** Total active beach-goers, swimmers, sailboats and lake waterfowl (for tests/stats). */
  get count(): number {
    return this.beach.length + this.swimmers.length + this.boats.length + this.fowl.length;
  }

  setTint(tint: number): void {
    this.tint = tint;
    for (const c of this.beach) c.tint = tint;
    for (const s of this.swimmers) s.c.tint = tint;
    for (const b of this.boats) b.c.tint = tint;
    for (const f of this.fowl) f.c.tint = tint;
  }

  update(p: Province, tiles: readonly Tile[], season: Season, hour: number, rain: boolean, dt: number, moving: boolean): void {
    if (tiles !== this.tilesRef) {
      this.tilesRef = tiles;
      this.spots = shoreTiles(p);
      this.modeKey = '';
    }
    const warm = season === 'summer' && !rain && hour >= 9 && hour < 19;
    const mild = (season === 'spring' || season === 'summer' || season === 'autumn') && !rain && hour >= 7 && hour < 20;
    const key = `${warm ? 1 : 0}|${mild ? 1 : 0}|${season}`;
    if (key !== this.modeKey) {
      this.modeKey = key;
      this.rebuild(p, warm, mild);
    }
    if (!moving) return;
    this.time += dt;

    for (const s of this.swimmers) {
      const t = this.time / 340 + s.phase;
      const sx = s.x + Math.sin(t * 0.28) * 0.24;
      const sy = s.y + Math.cos(t * 0.22) * 0.2;
      s.c.position.set(isoX(sx, sy), isoY(sx, sy));
      s.c.zIndex = sx + sy + 0.02;
      drawSwimmer(s.g, t, s.skin, s.cap);
    }

    const weather = rain ? 'rain' : 'clear';
    const timeSec = this.time / 1000;
    for (const b of this.boats) {
      b.angle += (dt / 1000) * b.speed;
      const fx = b.cx + Math.cos(b.angle) * b.rx;
      const fy = b.cy + Math.sin(b.angle) * b.ry;
      const dx = -Math.sin(b.angle) * b.rx;
      const dy = Math.cos(b.angle) * b.ry;
      const onLake = tileAt(p, Math.floor(fx), Math.floor(fy))?.terrain === 'lake';
      const buoy = boatBuoyancy(fx, fy, timeSec, onLake, weather);
      const facing = dx - dy < 0 ? -1 : 1;
      b.c.position.set(isoX(fx, fy), isoY(fx, fy) + buoy.heaveY);
      b.c.scale.x = facing;
      b.c.rotation = buoy.pitchRad * facing;
      b.c.zIndex = fx + fy + 0.05;
    }

    for (const f of this.fowl) {
      f.angle += (dt / 1000) * f.speed;
      const fx = f.cx + Math.cos(f.angle) * f.rx;
      const fy = f.cy + Math.sin(f.angle) * f.ry;
      const dx = -Math.sin(f.angle) * f.rx;
      const dy = Math.cos(f.angle) * f.ry;
      const buoy = boatBuoyancy(fx, fy, timeSec, true, weather);
      const facing = dx - dy < 0 ? -1 : 1;
      f.c.position.set(isoX(fx, fy), isoY(fx, fy) + buoy.heaveY * 0.55);
      f.c.scale.x = facing;
      f.c.rotation = buoy.pitchRad * 0.45 * facing;
      f.c.zIndex = fx + fy + 0.03;
      drawWaterfowl(f.g, f.swan, this.time / 480 + f.phase);
    }
  }

  private rebuild(p: Province, warm: boolean, mild: boolean): void {
    this.clear();
    if (warm) {
      // Beach umbrellas, loungers, sunbathers, beach balls & sandcastles along sandy coast
      const step = Math.max(1, Math.floor(this.spots.beach.length / 10));
      for (let i = 0; i < this.spots.beach.length && this.beach.length < 10; i += step) {
        const [x, y] = this.spots.beach[i]!;
        const c = new Container();
        const g = new Graphics();
        const col = UMBRELLAS[i % UMBRELLAS.length]!;
        const skin = SKINS[i % SKINS.length]!;
        const suit = SWIMSUITS[(i + 2) % SWIMSUITS.length]!;
        drawBeachSpot(g, col, skin, suit, i);
        c.addChild(g);
        c.position.set(isoX(x + 0.5, y + 0.5), isoY(x + 0.5, y + 0.5) - (tileAt(p, x, y)?.height ?? 0) * HEIGHT_PX);
        c.zIndex = x + y + 0.04;
        c.tint = this.tint;
        markPerson(c, { kind: 'citizen', index: i * 5 + 3 }, 'Plajda güneşleniyor ve dinleniyor', 26);
        this.host.addChild(c);
        this.beach.push(c);
      }
      // Animated swimmers in sandy shallows
      const swimStep = Math.max(1, Math.floor(this.spots.shallows.length / 6));
      for (let i = 0; i < this.spots.shallows.length && this.swimmers.length < 6; i += swimStep) {
        const [x, y] = this.spots.shallows[i]!;
        const c = new Container();
        const g = new Graphics();
        const skin = SKINS[(i + 1) % SKINS.length]!;
        const cap = UMBRELLAS[(i + 2) % UMBRELLAS.length]!;
        drawSwimmer(g, i, skin, cap);
        c.addChild(g);
        c.position.set(isoX(x + 0.5, y + 0.5), isoY(x + 0.5, y + 0.5));
        c.zIndex = x + y + 0.02;
        c.tint = this.tint;
        markPerson(c, { kind: 'citizen', index: i * 7 + 11 }, 'Sığ sularda yüzüyor', 24);
        this.host.addChild(c);
        this.swimmers.push({ c, g, x: x + 0.5, y: y + 0.5, phase: i * 1.4, skin, cap });
      }
    }

    if (mild && this.spots.open.length >= 2) {
      // Detailed sailboats cruising open coastal / lake waters
      const wantBoats = Math.min(4, Math.floor(this.spots.open.length / 6) + 1);
      for (let i = 0; i < wantBoats; i++) {
        const [x, y] = this.spots.open[Math.floor(((i + 0.5) * this.spots.open.length) / wantBoats)]!;
        const c = new Container();
        const g = new Graphics();
        const hull = [0x264866, 0x8b3a2e, 0xf2f4f6, 0x35624f][i % 4]!;
        const sail = [0xfcfbf7, 0xf7e7c8, 0xf3f7fc, 0xfff8e6][i % 4]!;
        drawSailboat(g, hull, sail, i);
        c.addChild(g);
        c.position.set(isoX(x + 0.5, y + 0.5), isoY(x + 0.5, y + 0.5));
        c.zIndex = x + y + 0.05;
        c.tint = this.tint;
        this.host.addChild(c);
        this.boats.push({
          c,
          g,
          cx: x + 0.5,
          cy: y + 0.5,
          rx: 1.0 + (i % 2) * 0.55,
          ry: 0.8 + ((i + 1) % 2) * 0.45,
          angle: i * 1.9,
          speed: 0.2 + (i % 3) * 0.05,
          hull,
          sail,
        });
      }

      // Graceful swans & ducks gliding gently across lakes & quiet shallows
      const fowlPool = this.spots.shallows.length ? this.spots.shallows : this.spots.open;
      const wantFowl = Math.min(5, Math.max(2, Math.floor(fowlPool.length / 4)));
      for (let i = 0; i < wantFowl && i < fowlPool.length; i++) {
        const [x, y] = fowlPool[Math.floor(((i + 0.35) * fowlPool.length) / wantFowl)]!;
        const c = new Container();
        const g = new Graphics();
        const swan = i % 2 === 0;
        drawWaterfowl(g, swan, i);
        c.addChild(g);
        c.position.set(isoX(x + 0.5, y + 0.5), isoY(x + 0.5, y + 0.5));
        c.zIndex = x + y + 0.03;
        c.tint = this.tint;
        this.host.addChild(c);
        this.fowl.push({
          c,
          g,
          cx: x + 0.5,
          cy: y + 0.5,
          rx: 0.42 + (i % 2) * 0.25,
          ry: 0.34 + ((i + 1) % 2) * 0.2,
          angle: i * 2.1,
          speed: 0.14 + (i % 3) * 0.04,
          swan,
          phase: i * 1.3,
        });
      }
    }
  }

  private clear(): void {
    for (const c of this.beach) c.destroy({ children: true });
    for (const s of this.swimmers) s.c.destroy({ children: true });
    for (const b of this.boats) b.c.destroy({ children: true });
    for (const f of this.fowl) f.c.destroy({ children: true });
    this.beach = [];
    this.swimmers = [];
    this.boats = [];
    this.fowl = [];
  }

  destroy(): void {
    this.clear();
  }
}

/** Realistic beach scene: striped sun-lounger/towel, shaded sunbather, multi-panel umbrella & beach toys. */
function drawBeachSpot(g: Graphics, color: number, skin: number, suit: number, variant: number): void {
  // Soft umbrella & lounger shadows on warm sand
  g.ellipse(4.5, 2.5, 11.5, 5.2).fill({ color: COLORS.shadow, alpha: 0.19 });

  // Striped beach towel / wooden sun-lounger
  g.poly([-12, 2.5, -1, -3.2, 6, 0.2, -5, 6.0]).fill(0xf7f2e4);
  g.poly([-9.2, 1.0, -3.4, -1.9, 3.6, 1.5, -2.2, 4.5]).fill(shade(color, 1.15));
  g.poly([-11.5, 2.3, -10.0, 1.5, -3.0, 4.9, -4.5, 5.8]).fill(color);

  // Realistic reclining sunbather (legs, swimwear, torso, arms, head with sunglasses)
  g.moveTo(-6.2, 2.4).lineTo(-2.2, 0.4).stroke({ color: skin, width: 1.8, cap: 'round' });
  g.moveTo(-5.2, 3.6).lineTo(-1.2, 1.6).stroke({ color: skin, width: 1.8, cap: 'round' });
  g.poly([-2.4, 0.2, 1.2, -1.4, 2.8, -0.3, -0.8, 1.6]).fill(suit);
  g.moveTo(-0.5, 0.8).lineTo(2.0, -0.4).stroke({ color: skin, width: 2.3, cap: 'round' });
  g.circle(3.1, -1.0, 1.65).fill(skin);
  g.ellipse(3.6, -1.4, 1.35, 0.9).fill(variant % 2 === 0 ? 0x3b291e : 0xa67a3e);
  g.rect(2.3, -1.3, 1.3, 0.45).fill(0x1a1e24); // sunglasses

  // Beach ball or sandcastle beside the towel
  if (variant % 2 === 0) {
    g.ellipse(9.0, 4.8, 2.2, 1.0).fill({ color: COLORS.shadow, alpha: 0.18 });
    g.circle(9.0, 3.4, 2.1).fill(0xffffff);
    g.poly([9.0, 1.3, 10.8, 2.8, 9.0, 5.4]).fill(0xe64938);
    g.poly([9.0, 1.3, 7.2, 2.8, 9.0, 5.4]).fill(0x2f82d6);
  } else {
    // Mini sandcastle with tiny red pennant
    g.poly([6.5, 5.2, 8.2, 1.8, 11.4, 1.8, 13.0, 5.2]).fill(0xdcc292);
    g.poly([9.8, 1.8, 11.4, 1.8, 13.0, 5.2, 9.8, 5.2]).fill(0xc2a572);
    g.moveTo(9.8, 1.8).lineTo(9.8, -1.8).stroke({ color: 0x6b4728, width: 0.65 });
    g.poly([9.8, -1.8, 12.2, -1.0, 9.8, -0.2]).fill(0xd93832);
  }

  // Tall wooden beach umbrella pole & multi-panel domed striped canopy
  g.moveTo(-5.5, 1.0).lineTo(-3.6, -13.2).stroke({ color: 0x7c5a38, width: 1.25 });
  const ux = -3.6, uy = -13.2;
  g.ellipse(ux, uy + 1.2, 9.8, 5.2).fill(shade(color, 0.72));
  g.ellipse(ux, uy, 10.0, 5.0).fill(color);
  // Alternating crisp white radial umbrella panels
  g.poly([ux, uy - 2.6, ux - 9.4, uy - 0.2, ux - 5.2, uy + 3.8]).fill(0xfaf7f0);
  g.poly([ux, uy - 2.6, ux + 9.4, uy - 0.2, ux + 5.2, uy + 3.8]).fill(0xfaf7f0);
  g.poly([ux, uy - 2.6, ux + 2.4, uy - 4.7, ux - 2.4, uy - 4.7]).fill(0xfaf7f0);
  g.circle(ux, uy - 2.6, 0.9).fill(0xd8c8a6);
}

/** Animated swimmer with concentric expanding ripple rings, swim cap and alternating freestyle strokes. */
function drawSwimmer(g: Graphics, t: number, skin: number, cap: number): void {
  g.clear();
  const r1 = 3.2 + ((t * 2.2) % 5.5);
  const r2 = 3.2 + (((t * 2.2) + 2.75) % 5.5);
  const a1 = Math.max(0, 0.58 * (1 - (r1 - 3.2) / 5.5));
  const a2 = Math.max(0, 0.58 * (1 - (r2 - 3.2) / 5.5));
  g.ellipse(0, 0.5, r1, r1 * 0.48).stroke({ color: 0xeefbff, width: 1.05, alpha: a1 });
  g.ellipse(0, 0.5, r2, r2 * 0.48).stroke({ color: 0xd9f4fc, width: 0.9, alpha: a2 });

  // Kicking feet splash behind swimmer
  const kick = Math.sin(t * 2.4) * 1.4;
  g.circle(-5.2, 0.8 + kick * 0.3, 1.35).fill({ color: 0xf4fcff, alpha: 0.65 });
  g.circle(-6.8, 0.4 - kick * 0.3, 0.95).fill({ color: 0xffffff, alpha: 0.45 });

  // Submerged shoulders & alternating swimming arms
  g.ellipse(-0.6, 0.2, 3.0, 1.4).fill({ color: shade(skin, 0.9), alpha: 0.9 });
  const arm = Math.sin(t * 1.4);
  g.moveTo(0.8, -0.4).lineTo(3.8 + arm * 1.6, -1.6 + Math.abs(arm) * 1.1)
    .stroke({ color: skin, width: 1.5, cap: 'round' });
  g.moveTo(0.4, 0.8).lineTo(3.0 - arm * 1.4, 1.8)
    .stroke({ color: shade(skin, 0.85), width: 1.35, cap: 'round' });

  // Head & bright swim cap
  g.circle(1.9, -0.4, 1.55).fill(skin);
  g.ellipse(1.6, -1.0, 1.55, 0.95).fill(cap);
}

/** Realistic pleasure sailboat with contoured hull, teak deck, mast stays, billowing shaded sails & foam wake. */
function drawSailboat(g: Graphics, hull: number, sail: number, idx: number): void {
  // Trailing V-wake foam on the water
  g.poly([-5.5, 0.2, -19.5, -4.6, -18.0, -1.8, -8.0, 0.8]).fill({ color: 0xeaf8fd, alpha: 0.34 });
  g.poly([-5.5, 1.4, -18.5, 5.2, -17.0, 2.5, -8.0, 1.2]).fill({ color: 0xeaf8fd, alpha: 0.34 });
  g.moveTo(-6, 0.4).lineTo(-18, -3.8).stroke({ color: 0xf7fdff, width: 1.15, alpha: 0.65 });
  g.moveTo(-6, 1.2).lineTo(-17, 4.4).stroke({ color: 0xf7fdff, width: 1.15, alpha: 0.65 });
  // Reflection shadow on water
  g.ellipse(0.5, 2.0, 8.6, 2.7).fill({ color: 0x0f2d44, alpha: 0.28 });

  // Sculpted hull with waterline stripe & wooden foredeck
  g.poly([-8.2, -1.6, 9.6, -1.6, 6.8, 2.2, -6.2, 2.2]).fill(hull);
  g.poly([-7.2, 0.6, 8.0, 0.6, 6.8, 2.2, -6.2, 2.2]).fill(shade(hull, 0.72));
  g.moveTo(-7.6, -1.4).lineTo(9.0, -1.4).stroke({ color: 0xf2eee4, width: 0.85 });
  g.poly([-5.0, -1.6, 6.8, -1.6, 4.5, -2.5, -4.0, -2.5]).fill(0xc49c68);

  // Mast, boom & stays
  g.moveTo(0.2, -2.4).lineTo(0.2, -19.2).stroke({ color: 0x7b838b, width: 1.05 });
  g.moveTo(0.2, -18.8).lineTo(8.8, -1.7).stroke({ color: 0x9aa4ae, width: 0.4, alpha: 0.7 });
  g.moveTo(0.2, -4.0).lineTo(-6.8, -4.0).stroke({ color: 0x6c747c, width: 0.85 });

  // Billowing mainsail & jib with soft sunlight shading
  g.poly([0.8, -18.2, 8.4, -4.2, 4.2, -4.0, 0.8, -4.2]).fill(sail);
  g.poly([0.8, -18.2, 5.2, -10.8, 3.6, -4.1, 0.8, -4.2]).fill({ color: 0xdce6f0, alpha: 0.42 });
  g.poly([-0.4, -16.8, -0.4, -4.2, -6.6, -4.2, -4.0, -10.2]).fill(shade(sail, 0.94));
  // Tiny colourful club pennant at masthead
  g.poly([0.2, -19.2, 2.8, -18.5, 0.2, -17.8]).fill(UMBRELLAS[idx % UMBRELLAS.length]!);
}

/** Graceful white mute swan or mallard duck gliding gently with water ripples. */
function drawWaterfowl(g: Graphics, swan: boolean, phase: number): void {
  g.clear();
  const ripple = 3.2 + (Math.sin(phase) + 1) * 1.4;
  // Soft concentric ripple trail
  g.ellipse(-1.4, 0.8, ripple * 1.35, ripple * 0.52).stroke({ color: 0xe6f8fc, width: 0.85, alpha: 0.45 });
  g.ellipse(0, 1.0, swan ? 4.4 : 3.2, 1.4).fill({ color: 0x102e44, alpha: 0.24 });

  if (swan) {
    // Graceful white swan body, raised folded wing plumage, S-curved neck & orange beak
    g.ellipse(-0.4, -0.5, 3.9, 2.0).fill(0xfafbfc);
    g.poly([-3.8, -1.0, -5.8, -2.5, -2.6, -2.2]).fill(0xf0f4f8); // upturned tail
    g.ellipse(-0.9, -1.6, 2.8, 1.35).fill(0xeef3f7); // arched folded wings
    g.moveTo(2.4, -0.8).quadraticCurveTo(4.0, -3.4, 2.8, -5.8)
      .stroke({ color: 0xfdfefe, width: 1.55, cap: 'round' });
    g.circle(3.1, -6.1, 1.05).fill(0xfdfefe);
    g.poly([3.9, -6.2, 5.4, -5.7, 3.9, -5.4]).fill(0xe87b22);
    g.circle(3.5, -6.2, 0.25).fill(0x1b1a18);
  } else {
    // Mallard duck with emerald-green head, warm brown breast & folded wing
    g.ellipse(-0.3, -0.4, 2.9, 1.55).fill(0x8e7c6a);
    g.ellipse(-0.8, -1.0, 2.0, 0.95).fill(0x6d5d4e);
    g.circle(1.9, -1.0, 1.2).fill(0x6e3f28); // chestnut breast
    g.moveTo(2.1, -1.4).lineTo(2.6, -3.3).stroke({ color: 0x246b4b, width: 1.45, cap: 'round' });
    g.circle(2.8, -3.6, 1.05).fill(0x216446);
    g.poly([3.7, -3.7, 5.0, -3.3, 3.7, -3.0]).fill(0xe4b830);
    g.circle(3.1, -3.8, 0.22).fill(0x181614);
  }
}
