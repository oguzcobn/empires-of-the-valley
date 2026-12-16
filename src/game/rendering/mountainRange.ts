import type { Graphics } from 'pixi.js';
import type { Province } from '../core/types';
import { HEIGHT_PX } from '../data/balance';
import { isoX, isoY, shade } from './iso';
import type { SeasonPalette } from './palette';

export interface MountainTileNode {
  x: number;
  y: number;
  height: number;
  variant: number;
  wx: number;
  wy: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface MountainPeak {
  id: string;
  /** World-space anchor at the geometric base center of this multi-tile massif lobe. */
  cx: number;
  cy: number;
  /** World-space bounding footprint spanned by all tiles belonging to this peak. */
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  /**
   * True front-facing (lower) isometric convex hull polyline in local coordinates relative to (cx, cy),
   * ordered strictly left-to-right from the leftmost tile corner to the rightmost tile corner.
   * Ensures every mountain base hugs the exact diagonal isometric terrain with zero overhang or floating cuts.
   */
  lowerHull: Point2D[];
  /** World-space summit apex coordinates (towering above the valley floor). */
  summitX: number;
  summitY: number;
  /** Visual height of the summit above its base in world pixels. */
  peakHeight: number;
  /** Number of mountain tiles forming this massif lobe. */
  mass: number;
  /** Maximum terrain elevation level in this lobe (0..4). */
  maxElev: number;
  /** Isometric depth sort key in `objects` container. */
  zIndex: number;
  /** Deterministic seed for crags, strata, snow couloirs, and treeline tufts. */
  seed: number;
  /** Underlying tiles belonging to this massif lobe. */
  tiles: MountainTileNode[];
}

export interface MountainSaddle {
  id: string;
  /** Summit A (left peak in screen X) and its true sloped base anchor. */
  ax: number;
  ay: number;
  baseAx: number;
  baseAy: number;
  /** Summit B (right peak in screen X) and its true sloped base anchor. */
  bx: number;
  by: number;
  baseBx: number;
  baseBy: number;
  /** Concave high-altitude alpine pass (col) connecting summit A and summit B. */
  colX: number;
  colY: number;
  /** Sloped ground anchor beneath the col (midpoint of baseA and baseB). */
  baseColY: number;
  zIndex: number;
  seed: number;
  snowy: boolean;
}

export interface MountainRangeLayout {
  peaks: MountainPeak[];
  saddles: MountainSaddle[];
}

/** Deterministic pseudo-random helper in [0, 1) from integer seed. */
function hash01(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/**
 * Computes the lower (max-Y / front-facing in screen space) convex hull chain of a set of 2D points,
 * ordered strictly left-to-right. Because screen Y increases downward, turning clockwise (`cross >= 0`)
 * keeps the bottom-most front boundary of the isometric tile union.
 */
function buildLowerHull(points: Point2D[]): Point2D[] {
  if (points.length <= 2) return points.slice().sort((a, b) => a.x - b.x || b.y - a.y);
  // Keep only the maximum Y for each distinct X bucket to avoid collinear vertical jitter
  const byX = new Map<number, Point2D>();
  for (const p of points) {
    const key = Math.round(p.x * 2);
    const prev = byX.get(key);
    if (!prev || p.y > prev.y) byX.set(key, p);
  }
  const sorted = [...byX.values()].sort((a, b) => a.x - b.x);
  if (sorted.length <= 2) return sorted;

  const hull: Point2D[] = [];
  for (const p of sorted) {
    while (hull.length >= 2) {
      const a = hull[hull.length - 2]!;
      const b = hull[hull.length - 1]!;
      // Screen coords (Y down): lower hull bows downward (max Y), so cross(b-a, p-a) <= 0 means b is above segment a->p
      const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
      if (cross <= 0) hull.pop();
      else break;
    }
    hull.push(p);
  }
  return hull;
}

/** Samples the true sloped isometric ground Y coordinate along `lowerHull` at any local X. */
export function sampleHullY(hull: readonly Point2D[], x: number): number {
  if (hull.length === 0) return 0;
  if (x <= hull[0]!.x) return hull[0]!.y;
  const last = hull[hull.length - 1]!;
  if (x >= last.x) return last.y;
  for (let i = 0; i < hull.length - 1; i++) {
    const a = hull[i]!;
    const b = hull[i + 1]!;
    if (x >= a.x && x <= b.x) {
      const span = b.x - a.x;
      if (span <= 0.001) return Math.max(a.y, b.y);
      const t = (x - a.x) / span;
      return a.y + (b.y - a.y) * t;
    }
  }
  return last.y;
}

/** Collects a slice of the lower hull polyline between xStart and xEnd (inclusive, left-to-right or reversed). */
function hullSegment(hull: readonly Point2D[], xStart: number, xEnd: number, reverse = false): number[] {
  const lo = Math.min(xStart, xEnd);
  const hi = Math.max(xStart, xEnd);
  const pts: Point2D[] = [{ x: lo, y: sampleHullY(hull, lo) }];
  for (const p of hull) {
    if (p.x > lo + 0.5 && p.x < hi - 0.5) pts.push(p);
  }
  pts.push({ x: hi, y: sampleHullY(hull, hi) });
  if (reverse) pts.reverse();
  const flat: number[] = [];
  for (const p of pts) flat.push(p.x, p.y);
  return flat;
}

/**
 * Analyzes all non-road mountain tiles on the province and merges adjacent tiles into
 * monumental multi-tile alpine massifs and continuous concave connecting mountain ridges.
 * Every massif anchors directly to the exact isometric lower hull of its constituent tiles,
 * preventing floating flat bottoms, vertical wall slabs, or grid-cone repetition.
 */
export function analyzeMountainRanges(p: Province): MountainRangeLayout {
  const map = new Map<number, MountainTileNode>();
  const w = p.width;
  const h = p.height;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const t = p.tiles[idx]!;
      if (t.terrain !== 'mountain' || t.road) continue;
      const wx = isoX(x + 0.5, y + 0.5);
      const wy = isoY(x + 0.5, y + 0.5) - t.height * HEIGHT_PX;
      map.set(idx, { x, y, height: t.height, variant: t.variant, wx, wy });
    }
  }

