import type { Graphics } from 'pixi.js';
import { junctionKind } from './roadGeometry';
import type { PavedLinks } from './roadGeometry';
import type { RoadType, TerrainId } from '../core/types';
import { COLORS } from './palette';
import type { SeasonPalette } from './palette';
import { P, shade } from './iso';
import { drawCityCar } from './trafficSprites';
import type { Pt } from './iso';

/**
 * Terrain props, villagers and flags. Buildings live in ./arch (culture-aware kit).
 * Procedural, original art. Every sprite is drawn with vector primitives in
 * local tile space, so the atlas names (building id + level) stay stable when hand-made sprites
 * replace them later. See docs/ART_GUIDE.md for the asset specification.
 */

const line = (g: Graphics, a: Pt, b: Pt, color: number, width = 1.5, alpha = 1): void => {
  g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke({ color, width, alpha });
};

export function drawFlag(g: Graphics, phase: number, color: number): void {
  g.clear();
  line(g, [0, 0], [0, -16], 0x4a3a2a, 1.5);
  const w1 = Math.sin(phase) * 1.5;
  const w2 = Math.sin(phase + 1.2) * 2;
  g.poly([0, -16, 7, -15 + w1, 14, -13 + w2, 7, -9 + w1, 0, -9]).fill(color);
}

// ---------------------------------------------------------------- terrain props

export function drawTree(g: Graphics, pal: SeasonPalette, kind: number, scale: number): void {
  g.ellipse(0, 0, 9 * scale, 4 * scale).fill({ color: COLORS.shadow, alpha: 0.18 });
  if (kind % 2 === 0) {
    // conifer
    g.rect(-1.5 * scale, -8 * scale, 3 * scale, 8 * scale).fill(COLORS.trunk);
    for (let i = 0; i < 3; i++) {
      const y = -6 * scale - i * 8 * scale;
      const w = (11 - i * 2.5) * scale;
      const top = y - 13 * scale;
      const foliage = shade(pal.pine, 0.88 + i * 0.12);
      g.poly([-w, y - scale, -w * 0.35, y, w * 0.35, y + scale, w, y, w * 0.54, y - 4 * scale, 0, top]).fill(foliage);
      g.poly([-w, y - scale, 0, top, -w * 0.28, y - scale, -w * 0.6, y - 3 * scale]).fill(shade(foliage, 1.24));
      g.poly([0, top, w, y, w * 0.28, y - scale]).fill(shade(foliage, 0.73));
      if (pal.snow)
        g.poly([-w * 0.45, y - 7 * scale, w * 0.45, y - 7 * scale, 0, y - 13 * scale]).fill(0xf7fafc);
    }
  } else {
    g.rect(-2 * scale, -12 * scale, 4 * scale, 12 * scale).fill(COLORS.trunk);
    if (pal.snow) {
      line(g, [0, -12 * scale], [-7 * scale, -22 * scale], COLORS.trunk, 1.5 * scale);
      line(g, [0, -12 * scale], [6 * scale, -23 * scale], COLORS.trunk, 1.5 * scale);
      line(g, [0, -14 * scale], [0, -26 * scale], COLORS.trunk, 1.5 * scale);
      g.ellipse(-4 * scale, -21 * scale, 4 * scale, 1.6 * scale).fill(0xf7fafc);
      g.ellipse(4 * scale, -23 * scale, 4 * scale, 1.6 * scale).fill(0xf7fafc);
    } else {
      const c = pal.leaf[kind % pal.leaf.length]!;
      g.ellipse(1.5 * scale, -17 * scale, 12 * scale, 8 * scale).fill(shade(c, 0.64));
      g.ellipse(6 * scale, -21 * scale, 7.6 * scale, 7 * scale).fill(shade(c, 0.79));
      g.ellipse(-5 * scale, -20 * scale, 7.8 * scale, 7 * scale).fill(shade(c, 0.92));
      g.ellipse(-0.5 * scale, -25 * scale, 8.8 * scale, 8.1 * scale).fill(c);
      g.ellipse(-4 * scale, -27 * scale, 5.3 * scale, 3.7 * scale).fill(shade(c, 1.15));
      g.ellipse(1.4 * scale, -29 * scale, 3.2 * scale, 2.1 * scale).fill(shade(c, 1.12));
      line(g, [0, -4 * scale], [-1.1 * scale, -12 * scale], shade(COLORS.trunk, 1.25), scale);
    }
  }
}

export function drawStump(g: Graphics): void {
  g.ellipse(0, -1, 4, 2).fill(COLORS.trunk);
  g.rect(-4, -4, 8, 3).fill(COLORS.trunk);
  g.ellipse(0, -4, 4, 2).fill(0xe0bd86);
}

export function drawRocks(g: Graphics, variant: number, rich: boolean): void {
  g.ellipse(0, 0, 18, 7).fill({ color: COLORS.shadow, alpha: 0.16 });
  const rock = (x: number, y: number, w: number, h: number, c: number): void => {
    g.poly([
      x - w,
      y,
      x - w * 0.6,
      y - h,
      x + w * 0.3,
      y - h * 1.15,
      x + w,
      y - h * 0.35,
      x + w * 0.8,
      y,
    ]).fill(c);
    g.poly([x - w, y, x - w * 0.6, y - h, x - w * 0.1, y - h * 0.5, x - w * 0.2, y]).fill(shade(c, 1.15));
  };
  if (!rich) {
    rock(-6, 2, 5, 4, COLORS.rockDark);
    rock(7, 3, 4, 3, COLORS.rock);
    return;
  }
  rock(-8 + variant, 1, 10, 13, COLORS.rock);
  rock(8, 3, 9, 9 + variant, COLORS.rockDark);
  rock(-1, 6, 6, 5, 0xb5bac0);
}

