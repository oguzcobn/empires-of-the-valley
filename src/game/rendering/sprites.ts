import type { FillPattern, Graphics } from 'pixi.js';
import { junctionKind } from './roadGeometry';
import type { PavedLinks } from './roadGeometry';
import type { RoadType, TerrainId } from '../core/types';
import { COLORS } from './palette';
import type { SeasonPalette } from './palette';
import { P, shade } from './iso';
import { drawCityCar } from './trafficSprites';
import type { Pt } from './iso';
import {
  drawOrganicBiomeSeams,
  drawOrganicFertilePatch,
  drawOrganicWaterTile,
  sampleContinuousGrass,
  type BiomeBlendContext,
} from './terrainBlend';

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
  const species = ((kind % 4) + 4) % 4;
  // Soft dappled ground shadow anchored beneath trunk
  g.ellipse(1.2 * scale, 0.8 * scale, 10.5 * scale, 4.4 * scale).fill({ color: COLORS.shadow, alpha: 0.19 });

  if (species === 0) {
    // 1. Alpine Spruce / Pine: flared bark trunk + 4 scalloped asymmetric needle tiers
    g.poly([
      -2.3 * scale, 0.5 * scale,
      -1.4 * scale, -10 * scale,
      1.4 * scale, -10 * scale,
      2.3 * scale, 0.5 * scale,
    ]).fill(COLORS.trunk);
    g.poly([-1.8 * scale, 0.2 * scale, -1.1 * scale, -9 * scale, -0.2 * scale, -9 * scale, -0.5 * scale, 0.2 * scale])
      .fill(shade(COLORS.trunk, 1.2));

    for (let i = 0; i < 4; i++) {
      const y = -5.5 * scale - i * 6.8 * scale;
      const w = (12.2 - i * 2.25) * scale;
      const top = y - (11.5 - i * 0.6) * scale;
      const foliage = shade(pal.pine, 0.84 + i * 0.1);
      // Deep shadow under-tier for volumetric depth
      g.ellipse(0.5 * scale, y + 0.6 * scale, w * 0.72, 2.6 * scale).fill({ color: shade(foliage, 0.56), alpha: 0.6 });
      // Scalloped natural pine boughs
      g.poly([
        -w, y - 0.6 * scale,
        -w * 0.62, y + 1.1 * scale,
        -w * 0.24, y + 0.4 * scale,
        0, y + 1.6 * scale,
        w * 0.34, y + 0.5 * scale,
        w * 0.7, y + 1.0 * scale,
        w, y - 0.4 * scale,
        w * 0.48, y - 4.4 * scale,
        0, top,
        -w * 0.52, y - 4.2 * scale,
      ]).fill(foliage);
      // Warm sunlit left needle ridge
      g.poly([
        -w * 0.92, y - 0.4 * scale,
        -w * 0.46, y - 4.0 * scale,
        0, top,
        -w * 0.16, y - 1.2 * scale,
        -w * 0.55, y + 0.5 * scale,
      ]).fill(shade(foliage, 1.26));
      // Cool shaded right flank
      g.poly([0, top, w * 0.48, y - 4.4 * scale, w, y - 0.4 * scale, w * 0.24, y + 0.4 * scale])
        .fill(shade(foliage, 0.7));
      if (pal.snow) {
        g.poly([
          -w * 0.56, y - 4.8 * scale,
          -w * 0.18, y - 3.4 * scale,
          w * 0.12, y - 4.2 * scale,
          w * 0.52, y - 4.6 * scale,
          0, top,
        ]).fill(0xf6fafc);
        g.poly([0, top, w * 0.52, y - 4.6 * scale, w * 0.12, y - 4.2 * scale]).fill(0xd9e6f0);
      }
    }
  } else if (species === 2) {
    // 2. Coastal Cypress: slender tapered evergreen spire (signature Black Sea / Mediterranean silhouette)
    g.poly([-1.6 * scale, 0.4 * scale, -1.1 * scale, -7 * scale, 1.1 * scale, -7 * scale, 1.6 * scale, 0.4 * scale])
      .fill(COLORS.trunk);
    const cy = shade(pal.pine, 0.92);
    g.poly([
      -5.8 * scale, -6 * scale,
      -6.6 * scale, -14 * scale,
      -5.2 * scale, -22 * scale,
      -3.1 * scale, -30 * scale,
      0, -37 * scale,
      2.9 * scale, -29 * scale,
      5.0 * scale, -21 * scale,
      6.4 * scale, -13 * scale,
      5.4 * scale, -6 * scale,
      0, -4.5 * scale,
    ]).fill(cy);
    // Sunlit left rib & dark shaded right flank
    g.poly([
      -5.6 * scale, -6.5 * scale,
      -6.3 * scale, -14 * scale,
      -4.8 * scale, -22 * scale,
      0, -37 * scale,
      -1.2 * scale, -20 * scale,
      -1.6 * scale, -5.5 * scale,
    ]).fill(shade(cy, 1.24));
    g.poly([
      0, -37 * scale,
      2.9 * scale, -29 * scale,
      5.0 * scale, -21 * scale,
      6.4 * scale, -13 * scale,
      5.4 * scale, -6 * scale,
      0.8 * scale, -5.2 * scale,
    ]).fill(shade(cy, 0.72));
    if (pal.snow) {
      g.poly([-3.0 * scale, -27 * scale, 0, -37 * scale, 2.7 * scale, -28 * scale, 0, -25 * scale]).fill(0xf5f9fc);
    }
  } else if (species === 3) {
    // 3. Silver Birch / Blossom / Autumn Maple: pale bark with lenticels & airy layered crown
    const bark = 0xd9d2c5;
    g.poly([-2.1 * scale, 0.5 * scale, -1.3 * scale, -14 * scale, 1.2 * scale, -14 * scale, 2.0 * scale, 0.5 * scale])
      .fill(bark);
    g.poly([0.1 * scale, 0.5 * scale, 0.2 * scale, -14 * scale, 1.2 * scale, -14 * scale, 2.0 * scale, 0.5 * scale])
      .fill(shade(bark, 0.8));
    // Subtle dark birch bark horizontal flecks
    for (let k = -3; k >= -12; k -= 3) {
      line(g, [-1.2 * scale, k * scale], [0.5 * scale, k * scale], 0x5d5349, 0.7 * scale, 0.65);
    }
    if (pal.snow) {
      line(g, [0, -13 * scale], [-6.8 * scale, -23 * scale], 0x9b9288, 1.2 * scale);
      line(g, [0, -13 * scale], [6.2 * scale, -24 * scale], 0x9b9288, 1.2 * scale);
      line(g, [0, -14 * scale], [0.4 * scale, -28 * scale], 0x9b9288, 1.1 * scale);
      g.ellipse(-4.2 * scale, -22 * scale, 4.2 * scale, 1.5 * scale).fill(0xf7fafc);
      g.ellipse(4.4 * scale, -23.5 * scale, 4 * scale, 1.5 * scale).fill(0xf7fafc);
    } else {
      const accent = pal.leaf[pal.leaf.length - 1] ?? pal.leaf[0]!;
      g.ellipse(2.2 * scale, -19 * scale, 10.5 * scale, 7.2 * scale).fill(shade(accent, 0.7));
      g.ellipse(-6.2 * scale, -20.5 * scale, 6.8 * scale, 6.0 * scale).fill(shade(accent, 0.94));
      g.ellipse(6.0 * scale, -21.5 * scale, 6.5 * scale, 5.8 * scale).fill(shade(accent, 0.82));
      g.ellipse(-1.2 * scale, -26 * scale, 8.2 * scale, 7.2 * scale).fill(accent);
      g.ellipse(-4.6 * scale, -28.5 * scale, 4.8 * scale, 3.3 * scale).fill(shade(accent, 1.18));
      g.ellipse(2.4 * scale, -29.5 * scale, 3.6 * scale, 2.5 * scale).fill(shade(accent, 1.12));
    }
  } else {
    // 4. Broadleaf Oak / Beech: rooted trunk, branching boughs & rich multi-lobe crown
    g.poly([-3.0 * scale, 0.6 * scale, -1.8 * scale, -12 * scale, 1.8 * scale, -12 * scale, 3.0 * scale, 0.6 * scale])
      .fill(COLORS.trunk);
    g.poly([-2.4 * scale, 0.4 * scale, -1.4 * scale, -11.5 * scale, -0.2 * scale, -11.5 * scale, -0.8 * scale, 0.4 * scale])
      .fill(shade(COLORS.trunk, 1.24));
    line(g, [-0.5 * scale, -11 * scale], [-5.2 * scale, -16.5 * scale], COLORS.trunk, 1.8 * scale);
    line(g, [0.5 * scale, -11 * scale], [5.4 * scale, -16 * scale], shade(COLORS.trunk, 0.85), 1.6 * scale);

    if (pal.snow) {
      line(g, [-5 * scale, -16 * scale], [-8.5 * scale, -22 * scale], COLORS.trunk, 1.2 * scale);
      line(g, [5 * scale, -16 * scale], [8.2 * scale, -23 * scale], COLORS.trunk, 1.2 * scale);
      line(g, [0, -13 * scale], [0, -26 * scale], COLORS.trunk, 1.3 * scale);
      g.ellipse(-5 * scale, -21 * scale, 4.6 * scale, 1.7 * scale).fill(0xf7fafc);
      g.ellipse(4.8 * scale, -22.5 * scale, 4.6 * scale, 1.7 * scale).fill(0xf7fafc);
      g.ellipse(0, -26 * scale, 3.6 * scale, 1.5 * scale).fill(0xf7fafc);
    } else {
      const c = pal.leaf[kind % pal.leaf.length]!;
      // Volumetric 6-lobe canopy shading (deep shaded underside -> sunlit crown)
      g.ellipse(1.8 * scale, -17.5 * scale, 12.8 * scale, 8.2 * scale).fill(shade(c, 0.62));
      g.ellipse(6.8 * scale, -21.5 * scale, 8.2 * scale, 7.2 * scale).fill(shade(c, 0.78));
      g.ellipse(-6.2 * scale, -20.5 * scale, 8.4 * scale, 7.2 * scale).fill(shade(c, 0.92));
      g.ellipse(-0.4 * scale, -25.8 * scale, 9.4 * scale, 8.2 * scale).fill(c);
      g.ellipse(-4.8 * scale, -28.2 * scale, 5.8 * scale, 3.9 * scale).fill(shade(c, 1.18));
      g.ellipse(1.8 * scale, -30.2 * scale, 3.8 * scale, 2.4 * scale).fill(shade(c, 1.14));
      g.ellipse(-8.6 * scale, -23.4 * scale, 3.6 * scale, 2.6 * scale).fill(shade(c, 1.08));
    }
  }
}