  if (map.size === 0) return { peaks: [], saddles: [] };

  // 1. Flood-fill 8-connected geological ranges so diagonal alpine chains fuse naturally
  const visited = new Set<number>();
  const components: MountainTileNode[][] = [];
  const dirs8: readonly [number, number][] = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [1, -1], [-1, 1], [1, 1],
  ];

  for (const [startIdx, startNode] of map) {
    if (visited.has(startIdx)) continue;
    const comp: MountainTileNode[] = [];
    const queue: MountainTileNode[] = [startNode];
    visited.add(startIdx);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      comp.push(cur);
      for (const [dx, dy] of dirs8) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
        const nIdx = ny * w + nx;
        if (visited.has(nIdx)) continue;
        const next = map.get(nIdx);
        if (!next) continue;
        visited.add(nIdx);
        queue.push(next);
      }
    }
    components.push(comp);
  }

  const peaks: MountainPeak[] = [];
  const saddles: MountainSaddle[] = [];

  // 2. Partition each connected range into monumental multi-tile massifs + concave connecting cols
  let compOrdinal = 0;
  for (const comp of components) {
    compOrdinal++;
    comp.sort((a, b) => a.y - b.y || a.x - b.x);

    // Choose dominant summits spaced organically (~1 broad massif per 4.5–6.5 tiles)
    const desiredPeaks =
      comp.length <= 5
        ? 1
        : Math.max(2, Math.min(10, Math.round(comp.length / 5.4)));

    const seeds: MountainTileNode[] = [];
    let bestFirst = comp[0]!;
    let bestScore = -1;
    for (const node of comp) {
      let neighbors = 0;
      for (const [dx, dy] of dirs8) {
        if (map.has((node.y + dy) * w + (node.x + dx))) neighbors++;
      }
      const score = node.height * 3 + neighbors * 1.1 + hash01(node.x * 73 + node.y * 151) * 0.4;
      if (score > bestScore) {
        bestScore = score;
        bestFirst = node;
      }
    }
    seeds.push(bestFirst);

    while (seeds.length < desiredPeaks) {
      let farthest: MountainTileNode | null = null;
      let maxMinDist = -1;
      for (const node of comp) {
        let minDist = Infinity;
        for (const s of seeds) {
          const d = Math.hypot(node.x - s.x, node.y - s.y);
          if (d < minDist) minDist = d;
        }
        if (minDist > maxMinDist) {
          maxMinDist = minDist;
          farthest = node;
        }
      }
      if (!farthest || maxMinDist < 2.4) break;
      seeds.push(farthest);
    }

    const buckets: MountainTileNode[][] = seeds.map(() => []);
    for (const node of comp) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i]!;
        const d = Math.hypot(node.x - s.x, node.y - s.y);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      buckets[bestIdx]!.push(node);
    }

    const compPeaks: MountainPeak[] = [];
    for (let i = 0; i < buckets.length; i++) {
      const tiles = buckets[i]!;
      if (tiles.length === 0) continue;

      let sumWx = 0;
      let sumWy = 0;
      let weightSum = 0;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let maxElev = 0;
      let frontDepth = -Infinity;
      const worldCorners: Point2D[] = [];

      for (const t of tiles) {
        const weight = 1 + t.height * 0.45;
        sumWx += t.wx * weight;
        sumWy += t.wy * weight;
        weightSum += weight;
        // Exact isometric diamond corners of tile (t.x, t.y)
        const cLeft = { x: t.wx - 31, y: t.wy + 1 };
        const cRight = { x: t.wx + 31, y: t.wy + 1 };
        const cBot = { x: t.wx, y: t.wy + 15 };
        const cTop = { x: t.wx, y: t.wy - 15 };
        worldCorners.push(cLeft, cRight, cBot);
        minX = Math.min(minX, cLeft.x);
        maxX = Math.max(maxX, cRight.x);
        minY = Math.min(minY, cTop.y);
        maxY = Math.max(maxY, cBot.y);
        if (t.height > maxElev) maxElev = t.height;
        const depth = t.x + t.y;
        if (depth > frontDepth) frontDepth = depth;
      }

      const cx = sumWx / weightSum;
      const cy = sumWy / weightSum;
      const localCorners = worldCorners.map((pt) => ({ x: pt.x - cx, y: pt.y - cy }));
      const lowerHull = buildLowerHull(localCorners);

      const seed = (tiles[0]!.x * 92821 + tiles[0]!.y * 68917 + compOrdinal * 131 + i * 37) >>> 0;
      const spanX = maxX - minX;
      const massScale = Math.min(1, Math.sqrt(tiles.length) / 2.8);

      // Realistic alpine mountain proportions (~38°–48° natural granite slopes, never thin vertical needles!)
      const desiredH = 54 + massScale * 66 + maxElev * 6.5 + hash01(seed + 11) * 14;
      const slopeCap = spanX * 0.56 + 24;
      const peakHeight = Math.max(54, Math.min(144, Math.min(desiredH, slopeCap)));

      const summitOffsetX = (hash01(seed + 3) - 0.5) * Math.min(20, spanX * 0.14);
      const summitX = cx + summitOffsetX;
      // Anchor summit height above the actual local ground height at summitOffsetX
      const baseAtSummit = cy + sampleHullY(lowerHull, summitOffsetX) - 10;
      const summitY = baseAtSummit - peakHeight;

      const peak: MountainPeak = {
        id: `mtn-${compOrdinal}-${i}`,
        cx,
        cy,
        minX,
        maxX,
        minY,
        maxY,
        lowerHull,
        summitX,
        summitY,
        peakHeight,
        mass: tiles.length,
        maxElev,
        zIndex: frontDepth + 0.55,
        seed,
        tiles,
      };
      peaks.push(peak);
      compPeaks.push(peak);
    }

    // 3. Build graceful concave alpine ridge saddles bridging adjacent summits along the TRUE sloped base line
    for (let a = 0; a < compPeaks.length; a++) {
      for (let b = a + 1; b < compPeaks.length; b++) {
        const pa = compPeaks[a]!;
        const pb = compPeaks[b]!;
        let minTileDist = Infinity;
        for (const ta of pa.tiles) {
          for (const tb of pb.tiles) {
            const d = Math.hypot(ta.x - tb.x, ta.y - tb.y);
            if (d < minTileDist) minTileDist = d;
            if (minTileDist <= 1.5) break;
          }
          if (minTileDist <= 1.5) break;
        }
        if (minTileDist > 2.2) continue;

        const left = pa.summitX <= pb.summitX ? pa : pb;
        const right = pa.summitX <= pb.summitX ? pb : pa;
        const dx = right.summitX - left.summitX;
        if (dx < 18) continue;

        const baseAx = left.cx;
        const baseAy = left.cy + sampleHullY(left.lowerHull, 0) - 2;
        const baseBx = right.cx;
        const baseBy = right.cy + sampleHullY(right.lowerHull, 0) - 2;
        const baseColY = (baseAy + baseBy) * 0.5;

        // Concave U-shaped mountain pass dipping organically to ~46–54% of the smaller peak height above ground
        const colX = (left.summitX + right.summitX) * 0.5;
        const passHeight = Math.min(left.peakHeight, right.peakHeight) * 0.5;
        const rawColY = baseColY - Math.max(24, passHeight);
        const colY = Math.max(Math.min(left.summitY, right.summitY) + 18, Math.min(baseColY - 18, rawColY));

        saddles.push({
          id: `saddle-${pa.id}-${pb.id}`,
          ax: left.summitX,
          ay: left.summitY,
          baseAx,
          baseAy,
          bx: right.summitX,
          by: right.summitY,
          baseBx,
          baseBy,
          colX,
          colY,
          baseColY,
          // Always draw behind BOTH connected summits so it blends seamlessly as a backdrop ridge!
          zIndex: Math.min(pa.zIndex, pb.zIndex) - 0.14,
          seed: (pa.seed ^ (pb.seed << 1)) >>> 0,
          snowy: pa.maxElev >= 2 || pb.maxElev >= 2 || pa.peakHeight > 105 || pb.peakHeight > 105,
        });
      }
    }
  }

  return { peaks, saddles };
}