/** Neighbour heights needed to draw a tile's visible cliff faces (front-left, front-right) and depth shading. */
export interface TileContext {
  height: number;
  /** Height of the tile in front-left (x, y+1); -1 = map edge. */
  frontLeft: number;
  /** Height of the tile in front-right (x+1, y); -1 = map edge. */
  frontRight: number;
  /** Streets or buildings on or below the step: draw a stone retaining wall instead of earth. */
  urban?: boolean;
  /** Higher neighbour behind-left (x-1, y) or behind-right (x, y-1) casts subtle base AO shadow. */
  backLeftHigher?: boolean;
  backRightHigher?: boolean;
  /** Shoreline edges touching land/sand (for shallow turquoise coastal water rim). */
  coastNegX?: boolean;
  coastNegY?: boolean;
  coastPosX?: boolean;
  coastPosY?: boolean;
  /** Distance from shore: 0 = shoreline shallow, 1 = mid-coastal, 2 = deep open water. */
  waterDepth?: number;
}

const LEVEL = 12;

function cliffColor(terrain: TerrainId, urban = false): number {
  if (terrain === 'terrace' || (urban && terrain !== 'rocky' && terrain !== 'mountain' && terrain !== 'stone')) return 0xa9a497;
  if (terrain === 'rocky' || terrain === 'mountain' || terrain === 'stone') return 0x7b766b;
  return 0x8a6a45;
}

