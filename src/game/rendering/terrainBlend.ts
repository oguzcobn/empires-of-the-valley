import { FillPattern, Texture } from 'pixi.js';
import type { Graphics } from 'pixi.js';
import type { TerrainId } from '../core/types';
import { shade } from './iso';
import type { SeasonPalette } from './palette';

export interface BiomeBlendContext {
  /** Adjacent land/sand edges around water tiles. */
  coastNegX?: boolean;
  coastNegY?: boolean;
  coastPosX?: boolean;
  coastPosY?: boolean;
  /** Diagonal land tiles touching the 4 corners of a water tile (for peninsula shoal glow). */
  diagLandTop?: boolean;
  diagLandRight?: boolean;
  diagLandBottom?: boolean;
  diagLandLeft?: boolean;
  /** True when the land adjacent to a water corner is sandy beach rather than meadow grass. */
  shoreSandNegX?: boolean;
  shoreSandNegY?: boolean;
  shoreSandPosX?: boolean;
  shoreSandPosY?: boolean;
  /** Land edges touching water (for curved wet-sand / pebble / reed riverbanks & peninsula rounding). */
  wetNegX?: boolean;
  wetNegY?: boolean;
  wetPosX?: boolean;
  wetPosY?: boolean;
  /** Same-elevation water depth band: 0 = shoreline shallow, 1 = mid-coastal, 2 = deep open water. */
  waterDepth?: number;
  /** Adjacent same-biome fertile/terrace connectivity (rounded organic plots where exposed). */
  sameFertileNegX?: boolean;
  sameFertileNegY?: boolean;
  sameFertilePosX?: boolean;
  sameFertilePosY?: boolean;
  /** Adjacent same-biome sand connectivity. */
  sameSandNegX?: boolean;
  sameSandNegY?: boolean;
  sameSandPosX?: boolean;
  sameSandPosY?: boolean;
  /** Adjacent same-elevation sand neighbors touching a grass/forest/fertile tile (soft dune drift). */
  adjSandNegX?: boolean;
  adjSandNegY?: boolean;
  adjSandPosX?: boolean;
  adjSandPosY?: boolean;
  /** Adjacent same-elevation forest neighbors touching grass (soft woodland moss feathering). */
  adjForestNegX?: boolean;
  adjForestNegY?: boolean;
  adjForestPosX?: boolean;
  adjForestPosY?: boolean;
}

export interface SeamlessTerrainPatterns {
  landPattern: FillPattern;
  waterPattern: FillPattern;
  destroy: () => void;
}

/** Smooth RGB interpolation between two 24-bit hex colors. */
export function mixHex(a: number, b: number, t: number): number {
  const u = Math.max(0, Math.min(1, t));
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const br = (b >> 16) & 255;
  const bg = (b >> 8) & 255;
  const bb = b & 255;
  const r = Math.round(ar + (br - ar) * u);
  const g = Math.round(ag + (bg - ag) * u);
  const bl = Math.round(ab + (bb - ab) * u);
  return (r << 16) | (g << 8) | bl;
}