/** Organic forest floor ferns, mossy tufts, and seasonal leaf litter beneath tree clusters. */
export function drawForestUndergrowth(g: Graphics, pal: SeasonPalette, variant: number): void {
  const fern = pal.snow ? 0xdde6ee : shade(pal.pine, 1.14);
  const moss = pal.snow ? 0xeef4f8 : shade(pal.grass[0]!, 0.78);
  const ox = (variant % 3 - 1) * 3;
  // Soft dappled forest-floor canopy shadow pool
  g.ellipse(0, 1, 20, 9.5).fill({ color: COLORS.shadow, alpha: 0.14 });
  // Low fern & mossy bush clusters
  g.ellipse(-11 + ox, 3, 5.2, 2.5).fill(moss);
  g.ellipse(10 - ox, -1, 4.6, 2.2).fill(fern);
  g.ellipse(-2 + ox, 6, 4.0, 2.0).fill(fern);
  if (!pal.snow) {
    const accent = pal.leaf[variant % pal.leaf.length]!;
    g.circle(-8 + ox, 5.2, 1.2).fill({ color: accent, alpha: 0.75 });
    g.circle(6 - ox, 4.4, 1.1).fill({ color: accent, alpha: 0.7 });
  }
}

export function drawStump(g: Graphics): void {
  g.ellipse(0, -1, 4.4, 2.1).fill(COLORS.trunk);
  g.rect(-4, -4, 8, 3).fill(COLORS.trunk);
  g.ellipse(0, -4, 4, 2).fill(0xe0bd86);
  g.ellipse(0, -4, 2.1, 1.0).stroke({ color: 0xb68d58, width: 0.6, alpha: 0.7 });
}