/** One ground tile at its elevation: top diamond with seasonal colour and texture, cliffs, road. */
export function drawGroundTile(
  g: Graphics,
  x: number,
  y: number,
  terrain: TerrainId,
  variant: number,
  road: boolean,
  pal: SeasonPalette,
  ctx: TileContext = { height: 0, frontLeft: 0, frontRight: 0 },
  roadType: RoadType = 'dirt',
  detail = 2,
  paved = false,
  pavedLinks: PavedLinks = { negX: false, posX: false, negY: false, posY: false },
  bridgeAlongY = false,
  bridgeEnds: BridgeEnds = NO_BRIDGE_ENDS,
): void {
  const h = ctx.height;
  const z = h * LEVEL;
  const ox = (x - y) * 32;
  const oy = (x + y) * 16 - z;
  const edge = (to: number): number => (to < 0 ? -20 / LEVEL : to);
  const fl = edge(ctx.frontLeft);
  const fr = edge(ctx.frontRight);
  const grass = pal.grass[(variant + ((x + y) & 1) * 2) % pal.grass.length]!;

  // Sloped cliff faces & talus aprons so highlands blend organically instead of looking like flat stacked blocks
  if (fl < h) {
    const drop = (h - fl) * LEVEL;
    const c = cliffColor(terrain, ctx.urban);
    const pts = [ox - 32, oy + 16, ox, oy + 32, ox, oy + 32 + drop, ox - 32, oy + 16 + drop];
    g.poly(pts).fill(c);
    if ((terrain === 'mountain' || terrain === 'rocky' || terrain === 'hill') && ctx.frontLeft >= 0 && !ctx.urban) {
      // Diagonal talus / scree buttresses softening the elevation step
      const scree = terrain === 'hill' ? shade(grass, 0.84) : shade(c, 0.92);
      g.poly([ox - 32, oy + 16, ox - 14, oy + 25, ox - 4, oy + 32 + drop, ox - 32, oy + 16 + drop]).fill(scree);
      g.poly([ox - 18, oy + 23, ox, oy + 32, ox, oy + 32 + drop, ox - 24, oy + 20 + drop]).fill(shade(c, 0.78));
    }
    if (detail >= 1) cliffTexture(g, ox - 32, oy + 16, ox, oy + 32, drop, ctx.urban ? 'terrace' : terrain, c);
  }
  if (fr < h) {
    const drop = (h - fr) * LEVEL;
    const c = shade(cliffColor(terrain, ctx.urban), 0.78);
    const pts = [ox, oy + 32, ox + 32, oy + 16, ox + 32, oy + 16 + drop, ox, oy + 32 + drop];
    g.poly(pts).fill(c);
    if ((terrain === 'mountain' || terrain === 'rocky' || terrain === 'hill') && ctx.frontRight >= 0 && !ctx.urban) {
      const scree = terrain === 'hill' ? shade(grass, 0.74) : shade(c, 0.88);
      g.poly([ox, oy + 32, ox + 18, oy + 23, ox + 26, oy + 19 + drop, ox, oy + 32 + drop]).fill(scree);
      g.poly([ox + 14, oy + 25, ox + 32, oy + 16, ox + 32, oy + 16 + drop, ox + 6, oy + 29 + drop]).fill(shade(c, 0.72));
    }
    if (detail >= 1) cliffTexture(g, ox, oy + 32, ox + 32, oy + 16, drop, ctx.urban ? 'terrace' : terrain, c);
  }

  const diamond = [ox, oy, ox + 32, oy + 16, ox, oy + 32, ox - 32, oy + 16];
  let color = grass;
  if (terrain === 'fertile') color = pal.fertile;
  else if (terrain === 'sand') color = pal.sand;
  else if (terrain === 'water' || terrain === 'lake') {
    const baseWater = terrain === 'lake' ? shade(pal.water, 0.94) : pal.water;
    const depth = ctx.waterDepth ?? 1;
    // Depth-aware natural marine palette: crystal turquoise shore -> vibrant mid teal -> deep ocean sapphire
    color = depth === 0 ? shade(baseWater, 1.12) : depth >= 2 ? shade(baseWater, 0.84) : baseWater;
  }
  else if (terrain === 'stone') color = shade(grass, 0.94);
  else if (terrain === 'forest') color = shade(grass, 0.9 - h * 0.02);
  else if (terrain === 'hill') color = shade(grass, 0.96 - h * 0.03);
  else if (terrain === 'rocky') color = pal.snow ? 0xd9dde0 : 0x8c877b;
  else if (terrain === 'mountain') color = pal.snow ? 0xdce3e8 : 0x787368;
  else if (terrain === 'terrace') color = pal.snow ? 0xe4e8ea : shade(pal.fertile, 1.08);
  g.poly(diamond).fill(color);

  // Multi-layered realistic water depth shading, subtle seabed glow & translucent coastal shallows
  if (detail >= 1 && (terrain === 'water' || terrain === 'lake')) {
    const depth = ctx.waterDepth ?? 1;
    const shallowOuter = pal.snow ? 0xb4dae8 : 0x62c7dc;
    const shallowInner = pal.snow ? 0xd4edf5 : 0xa5e4ee;
    const sandBed = pal.snow ? 0xd2dce0 : 0xdccaa2;
    // Subtle underwater current / depth variation bands across open water
    if (depth >= 1) {
      const bandCol = depth >= 2 ? shade(color, 0.88) : shade(color, 1.07);
      g.ellipse(ox + ((variant % 3) - 1) * 5, oy + 16 + ((x + y) % 2 ? 2 : -2), 18, 6.5)
        .fill({ color: bandCol, alpha: 0.24 });
    }
    if (ctx.coastNegX) {
      g.poly([ox - 32, oy + 16, ox, oy, ox, oy + 10.5, ox - 11, oy + 16]).fill({ color: shallowOuter, alpha: 0.32 });
      g.poly([ox - 32, oy + 16, ox, oy, ox, oy + 5.5, ox - 21, oy + 16]).fill({ color: shallowInner, alpha: 0.36 });
      g.poly([ox - 32, oy + 16, ox, oy, ox, oy + 2.2, ox - 27.5, oy + 16]).fill({ color: sandBed, alpha: 0.28 });
    }
    if (ctx.coastNegY) {
      g.poly([ox, oy, ox + 32, oy + 16, ox + 11, oy + 16, ox, oy + 10.5]).fill({ color: shallowOuter, alpha: 0.32 });
      g.poly([ox, oy, ox + 32, oy + 16, ox + 21, oy + 16, ox, oy + 5.5]).fill({ color: shallowInner, alpha: 0.36 });
      g.poly([ox, oy, ox + 32, oy + 16, ox + 27.5, oy + 16, ox, oy + 2.2]).fill({ color: sandBed, alpha: 0.28 });
    }
    if (ctx.coastPosX) {
      g.poly([ox + 32, oy + 16, ox, oy + 32, ox, oy + 22, ox + 12, oy + 16]).fill({ color: shallowOuter, alpha: 0.26 });
      g.poly([ox + 32, oy + 16, ox, oy + 32, ox, oy + 26.8, ox + 21.5, oy + 16]).fill({ color: shallowInner, alpha: 0.3 });
      g.poly([ox + 32, oy + 16, ox, oy + 32, ox, oy + 29.8, ox + 27.5, oy + 16]).fill({ color: sandBed, alpha: 0.22 });
    }
    if (ctx.coastPosY) {
      g.poly([ox - 32, oy + 16, ox, oy + 32, ox, oy + 22, ox - 12, oy + 16]).fill({ color: shallowOuter, alpha: 0.26 });
      g.poly([ox - 32, oy + 16, ox, oy + 32, ox, oy + 26.8, ox - 21.5, oy + 16]).fill({ color: shallowInner, alpha: 0.3 });
      g.poly([ox - 32, oy + 16, ox, oy + 32, ox, oy + 29.8, ox - 27.5, oy + 16]).fill({ color: sandBed, alpha: 0.22 });
    }
  }

  // Contact ambient-occlusion shadow strip where a raised cliff/retaining wall meets lower ground.
  if (detail >= 1 && terrain !== 'water' && terrain !== 'lake') {
    if (ctx.backLeftHigher) {
      g.poly([ox - 32, oy + 16, ox, oy, ox, oy + 5.5, ox - 21, oy + 16]).fill({ color: 0x182418, alpha: 0.14 });
    }
    if (ctx.backRightHigher) {
      g.poly([ox, oy, ox + 32, oy + 16, ox + 21, oy + 16, ox, oy + 5.5]).fill({ color: 0x182418, alpha: 0.18 });
    }
  }

  if (terrain === 'fertile' || terrain === 'terrace') {
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      g.moveTo(ox - 32 * t, oy + 16 * t)
        .lineTo(ox + 32 * (1 - t), oy + 16 * (1 + t))
        .stroke({ color: terrain === 'terrace' ? shade(pal.grass[0]!, 0.9) : pal.furrow, width: 1.5, alpha: 0.7 });
    }
  } else if (terrain === 'mountain' && !road) {
    // Realistic 3D multi-faceted mountain massif rising organically from the tile footprint
    const jitterX = ((variant & 1) ? 4 : -4) + ((x + y) % 3 - 1) * 2;
    const jitterY = ((variant & 2) ? 2 : -2);
    const peakH = 22 + h * 5 + (variant % 3) * 3;
    const px = ox + jitterX;
    const py = oy + 14 + jitterY - peakH;
    const baseRock = pal.snow ? 0xcfd6dc : 0x7c776c;
    const litRock = pal.snow ? 0xe6edf2 : 0x999386;
    const darkRock = pal.snow ? 0x9aa6b2 : 0x57534a;
    const ridgeRock = pal.snow ? 0xb8c2cc : 0x686359;

    // Broad mountain base & faceted slopes covering the diamond edges so adjacent mountains merge seamlessly
    g.poly([ox - 32, oy + 16, ox, oy, px, py, ox - 12, oy + 26]).fill(litRock);
    g.poly([ox, oy, ox + 32, oy + 16, ox + 12, oy + 26, px, py]).fill(darkRock);
    g.poly([ox - 32, oy + 16, px, py, ox, oy + 32]).fill(baseRock);
    g.poly([px, py, ox + 32, oy + 16, ox, oy + 32]).fill(shade(darkRock, 0.88));

    // Central craggy ridge spine & secondary shoulder peak
    const sx = ox - jitterX * 0.8 + 9;
    const sy = py + peakH * 0.34;
    g.poly([ox - 20, oy + 20, sx, sy, ox + 2, oy + 30]).fill(ridgeRock);
    g.poly([sx, sy, ox + 24, oy + 18, ox + 2, oy + 30]).fill(shade(darkRock, 0.82));

    // Craggy rock strata lines along the slopes
    if (detail >= 1) {
      line(g, [px, py], [ox - 6, oy + 25], shade(litRock, 1.12), 1.2, 0.75);
      line(g, [px, py], [ox + 10, oy + 22], shade(darkRock, 0.75), 1.2, 0.75);
    }

    // Natural snow-dusted summit & alpine gullies on high peaks (h >= 3 or winter)
    if (pal.snow || h >= 3) {
      const snowY = py + peakH * (pal.snow ? 0.55 : 0.38);
      g.poly([
        px, py,
        px - 11, snowY + 2,
        px - 3, snowY + 5,
        px + 2, snowY + 1,
        px + 10, snowY + 3,
      ]).fill(0xf5f8fa);
      g.poly([
        px, py,
        px + 2, snowY + 1,
        px + 10, snowY + 3,
      ]).fill(0xdbe4ec);
    }
  } else if (terrain === 'rocky' && detail >= 1 && !road) {
    // Organic rocky crag outcrops & sloped stone ledges
    const rock = pal.snow ? 0xc9cfd3 : 0x7d786d;
    g.poly([ox - 22, oy + 18, ox - 8, oy + 6, ox + 4, oy + 16, ox - 6, oy + 24]).fill(shade(rock, 1.08));
    g.poly([ox - 8, oy + 6, ox + 18, oy + 14, ox + 6, oy + 24, ox - 6, oy + 24]).fill(shade(rock, 0.84));
    g.poly([ox + 2, oy + 22, ox + 12, oy + 11, ox + 22, oy + 19, ox + 10, oy + 26]).fill(shade(rock, 0.92));
  } else if (terrain === 'hill' && !pal.snow && detail >= 1 && !road) {
    // Rolling highland contour shading
    g.poly([ox - 24, oy + 16, ox, oy + 3, ox + 18, oy + 14, ox - 4, oy + 23]).fill({ color: shade(grass, 1.09), alpha: 0.65 });
    g.poly([ox - 4, oy + 23, ox + 18, oy + 14, ox + 26, oy + 18, ox, oy + 30]).fill({ color: shade(grass, 0.86), alpha: 0.65 });
  } else if (terrain === 'grass' && variant === 0 && !pal.snow) {
    g.poly([ox - 6, oy + 18, ox - 4, oy + 13, ox - 2, oy + 18]).fill(shade(grass, 0.86));
    g.poly([ox + 5, oy + 22, ox + 7, oy + 17, ox + 9, oy + 22]).fill(shade(grass, 0.86));
  } else if (terrain === 'grass' && variant === 3 && !pal.snow) {
    g.circle(ox + 8, oy + 12, 1.6).fill(0xfff4b8);
    g.circle(ox - 9, oy + 19, 1.6).fill(0xf7c6d9);
  }
  if (road) drawRoad(g, ox, oy, roadType, pal, detail, paved, pavedLinks, bridgeAlongY, bridgeEnds);
}