function hash2i(ix: number, iy: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function quintic(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Smooth continuous 2D value noise in [0, 1] with zero grid/checkerboard artifacts. */
export function smoothNoise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = quintic(x - ix);
  const fy = quintic(y - iy);
  const v00 = hash2i(ix, iy);
  const v10 = hash2i(ix + 1, iy);
  const v01 = hash2i(ix, iy + 1);
  const v11 = hash2i(ix + 1, iy + 1);
  const a = v00 + (v10 - v00) * fx;
  const b = v01 + (v11 - v01) * fx;
  return a + (b - a) * fy;
}

/** Two-octave fractal Brownian motion noise in [0, 1] for sweeping natural landscape variation. */
export function fbmNoise2D(x: number, y: number): number {
  return smoothNoise2D(x, y) * 0.68 + smoothNoise2D(x * 2.15 + 17.3, y * 2.15 - 9.7) * 0.32;
}

/** Periodic seamless noise on a toroidal [0, period) grid so repeating GPU textures have zero seams. */
function periodicNoise2D(x: number, y: number, period: number, seedOffset: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = quintic(x - ix);
  const fy = quintic(y - iy);
  const x0 = ((ix % period) + period) % period;
  const y0 = ((iy % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y1 = (y0 + 1) % period;
  const v00 = hash2i(x0 + seedOffset, y0 + seedOffset * 3);
  const v10 = hash2i(x1 + seedOffset, y0 + seedOffset * 3);
  const v01 = hash2i(x0 + seedOffset, y1 + seedOffset * 3);
  const v11 = hash2i(x1 + seedOffset, y1 + seedOffset * 3);
  const a = v00 + (v10 - v00) * fx;
  const b = v01 + (v11 - v01) * fx;
  return a + (b - a) * fy;
}

/**
 * Samples a smooth, continuous natural meadow color at tile (x, y) without any alternating
 * chessboard/checkerboard tiling. Large sunlit and lush-shade swells flow across 5–10 tiles.
 */
export function sampleContinuousGrass(x: number, y: number, pal: SeasonPalette): number {
  const macro = fbmNoise2D(x * 0.22 + 3.1, y * 0.22 + 7.4);
  const micro = smoothNoise2D(x * 0.65 - 4.2, y * 0.65 + 1.9);
  const t = Math.max(0, Math.min(1, macro * 0.78 + micro * 0.22));
  const bright = pal.grass[2] ?? pal.grass[0]!;
  const mid = pal.grass[0]!;
  const lush = pal.grass[3] ?? pal.grass[1] ?? pal.grass[0]!;
  return t < 0.5 ? mixHex(lush, mid, t * 2) : mixHex(mid, bright, (t - 0.5) * 2);
}

/**
 * Deterministic organic shoreline wave offset for an edge midpoint so adjacent tiles share
 * smoothly meandering riverbanks instead of rigid straight grid lines.
 */
function edgeMeander(x: number, y: number, edgeSalt: number): number {
  const n = hash2i(x * 13 + edgeSalt, y * 29 - edgeSalt * 5);
  return (n - 0.5) * 5.2;
}

/**
 * Generates toroidally seamless 256×256 HD procedural ground micro-grain and seabed caustic patterns
 * using PixiJS v8 global-space repeating FillPatterns. Returns null safely in headless environments.
 */
export function createSeamlessTerrainPatterns(): SeamlessTerrainPatterns | null {
  if (typeof document === 'undefined') return null;
  const size = 256;

  const makePatternCanvas = (mode: 'land' | 'water'): HTMLCanvasElement | null => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const img = ctx.createImageData(size, size);
    const data = img.data;

    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const u = px / size;
        const v = py / size;
        const idx = (py * size + px) * 4;
        if (mode === 'land') {
          // Multi-scale organic earth/grass/pebble micro-texture with zero visible tile seams
          const n1 = periodicNoise2D(u * 8, v * 8, 8, 11);
          const n2 = periodicNoise2D(u * 20, v * 20, 20, 47);
          const n3 = periodicNoise2D(u * 48, v * 48, 48, 103);
          const speckle = hash2i(px * 3 + 7, py * 5 + 13);
          const vNorm = n1 * 0.42 + n2 * 0.34 + n3 * 0.16 + speckle * 0.08;
          // Warm sunlit organic highlights (>0.5) and cool earthy micro-shadows (<0.5)
          const delta = (vNorm - 0.5) * 2;
          if (delta >= 0) {
            data[idx] = 255;
            data[idx + 1] = 250;
            data[idx + 2] = 228;
            data[idx + 3] = Math.round(Math.min(255, delta * 92));
          } else {
            data[idx] = 24;
            data[idx + 1] = 36;
            data[idx + 2] = 22;
            data[idx + 3] = Math.round(Math.min(255, -delta * 86));
          }
        } else {
          // Soft seabed depth ripples & subtle sunlit marine caustic webbing
          const w1 = periodicNoise2D(u * 6, v * 6, 6, 211);
          const w2 = periodicNoise2D(u * 14, v * 14, 14, 307);
          const ridge = 1 - Math.abs((w1 * 0.6 + w2 * 0.4) * 2 - 1);
          const caustic = Math.pow(ridge, 3.2);
          data[idx] = 218;
          data[idx + 1] = 248;
          data[idx + 2] = 255;
          data[idx + 3] = Math.round(Math.min(255, caustic * 96));
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  };

  const landCanvas = makePatternCanvas('land');
  const waterCanvas = makePatternCanvas('water');
  if (!landCanvas || !waterCanvas) return null;

  const landTex = Texture.from(landCanvas);
  const waterTex = Texture.from(waterCanvas);
  landTex.source.addressMode = 'repeat';
  waterTex.source.addressMode = 'repeat';

  const landPattern = new FillPattern(landTex, 'repeat');
  const waterPattern = new FillPattern(waterTex, 'repeat');

  return {
    landPattern,
    waterPattern,
    destroy: () => {
      landTex.destroy(true);
      waterTex.destroy(true);
    },
  };
}

/**
 * Draws a smooth, organically curved water/lake tile with meandering shallow shelves,
 * rounded inner-corner riverbanks (eliminating sharp 90° water bends), diagonal shoals,
 * and seamless world-space seabed shimmer.
 */
export function drawOrganicWaterTile(
  g: Graphics,
  ox: number,
  oy: number,
  x: number,
  y: number,
  terrain: 'water' | 'lake',
  pal: SeasonPalette,
  ctx: BiomeBlendContext,
  detail: number,
  waterPattern?: FillPattern | null,
): void {
  const diamond = [ox, oy, ox + 32, oy + 16, ox, oy + 32, ox - 32, oy + 16];
  const baseWater = terrain === 'lake' ? shade(pal.water, 0.95) : pal.water;
  const depth = ctx.waterDepth ?? 1;
  const noiseTint = fbmNoise2D(x * 0.28 + 11, y * 0.28 + 5);
  const deepCol = shade(baseWater, 0.8 + noiseTint * 0.08);
  const midCol = shade(baseWater, 0.96 + noiseTint * 0.08);
  const shallowCol = shade(baseWater, 1.1 + noiseTint * 0.06);
  const color = depth === 0 ? shallowCol : depth >= 2 ? deepCol : midCol;

  g.poly(diamond).fill(color);
  if (detail >= 1 && waterPattern) {
    g.poly(diamond).fill({ fill: waterPattern, alpha: depth === 0 ? 0.22 : 0.14 });
  }
  if (detail < 1) return;

  const shallowOuter = pal.snow ? 0xb4dae8 : 0x64cadf;
  const shallowInner = pal.snow ? 0xd5edf6 : 0xa9e7f0;
  const sandBed = pal.snow ? 0xd2dce0 : 0xdecca2;

  // 1. Curved meandering shallow-water shelves along every coastal edge
  // Diamond vertices: T=(ox, oy), R=(ox+32, oy+16), B=(ox, oy+32), L=(ox-32, oy+16)
  const drawShallowEdge = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    inDx: number,
    inDy: number,
    m: number,
    alphaScale: number,
  ): void => {
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    // Outer turquoise shelf with organic curve
    g.moveTo(ax, ay)
      .lineTo(bx, by)
      .lineTo(bx + inDx * 0.42, by + inDy * 0.42)
      .quadraticCurveTo(mx + inDx * 0.68 + m * 0.35, my + inDy * 0.68 + m * 0.22, ax + inDx * 0.42, ay + inDy * 0.42)
      .closePath()
      .fill({ color: shallowOuter, alpha: 0.32 * alphaScale });
    // Inner luminous shelf
    g.moveTo(ax, ay)
      .lineTo(bx, by)
      .lineTo(bx + inDx * 0.22, by + inDy * 0.22)
      .quadraticCurveTo(mx + inDx * 0.38 + m * 0.25, my + inDy * 0.38 + m * 0.16, ax + inDx * 0.22, ay + inDy * 0.22)
      .closePath()
      .fill({ color: shallowInner, alpha: 0.38 * alphaScale });
    // Warm submerged sandy/pebble bed right against the shoreline
    g.moveTo(ax, ay)
      .lineTo(bx, by)
      .lineTo(bx + inDx * 0.1, by + inDy * 0.1)
      .quadraticCurveTo(mx + inDx * 0.18 + m * 0.15, my + inDy * 0.18 + m * 0.1, ax + inDx * 0.1, ay + inDy * 0.1)
      .closePath()
      .fill({ color: sandBed, alpha: 0.32 * alphaScale });
  };

  if (ctx.coastNegX) drawShallowEdge(ox - 32, oy + 16, ox, oy, 16, 8, edgeMeander(x, y, 1), 1.0);
  if (ctx.coastNegY) drawShallowEdge(ox, oy, ox + 32, oy + 16, -16, 8, edgeMeander(x, y, 2), 1.0);
  if (ctx.coastPosX) drawShallowEdge(ox + 32, oy + 16, ox, oy + 32, -16, -8, edgeMeander(x, y, 3), 0.88);
  if (ctx.coastPosY) drawShallowEdge(ox - 32, oy + 16, ox, oy + 32, 16, -8, edgeMeander(x, y, 4), 0.88);

  // 2. Diagonal protruding peninsula shoal glow (soft curved halo around diagonal land corners)
  if (ctx.diagLandTop && !ctx.coastNegX && !ctx.coastNegY) {
    g.moveTo(ox, oy)
      .lineTo(ox - 12, oy + 6)
      .quadraticCurveTo(ox, oy + 10.5, ox + 12, oy + 6)
      .closePath()
      .fill({ color: shallowOuter, alpha: 0.32 });
  }
  if (ctx.diagLandRight && !ctx.coastNegY && !ctx.coastPosX) {
    g.moveTo(ox + 32, oy + 16)
      .lineTo(ox + 20, oy + 10)
      .quadraticCurveTo(ox + 15, oy + 16, ox + 20, oy + 22)
      .closePath()
      .fill({ color: shallowOuter, alpha: 0.3 });
  }
  if (ctx.diagLandBottom && !ctx.coastPosX && !ctx.coastPosY) {
    g.moveTo(ox, oy + 32)
      .lineTo(ox - 12, oy + 26)
      .quadraticCurveTo(ox, oy + 21.5, ox + 12, oy + 26)
      .closePath()
      .fill({ color: shallowOuter, alpha: 0.28 });
  }
  if (ctx.diagLandLeft && !ctx.coastPosY && !ctx.coastNegX) {
    g.moveTo(ox - 32, oy + 16)
      .lineTo(ox - 20, oy + 10)
      .quadraticCurveTo(ox - 15, oy + 16, ox - 20, oy + 22)
      .closePath()
      .fill({ color: shallowOuter, alpha: 0.3 });
  }

  // 3. Curved inner-corner riverbank fillets: rounds off sharp 90° concave water bends seamlessly!
  const grassCol = sampleContinuousGrass(x, y, pal);
  const drawInnerBankFillet = (
    cx: number,
    cy: number,
    p1x: number,
    p1y: number,
    p2x: number,
    p2y: number,
    ctrlX: number,
    ctrlY: number,
    sandy: boolean,
  ): void => {
    const bankCol = sandy ? pal.sand : grassCol;
    const dampCol = sandy ? shade(pal.sand, 0.78) : shade(grassCol, 0.74);
    // Outer translucent shallow water cushion curving around the rounded bank
    g.moveTo(cx, cy)
      .lineTo(p1x, p1y)
      .quadraticCurveTo(ctrlX + (ctrlX - cx) * 0.42, ctrlY + (ctrlY - cy) * 0.42, p2x, p2y)
      .closePath()
      .fill({ color: shallowInner, alpha: 0.42 });
    // Damp wet shoreline rim following the exact organic curve
    const w1x = cx + (p1x - cx) * 0.84;
    const w1y = cy + (p1y - cy) * 0.84;
    const w2x = cx + (p2x - cx) * 0.84;
    const w2y = cy + (p2y - cy) * 0.84;
    g.moveTo(cx, cy)
      .lineTo(w1x, w1y)
      .quadraticCurveTo(ctrlX + (ctrlX - cx) * 0.14, ctrlY + (ctrlY - cy) * 0.14, w2x, w2y)
      .closePath()
      .fill({ color: dampCol, alpha: 0.86 });
    // Main curved meadow/beach bank smoothly rounding the sharp 90° bend
    const b1x = cx + (p1x - cx) * 0.68;
    const b1y = cy + (p1y - cy) * 0.68;
    const b2x = cx + (p2x - cx) * 0.68;
    const b2y = cy + (p2y - cy) * 0.68;
    g.moveTo(cx, cy)
      .lineTo(b1x, b1y)
      .quadraticCurveTo(ctrlX * 0.72 + cx * 0.28, ctrlY * 0.72 + cy * 0.28, b2x, b2y)
      .closePath()
      .fill(bankCol);
  };

  // Top inner corner (negX + negY both land)
  if (ctx.coastNegX && ctx.coastNegY) {
    drawInnerBankFillet(
      ox, oy,
      ox - 20, oy + 10,
      ox + 20, oy + 10,
      ox, oy + 11,
      Boolean(ctx.shoreSandNegX || ctx.shoreSandNegY),
    );
  }
  // Right inner corner (negY + posX both land)
  if (ctx.coastNegY && ctx.coastPosX) {
    drawInnerBankFillet(
      ox + 32, oy + 16,
      ox + 12, oy + 6,
      ox + 12, oy + 26,
      ox + 14, oy + 16,
      Boolean(ctx.shoreSandNegY || ctx.shoreSandPosX),
    );
  }
  // Bottom inner corner (posX + posY both land)
  if (ctx.coastPosX && ctx.coastPosY) {
    drawInnerBankFillet(
      ox, oy + 32,
      ox + 20, oy + 22,
      ox - 20, oy + 22,
      ox, oy + 21,
      Boolean(ctx.shoreSandPosX || ctx.shoreSandPosY),
    );
  }
  // Left inner corner (posY + negX both land)
  if (ctx.coastPosY && ctx.coastNegX) {
    drawInnerBankFillet(
      ox - 32, oy + 16,
      ox - 12, oy + 26,
      ox - 12, oy + 6,
      ox - 14, oy + 16,
      Boolean(ctx.shoreSandPosY || ctx.shoreSandNegX),
    );
  }
}

/**
 * Draws an organically rounded, neighbor-connected fertile/terrace soil plot over the meadow base.
 * Connected fertile edges extend flush across tile seams; exposed edges inset and round off softly
 * with warm meadow-to-loam verges, completely eliminating the brown square checkerboard look!
 */
export function drawOrganicFertilePatch(
  g: Graphics,
  ox: number,
  oy: number,
  x: number,
  y: number,
  terrain: 'fertile' | 'terrace',
  grass: number,
  pal: SeasonPalette,
  ctx: BiomeBlendContext,
  detail: number,
): void {
  const soilCol = terrain === 'terrace' ? (pal.snow ? 0xe4e8ea : shade(pal.fertile, 1.08)) : pal.fertile;
  const vergeCol = mixHex(grass, soilCol, 0.45);
  const furrowCol = terrain === 'terrace' ? shade(pal.grass[0]!, 0.9) : pal.furrow;

  // Isometric local (u, v) in [0, 1] -> screen coordinates inside the tile diamond:
  // u = 0 is negX edge (L->T), u = 1 is posX edge (R->B)
  // v = 0 is negY edge (T->R), v = 1 is posY edge (B->L)
  const pt = (u: number, v: number): [number, number] => [ox + (u - v) * 32, oy + (u + v) * 16];

  const pad = 0.16;
  const u0 = ctx.sameFertileNegX ? 0 : pad;
  const u1 = ctx.sameFertilePosX ? 1 : 1 - pad;
  const v0 = ctx.sameFertileNegY ? 0 : pad;
  const v1 = ctx.sameFertilePosY ? 1 : 1 - pad;

  const drawRoundedUvRect = (
    ru0: number,
    ru1: number,
    rv0: number,
    rv1: number,
    r: number,
    fillCol: number,
    alpha = 1,
  ): void => {
    const rTL = !ctx.sameFertileNegX && !ctx.sameFertileNegY ? r : 0.01;
    const rTR = !ctx.sameFertilePosX && !ctx.sameFertileNegY ? r : 0.01;
    const rBR = !ctx.sameFertilePosX && !ctx.sameFertilePosY ? r : 0.01;
    const rBL = !ctx.sameFertileNegX && !ctx.sameFertilePosY ? r : 0.01;

    const [s0x, s0y] = pt(ru0 + rTL, rv0);
    const [e0x, e0y] = pt(ru1 - rTR, rv0);
    const [cTRx, cTRy] = pt(ru1, rv0);
    const [s1x, s1y] = pt(ru1, rv0 + rTR);
    const [e1x, e1y] = pt(ru1, rv1 - rBR);
    const [cBRx, cBRy] = pt(ru1, rv1);
    const [s2x, s2y] = pt(ru1 - rBR, rv1);
    const [e2x, e2y] = pt(ru0 + rBL, rv1);
    const [cBLx, cBLy] = pt(ru0, rv1);
    const [s3x, s3y] = pt(ru0, rv1 - rBL);
    const [e3x, e3y] = pt(ru0, rv0 + rTL);
    const [cTLx, cTLy] = pt(ru0, rv0);

    g.moveTo(s0x, s0y)
      .lineTo(e0x, e0y)
      .quadraticCurveTo(cTRx, cTRy, s1x, s1y)
      .lineTo(e1x, e1y)
      .quadraticCurveTo(cBRx, cBRy, s2x, s2y)
      .lineTo(e2x, e2y)
      .quadraticCurveTo(cBLx, cBLy, s3x, s3y)
      .lineTo(e3x, e3y)
      .quadraticCurveTo(cTLx, cTLy, s0x, s0y)
      .closePath()
      .fill({ color: fillCol, alpha });
  };

  // Soft grass-loam feathered outer verge halo around exposed edges
  if (detail >= 1) {
    drawRoundedUvRect(
      Math.max(0, u0 - 0.06),
      Math.min(1, u1 + 0.06),
      Math.max(0, v0 - 0.06),
      Math.min(1, v1 + 0.06),
      0.22,
      vergeCol,
      0.72,
    );
  }
  // Core rich organic loam soil with subtle natural tone shift
  const soilTone = shade(soilCol, 0.95 + smoothNoise2D(x * 0.45 + 2, y * 0.45 + 9) * 0.1);
  drawRoundedUvRect(u0, u1, v0, v1, 0.2, soilTone, 1);

  // Tilled furrows clipped cleanly inside the rounded soil contour
  if (detail >= 1) {
    const fU0 = Math.min(0.45, u0 + (ctx.sameFertileNegX ? 0.02 : 0.1));
    const fU1 = Math.max(0.55, u1 - (ctx.sameFertilePosX ? 0.02 : 0.1));
    for (let i = 1; i <= 3; i++) {
      const f = i / 4;
      const v = v0 + (v1 - v0) * f;
      const [ax, ay] = pt(fU0, v);
      const [bx, by] = pt(fU1, v);
      g.moveTo(ax, ay).lineTo(bx, by).stroke({ color: furrowCol, width: 1.35, alpha: 0.62, cap: 'round' });
    }
  }
}

/**
 * Draws smooth organic biome seam blends on land tiles:
 * - Rounded peninsula tips & curved wet-sand/pebble/reed riverbanks touching water
 * - Feathered sand-to-grass dune transitions across BOTH sides of coastal beach seams
 * - Soft woodland moss feathering where forests border open grass meadows
 */
export function drawOrganicBiomeSeams(
  g: Graphics,
  ox: number,
  oy: number,
  x: number,
  y: number,
  terrain: TerrainId,
  grass: number,
  pal: SeasonPalette,
  ctx: BiomeBlendContext,
  detail: number,
): void {
  if (detail < 1) return;

  // 1. Curved wet-sand / earthy riverbank transitions on coastal land tiles
  const dampCol = terrain === 'sand' ? shade(pal.sand, 0.78) : shade(grass, 0.75);
  const pebbleCol = pal.snow ? 0xd6dfe6 : 0xbba98a;
  const waterEdgeCol = shade(pal.water, 1.08);
  const shallowGlow = pal.snow ? 0xd5edf6 : 0x9ce3ee;

  const drawCurvedWetEdge = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    inDx: number,
    inDy: number,
    m: number,
  ): void => {
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    // Soft damp earthy/wet-sand berm curving organically inland
    g.moveTo(ax, ay)
      .lineTo(bx, by)
      .lineTo(bx + inDx * 0.16, by + inDy * 0.16)
      .quadraticCurveTo(mx + inDx * 0.32 + m * 0.25, my + inDy * 0.32 + m * 0.16, ax + inDx * 0.16, ay + inDy * 0.16)
      .closePath()
      .fill({ color: dampCol, alpha: 0.46 });
    // Fine pebble / shell shore strand
    g.moveTo(ax, ay)
      .lineTo(bx, by)
      .lineTo(bx + inDx * 0.08, by + inDy * 0.08)
      .quadraticCurveTo(mx + inDx * 0.16 + m * 0.14, my + inDy * 0.16 + m * 0.09, ax + inDx * 0.08, ay + inDy * 0.08)
      .closePath()
      .fill({ color: pebbleCol, alpha: 0.38 });

    // Subtle river reeds / coastal sea-grass blades clinging to grassy riverbanks
    if (detail >= 2 && !pal.snow && (terrain === 'grass' || terrain === 'forest') && hash2i(x * 7 + Math.round(inDx), y * 11) > 0.45) {
      const rx = mx + inDx * 0.14;
      const ry = my + inDy * 0.14;
      const reed = shade(pal.pine, 1.05);
      g.moveTo(rx - 2, ry).lineTo(rx - 3.5, ry - 5).stroke({ color: reed, width: 0.9, alpha: 0.78 });
      g.moveTo(rx, ry + 0.5).lineTo(rx + 0.8, ry - 5.8).stroke({ color: shade(reed, 1.15), width: 0.9, alpha: 0.82 });
      g.moveTo(rx + 2, ry).lineTo(rx + 3.6, ry - 4.4).stroke({ color: reed, width: 0.85, alpha: 0.72 });
    }
  };

  if (ctx.wetNegX) drawCurvedWetEdge(ox - 32, oy + 16, ox, oy, 16, 8, edgeMeander(x, y, 5));
  if (ctx.wetNegY) drawCurvedWetEdge(ox, oy, ox + 32, oy + 16, -16, 8, edgeMeander(x, y, 6));
  if (ctx.wetPosX) drawCurvedWetEdge(ox + 32, oy + 16, ox, oy + 32, -16, -8, edgeMeander(x, y, 7));
  if (ctx.wetPosY) drawCurvedWetEdge(ox - 32, oy + 16, ox, oy + 32, 16, -8, edgeMeander(x, y, 8));

  // 2. Outer Peninsula Corner Rounding: curves sharp 90° protruding land/sand capes cleanly into water!
  const drawRoundedPeninsulaCorner = (
    cx: number,
    cy: number,
    p1x: number,
    p1y: number,
    p2x: number,
    p2y: number,
    ctrlX: number,
    ctrlY: number,
  ): void => {
    // Soft wet beach curve right behind the water arc
    g.moveTo(cx, cy)
      .lineTo(p1x, p1y)
      .quadraticCurveTo(ctrlX + (ctrlX - cx) * 0.25, ctrlY + (ctrlY - cy) * 0.25, p2x, p2y)
      .closePath()
      .fill({ color: dampCol, alpha: 0.52 });
    // Translucent shallow water arc rounding off the sharp diamond point
    const w1x = cx + (p1x - cx) * 0.84;
    const w1y = cy + (p1y - cy) * 0.84;
    const w2x = cx + (p2x - cx) * 0.84;
    const w2y = cy + (p2y - cy) * 0.84;
    g.moveTo(cx, cy)
      .lineTo(w1x, w1y)
      .quadraticCurveTo(ctrlX, ctrlY, w2x, w2y)
      .closePath()
      .fill({ color: shallowGlow, alpha: 0.85 });
    const inner1x = cx + (p1x - cx) * 0.62;
    const inner1y = cy + (p1y - cy) * 0.62;
    const inner2x = cx + (p2x - cx) * 0.62;
    const inner2y = cy + (p2y - cy) * 0.62;
    g.moveTo(cx, cy)
      .lineTo(inner1x, inner1y)
      .quadraticCurveTo(ctrlX * 0.72 + cx * 0.28, ctrlY * 0.72 + cy * 0.28, inner2x, inner2y)
      .closePath()
      .fill({ color: waterEdgeCol, alpha: 0.92 });
  };

  if (ctx.wetNegX && ctx.wetNegY) {
    drawRoundedPeninsulaCorner(ox, oy, ox - 16, oy + 8, ox + 16, oy + 8, ox, oy + 7.5);
  }
  if (ctx.wetNegY && ctx.wetPosX) {
    drawRoundedPeninsulaCorner(ox + 32, oy + 16, ox + 16, oy + 8, ox + 16, oy + 24, ox + 18, oy + 16);
  }
  if (ctx.wetPosX && ctx.wetPosY) {
    drawRoundedPeninsulaCorner(ox, oy + 32, ox + 16, oy + 24, ox - 16, oy + 24, ox, oy + 24.5);
  }
  if (ctx.wetPosY && ctx.wetNegX) {
    drawRoundedPeninsulaCorner(ox - 32, oy + 16, ox - 16, oy + 24, ox - 16, oy + 8, ox - 18, oy + 16);
  }

  // 3. Soft curved biome blend fringe helper along an edge
  const drawBiomeFringe = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    inDx: number,
    inDy: number,
    col: number,
    alpha: number,
    reach: number,
    m: number,
  ): void => {
    const mx = (ax + bx) * 0.5;
    const my = (ay + by) * 0.5;
    g.moveTo(ax, ay)
      .lineTo(bx, by)
      .lineTo(bx + inDx * (reach * 0.45), by + inDy * (reach * 0.45))
      .quadraticCurveTo(
        mx + inDx * reach + m * 0.35,
        my + inDy * reach + m * 0.22,
        ax + inDx * (reach * 0.45),
        ay + inDy * (reach * 0.45),
      )
      .closePath()
      .fill({ color: col, alpha });
  };

  // 4. Sand <-> Meadow soft dune transitions on BOTH sides of the seam (kills square yellow sand blocks!)
  if (terrain === 'sand') {
    const duneGrass = mixHex(pal.sand, grass, 0.58);
    if (!ctx.sameSandNegX && !ctx.wetNegX) {
      drawBiomeFringe(ox - 32, oy + 16, ox, oy, 16, 8, duneGrass, 0.62, 0.42, edgeMeander(x, y, 11));
      drawBiomeFringe(ox - 32, oy + 16, ox, oy, 16, 8, grass, 0.46, 0.22, edgeMeander(x, y, 12));
    }
    if (!ctx.sameSandNegY && !ctx.wetNegY) {
      drawBiomeFringe(ox, oy, ox + 32, oy + 16, -16, 8, duneGrass, 0.62, 0.42, edgeMeander(x, y, 13));
      drawBiomeFringe(ox, oy, ox + 32, oy + 16, -16, 8, grass, 0.46, 0.22, edgeMeander(x, y, 14));
    }
    if (!ctx.sameSandPosX && !ctx.wetPosX) {
      drawBiomeFringe(ox + 32, oy + 16, ox, oy + 32, -16, -8, duneGrass, 0.62, 0.42, edgeMeander(x, y, 15));
      drawBiomeFringe(ox + 32, oy + 16, ox, oy + 32, -16, -8, grass, 0.46, 0.22, edgeMeander(x, y, 16));
    }
    if (!ctx.sameSandPosY && !ctx.wetPosY) {
      drawBiomeFringe(ox - 32, oy + 16, ox, oy + 32, 16, -8, duneGrass, 0.62, 0.42, edgeMeander(x, y, 17));
      drawBiomeFringe(ox - 32, oy + 16, ox, oy + 32, 16, -8, grass, 0.46, 0.22, edgeMeander(x, y, 18));
    }
  } else if (terrain === 'grass' || terrain === 'forest' || terrain === 'hill' || terrain === 'fertile') {
    // Warm sunlit sand drift spilling smoothly onto adjacent grass edges
    const sandDrift = mixHex(grass, pal.sand, 0.62);
    if (ctx.adjSandNegX) drawBiomeFringe(ox - 32, oy + 16, ox, oy, 16, 8, sandDrift, 0.52, 0.34, edgeMeander(x, y, 21));
    if (ctx.adjSandNegY) drawBiomeFringe(ox, oy, ox + 32, oy + 16, -16, 8, sandDrift, 0.52, 0.34, edgeMeander(x, y, 22));
    if (ctx.adjSandPosX) drawBiomeFringe(ox + 32, oy + 16, ox, oy + 32, -16, -8, sandDrift, 0.52, 0.34, edgeMeander(x, y, 23));
    if (ctx.adjSandPosY) drawBiomeFringe(ox - 32, oy + 16, ox, oy + 32, 16, -8, sandDrift, 0.52, 0.34, edgeMeander(x, y, 24));

    // Soft shaded woodland moss edge spilling from forests onto open grass
    if (terrain === 'grass') {
      const mossEdge = shade(grass, 0.87);
      if (ctx.adjForestNegX) drawBiomeFringe(ox - 32, oy + 16, ox, oy, 16, 8, mossEdge, 0.54, 0.38, edgeMeander(x, y, 31));
      if (ctx.adjForestNegY) drawBiomeFringe(ox, oy, ox + 32, oy + 16, -16, 8, mossEdge, 0.54, 0.38, edgeMeander(x, y, 32));
      if (ctx.adjForestPosX) drawBiomeFringe(ox + 32, oy + 16, ox, oy + 32, -16, -8, mossEdge, 0.54, 0.38, edgeMeander(x, y, 33));
      if (ctx.adjForestPosY) drawBiomeFringe(ox - 32, oy + 16, ox, oy + 32, 16, -8, mossEdge, 0.54, 0.38, edgeMeander(x, y, 34));
    }
  }
}