export function drawRocks(g: Graphics, variant: number, rich: boolean): void {
  g.ellipse(0.8, 0.8, 19, 7.6).fill({ color: COLORS.shadow, alpha: 0.18 });
  const rock = (x: number, y: number, w: number, h: number, c: number, mossy = false): void => {
    // Base faceted boulder
    g.poly([
      x - w, y,
      x - w * 0.72, y - h * 0.78,
      x - w * 0.15, y - h * 1.12,
      x + w * 0.42, y - h * 0.92,
      x + w, y - h * 0.3,
      x + w * 0.84, y + 0.8,
    ]).fill(c);
    // Warm sunlit upper-left granite facet
    g.poly([
      x - w, y,
      x - w * 0.72, y - h * 0.78,
      x - w * 0.15, y - h * 1.12,
      x - w * 0.05, y - h * 0.44,
      x - w * 0.24, y,
    ]).fill(shade(c, 1.22));
    // Cool shadowed right cliff face
    g.poly([
      x - w * 0.05, y - h * 0.44,
      x + w * 0.42, y - h * 0.92,
      x + w, y - h * 0.3,
      x + w * 0.84, y + 0.8,
      x - w * 0.24, y,
    ]).fill(shade(c, 0.78));
    // Subtle fracture line
    line(g, [x - w * 0.15, y - h * 1.12], [x - w * 0.05, y - h * 0.44], shade(c, 0.65), 0.7, 0.65);
    if (mossy) {
      g.ellipse(x - w * 0.18, y - h * 0.96, w * 0.32, h * 0.14).fill({ color: 0x62854b, alpha: 0.75 });
    }
  };
  if (!rich) {
    rock(-6, 2, 5.5, 4.5, COLORS.rockDark, true);
    rock(7, 3, 4.5, 3.2, COLORS.rock);
    g.circle(-1, 5.5, 1.6).fill(0x9ca2a8);
    return;
  }
  rock(-8 + variant, 1.5, 10.5, 13.5, COLORS.rock, true);
  rock(8, 3, 9.5, 9.5 + variant, COLORS.rockDark);
  rock(-1, 6.2, 6.5, 5.5, 0xb5bac0);
  // Scattered scree pebbles
  g.circle(-14, 4.5, 1.8).fill(COLORS.rockDark);
  g.circle(13, 5.2, 1.5).fill(COLORS.rock);
}