/** Which ends of a bridge tile (along its span) touch a land road and need a ramp. */
export interface BridgeEnds { start: boolean; end: boolean }
const NO_BRIDGE_ENDS: BridgeEnds = { start: false, end: false };
/** Height of the bridge carriageway above the bank, in pixels. Kept low so roads join flush. */
export const BRIDGE_DECK_PX = 0;
export const BRIDGE_RAIL_PX = 5;

function cliffTexture(g: Graphics, ax: number, ay: number, bx: number, by: number, drop: number, terrain: TerrainId, c: number): void {
  if (terrain === 'terrace') {
    // dry-stone retaining wall: courses of blocks
    for (let k = 3; k < drop; k += 3.5) {
      g.moveTo(ax, ay + k).lineTo(bx, by + k).stroke({ color: shade(c, 0.7), width: 0.7, alpha: 0.8 });
      for (let j = (k / 3.5) % 2 ? 0.25 : 0.12; j < 1; j += 0.25) {
        const x = ax + (bx - ax) * j;
        const y = ay + (by - ay) * j + k;
        g.moveTo(x, y).lineTo(x, y - 3.5).stroke({ color: shade(c, 0.7), width: 0.6, alpha: 0.7 });
      }
    }
    g.moveTo(ax, ay + 0.8).lineTo(bx, by + 0.8).stroke({ color: shade(c, 1.2), width: 1.6 });
  } else if (terrain === 'rocky' || terrain === 'mountain' || terrain === 'stone') {
    for (let k = 4; k < drop; k += 5) {
      const w = (k * 7) % 3;
      g.moveTo(ax, ay + k + w).lineTo((ax + bx) / 2, (ay + by) / 2 + k).lineTo(bx, by + k + 1).stroke({ color: shade(c, 0.72), width: 0.8, alpha: 0.7 });
    }
  } else {
    g.moveTo(ax, ay + 1).lineTo(bx, by + 1).stroke({ color: 0x6c9a45, width: 2, alpha: 0.9 });
    for (let k = 6; k < drop; k += 6)
      g.moveTo(ax, ay + k).lineTo(bx, by + k).stroke({ color: shade(c, 0.82), width: 0.7, alpha: 0.6 });
  }
}