/**
 * Draws a concave, properly sloped connecting alpine ridge (mountain pass / col) between two summits.
 * Anchors strictly along the exact sloped base line (baseA -> baseB) and sits behind both summits
 * so it NEVER drops vertical walls over adjacent valleys or slices across foreground peaks.
 */
export function drawMountainSaddle(
  g: Graphics,
  s: MountainSaddle,
  pal: SeasonPalette,
  detail: number,
): void {
  const litRock = pal.snow ? 0xdde7f0 : 0x938c80;
  const midRock = pal.snow ? 0xc2d0dc : 0x78736a;
  const darkRock = pal.snow ? 0x8d9eb0 : 0x565b63;
  const deepCrease = pal.snow ? 0x76879a : 0x434a54;

  // Shoulder entry points on each summit's inner flank (~32% down from each apex)
  const leftFlankX = s.ax + (s.colX - s.ax) * 0.24;
  const leftFlankY = s.ay + (s.colY - s.ay) * 0.42;
  const rightFlankX = s.bx - (s.bx - s.colX) * 0.24;
  const rightFlankY = s.by + (s.colY - s.by) * 0.42;

  // Inner ridge spine descending from the concave pass down to the sloped valley floor
  const ribX = s.colX - 3;
  const ribMidY = s.colY + (s.baseColY - s.colY) * 0.56;

  // 1. Sunlit western slope of the alpine pass (hugging exact baseA -> baseCol slope)
  g.poly([
    s.baseAx, s.baseAy,
    leftFlankX, leftFlankY,
    s.colX, s.colY,
    ribX, ribMidY,
    s.colX - 4, s.baseColY,
  ]).fill(litRock);

  // Mid granite fold
  g.poly([
    s.baseAx, s.baseAy,
    (s.baseAx + s.colX) * 0.5, (s.baseAy + s.colY) * 0.5 + 8,
    ribX, ribMidY,
    s.colX - 4, s.baseColY,
  ]).fill(midRock);

  // 2. Shaded eastern slope of the alpine pass (hugging exact baseCol -> baseB slope)
  g.poly([
    s.colX, s.colY,
    rightFlankX, rightFlankY,
    s.baseBx, s.baseBy,
    s.colX - 4, s.baseColY,
    ribX, ribMidY,
  ]).fill(darkRock);

  // Deep glacial crease directly under the pass
  g.poly([
    s.colX, s.colY,
    s.colX + (rightFlankX - s.colX) * 0.48, ribMidY + 2,
    s.colX + 6, s.baseColY - 1,
    s.colX - 4, s.baseColY,
    ribX, ribMidY,
  ]).fill(deepCrease);

  // 3. Soft alpine snow blanket resting inside the concave mountain pass
  if (pal.snow || s.snowy) {
    const snowDrop = pal.snow ? Math.min(24, (s.baseColY - s.colY) * 0.46) : Math.min(13, (s.baseColY - s.colY) * 0.28);
    g.poly([
      leftFlankX + (s.colX - leftFlankX) * 0.3, leftFlankY + (s.colY - leftFlankY) * 0.3,
      s.colX, s.colY,
      rightFlankX - (rightFlankX - s.colX) * 0.3, rightFlankY + (s.colY - rightFlankY) * 0.3,
      s.colX + 9, s.colY + snowDrop,
      s.colX - 2, s.colY + snowDrop * 0.78,
      s.colX - 11, s.colY + snowDrop * 0.92,
    ]).fill(0xf3f8fc);

    g.poly([
      s.colX, s.colY,
      rightFlankX - (rightFlankX - s.colX) * 0.3, rightFlankY + (s.colY - rightFlankY) * 0.3,
      s.colX + 9, s.colY + snowDrop,
      s.colX - 2, s.colY + snowDrop * 0.78,
    ]).fill(0xc4d6e8);
  }

  if (detail >= 1) {
    g.moveTo(leftFlankX, leftFlankY)
      .quadraticCurveTo(s.colX, s.colY + 2, rightFlankX, rightFlankY)
      .stroke({ color: shade(litRock, 1.18), width: 1.1, alpha: 0.7 });
  }
}