/** Neighbour heights needed to draw a tile's visible cliff faces (front-left, front-right) and depth shading. */
export interface TileContext extends BiomeBlendContext {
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
  /** Adjacent mountain neighbours so mountain tiles merge into continuous alpine massifs. */
  mtnNegX?: boolean;
  mtnPosX?: boolean;
  mtnNegY?: boolean;
  mtnPosY?: boolean;
  mtnCount?: number;
  /** Seamless world-space HD micro-texture patterns (optional, null in headless tests). */
  landPattern?: FillPattern | null;
  waterPattern?: FillPattern | null;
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
  const grass = sampleContinuousGrass(x, y, pal);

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
  if (terrain === 'water' || terrain === 'lake') {
    drawOrganicWaterTile(g, ox, oy, x, y, terrain, pal, ctx, detail, ctx.waterPattern);
  } else {
    let color = grass;
    if (terrain === 'sand') color = pal.sand;
    else if (terrain === 'stone') color = shade(grass, 0.94);
    else if (terrain === 'forest') color = shade(grass, 0.9 - h * 0.02);
    else if (terrain === 'hill') color = shade(grass, 0.96 - h * 0.03);
    else if (terrain === 'rocky') color = pal.snow ? 0xd9dde0 : 0x8c877b;
    else if (terrain === 'mountain') color = pal.snow ? 0xdce3e8 : 0x787368;
    else if (terrain === 'fertile' && road) color = pal.fertile;
    else if (terrain === 'terrace' && road) color = pal.snow ? 0xe4e8ea : shade(pal.fertile, 1.08);
    g.poly(diamond).fill(color);

    // Organic rounded fertile / terrace plots over meadow base (eliminates brown checkerboard squares)
    if ((terrain === 'fertile' || terrain === 'terrace') && !road) {
      drawOrganicFertilePatch(g, ox, oy, x, y, terrain, grass, pal, ctx, detail);
    }

    // Organic curved shorelines, peninsula rounding, sand dune drifts & woodland moss feathering
    if (!road) {
      drawOrganicBiomeSeams(g, ox, oy, x, y, terrain, grass, pal, ctx, detail);
    }

    // Seamless global-space HD procedural micro-texture grain across all land biomes
    if (detail >= 1 && ctx.landPattern) {
      const grainAlpha = terrain === 'sand' ? 0.14 : terrain === 'mountain' || terrain === 'rocky' ? 0.2 : 0.17;
      g.poly(diamond).fill({ fill: ctx.landPattern, alpha: grainAlpha });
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
    // Organic fertile furrows are already drawn clipped inside drawOrganicFertilePatch above.
  } else if (terrain === 'mountain' && !road) {
    // Rugged alpine granite bedrock & scree base beneath the monumental multi-tile mountain massifs
    const mtnCount = ctx.mtnCount ?? 0;
    const baseRock = pal.snow ? 0xcad4de : 0x6f6b63;
    const litBed = pal.snow ? 0xdde6ef : 0x898479;
    const darkBed = pal.snow ? 0x8d9dae : 0x4f4d48;
    const foothill = pal.snow ? 0xd2dce4 : shade(grass, 0.78);

    // Organic foothill moss/grass apron along outer mountain edges touching the valley
    if (!ctx.mtnNegX || !ctx.mtnPosY) {
      g.poly([ox - 32, oy + 16, ox - 14, oy + 8, ox - 2, oy + 22, ox - 18, oy + 25]).fill({ color: foothill, alpha: 0.78 });
    }
    if (!ctx.mtnPosX || !ctx.mtnPosY) {
      g.poly([ox + 32, oy + 16, ox + 15, oy + 24, ox + 2, oy + 31, ox + 17, oy + 22]).fill({ color: shade(foothill, 0.8), alpha: 0.72 });
    }

    // Faceted bedrock ledges and glacial scree slabs uniting adjacent mountain tiles
    g.poly([ox - 26, oy + 16, ox - 2, oy + 4, ox + 8, oy + 15, ox - 10, oy + 25]).fill(litBed);
    g.poly([ox - 2, oy + 4, ox + 26, oy + 16, ox + 8, oy + 27, ox - 10, oy + 25]).fill(darkBed);
    g.poly([ox - 18, oy + 21, ox + 2, oy + 12, ox + 18, oy + 21, ox, oy + 29]).fill({ color: baseRock, alpha: 0.85 });

    if (detail >= 1) {
      line(g, [ox - 20, oy + 16], [ox - 2, oy + 7], shade(litBed, 1.15), 0.9, 0.65);
      line(g, [ox + 2, oy + 12], [ox + 18, oy + 20], shade(darkBed, 0.76), 0.85, 0.65);
      // Scattered alpine scree boulders on foothill edges
      if (mtnCount < 3) {
        g.ellipse(ox - 12 + (variant % 3) * 3, oy + 21, 3.6, 1.7).fill(litBed);
        g.ellipse(ox + 10 - (variant % 2) * 3, oy + 23, 3.0, 1.5).fill(darkBed);
      }
    }
  } else if (terrain === 'rocky' && detail >= 1 && !road) {
    // Sculpted 2.5D HD granite crag outcrops & stratified boulder ledges
    const rock = pal.snow ? 0xc9cfd3 : 0x7e796e;
    g.ellipse(ox + 2, oy + 21, 21, 7.5).fill({ color: 0x16221b, alpha: 0.14 });
    g.poly([ox - 24, oy + 18, ox - 9, oy + 3, ox + 4, oy + 14, ox - 7, oy + 25]).fill(shade(rock, 1.16));
    g.poly([ox - 9, oy + 3, ox + 19, oy + 13, ox + 7, oy + 25, ox - 7, oy + 25]).fill(shade(rock, 0.78));
    g.poly([ox + 1, oy + 22, ox + 14, oy + 9, ox + 24, oy + 19, ox + 11, oy + 27]).fill(shade(rock, 0.9));
    line(g, [ox - 9, oy + 3], [ox - 6, oy + 23], shade(rock, 1.28), 1.0, 0.78);
    line(g, [ox + 14, oy + 9], [ox + 11, oy + 26], shade(rock, 0.68), 0.8, 0.6);
  } else if (terrain === 'hill' && !pal.snow && detail >= 1 && !road) {
    // Softly sculpted 2.5D rolling highland knoll with directional sunlit & shaded flanks
    g.poly([ox - 27, oy + 16, ox - 2, oy + 1.5, ox + 17, oy + 12.5, ox - 5, oy + 24.5]).fill({ color: shade(grass, 1.12), alpha: 0.74 });
    g.poly([ox - 5, oy + 24.5, ox + 17, oy + 12.5, ox + 28, oy + 17.5, ox, oy + 30.5]).fill({ color: shade(grass, 0.82), alpha: 0.74 });
    if (detail >= 2) {
      g.moveTo(ox - 18, oy + 14)
        .quadraticCurveTo(ox - 2, oy + 4, ox + 12, oy + 12)
        .stroke({ color: shade(grass, 1.22), width: 1.0, alpha: 0.45 });
    }
  } else if (terrain === 'grass' && !pal.snow) {
    // Subtle HD meadow micro-relief, grass blades, and wildflower tufts
    if (detail >= 2 && (variant === 1 || variant === 2)) {
      g.ellipse(ox + ((variant & 1) ? -6 : 6), oy + 16, 11, 4.4).fill({
        color: shade(grass, (variant & 1) ? 1.06 : 0.94),
        alpha: 0.35,
      });
    }
    if (variant === 0) {
      g.poly([ox - 7, oy + 18, ox - 5, oy + 12.5, ox - 3, oy + 18]).fill(shade(grass, 0.84));
      g.poly([ox - 4, oy + 19, ox - 2.5, oy + 14, ox - 1, oy + 19]).fill(shade(grass, 1.08));
      g.poly([ox + 5, oy + 22, ox + 7, oy + 16.5, ox + 9, oy + 22]).fill(shade(grass, 0.84));
    } else if (variant === 3) {
      g.circle(ox + 8, oy + 12, 1.5).fill(0xfff4b8);
      g.circle(ox + 11, oy + 13.5, 1.1).fill(0xffffff);
      g.circle(ox - 9, oy + 19, 1.5).fill(0xf7c6d9);
      g.circle(ox - 6.5, oy + 20.5, 1.0).fill(0xffeaa6);
    }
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
    // Stratified geological rock layers + vertical fissure shadows + lit upper edge
    g.moveTo(ax, ay + 0.9).lineTo(bx, by + 0.9).stroke({ color: shade(c, 1.2), width: 1.1, alpha: 0.72 });
    for (let k = 4; k < drop; k += 4.5) {
      const w = (k * 7) % 3;
      g.moveTo(ax, ay + k + w)
        .lineTo((ax + bx) * 0.5, (ay + by) * 0.5 + k - 0.8)
        .lineTo(bx, by + k + 1.2)
        .stroke({ color: shade(c, 0.68), width: 0.95, alpha: 0.78 });
    }
    for (let f = 0.25; f <= 0.75; f += 0.28) {
      const fx = ax + (bx - ax) * f;
      const fy = ay + (by - ay) * f;
      g.moveTo(fx, fy + 1).lineTo(fx + 1.5, fy + drop * 0.85).stroke({ color: shade(c, 0.6), width: 0.7, alpha: 0.5 });
    }
  } else {
    // Earth embankment with organic overhanging grass turf lip & soil strata
    g.moveTo(ax, ay + 1.1).lineTo(bx, by + 1.1).stroke({ color: 0x679441, width: 2.3, alpha: 0.92 });
    g.moveTo(ax, ay + 2.6).lineTo(bx, by + 2.6).stroke({ color: 0x4f7231, width: 1.0, alpha: 0.65 });
    for (let k = 6; k < drop; k += 5.5)
      g.moveTo(ax, ay + k).lineTo(bx, by + k).stroke({ color: shade(c, 0.8), width: 0.8, alpha: 0.62 });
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
  const pt = (u: number, v: number): [number, number] => [ox + (u - v) * 32, oy + (u + v) * 16];

  /** Draws a raised stone sidewalk along exposed road edges and rounded corner aprons at connected intersections. */
  const drawSidewalks = (
    w: number,
    outerInset: number,
    slabColor: number,
    kerbHighlight: number,
    gutterColor: number,
    jointColor: number,
    outerBorder: number,
    edgeConnected: readonly [boolean, boolean, boolean, boolean],
  ): void => {
    // 4 edges in painter order: 0=negY (v=0), 1=posX (u=1), 2=posY (v=1), 3=negX (u=0)
    const edgePt = (edge: number, along: number, depth: number): [number, number] => {
      if (edge === 0) return pt(along, depth);
      if (edge === 1) return pt(1 - depth, along);
      if (edge === 2) return pt(1 - along, 1 - depth);
      return pt(depth, 1 - along);
    };

    // 1. Straight exposed sidewalk strips along every non-connected road edge
    for (let i = 0; i < 4; i++) {
      if (edgeConnected[i]) continue;
      const prevConn = edgeConnected[(i + 3) % 4]!;
      const nextConn = edgeConnected[(i + 1) % 4]!;
      const a0 = prevConn ? 0 : outerInset;
      const a1 = nextConn ? 1 : 1 - outerInset;
      const k0 = prevConn ? 0 : w;
      const k1 = nextConn ? 1 : 1 - w;

      const oA = edgePt(i, a0, outerInset);
      const oB = edgePt(i, a1, outerInset);
      const iB = edgePt(i, k1, w);
      const iA = edgePt(i, k0, w);

      // Sidewalk stone slab surface
      g.poly([...oA, ...oB, ...iB, ...iA]).fill(slabColor);

      // Subtle gutter drop shadow just inside the carriageway to give 3D kerb height
      const gA = edgePt(i, k0, w + 0.022);
      const gB = edgePt(i, k1, w + 0.022);
      g.moveTo(gA[0], gA[1]).lineTo(gB[0], gB[1])
        .stroke({ color: gutterColor, width: 1.25, alpha: 0.52 });

      // Sunlit raised kerbstone bevel facing the road
      g.moveTo(iA[0], iA[1]).lineTo(iB[0], iB[1])
        .stroke({ color: kerbHighlight, width: 1.4, alpha: 0.94 });

      // Paving slab expansion joints along the sidewalk
      if (detail >= 1) {
        const span = k1 - k0;
        const cuts = span > 0.72 ? [0.22, 0.45, 0.68, 0.88] : [0.33, 0.67];
        for (const frac of cuts) {
          const t = k0 + span * frac;
          const pOut = edgePt(i, t, outerInset + 0.015);
          const pIn = edgePt(i, t, w - 0.01);
          g.moveTo(pOut[0], pOut[1]).lineTo(pIn[0], pIn[1])
            .stroke({ color: jointColor, width: 0.65, alpha: 0.48 });
        }
      }

      // Outer border separating sidewalk from grass/yards
      if (detail >= 1) {
        g.moveTo(oA[0], oA[1]).lineTo(oB[0], oB[1])
          .stroke({ color: outerBorder, width: 0.75, alpha: 0.68 });
      }
    }

    // 2. Rounded corner sidewalk aprons where two adjacent road edges meet (bends, T-junctions, 4-way crosses)
    const cornerCoords: readonly [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (let c = 0; c < 4; c++) {
      if (!edgeConnected[(c + 3) % 4] || !edgeConnected[c]) continue;
      const [cu, cv] = cornerCoords[c]!;
      const du = cu === 0 ? 1 : -1;
      const dv = cv === 0 ? 1 : -1;
      const oU = cu + du * outerInset;
      const oV = cv + dv * outerInset;
      const r = w - outerInset;
      const pCorner = pt(oU, oV);
      const pArc0 = pt(cu + du * w, oV);
      const pArc1 = pt(oU + du * r * 0.866, oV + dv * r * 0.5);
      const pArc2 = pt(oU + du * r * 0.5, oV + dv * r * 0.866);
      const pArc3 = pt(oU, cv + dv * w);

      g.poly([...pCorner, ...pArc0, ...pArc1, ...pArc2, ...pArc3]).fill(slabColor);
      // Inner gutter shadow around the rounded corner kerb
      const rg = r + 0.022;
      const g0 = pt(oU + du * rg, oV);
      const g1 = pt(oU + du * rg * 0.866, oV + dv * rg * 0.5);
      const g2 = pt(oU + du * rg * 0.5, oV + dv * rg * 0.866);
      const g3 = pt(oU, oV + dv * rg);
      g.moveTo(g0[0], g0[1]).lineTo(g1[0], g1[1]).lineTo(g2[0], g2[1]).lineTo(g3[0], g3[1])
        .stroke({ color: gutterColor, width: 1.15, alpha: 0.5 });
      // Crisp sunlit kerb lip along the rounded corner
      g.moveTo(pArc0[0], pArc0[1]).lineTo(pArc1[0], pArc1[1]).lineTo(pArc2[0], pArc2[1]).lineTo(pArc3[0], pArc3[1])
        .stroke({ color: kerbHighlight, width: 1.35, alpha: 0.94 });
    }
  };

  if (type === 'dirt' && paved) {
    // The road surface reaches the tile boundary, not an inset square.
    // Adjacent paved tiles share their full edge, producing continuous roads.
    const corners: [number, number][] = [
      [ox, oy], [ox + 32, oy + 16], [ox, oy + 32], [ox - 32, oy + 16],
    ];
    g.poly(corners.flat()).fill(0x353e49);
    // Raised granite/concrete sidewalks along every exposed outer edge & rounded intersection corners
    const edgeConnected: [boolean, boolean, boolean, boolean] = [links.negY, links.posX, links.posY, links.negX];
    drawSidewalks(
      0.17,
      0,
      pal.snow ? 0xdde3e8 : 0xc8ccc4,
      pal.snow ? 0xf5f8fb : 0xf0f2ec,
      0x1c232c,
      0x889090,
      0x747e82,
      edgeConnected,
    );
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
      // Zebra crossings on each incoming approach spanning cleanly between the sidewalks.
      for (const [, mx, my] of connected) {
        const vx = mx - ox, vy = my - (oy + 16);
        const mag = Math.hypot(vx, vy);
        if (!mag) continue;
        const nx = -vy / mag * 5.4;
        const ny = vx / mag * 5.4;
        for (const offset of [0.60, 0.73, 0.86]) {
          const px = ox + vx * offset, py = oy + 16 + vy * offset;
          g.moveTo(px - nx, py - ny).lineTo(px + nx, py + ny)
            .stroke({ color: 0xe8edf0, width: 1.45, alpha: 0.86 });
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
    const roadCol = pal.snow ? 0xd8c9a8 : COLORS.road;
    const edgeConnected: [boolean, boolean, boolean, boolean] = [links.negY, links.posX, links.posY, links.negX];
    // Connected compacted-earth carriageway spanning [0.20..0.80] across each arm and joining adjacent tiles seamlessly
    const w = 0.20;
    const quad = (u0: number, v0: number, u1: number, v1: number): number[] => [
      ...pt(u0, v0), ...pt(u1, v0), ...pt(u1, v1), ...pt(u0, v1),
    ];
    // Central junction bed
    g.poly(quad(w, w, 1 - w, 1 - w)).fill(roadCol);
    // Connected road arms reaching the full tile edges
    if (links.negY) g.poly(quad(w, 0, 1 - w, w)).fill(roadCol);
    if (links.posX) g.poly(quad(1 - w, w, 1, 1 - w)).fill(roadCol);
    if (links.posY) g.poly(quad(w, 1 - w, 1 - w, 1)).fill(roadCol);
    if (links.negX) g.poly(quad(0, w, w, 1 - w)).fill(roadCol);

    // Rustic stone-paved footpaths/sidewalks along every exposed road edge and intersection corner
    drawSidewalks(
      w,
      0.02,
      pal.snow ? 0xe5eaee : 0xdad5c7,
      pal.snow ? 0xf7fafc : 0xf4f0e6,
      0x7f6542,
      0x9d9788,
      0x837a68,
      edgeConnected,
    );

    // Subtle wheel-rut & earth texture along connected dirt arms
    if (detail >= 1) {
      const y = oy + 16;
      const edges = [[links.negX, -16, -8], [links.posX, 16, 8], [links.negY, 16, -8], [links.posY, -16, 8]] as const;
      for (const [connected, dx, dy] of edges) {
        if (!connected) continue;
        g.moveTo(ox + dx * 0.22, y + dy * 0.22 + 0.8).lineTo(ox + dx * 0.90, y + dy * 0.90 + 0.8)
          .stroke({ color: COLORS.roadEdge, width: 0.95, alpha: 0.42 });
      }
      if (detail >= 2) {
        const [px, py] = pt(0.46, 0.56);
        g.circle(px, py, 1.0).fill({ color: COLORS.roadEdge, alpha: 0.45 });
      }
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
    const back = 0.16, frontV = 0.84;
    const laneBack = 0.27, laneFront = 0.73;
    g.ellipse(...point(0.5, 0.88), 22, 5).fill({ color: 0x143548, alpha: 0.22 });
    // pier under the middle of the tile and the fascia facing the viewer
    g.poly([point(0.42, frontV, -4), point(0.58, frontV, -4), point(0.58, frontV, lift(0.58)), point(0.42, frontV, lift(0.42))].flat()).fill(0x7d705c);
    g.poly([...us.map((u) => point(u, frontV, lift(u))), ...[...us].reverse().map((u) => point(u, frontV, 0))].flat()).fill(0x90816a);
    // Flush abutment aprons at bank transitions so roads and bridges join with zero seam
    if (bridgeEnds.start) {
      g.poly([point(-0.08, 0.14, 0), point(0.18, back, 0), point(0.18, frontV, 0), point(-0.08, 0.86, 0)].flat()).fill(0x353e49);
    }
    if (bridgeEnds.end) {
      g.poly([point(0.82, back, 0), point(1.08, 0.14, 0), point(1.08, 0.86, 0), point(0.82, frontV, 0)].flat()).fill(0x353e49);
    }
    // Raised stone sidewalk decks on both sides and flush asphalt carriageway matching connecting paved streets
    g.poly([...us.map((u) => point(u, back, lift(u))), ...[...us].reverse().map((u) => point(u, frontV, lift(u)))].flat())
      .fill(pal.snow ? 0xe0e5e9 : 0xd8cdb8);
    g.poly([...us.map((u) => point(u, laneBack, lift(u))), ...[...us].reverse().map((u) => point(u, laneFront, lift(u)))].flat())
      .fill(pal.snow ? 0xd8c9a8 : 0x353e49);
    // Crisp inner kerb lines separating bridge pedestrian walkways from vehicle lanes
    line(g, point(0, laneBack, lift(0)), point(1, laneBack, lift(1)), 0xf2ece0, 1.2, 0.92);
    line(g, point(0, laneFront, lift(0)), point(1, laneFront, lift(1)), 0xf2ece0, 1.2, 0.92);
    if (detail >= 1) {
      for (const u of [0.2, 0.4, 0.6, 0.8]) {
        line(g, point(u, back + 0.01, lift(u)), point(u, laneBack - 0.01, lift(u)), 0x9b907d, 0.65, 0.5);
        line(g, point(u, laneFront + 0.01, lift(u)), point(u, frontV - 0.01, lift(u)), 0x9b907d, 0.65, 0.5);
      }
    }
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