function drawRoad(
  g: Graphics, ox: number, oy: number, type: RoadType,
  pal: SeasonPalette, detail: number, paved = false,
  links: PavedLinks = { negX: false, posX: false, negY: false, posY: false },
  bridgeAlongY = false,
  bridgeEnds: BridgeEnds = NO_BRIDGE_ENDS,
): void {
  const inset = 0.12;
  const d = [ox, oy + 32 * inset, ox + 32 * (1 - inset), oy + 16, ox, oy + 32 * (1 - inset), ox - 32 * (1 - inset), oy + 16];
  if (type === 'dirt' && paved) {
    // The road surface reaches the tile boundary, not an inset square.
    // Adjacent paved tiles share their full edge, producing continuous roads.
    const center: [number, number] = [ox, oy + 16];
    const corners: [number, number][] = [
      [ox, oy], [ox + 32, oy + 16], [ox, oy + 32], [ox - 32, oy + 16],
    ];
    g.poly(corners.flat()).fill(0x353e49);
    // The four sides are negY, posX, posY, negX in painter order.
    const edgeConnected = [links.negY, links.posX, links.posY, links.negX];
    for (let i = 0; i < 4; i++) {
      if (edgeConnected[i]) continue; // no seam or sidewalk across a connected road
      const a = corners[i]!;
      const b = corners[(i + 1) % 4]!;
      const amt = 0.18; // raised sidewalk strip, only along exposed outer edge
      const ai: [number, number] = [
        a[0] + (center[0] - a[0]) * amt,
        a[1] + (center[1] - a[1]) * amt,
      ];
      const bi: [number, number] = [
        b[0] + (center[0] - b[0]) * amt,
        b[1] + (center[1] - b[1]) * amt,
      ];
      g.poly([...a, ...b, ...bi, ...ai]).fill(0xaeb6b5);
      g.moveTo(ai[0], ai[1]).lineTo(bi[0], bi[1])
        .stroke({ color: 0xe3e5df, width: 1.35, alpha: 0.92 });
      if (detail >= 2)
        g.moveTo(a[0], a[1]).lineTo(b[0], b[1])
          .stroke({ color: 0x778387, width: 0.72, alpha: 0.78 });
    }
    // Line geometry follows the actual topology: straight, bends, T and +.
    const shape = junctionKind(links);
    const midpoints: [boolean, number, number][] = [
      [links.negX, ox - 16, oy + 8],
      [links.posX, ox + 16, oy + 24],
      [links.negY, ox + 16, oy + 8],
      [links.posY, ox - 16, oy + 24],
    ];
    const connected = midpoints.filter(([on]) => on);
    if (shape === 'straight' || shape === 'corner') {
      if (shape === 'corner') {
        const a = connected[0]!, b = connected[1]!;
        // Join the centerline smoothly rather than displaying four box markings.
        g.moveTo(a[1] * 0.78 + ox * 0.22, a[2] * 0.78 + (oy + 16) * 0.22)
          .quadraticCurveTo(ox, oy + 16,
            b[1] * 0.78 + ox * 0.22, b[2] * 0.78 + (oy + 16) * 0.22)
          .stroke({ color: 0xeedc8c, width: 1.25, alpha: 0.86 });
      } else {
        for (const [, mx, my] of connected) {
          const vx = mx - ox, vy = my - (oy + 16);
          g.moveTo(ox + vx * 0.20, oy + 16 + vy * 0.20)
            .lineTo(ox + vx * 0.63, oy + 16 + vy * 0.63)
            .stroke({ color: 0xf0db86, width: 1.35, alpha: 0.9 });
        }
      }
    } else if ((shape === 'cross' || shape === 'tee') && detail >= 1) {
      // Zebra crossings on each incoming approach, with a clear shared junction.
      for (const [, mx, my] of connected) {
        const vx = mx - ox, vy = my - (oy + 16);
        const mag = Math.hypot(vx, vy);
        if (!mag) continue;
        const nx = -vy / mag * 5;
        const ny = vx / mag * 5;
        for (const offset of [0.57, 0.7, 0.83]) {
          const px = ox + vx * offset, py = oy + 16 + vy * offset;
          g.moveTo(px - nx, py - ny).lineTo(px + nx, py + ny)
            .stroke({ color: 0xe8edf0, width: 1.45, alpha: 0.85 });
        }
      }
    } else if (shape === 'end' && detail >= 1) {
      const [, mx, my] = connected[0]!;
      g.moveTo(ox + (mx - ox) * 0.62, oy + 16 + (my - (oy + 16)) * 0.62)
        .lineTo(ox + (mx - ox) * 0.85, oy + 16 + (my - (oy + 16)) * 0.85)
        .stroke({ color: 0xf1dd8e, width: 1.1, alpha: 0.8 });
    }
    return;
  }
  if (type === 'dirt') {
    const y = oy + 16;
    const color = pal.snow ? 0xd8c9a8 : COLORS.road;
    g.ellipse(ox, y, 7.7, 4.8).fill(color);
    const edges = [[links.negX, -16, -8], [links.posX, 16, 8], [links.negY, 16, -8], [links.posY, -16, 8]] as const;
    for (const [connected, dx, dy] of edges) {
      if (!connected) continue;
      g.moveTo(ox, y).lineTo(ox + dx, y + dy)
        .stroke({ color, width: 8, cap: 'round' });
      if (detail >= 2) g.moveTo(ox + dx * 0.27, y + dy * 0.27 + 1).lineTo(ox + dx * 0.88, y + dy * 0.88 + 1)
        .stroke({ color: COLORS.roadEdge, width: 0.85, alpha: 0.38 });
    }
    return;
  }
  if (type === 'bridge') {
    // The carriageway sits at bank level so it meets the land road without a step. Only the
    // parapets rise above it; where the span touches a land road the deck widens into the bank.
    const point = (u: number, v: number, z = 0): Pt => {
      const [x, y] = bridgeAlongY ? [v, u] : [u, v];
      return [ox + (x - y) * 32, oy + (x + y) * 16 - z];
    };
    const ease = (t: number): number => t * t * (3 - 2 * t);
    const lift = (u: number): number => {
      if (bridgeEnds.start && u < 0.35) return BRIDGE_DECK_PX * ease(u / 0.35);
      if (bridgeEnds.end && u > 0.65) return BRIDGE_DECK_PX * ease((1 - u) / 0.35);
      return BRIDGE_DECK_PX;
    };
    const us = [0, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.9, 1];
    const back = 0.2, frontV = 0.8;
    g.ellipse(...point(0.5, 0.86), 22, 5).fill({ color: 0x143548, alpha: 0.22 });
    // pier under the middle of the tile and the fascia facing the viewer
    g.poly([point(0.42, frontV, -4), point(0.58, frontV, -4), point(0.58, frontV, lift(0.58)), point(0.42, frontV, lift(0.42))].flat()).fill(0x7d705c);
    g.poly([...us.map((u) => point(u, frontV, lift(u))), ...[...us].reverse().map((u) => point(u, frontV, 0))].flat()).fill(0x90816a);
    // Flush abutment aprons at bank transitions so roads and bridges join with zero seam
    if (bridgeEnds.start) {
      g.poly([point(-0.08, 0.16, 0), point(0.18, back, 0), point(0.18, frontV, 0), point(-0.08, 0.84, 0)].flat()).fill(0x353e49);
    }
    if (bridgeEnds.end) {
      g.poly([point(0.82, back, 0), point(1.08, 0.16, 0), point(1.08, 0.84, 0), point(0.82, frontV, 0)].flat()).fill(0x353e49);
    }
    // Stone sidewalk deck and flush asphalt carriageway matching connecting paved streets
    g.poly([...us.map((u) => point(u, back, lift(u))), ...[...us].reverse().map((u) => point(u, frontV, lift(u)))].flat()).fill(0xd7c3a0);
    g.poly([...us.map((u) => point(u, 0.28, lift(u))), ...[...us].reverse().map((u) => point(u, 0.72, lift(u)))].flat())
      .fill(pal.snow ? 0xd8c9a8 : 0x353e49);
    // Dashed centerline along the bridge span
    for (const u0 of [0.12, 0.44, 0.74]) {
      line(g, point(u0, 0.5, lift(u0)), point(u0 + 0.14, 0.5, lift(u0 + 0.14)), 0xf0db86, 1.2, 0.85);
    }
    for (const edge of [back, frontV]) {
      for (let i = 1; i < us.length; i++) {
        const a = us[i - 1]!, b = us[i]!;
        line(g, point(a, edge, lift(a) + BRIDGE_RAIL_PX), point(b, edge, lift(b) + BRIDGE_RAIL_PX), 0xb7a17e, 2);
      }
      for (const u of detail >= 1 ? [0.04, 0.34, 0.66, 0.96] : [0.04, 0.96]) {
        line(g, point(u, edge, lift(u)), point(u, edge, lift(u) + BRIDGE_RAIL_PX + 1), 0xe0ceb1, 1.8);
      }
    }
    return;
  }
  const fill =
    type === 'stairs' ? 0xc2bcae : type === 'mountain' ? 0xb3ad9f : type === 'tunnel' ? 0x6a655c : pal.snow ? 0xd8c9a8 : COLORS.road;
  g.poly(d).fill(fill);
  if (type === 'stairs') {
    for (let i = 1; i < 5; i++) {
      const t = i / 5;
      g.moveTo(ox - 28 + 28 * t, oy + 16 - 14 * t).lineTo(ox + 28 * t, oy + 30 - 14 * t).stroke({ color: 0x8f897d, width: 1.2 });
    }
  } else if (type === 'mountain') {
    for (const [dx, dy] of [[-12, 15], [10, 19], [2, 9], [-4, 23]] as const) g.circle(ox + dx, oy + dy, 1.6).fill(0x8a8579);
  } else if (type === 'tunnel') {
    // portal arch in the rock
    g.poly([ox - 12, oy + 22, ox - 12, oy + 12, ox - 6, oy + 6, ox + 2, oy + 6, ox + 6, oy + 12, ox + 6, oy + 22]).fill(0x2a2622);
    g.moveTo(ox - 14, oy + 22).lineTo(ox - 14, oy + 11).lineTo(ox - 7, oy + 4).lineTo(ox + 3, oy + 4).lineTo(ox + 8, oy + 11).lineTo(ox + 8, oy + 22).stroke({ color: 0xb9b2a4, width: 2 });
  } else {
    g.circle(ox - 8, oy + 15, 1.5).fill(COLORS.roadEdge);
    g.circle(ox + 9, oy + 18, 1.5).fill(COLORS.roadEdge);
    g.circle(ox + 1, oy + 11, 1.2).fill(COLORS.roadEdge);
  }
}