/**
 * Draws a realistic, monumental 2.5D HD alpine mountain massif anchored directly to the exact
 * isometric lower hull of its tiles (`peak.lowerHull`).
 * Every slope, buttress, scree skirt, and foothill spruce follows the true sloped isometric ground
 * with zero flat horizontal cuts, zero vertical cliff-wall artifacts, and multi-layered rock/snow shading.
 */
export function drawMountainMassif(
  g: Graphics,
  peak: MountainPeak,
  pal: SeasonPalette,
  detail: number,
): void {
  const hull = peak.lowerHull;
  if (hull.length < 2) return;

  const s = peak.seed;
  const r0 = hash01(s + 1);
  const r1 = hash01(s + 2);
  const r2 = hash01(s + 3);
  const r3 = hash01(s + 4);
  const r4 = hash01(s + 5);

  const leftX = hull[0]!.x;
  const rightX = hull[hull.length - 1]!.x;
  const width = Math.max(48, rightX - leftX);
  const px = peak.summitX - peak.cx;
  const py = peak.summitY - peak.cy;
  const baseAtPx = sampleHullY(hull, px);
  const H = Math.max(46, baseAtPx - py);

  // Authentic geological alpine stone palette (warm sunlit granite vs rich multi-tone slate-blue shadow)
  const litHighlight = pal.snow ? 0xeef4fa : 0xb1a99a;
  const litRock = pal.snow ? 0xdee8f2 : 0x9b9487;
  const midLitRock = pal.snow ? 0xcbd7e4 : 0x847e72;
  const warmFacet = pal.snow ? 0xbecbd9 : 0x736f66;
  const eastBounce = pal.snow ? 0x9bb0c4 : 0x626b78;
  const darkRock = pal.snow ? 0x879bb0 : 0x525a66;
  const deepCliff = pal.snow ? 0x6c8096 : 0x3d4654;
  const grassFoothill = pal.snow ? 0xd9e3ec : shade(pal.grass[0]!, 0.8);
  const screeCol = pal.snow ? 0xc0cdd9 : 0x747067;

  // 1. Soft directional ground shadow hugging the eastern base hull (never floating)
  const eastStartX = Math.max(leftX + width * 0.42, px);
  const eastHull = hullSegment(hull, eastStartX, rightX, false);
  const shadowPoly: number[] = [...eastHull];
  for (let i = eastHull.length - 2; i >= 0; i -= 2) {
    shadowPoly.push(eastHull[i]! + 12 + H * 0.08, eastHull[i + 1]! + 5);
  }
  g.poly(shadowPoly).fill({ color: 0x152230, alpha: 0.14 });

  // 2. Organic mossy alpine meadow & scree talus skirt hugging the exact lower hull contour
  const leftBaseY = sampleHullY(hull, leftX);
  const rightBaseY = sampleHullY(hull, rightX);
  const leftShoulderX = leftX + width * (0.25 + r0 * 0.07);
  const leftShoulderBaseY = sampleHullY(hull, leftShoulderX);
  const leftShoulderY = Math.max(py + H * 0.28, Math.min(leftShoulderBaseY - 16, leftShoulderBaseY - H * (0.44 + r1 * 0.09)));

  const rightShoulderX = rightX - width * (0.24 + r2 * 0.07);
  const rightShoulderBaseY = sampleHullY(hull, rightShoulderX);
  const rightShoulderY = Math.max(py + H * 0.28, Math.min(rightShoulderBaseY - 16, rightShoulderBaseY - H * (0.42 + r3 * 0.09)));

  // 3. Broad flanking geological shoulders grounded squarely onto the isometric hull
  // Left sunlit buttress peak
  g.poly([
    leftX, leftBaseY,
    leftX + width * 0.11, leftBaseY - H * 0.24,
    leftShoulderX, leftShoulderY,
    px - width * 0.06, py + H * 0.36,
    ...hullSegment(hull, leftX, px, true),
  ]).fill(litRock);

  // Shaded inner fold of left buttress
  g.poly([
    leftShoulderX, leftShoulderY,
    px - width * 0.06, py + H * 0.36,
    ...hullSegment(hull, leftShoulderX + 6, px, true),
  ]).fill(warmFacet);

  // Right shaded buttress peak
  g.poly([
    px + width * 0.06, py + H * 0.35,
    rightShoulderX, rightShoulderY,
    rightX - width * 0.1, rightBaseY - H * 0.22,
    rightX, rightBaseY,
    ...hullSegment(hull, px, rightX, true),
  ]).fill(darkRock);

  // Cool sky-bounce highlight facet on the outer right shoulder so east flanks have 3D rock volume
  g.poly([
    rightShoulderX, rightShoulderY,
    rightX - width * 0.1, rightBaseY - H * 0.22,
    rightX, rightBaseY,
    ...hullSegment(hull, rightShoulderX + 8, rightX, true),
  ]).fill(eastBounce);

  // 4. Main sculpted alpine summit — organic wandering 4-point arête ridge spine splitting sunlit & shadowed faces
  const ridge1X = px + (r0 - 0.52) * Math.min(12, width * 0.09);
  const ridge1Y = py + H * 0.32;
  const ridge2X = px + (r2 - 0.44) * Math.min(15, width * 0.11);
  const ridge2Y = py + H * 0.64;
  const ridgeFootX = Math.max(leftX + width * 0.22, Math.min(rightX - width * 0.22, px + (r4 - 0.48) * 12));
  const ridgeFootY = sampleHullY(hull, ridgeFootX);

  const westFootX = leftX + width * 0.04;
  const westFootY = sampleHullY(hull, westFootX);
  const eastFootX = rightX - width * 0.04;
  const eastFootY = sampleHullY(hull, eastFootX);

  // Primary sunlit west face anchored seamlessly to hull(westFootX .. ridgeFootX)
  g.poly([
    westFootX, westFootY,
    leftShoulderX + 3, leftShoulderY + 7,
    px - width * 0.15, py + H * 0.26,
    px, py,
    ridge1X, ridge1Y,
    ridge2X, ridge2Y,
    ...hullSegment(hull, westFootX, ridgeFootX, true),
  ]).fill(litRock);

  // Mid sunlit granite facet catching oblique valley light
  const midWestX = leftX + width * 0.16;
  g.poly([
    midWestX, sampleHullY(hull, midWestX),
    px - width * 0.15, py + H * 0.48,
    ridge1X, ridge1Y,
    ridge2X, ridge2Y,
    ...hullSegment(hull, midWestX, ridgeFootX, true),
  ]).fill(midLitRock);

  // Crisp bright upper sunlit quartzite ridge highlight
  g.poly([
    px, py,
    px - width * 0.15, py + H * 0.26,
    px - width * 0.08, py + H * 0.44,
    ridge1X, ridge1Y,
  ]).fill(litHighlight);

  // Primary shadowed east cliff face anchored seamlessly to hull(ridgeFootX .. eastFootX)
  g.poly([
    px, py,
    px + width * 0.16, py + H * 0.27,
    rightShoulderX - 3, rightShoulderY + 8,
    eastFootX, eastFootY,
    ...hullSegment(hull, ridgeFootX, eastFootX, true),
    ridge2X, ridge2Y,
    ridge1X, ridge1Y,
  ]).fill(darkRock);

  // Deep glacial cirque shadow directly under the central arête spine
  const cirqueFootX = Math.min(eastFootX - 6, ridgeFootX + width * 0.18);
  g.poly([
    px, py,
    px + width * 0.08, py + H * 0.34,
    ridge2X + width * 0.13, ridge2Y + 6,
    ...hullSegment(hull, ridgeFootX, cirqueFootX, true),
    ridge2X, ridge2Y,
    ridge1X, ridge1Y,
  ]).fill(deepCliff);

  // Subtle reflected ambient sky facet on the eastern flank (eliminates flat dark-grey wall look!)
  const bounceFootStart = Math.min(eastFootX - 4, ridgeFootX + width * 0.15);
  g.poly([
    px + width * 0.1, py + H * 0.4,
    rightShoulderX - 3, rightShoulderY + 12,
    eastFootX, eastFootY,
    ...hullSegment(hull, bounceFootStart, eastFootX, true),
  ]).fill({ color: eastBounce, alpha: 0.56 });

  // 5. Foreground rocky buttress spur resting strictly on the lower hull (adds authentic 3D depth)
  const spurSide = r3 > 0.5 ? 1 : -1;
  const spurX = Math.max(leftX + width * 0.24, Math.min(rightX - width * 0.24, px + spurSide * width * (0.16 + r1 * 0.05)));
  const spurBaseY = sampleHullY(hull, spurX);
  const spurY = Math.max(py + H * 0.48, Math.min(spurBaseY - 14, spurBaseY - H * (0.34 + r4 * 0.07)));
  const spurL = Math.max(leftX + 4, spurX - width * 0.18);
  const spurR = Math.min(rightX - 4, spurX + width * 0.18);
  const spurMid = spurX + width * 0.02;

  g.poly([
    spurL, sampleHullY(hull, spurL),
    spurX, spurY,
    ...hullSegment(hull, spurL, spurMid, true),
  ]).fill(spurSide < 0 ? litRock : midLitRock);

  g.poly([
    spurX, spurY,
    spurR, sampleHullY(hull, spurR),
    ...hullSegment(hull, spurMid, spurR, true),
  ]).fill(deepCliff);

  // 6. Mossy alpine grass & gravel scree blending along the lower hull edge so roots melt into the valley floor
  const screeLeftPts: number[] = [];
  const screeSteps = 6;
  for (let i = 0; i <= screeSteps; i++) {
    const u = i / screeSteps;
    const x = leftX + u * width;
    const y = sampleHullY(hull, x) - (6 + Math.sin(u * Math.PI) * 9 + hash01(s + 140 + i) * 4);
    screeLeftPts.push(x, y);
  }
  g.poly([...screeLeftPts, ...hullSegment(hull, leftX, rightX, true)]).fill({ color: screeCol, alpha: 0.42 });

  const grassApronPts: number[] = [];
  for (let i = 0; i <= screeSteps; i++) {
    const u = i / screeSteps;
    const x = leftX + u * width;
    const y = sampleHullY(hull, x) - (3.5 + Math.sin(u * Math.PI) * 4.5 + hash01(s + 180 + i) * 2.5);
    grassApronPts.push(x, y);
  }
  g.poly([...grassApronPts, ...hullSegment(hull, leftX, rightX, true)]).fill({ color: grassFoothill, alpha: 0.72 });

  // 7. Crisp HD geological strata lines, weathered rock cracks & sunlit ridge crest highlights
  if (detail >= 1) {
    g.moveTo(px, py)
      .lineTo(ridge1X, ridge1Y)
      .lineTo(ridge2X, ridge2Y)
      .lineTo(ridgeFootX, ridgeFootY - 4)
      .stroke({ color: shade(litHighlight, 1.14), width: 1.35, alpha: 0.82, cap: 'round' });

    g.moveTo(px, py)
      .lineTo(px - width * 0.15, py + H * 0.26)
      .lineTo(leftShoulderX, leftShoulderY)
      .stroke({ color: litHighlight, width: 1.05, alpha: 0.7 });

    g.moveTo(px, py)
      .lineTo(px + width * 0.16, py + H * 0.27)
      .lineTo(rightShoulderX, rightShoulderY)
      .stroke({ color: shade(deepCliff, 0.78), width: 1.0, alpha: 0.72 });

    g.moveTo(spurX, spurY)
      .lineTo(spurMid, sampleHullY(hull, spurMid) - 3)
      .stroke({ color: shade(litRock, 1.12), width: 0.9, alpha: 0.65 });

    if (detail >= 2) {
      const strataCount = peak.mass >= 4 ? 4 : 3;
      for (let i = 1; i <= strataCount; i++) {
        const f = 0.24 + (i / (strataCount + 1)) * 0.54;
        const wy = py + H * f;
        const lx1 = Math.max(leftX + 6, px - width * (0.08 + f * 0.3));
        const lx2 = px - width * (0.02 + f * 0.06);
        if (wy < sampleHullY(hull, lx1) - 8) {
          g.moveTo(lx1, wy + 3)
            .lineTo(lx2, wy - 2)
            .stroke({ color: shade(warmFacet, 0.78), width: 0.85, alpha: 0.5 });
        }
        const rx1 = px + width * (0.03 + f * 0.06);
        const rx2 = Math.min(rightX - 6, px + width * (0.1 + f * 0.28));
        if (wy < sampleHullY(hull, rx2) - 8) {
          g.moveTo(rx1, wy - 2)
            .lineTo(rx2, wy + 4)
            .stroke({ color: shade(deepCliff, 0.74), width: 0.85, alpha: 0.55 });
        }
      }
    }
  }

  // 8. Physical Alpine Snowfields, Glacial Couloirs & Wind-Carved Cornices
  const hasSnow = pal.snow || peak.maxElev >= 2 || H >= 78;
  if (hasSnow) {
    const snowFrac = pal.snow ? 0.66 : H >= 108 ? 0.44 : H >= 84 ? 0.37 : 0.3;
    const snowBaseY = py + H * snowFrac;
    const snowHalfW = width * (0.1 + snowFrac * 0.34);

    // Sunlit brilliant alpine snowfield with irregular couloir gullies
    g.poly([
      px, py,
      px - snowHalfW * 0.46, py + H * snowFrac * 0.36,
      px - snowHalfW * 0.92, snowBaseY - 2,
      px - snowHalfW * 0.68, snowBaseY + 9,
      px - snowHalfW * 0.45, snowBaseY - 1,
      px - snowHalfW * 0.24, snowBaseY + 13,
      px - snowHalfW * 0.06, snowBaseY + 2,
      ridge1X, Math.min(snowBaseY + 4, ridge1Y + 8),
    ]).fill(0xf8fbfe);

    // Sunlit upper snow cornice gleam
    g.poly([
      px, py,
      px - snowHalfW * 0.44, py + H * snowFrac * 0.35,
      ridge1X, Math.min(snowBaseY, ridge1Y + 4),
    ]).fill({ color: 0xffffff, alpha: 0.72 });

    // Shaded glacier-blue east snowfield & ravine tongues
    g.poly([
      px, py,
      ridge1X, Math.min(snowBaseY + 4, ridge1Y + 8),
      px + snowHalfW * 0.14, snowBaseY + 12,
      px + snowHalfW * 0.36, snowBaseY + 1,
      px + snowHalfW * 0.6, snowBaseY + 8,
      px + snowHalfW * 0.86, snowBaseY - 3,
      px + snowHalfW * 0.42, py + H * snowFrac * 0.4,
    ]).fill(0xc5d8ea);

    // Deep sky-shadow glacier gully on the shaded east wall
    g.poly([
      px, py,
      ridge1X, Math.min(snowBaseY + 4, ridge1Y + 8),
      px + snowHalfW * 0.14, snowBaseY + 12,
      px + snowHalfW * 0.24, snowBaseY - 1,
    ]).fill({ color: 0x9cb8d2, alpha: 0.62 });

    // Flanking shoulder snow caps on tall massifs or in winter
    if (pal.snow || H >= 96) {
      const shDrop = pal.snow ? 14 : 9;
      g.poly([
        leftShoulderX, leftShoulderY,
        leftShoulderX - 11, leftShoulderY + shDrop,
        leftShoulderX - 2, leftShoulderY + shDrop + 3,
        leftShoulderX + 7, leftShoulderY + shDrop - 1,
      ]).fill(0xf4f8fc);
      g.poly([
        rightShoulderX, rightShoulderY,
        rightShoulderX - 8, rightShoulderY + shDrop * 0.9,
        rightShoulderX + 2, rightShoulderY + shDrop + 2,
        rightShoulderX + 10, rightShoulderY + shDrop * 0.85,
      ]).fill(0xcbdced);
    }

    if (pal.snow) {
      g.poly([
        spurX, spurY,
        spurX - width * 0.08, spurY + 11,
        spurX, spurY + 9,
        spurX + width * 0.08, spurY + 10,
      ]).fill(0xf1f6fa);
    }
  }

  // 9. Natural organic sub-alpine spruce clusters hugging the TRUE sloped isometric hull (never a flat row!)
  if (detail >= 1) {
    const pineDark = pal.snow ? 0x3c6153 : shade(pal.pine, 0.72);
    const pineLit = pal.snow ? 0x547d6c : shade(pal.pine, 0.96);
    const treeCount = Math.min(9, Math.max(3, Math.round(width / 26)));
    for (let i = 0; i < treeCount; i++) {
      const u = (i + 0.25 + hash01(s + 40 + i) * 0.5) / treeCount;
      const tx = leftX + 8 + u * (width - 16);
      const groundY = sampleHullY(hull, tx);
      // Organic scatter slightly up the lower mossy slope
      const ty = groundY - 2 - hash01(s + 70 + i) * 7.5;
      const th = 5.5 + hash01(s + 90 + i) * 4.2;
      const tw = th * 0.46;
      // Layered 2-tier mini evergreen silhouette for authentic HD treeline scale
      g.poly([tx - tw, ty, tx, ty - th * 0.65, tx + tw, ty]).fill(u < 0.52 ? pineLit : pineDark);
      g.poly([tx - tw * 0.72, ty - th * 0.36, tx, ty - th, tx + tw * 0.72, ty - th * 0.36]).fill(u < 0.52 ? pineLit : pineDark);
      g.poly([tx, ty - th, tx + tw * 0.72, ty - th * 0.36, tx + tw * 0.2, ty - th * 0.36]).fill(pineDark);
      if (pal.snow) {
        g.poly([tx - tw * 0.52, ty - th * 0.55, tx, ty - th, tx + tw * 0.48, ty - th * 0.55]).fill(0xf3f8fc);
      }
    }
  }
}