/** Realistic pseudo-3D citizen with tailored clothing, articulated limbs, hairstyle and facial shading. */
export function drawVillager(g: Graphics, color: number, variant = 0): void {
  const skin = [0xf0c7a6, 0xd89f78, 0xe8b894, 0x9b654a][Math.abs(variant) % 4]!;
  const hair = [0x2b221e, 0x6b492e, 0xb88b4a, 0x1f242c][Math.abs(variant + 1) % 4]!;
  const trouser = [0x333c48, 0x454a52, 0x4e4135, 0x2b313a][Math.abs(variant) % 4]!;
  const sway = (variant % 3) - 1;
  g.ellipse(0.4, 0.2, 4.6, 1.9).fill({ color: COLORS.shadow, alpha: 0.26 });
  // Tapered trousers & shoes with light sole
  g.moveTo(-1.5, -4.6).lineTo(-1.7, -0.7).stroke({ color: trouser, width: 2.0, cap: 'round' });
  g.moveTo(1.5, -4.6).lineTo(1.7, -0.7).stroke({ color: shade(trouser, 0.8), width: 2.0, cap: 'round' });
  g.ellipse(-1.4, -0.4, 1.5, 0.72).fill(0x2b2522);
  g.ellipse(2.0, -0.4, 1.5, 0.72).fill(0x2b2522);
  // Tailored coat with waist taper, collar, belt & side shading
  g.poly([-3.3, -4.2, 3.3, -4.2, 2.8, -7.2, 3.4, -10.6, -3.4, -10.6, -2.8, -7.2]).fill({ color });
  g.poly([0.4, -4.2, 3.3, -4.2, 2.8, -7.2, 3.4, -10.6, 0.5, -10.6]).fill({ color: 0x141d26, alpha: 0.22 });
  g.poly([-1.1, -10.6, 1.1, -10.6, 0, -8.8]).fill(0xf0f2f4);
  g.moveTo(-2.8, -6.9).lineTo(2.8, -6.9).stroke({ color: 0x29231f, width: 0.8 });
  // Articulated arms with sleeves & skin hands
  g.moveTo(-3.1, -9.8).lineTo(-4.0, -6.2 + sway).stroke({ color: shade(color, 0.9), width: 1.6, cap: 'round' });
  g.circle(-4.1, -5.8 + sway, 0.75).fill(skin);
  g.moveTo(3.1, -9.8).lineTo(4.0, -6.2 - sway).stroke({ color: shade(color, 0.8), width: 1.6, cap: 'round' });
  g.circle(4.1, -5.8 - sway, 0.75).fill(skin);
  // Neck, sculpted head, hairstyle & features
  g.rect(-0.8, -11.4, 1.6, 1.1).fill(shade(skin, 0.88));
  g.ellipse(0, -13.0, 2.6, 3.1).fill({ color: skin });
  g.ellipse(-0.4, -14.8, 2.75, 1.55).fill({ color: hair });
  g.circle(1.0, -13.1, 0.36).fill(0x2a1f1a);
  g.circle(-0.8, -13.1, 0.36).fill(0x2a1f1a);
  g.moveTo(-0.5, -11.8).lineTo(0.7, -11.8).stroke({ color: 0x8a5246, width: 0.42, cap: 'round' });
}

/**
 * Farm pickup with produce in the bed, drawn in its direction of travel like every street
 * vehicle (the cargo sits in the vehicle frame, so it turns with the truck).
 */
export function drawCart(g: Graphics, load: number, dx = 1, dy = 0): void {
  drawCityCar(g, 0x8b6a4a, false, dx, dy, 4);
  const ux = dx || (dy ? 0 : 1), uy = dy;
  const at = (u: number, v: number, z: number): number[] => P(u * ux - v * uy, u * uy + v * ux, z);
  const u0 = -0.36, u1 = -0.06, w = 0.09, z0 = 7.8, z1 = 12.4;
  const box = (a: number[][], color: number): void => { g.poly(a.flat()).fill(color); };
  // far faces first so the crate reads as a solid block from every heading
  const near = at(0, 1, 0)[1]! > at(0, -1, 0)[1]! ? 1 : -1;
  const frontNear = at(1, 0, 0)[1]! > at(-1, 0, 0)[1]!;
  box([at(u0, -near * w, z0), at(u1, -near * w, z0), at(u1, -near * w, z1), at(u0, -near * w, z1)], shade(load, 0.7));
  const endFar = frontNear ? u0 : u1, endNear = frontNear ? u1 : u0;
  box([at(endFar, -w, z0), at(endFar, w, z0), at(endFar, w, z1), at(endFar, -w, z1)], shade(load, 0.78));
  box([at(u0, near * w, z0), at(u1, near * w, z0), at(u1, near * w, z1), at(u0, near * w, z1)], shade(load, 0.9));
  box([at(endNear, -w, z0), at(endNear, w, z0), at(endNear, w, z1), at(endNear, -w, z1)], shade(load, 0.96));
  box([at(u0, -w, z1), at(u1, -w, z1), at(u1, w, z1), at(u0, w, z1)], shade(load, 1.12));
  // crate slats / bale twine
  const a = at((u0 + u1) / 2, -w, z1), b = at((u0 + u1) / 2, w, z1);
  g.moveTo(a[0]!, a[1]!).lineTo(b[0]!, b[1]!).stroke({ color: shade(load, 0.6), width: 0.6 });
}

/** Realistic vessels for the sea, lake and river: fishing trawler, container ship or luxury yacht, with layered wakes. */
export function drawBoat(g: Graphics, kind: 'fishing' | 'cargo' | 'yacht'): void {
  // Multi-layered V-shaped foaming wake trailing cleanly behind the stern
  g.poly([-7, -0.8, -24, -5.8, -22, -2.5, -10, 0.4]).fill({ color: 0xe6f7fc, alpha: 0.28 });
  g.poly([-7, 1.4, -23, 6.2, -21, 3.0, -10, 0.8]).fill({ color: 0xe6f7fc, alpha: 0.28 });
  g.moveTo(-7.5, -0.4).lineTo(-22, -4.8).stroke({ color: 0xf4fcff, width: 1.4, alpha: 0.65 });
  g.moveTo(-7.5, 1.2).lineTo(-21, 5.2).stroke({ color: 0xf4fcff, width: 1.4, alpha: 0.65 });
  g.ellipse(-12.5, 0.5, 6.5, 1.9).fill({ color: 0xdff4fa, alpha: 0.36 });
  // Deep hull reflection shadow on the water
  g.ellipse(0.5, 2.2, kind === 'cargo' ? 13 : 10.5, 3.6).fill({ color: 0x102a40, alpha: 0.32 });

  if (kind === 'yacht') {
    // Sleek sculpted white hull with navy boot-top waterline & teak deck
    g.poly([-11, -2.4, 12.5, -2.4, 9.2, 2.5, -8.5, 2.5]).fill(0xf7f8f6);
    g.poly([-9.8, 0.8, 10.6, 0.8, 9.2, 2.5, -8.5, 2.5]).fill(0x25496d);
    g.moveTo(-10.2, 0.6).lineTo(11.0, 0.6).stroke({ color: 0xc9a04a, width: 0.65 });
    // Teak foredeck & sculpted cabin coachroof with tinted portholes
    g.poly([-7.5, -2.4, 9.5, -2.4, 6.5, -3.5, -6.0, -3.5]).fill(0xc49c68);
    g.poly([-4.8, -3.4, 4.4, -3.4, 2.6, -6.2, -4.0, -6.2]).fill(0xedf1f4);
    g.poly([-2.4, -5.6, 2.8, -5.6, 3.6, -4.0, -2.4, -4.0]).fill(0x223c52);
    g.moveTo(-2.0, -5.3).lineTo(2.4, -5.3).stroke({ color: 0x90c4e2, width: 0.5, alpha: 0.7 });
    // Mast, boom, stays & billowing shaded sails
    g.moveTo(0.2, -6.0).lineTo(0.2, -23.5).stroke({ color: 0x868d94, width: 1.15 });
    g.moveTo(0.2, -23.2).lineTo(11.4, -2.5).stroke({ color: 0x9aa4ae, width: 0.45, alpha: 0.75 });
    g.moveTo(0.2, -23.2).lineTo(-9.2, -2.5).stroke({ color: 0x9aa4ae, width: 0.45, alpha: 0.75 });
    g.moveTo(0.2, -6.8).lineTo(-7.8, -6.8).stroke({ color: 0x767d84, width: 0.9 });
    // Mainsail (billowed) + jib sail with sunlight & shadow folds
    g.poly([0.8, -22.2, 10.6, -5.4, 5.2, -5.8, 0.8, -6.2]).fill(0xffffff);
    g.poly([0.8, -22.2, 6.2, -13.0, 4.4, -5.9, 0.8, -6.2]).fill({ color: 0xdbe6f0, alpha: 0.45 });
    g.poly([-0.4, -20.5, -0.4, -6.8, -7.8, -6.8, -4.6, -13.2]).fill(0xf3f6f9);
    // Tiny red masthead pennant
    g.poly([0.2, -23.5, 3.2, -22.8, 0.2, -22.0]).fill(0xc93b34);
    return;
  }

  if (kind === 'cargo') {
    // Deep-draft cargo vessel with red anti-fouling lower hull & dark upper freeboard
    g.poly([-14.5, -3.5, 15.0, -3.5, 11.4, 2.8, -11.5, 2.8]).fill(0x283542);
    g.poly([-12.8, 0.6, 12.8, 0.6, 11.4, 2.8, -11.5, 2.8]).fill(0x88242c);
    g.moveTo(-13.8, -3.5).lineTo(14.5, -3.5).stroke({ color: 0xd6dce2, width: 0.8 });
    // Stacked corrugated shipping containers with shaded ends
    const drawContainer = (cx: number, cy: number, cw: number, ch: number, col: number): void => {
      g.rect(cx, cy, cw, ch).fill(col);
      g.rect(cx + cw * 0.65, cy, cw * 0.35, ch).fill(shade(col, 0.78));
      g.rect(cx, cy, cw, 0.75).fill(shade(col, 1.18));
    };
    drawContainer(-7.8, -7.6, 5.4, 4.1, 0xc76d34);
    drawContainer(-2.0, -7.6, 5.4, 4.1, 0x3576ad);
    drawContainer(3.8, -7.6, 4.8, 4.1, 0x3d8a5c);
    drawContainer(-5.5, -10.8, 5.2, 3.2, 0xc99c36);
    drawContainer(0.2, -10.8, 5.0, 3.2, 0xa83c3c);
    // Aft superstructure bridge, radar mast & funnel
    g.rect(-12.6, -12.8, 4.6, 9.3).fill(0xedeae2);
    g.rect(-12.6, -12.8, 1.4, 9.3).fill(0xd0cbc0);
    g.rect(-11.8, -11.8, 3.2, 1.8).fill(0x20384c);
    g.rect(-11.0, -15.4, 1.8, 2.8).fill(0xc94234);
    g.rect(-11.0, -15.4, 1.8, 0.8).fill(0x24282d);
    g.moveTo(-10.0, -12.8).lineTo(-10.0, -17.2).stroke({ color: 0x767f88, width: 0.7 });
    return;
  }

  // Traditional coastal wooden fishing boat / trawler with wheelhouse, mast & nets
  g.poly([-9.2, -2.5, 10.2, -2.5, 7.2, 2.4, -7.0, 2.4]).fill(0x2c5c78);
  g.poly([-8.2, 0.4, 8.6, 0.4, 7.2, 2.4, -7.0, 2.4]).fill(0x8e3a2c);
  g.moveTo(-8.8, -2.4).lineTo(9.8, -2.4).stroke({ color: 0xf0ece2, width: 0.9 });
  // Wooden gunwale & deck wheelhouse
  g.roundRect(-5.6, -6.8, 4.8, 4.4, 0.8).fill(0xede9df);
  g.rect(-4.6, -6.0, 2.8, 1.7).fill(0x243e54);
  g.rect(-6.0, -7.2, 5.6, 0.7).fill(0x3a6a84);
  // Mast, boom & rolled fishing net on stern
  g.moveTo(0.4, -2.5).lineTo(0.4, -14.8).stroke({ color: 0x6b4728, width: 1.1 });
  g.moveTo(0.4, -12.8).lineTo(6.8, -7.2).stroke({ color: 0x805734, width: 0.85 });
  g.poly([1.0, -13.6, 1.0, -3.5, 7.4, -3.5]).fill(0xefe3c6);
  g.ellipse(4.8, -2.6, 2.4, 1.1).fill(0x526b5c); // coiled fishing net
}

/** Realistic gull / coastal bird in flight with sculpted feathered wings, grey mantle, tail & soft ground shadow. */
export function drawBird(g: Graphics, flap: number): void {
  g.clear();
  const up = Math.sin(flap);
  const inner = up * 2.2;
  const tip = up * 5.2;
  // Soft shadow cast on the valley below
  g.ellipse(2.5, 28, 5.2 - Math.abs(up) * 1.4, 1.8).fill({ color: COLORS.shadow, alpha: 0.14 });
  // Fan tail feathers
  g.poly([-2.4, 0.2, -5.2, -1.1, -5.2, 1.3]).fill(0xedf2f6);
  // Left & right wings (broad inner mantle + angled dark primary wingtips)
  g.poly([
    -0.8, -0.4,
    -3.8, -1.8 - inner,
    -7.4, -0.6 - tip,
    -5.4, 1.0 - tip * 0.65,
    -2.6, 0.8 - inner * 0.4,
  ]).fill(0xd6dfe8);
  g.poly([
    -5.6, -1.1 - (inner + tip) * 0.5,
    -8.4, -0.2 - tip,
    -6.4, 1.0 - tip * 0.75,
  ]).fill(0x34404e);
  g.poly([
    0.8, -0.4,
    3.8, -1.8 - inner,
    7.4, -0.6 - tip,
    5.4, 1.0 - tip * 0.65,
    2.6, 0.8 - inner * 0.4,
  ]).fill(0xe4ebf2);
  g.poly([
    5.6, -1.1 - (inner + tip) * 0.5,
    8.4, -0.2 - tip,
    6.4, 1.0 - tip * 0.75,
  ]).fill(0x34404e);
  // Streamlined white gull body, head & golden beak
  g.ellipse(0, 0.1, 3.0, 1.35).fill(0xfdfefe);
  g.circle(2.8, -0.25, 1.05).fill(0xfdfefe);
  g.poly([3.7, -0.45, 5.2, -0.1, 3.7, 0.25]).fill(0xeab52e);
}