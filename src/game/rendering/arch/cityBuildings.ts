import type { ArchitectureStyle, BuildingId } from '../../core/types';
import { P, shade } from '../iso';
import { box, line, poly, quad, faceL, faceR, drawFlagPole, isMirroredText } from './kit';
import type { DrawCtx } from './kit';

// Tiny original vector lettering stays legible in cached sprites, without per-frame DOM text.
export const LETTERS: Record<string, string[]> = {
  A: ['010', '101', '111', '101', '101'],
  B: ['110', '101', '110', '101', '110'],
  C: ['011', '100', '100', '100', '011'],
  E: ['111', '100', '110', '100', '111'],
  F: ['111', '100', '110', '100', '100'],
  H: ['101', '101', '111', '101', '101'],
  I: ['111', '010', '010', '010', '111'],
  K: ['101', '101', '110', '101', '101'],
  L: ['100', '100', '100', '100', '111'],
  M: ['10101', '11111', '10101', '10101', '10101'],
  N: ['1001', '1101', '1011', '1001', '1001'],
  O: ['010', '101', '101', '101', '010'],
  P: ['110', '101', '110', '100', '100'],
  R: ['110', '101', '110', '101', '101'],
  S: ['011', '100', '010', '001', '110'],
  T: ['111', '010', '010', '010', '010'],
  U: ['101', '101', '101', '101', '111'],
  V: ['101', '101', '101', '101', '010'],
  Y: ['101', '101', '010', '010', '010'],
  Z: ['111', '001', '010', '100', '111'],
  D: ['110', '101', '101', '101', '110'],
  G: ['011', '100', '101', '101', '011'],
  Q: ['010', '101', '101', '111', '011'],
};
function sign(
  ctx: DrawCtx,
  text: string,
  u: number,
  v: number,
  z: number,
  width: number,
  color: number,
): void {
  const glyphs = [...text].map((c) => LETTERS[c] ?? LETTERS.I!);
  const cols = glyphs.reduce((n, g) => n + g[0]!.length + 1, 0);
  const step = width / cols;
  const f = faceL(u, u + width, v);
  quad(ctx, f, u - 0.04, u + width + 0.04, z - 1, z + 8, color);
  let x = u;
  for (const glyph of glyphs) {
    glyph.forEach((row, j) =>
      [...row].forEach((bit, i) => {
        if (bit !== '1') return;
        const a = x + i * step, b = x + (i + 0.8) * step;
        // mirrored sprites: write back to front so the sign reads left to right on screen
        if (isMirroredText()) quad(ctx, f, 2 * u + width - b, 2 * u + width - a, z + 6 - j * 1.25, z + 7 - j * 1.25, 0xffffff);
        else quad(ctx, f, a, b, z + 6 - j * 1.25, z + 7 - j * 1.25, 0xffffff);
      }),
    );
    x += (glyph[0]!.length + 1) * step;
  }
}
export const CITY_BUILDINGS: Partial<Record<BuildingId, string>> = {
  hospital: 'HASTANE',
  police_station: 'POLIS',
  fire_station: 'ITFAIYE',
  market: 'MARKET',
  factory: 'FABRIKA',
  hotel: 'OTEL',
  club: 'CLUB',
  restaurant: 'RESTORAN',
  airport: 'HAVALIMANI',
  corporate_plaza: 'PLAZA',
  aquapark: 'AQUAPARK',
  apartment: 'APARTMAN',
  park: 'PARK',
  gas_station: 'AKARYAKIT',
  pharmacy: 'ECZANE',
  bakery: 'FIRIN',
  bank: 'BANKA',
  mall: 'AVM',
  villa: 'VILLA',
  tea_garden: 'CAY',
  post_office: 'PTT',
  gym: 'SPOR',
  kindergarten: 'KRES',
  university: 'UNIVERSITE',
  museum: 'MUZE',
  bazaar: 'PAZAR',
  hamam: 'HAMAM',
  library: 'KUTUPHANE',
  wind_turbine: 'RES',
  solar_farm: 'GES',
  bus_depot: 'GARAJ',
};
export function drawCityBuilding(
  ctx: DrawCtx,
  id: BuildingId,
  style: ArchitectureStyle = 'turkish',
  level = 1,
): boolean {
  const title = CITY_BUILDINGS[id];
  if (!title) return false;
  const scottish = style === 'scottish';
  const garden = (width: number, depth: number): void => {
    const count = scottish ? 2 : style === 'turkish' ? 3 : 4;
    for (let i = 0; i < count; i++) {
      const v = depth - 0.25 - i * 0.18;
      box(ctx, width - 0.14, v, width - 0.03, v + 0.1, 1, 4, scottish ? 0x7d8082 : 0x9d8565);
      box(ctx, width - 0.13, v + 0.01, width - 0.04, v + 0.09, 4, 6, scottish ? 0x3f6a4e : 0x56764d);
    }
  };
  if (id === 'airport') {
    box(ctx, 0.05, 0.05, 7.95, 3.95, 0, 1, scottish ? 0x7c8b84 : 0x869a86);
    box(ctx, 0.15, 0.2, 7.85, 1.25, 1, 2, 0x394452);
    for (let u = 0.3; u < 7.8; u += 0.55) {
      line(ctx, P(u, 0.72, 2.2), P(u + 0.25, 0.72, 2.2), 0xffffff, 1.3);
      for (const v of [0.23, 1.22]) {
        const at = P(u, v, 3);
        ctx.g.circle(...at, 1.2).fill(0x68d9ff);
        ctx.lights.push([
          P(u - 0.025, v - 0.025, 3),
          P(u + 0.025, v - 0.025, 3),
          P(u + 0.025, v + 0.025, 3),
          P(u - 0.025, v + 0.025, 3),
        ]);
      }
    }
    box(ctx, 0.4, 1.4, 7.5, 1.75, 1, 2, 0x67717c); // taxiway
    const termColor = scottish ? 0xcfd6dc : 0xd9e8ed;
    const roofColor = scottish ? 0x334155 : 0x7b1e3a;
    box(ctx, 2, 2, 6.3, 3.6, 1, 24, termColor);
    box(ctx, 1.94, 1.94, 6.36, 3.66, 24, 27, roofColor);
    for (let u = 2.15; u < 6; u += 0.4) quad(ctx, faceL(2, 6.3, 3.61), u, u + 0.28, 7, 19, 0x4b94ae);
    const towerTop = scottish ? 56 : 52;
    box(ctx, 6.8, 2.7, 7.2, 3.1, 1, towerTop, 0xbbc9d1);
    box(ctx, 6.55, 2.45, 7.45, 3.35, towerTop, towerTop + 12, 0x326c85);
    box(ctx, 6.5, 2.4, 7.5, 3.4, towerTop + 12, towerTop + 14, 0xe2ebed);
    sign(ctx, title, 2.15, 3.62, 25, 3.9, scottish ? 0x1e3a8a : 0x7b1e3a);
    drawFlagPole(ctx, P(1.6, 3.5, 1), scottish ? 0x1d4ed8 : 0x7b1e3a, 14);
    garden(8, 4);
    return true;
  }

  if (id === 'corporate_plaza') {
    const podiumH = 16 + level * 2;
    const corniceTop = podiumH + 2;
    const towerH = 38 + level * 11;
    const glass = scottish ? 0x1e3a8a : 0x0284c7;
    box(ctx, 0.04, 0.04, 1.96, 1.96, 0, 1.5, scottish ? 0x94a3b8 : 0xcbd5e1);
    poly(ctx, [P(0.14, 1.38, 1.6), P(0.75, 1.38, 1.6), P(0.75, 1.86, 1.6), P(0.14, 1.86, 1.6)], 0x38bdf8, 0.85);
    box(ctx, 0.14, 0.14, 1.86, 1.32, 1.5, podiumH, scottish ? 0x475569 : 0xe2e8f0);
    box(ctx, 0.1, 0.1, 1.9, 1.36, podiumH, corniceTop, 0x1e293b);
    box(ctx, 0.24, 0.18, 1.76, 1.16, corniceTop, towerH, glass);
    const front = faceL(0.24, 1.76, 1.165);
    const side = faceR(0.18, 1.16, 1.765);
    for (let z = corniceTop + 5; z < towerH - 4; z += 9) {
      line(ctx, P(0.24, 1.165, z), P(1.76, 1.165, z), 0xcbd5e1, 0.9, 0.8);
      line(ctx, P(1.765, 0.18, z), P(1.765, 1.16, z), 0x94a3b8, 0.8, 0.75);
      for (let u = 0.3; u < 1.68; u += 0.28) {
        quad(ctx, front, u, u + 0.2, z + 1, z + 7, 0x38bdf8);
        ctx.lights.push([P(u, 1.17, z + 1), P(u + 0.2, 1.17, z + 1), P(u + 0.2, 1.17, z + 7), P(u, 1.17, z + 7)]);
      }
      for (let v = 0.24; v < 1.06; v += 0.28) {
        quad(ctx, side, v, v + 0.2, z + 1, z + 7, 0x0ea5e9);
      }
    }
    if (level >= 4) {
      box(ctx, 0.22, 0.16, 1.78, 1.18, towerH - 2, towerH + 1, 0xf1f5f9);
      line(ctx, P(0.88, 0.55, towerH + 2), P(1.12, 0.8, towerH + 2), 0xfacc15, 1.4);
    }
    const tip = P(1, 0.65, towerH + 14);
    line(ctx, P(1, 0.65, towerH), tip, 0xe2e8f0, 1.6);
    if (tip[1] - 4 < ctx.topY) ctx.topY = tip[1] - 4;
    sign(ctx, title, 0.32, 1.33, podiumH - 8, 1.33, 0x0f172a);
    garden(2, 2);
    return true;
  }

  if (id === 'aquapark') {
    // Travertine resort deck with subtle stone tile joint lines
    const deck = scottish ? 0xc8c0ae : 0xe9dec6;
    box(ctx, 0.03, 0.03, 1.97, 1.97, 0, 1.2, deck);
    for (let t = 0.25; t < 1.9; t += 0.28) {
      line(ctx, P(t, 0.05, 1.25), P(t, 1.95, 1.25), shade(deck, 0.88), 0.5, 0.45);
      line(ctx, P(0.05, t, 1.25), P(1.95, t, 1.25), shade(deck, 0.88), 0.5, 0.45);
    }

    // Main turquoise resort splash pool + curved shallow kids lagoon
    poly(ctx, [P(0.58, 0.42, 1.28), P(1.88, 0.42, 1.28), P(1.88, 1.84, 1.28), P(0.58, 1.84, 1.28)], 0xf8fafc);
    poly(ctx, [P(0.63, 0.47, 1.34), P(1.83, 0.47, 1.34), P(1.83, 1.79, 1.34), P(0.63, 1.79, 1.34)], 0x0ea5e9);
    // Depth-shaded inner basin + sunlit water caustics
    poly(ctx, [P(0.7, 0.54, 1.38), P(1.78, 0.54, 1.38), P(1.78, 1.72, 1.38), P(0.7, 1.72, 1.38)], 0x22d3ee, 0.62);
    poly(ctx, [P(0.74, 0.62, 1.42), P(1.48, 0.62, 1.42), P(1.48, 1.38, 1.42), P(0.74, 1.38, 1.42)], 0x7dd3fc, 0.55);
    for (let r = 0; r < 4; r++) {
      const rv = 0.66 + r * 0.28;
      line(ctx, P(0.74 + r * 0.08, rv, 1.46), P(1.62 - r * 0.06, rv + 0.08, 1.46), 0xe0f2fe, 0.9, 0.65);
    }
    // Kids circular splash pad on front-left of pool with water mushroom
    const kidC = P(0.86, 1.56, 1.45);
    ctx.g.ellipse(kidC[0], kidC[1], 11, 5.5).fill(0x38bdf8).stroke({ color: 0xf8fafc, width: 1.1 });
    line(ctx, P(0.86, 1.56, 1.5), P(0.86, 1.56, 7.2), 0xf8fafc, 2.1);
    const mush = P(0.86, 1.56, 7.6);
    ctx.g.ellipse(mush[0], mush[1], 5.2, 2.7).fill(0xef4444);
    ctx.g.circle(mush[0] - 2, mush[1] - 0.5, 0.9).fill(0xffffff);
    ctx.g.circle(mush[0] + 1.8, mush[1] + 0.3, 0.85).fill(0xffffff);
    ctx.g.circle(mush[0], mush[1] - 1.1, 0.8).fill(0xffffff);
    // Subtle shimmering waterfall curtain under mushroom
    for (const dx of [-3.5, -1.2, 1.2, 3.5]) {
      line(ctx, [mush[0] + dx, mush[1] + 1.5], [kidC[0] + dx * 1.15, kidC[1]], 0xe0f2fe, 0.7, 0.55);
    }
    ctx.lights.push([P(0.64, 0.5, 1.4), P(1.82, 0.5, 1.4), P(1.82, 1.78, 1.4), P(0.64, 1.78, 1.4)]);

    // Poolside sun loungers & striped resort umbrellas along the back-right deck
    for (const [lu, lv] of [
      [1.06, 0.24],
      [1.36, 0.24],
      [1.66, 0.24],
    ] as const) {
      box(ctx, lu - 0.08, lv - 0.08, lu + 0.08, lv + 0.1, 1.2, 2.4, 0xf8fafc);
      box(ctx, lu - 0.07, lv - 0.07, lu + 0.07, lv - 0.01, 2.4, 3.3, 0x38bdf8);
    }
    for (const [pu, pv, umbColor] of [
      [1.21, 0.2, 0x0284c7],
      [1.54, 0.2, 0xf97316],
    ] as const) {
      line(ctx, P(pu, pv, 1.2), P(pu, pv, 8.8), 0x64748b, 1.1);
      const ut = P(pu, pv, 9.2);
      const uApex: [number, number] = [ut[0], ut[1] - 3.6];
      poly(ctx, [[ut[0] - 7, ut[1] + 1], [ut[0], ut[1] + 3.6], uApex], umbColor);
      poly(ctx, [[ut[0], ut[1] + 3.6], [ut[0] + 7, ut[1] + 1], uApex], 0xf8fafc);
      poly(ctx, [[ut[0] - 7, ut[1] + 1], [ut[0] - 2.5, ut[1] - 1.5], uApex], 0xf8fafc);
      poly(ctx, [[ut[0] + 2.5, ut[1] - 1.5], [ut[0] + 7, ut[1] + 1], uApex], umbColor);
    }

    // Modern open steel-and-timber multi-tier slide launch tower (back-left)
    const towerZ = 28 + level * 4;
    const midZ = towerZ * 0.56;
    const cols: [number, number][] = [
      [0.14, 0.14],
      [0.64, 0.14],
      [0.14, 0.64],
      [0.64, 0.64],
    ];
    // Back steel columns & diagonal cross-bracing
    for (const [cu, cv] of cols) {
      line(ctx, P(cu, cv, 1.2), P(cu, cv, towerZ + 6), 0x475569, 2.2);
      line(ctx, P(cu, cv, 1.2), P(cu, cv, towerZ + 6), 0xcbd5e1, 0.9);
    }
    // Zig-zag access stairs inside the open tower frame
    for (let step = 0; step < 5; step++) {
      const sz0 = 2.5 + step * ((towerZ - 4) / 5);
      const sz1 = sz0 + (towerZ - 4) / 5;
      const even = step % 2 === 0;
      line(ctx, P(even ? 0.18 : 0.6, 0.22, sz0), P(even ? 0.6 : 0.18, 0.56, sz1), 0x94a3b8, 1.6);
    }
    // Mid-level timber platform + turquoise safety railings
    box(ctx, 0.12, 0.12, 0.68, 0.68, midZ - 1.4, midZ, 0xc99c68);
    for (const zRail of [midZ + 2.5, towerZ + 2.8]) {
      line(ctx, P(0.12, 0.68, zRail), P(0.68, 0.68, zRail), 0xf8fafc, 1.1);
      line(ctx, P(0.68, 0.12, zRail), P(0.68, 0.68, zRail), 0xe2e8f0, 1.1);
    }
    // Top launch platform + cantilevered resort white sail/hip shade roof
    box(ctx, 0.1, 0.1, 0.7, 0.7, towerZ - 1.6, towerZ, 0xd4a973);
    box(ctx, 0.12, 0.12, 0.68, 0.68, towerZ, towerZ + 1.4, 0x0284c7);
    const roofZ = towerZ + 6.5;
    const apex = P(0.4, 0.4, roofZ + 9);
    poly(ctx, [P(0.06, 0.06, roofZ), P(0.74, 0.06, roofZ), apex], 0x0369a1);
    poly(ctx, [P(0.06, 0.74, roofZ), P(0.74, 0.74, roofZ), apex], 0x0ea5e9);
    poly(ctx, [P(0.74, 0.74, roofZ), P(0.74, 0.06, roofZ), apex], 0x0284c7);
    poly(ctx, [P(0.06, 0.74, roofZ), P(0.06, 0.06, roofZ), apex], 0x38bdf8);
    // Iconic giant tipping water bucket perched on front tower mast
    const bkt = P(0.56, 0.56, towerZ + 4.8);
    ctx.g.roundRect(bkt[0] - 4.2, bkt[1] - 5.2, 8.4, 6.2, 1.5).fill(0xfacc15).stroke({ color: 0xb45309, width: 0.9 });
    ctx.g.ellipse(bkt[0], bkt[1] - 5.2, 4.2, 1.7).fill(0x38bdf8);
    if (apex[1] - 4 < ctx.topY) ctx.topY = apex[1] - 4;

    // Sweeping curved fiberglass waterslides with support stanchions & white splash foam
    const slideCurves: { color: number; pts: [number, number, number][] }[] = [
      // Dramatic sweeping spiral blue tube slide from top deck into far pool
      {
        color: 0x0284c7,
        pts: [
          [0.64, 0.34, towerZ - 0.5],
          [1.08, 0.24, towerZ * 0.78],
          [1.46, 0.56, towerZ * 0.52],
          [1.18, 0.88, towerZ * 0.28],
          [1.62, 1.02, 1.8],
        ],
      },
      // Vibrant curving yellow boomerang/body slide
      {
        color: 0xfacc15,
        pts: [
          [0.64, 0.52, towerZ - 1.5],
          [0.98, 0.54, towerZ * 0.68],
          [0.92, 0.98, towerZ * 0.36],
          [1.54, 1.34, 1.8],
        ],
      },
      // Swirling coral-orange flume from mid-tier platform
      {
        color: 0xf97316,
        pts: [
          [0.52, 0.66, midZ - 0.4],
          [0.54, 1.06, midZ * 0.68],
          [0.96, 1.18, midZ * 0.36],
          [1.26, 1.56, 1.8],
        ],
      },
      // Emerald green speed chute (unlocked on higher levels)
      {
        color: 0x16a34a,
        pts: [
          [0.36, 0.66, midZ - 0.8],
          [0.34, 1.08, midZ * 0.58],
          [0.72, 1.32, midZ * 0.28],
          [1.04, 1.66, 1.8],
        ],
      },
    ];
    const slideCount = Math.min(slideCurves.length, 3 + (level >= 3 ? 1 : 0));
    for (let s = 0; s < slideCount; s++) {
      const sc = slideCurves[s]!;
      drawCurvedWaterSlide(ctx, sc.pts, sc.color);
    }

    // Tropical palm trees flanking the entrance & corner
    for (const [tu, tv] of [
      [0.18, 1.24],
      [1.82, 0.22],
    ] as const) {
      const baseP = P(tu, tv, 1.2);
      const topP = P(tu + 0.04, tv - 0.04, 14);
      line(ctx, baseP, topP, 0x8a603b, 2.2);
      for (const [dx, dy] of [
        [-7, -1],
        [-5, -4],
        [0, -5],
        [6, -3],
        [7, 1],
        [-2, 3],
      ] as const) {
        line(ctx, topP, [topP[0] + dx, topP[1] + dy], 0x2f855a, 1.6);
      }
    }

    // Grounded Mediterranean entrance archway with crisp AQUAPARK fascia
    for (const u of [0.08, 0.48]) box(ctx, u - 0.025, 1.78, u + 0.025, 1.88, 1.2, 13.5, 0xf8fafc);
    box(ctx, 0.05, 1.76, 0.51, 1.9, 12.2, 14.2, 0x0284c7);
    sign(ctx, title, 0.07, 1.9, 5.2, 0.42, 0x0369a1);
    garden(2, 2);
    return true;
  }

  const factory = id === 'factory',
    w = factory ? 3 : 2;
  // Distinct city-specific masonry & roof palette for Trabzon (turkish) vs Edinburgh (scottish)
  const color =
    id === 'fire_station'
      ? scottish
        ? 0xd6cfc2
        : 0xf1ebe1
      : id === 'hospital'
        ? scottish
          ? 0xdce4e8
          : 0xeff5f7
        : id === 'police_station'
          ? scottish
            ? 0xbfc8d1
            : 0xcbd9e6
          : id === 'market'
            ? scottish
              ? 0xc8b9a0
              : 0xe8d6bc
            : id === 'club'
              ? 0x323047
              : scottish
                ? 0xc4b59b
                : 0xe5d3bc;

  box(ctx, 0.05, 0.05, w - 0.05, w - 0.05, 0, 1, scottish ? 0x8a8f94 : 0x9b9b92);
  const top = id === 'hotel' ? (scottish ? 68 : 64) : factory ? 36 : id === 'fire_station' ? 28 : 24;
  box(ctx, 0.12, 0.12, w - 0.12, 1.12, 1, top, color);

  // Culture-authentic roof crown: Trabzon terracotta hip eaves & cumba trim vs Edinburgh slate crow-steps & chimney pots
  const roofTint =
    id === 'fire_station'
      ? 0xb91c1c
      : id === 'club'
        ? 0x79418f
        : scottish
          ? 0x3b4452
          : 0xa8422b;
  box(ctx, 0.08, 0.08, w - 0.08, 1.16, top, top + 3.5, roofTint);
  if (scottish) {
    // Edinburgh stepped crow-step gable parapet + twin sandstone chimney pots
    for (let sStep = 0; sStep < 3; sStep++) {
      box(
        ctx,
        0.14 + sStep * 0.12,
        0.14,
        w - 0.14 - sStep * 0.12,
        1.12,
        top + 3.5 + sStep * 2.2,
        top + 5.7 + sStep * 2.2,
        0x475569,
      );
    }
    box(ctx, 0.24, 0.2, 0.38, 0.34, top + 7, top + 14, 0x78716c);
    box(ctx, w - 0.38, 0.2, w - 0.24, 0.34, top + 7, top + 14, 0x78716c);
  } else {
    // Trabzon traditional red-tiled pitched roof ridge + timber cornice band
    box(ctx, 0.22, 0.22, w - 0.22, 1.02, top + 3.5, top + 6.5, 0xbf4f36);
    box(ctx, 0.1, 1.11, w - 0.1, 1.15, top - 2, top, 0x6b442a);
  }

  const f = faceL(0.12, w - 0.12, 1.125);
  for (let z = 8; z < top - 4; z += 14)
    for (let u = 0.22; u < w - 0.25; u += 0.36) {
      if (id === 'fire_station' && z < 16) continue;
      if (id !== 'fire_station' && z < 12 && u + 0.22 > w * 0.5 - 0.18 && u < w * 0.5 + 0.18) continue;
      quad(ctx, f, u, u + 0.22, z, z + 8, scottish ? 0x335c75 : 0x44768c);
      ctx.lights.push([P(u, 1.13, z), P(u + 0.22, 1.13, z), P(u + 0.22, 1.13, z + 8), P(u, 1.13, z + 8)]);
      if (id === 'hotel') {
        box(ctx, u - 0.03, 1.13, u + 0.26, 1.3, z - 1, z + 1, scottish ? 0x94a3b8 : 0xe5ded1);
        line(ctx, P(u - 0.03, 1.3, z + 5), P(u + 0.26, 1.3, z + 5), 0x354550, 1);
      }
    }

  if (id === 'fire_station') {
    // Twin red apparatus bay doors (garaj kapıları) + glass panels + corner hose/siren tower
    for (const bayU of [0.24, 0.92]) {
      quad(ctx, f, bayU, bayU + 0.56, 1, 14, 0xd62828);
      quad(ctx, f, bayU + 0.06, bayU + 0.5, 8, 12, 0xbae6fd);
      ctx.lights.push([
        P(bayU + 0.06, 1.13, 8),
        P(bayU + 0.5, 1.13, 8),
        P(bayU + 0.5, 1.13, 12),
        P(bayU + 0.06, 1.13, 12),
      ]);
      for (const zLine of [4, 7, 13]) {
        line(ctx, P(bayU, 1.13, zLine), P(bayU + 0.56, 1.13, zLine), 0xf8fafc, 0.9);
      }
    }
    // Hose drying & watch tower on the corner + red emergency beacon
    const towerH = scottish ? 48 : 44;
    box(ctx, 1.48, 0.16, 1.86, 0.54, top, towerH, scottish ? 0x94a3b8 : 0xd62828);
    box(ctx, 1.44, 0.12, 1.9, 0.58, towerH, towerH + 3, 0xf8fafc);
    ctx.g.circle(...P(1.67, 0.35, towerH + 5), 2.2).fill(0xff2a1f);
    // Asphalt apparatus apron with yellow safety stripes
    box(ctx, 0.12, 1.14, 1.88, 1.95, 1, 1.3, 0x475569);
    for (let u = 0.2; u < 1.8; u += 0.5) line(ctx, P(u, 1.2, 1.4), P(u, 1.9, 1.4), 0xfacc15, 1.1);
  } else {
    quad(ctx, f, w * 0.5 - 0.14, w * 0.5 + 0.14, 1, 11, 0x23434f);
  }

  sign(
    ctx,
    title,
    0.18,
    1.14,
    top - 10,
    w - 0.36,
    id === 'fire_station'
      ? 0xd62828
      : id === 'hospital'
        ? 0xc43c4b
        : id === 'market'
          ? scottish
            ? 0x1e3a8a
            : 0x7b1e3a
          : id === 'club'
            ? 0xa332c0
            : 0x244a72,
  );
  if (id === 'hotel' || id === 'hospital') {
    for (const u of [0.68, 1.32]) box(ctx, u, 1.45, u + 0.04, 1.49, 1, 11, 0xe7e5dc);
    box(ctx, 0.65, 1.15, 1.35, 1.5, 11, 13, scottish ? 0x1e3a8a : 0x3b7481);
  }
  if (id === 'market' || id === 'hospital' || id === 'police_station') {
    box(ctx, 0.12, 1.5, 1.88, 1.95, 1, 1.2, 0x545e68);
    for (let u = 0.14; u < 1.9; u += 0.55) line(ctx, P(u, 1.5, 1.3), P(u, 1.94, 1.3), 0xe8e5d5, 0.8);
  }
  if (factory) {
    for (const u of [0.5, 1, 1.5]) {
      box(ctx, u, 0.3, u + 0.18, 0.5, 36, 64, scottish ? 0x64748b : 0x9b5d4e);
      ctx.smoke.push(P(u + 0.09, 0.4, 64));
    }
    box(ctx, 0.3, 1.2, 2.7, 1.8, 1, 7, 0x68747c);
    for (const u of [0.45, 1.1, 1.8]) box(ctx, u, 1.25, u + 0.3, 1.55, 7, 14, 0xaa8150);
  }
  if (id === 'restaurant') {
    for (let u = 0.15; u < 1.8; u += 0.24)
      box(
        ctx,
        u,
        1.12,
        u + 0.23,
        1.48,
        14,
        16,
        Math.round(u * 100) % 2 ? (scottish ? 0xf8fafc : 0x38a3d8) : scottish ? 0x1e3a8a : 0x7b1e3a,
      );
    for (const u of [0.45, 1.35]) {
      box(ctx, u - 0.16, 1.55, u + 0.16, 1.82, 5, 7, 0xa97947);
      for (const v of [1.47, 1.87]) box(ctx, u - 0.1, v, u + 0.1, v + 0.1, 1, 4, 0x4f6459);
    }
  }
  if (id === 'club') {
    for (const u of [0.17, 1.8]) {
      const pts = [P(u, 1.16, 2), P(u + 0.04, 1.16, 2), P(u + 0.04, 1.16, 25), P(u, 1.16, 25)];
      poly(ctx, pts, u < 1 ? 0xe85aff : 0x48e4eb);
      ctx.lights.push(pts);
    }
  }
  garden(w, w);
  return true;
}

function drawCurvedWaterSlide(
  ctx: DrawCtx,
  pts: readonly [number, number, number][],
  color: number,
): void {
  const sample: [number, number, number][] = [];
  const segs = 7;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
    for (let s = 0; s < segs; s++) {
      const t = s / segs;
      const t2 = t * t;
      const t3 = t2 * t;
      const interp = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      sample.push([
        interp(p0[0], p1[0], p2[0], p3[0]),
        interp(p0[1], p1[1], p2[1], p3[1]),
        interp(p0[2], p1[2], p2[2], p3[2]),
      ]);
    }
  }
  sample.push(pts[pts.length - 1]!);

  // Structural galvanized steel stanchions supporting elevated bends
  for (let i = 4; i < sample.length - 3; i += 6) {
    const [su, sv, sz] = sample[i]!;
    if (sz > 5) line(ctx, P(su, sv, 1.4), P(su, sv, sz - 0.8), 0x64748b, 1.3);
  }

  // Shaded outer fiberglass shell -> main body -> bright upper highlight sheen
  const projected = sample.map(([u, v, z]) => P(u, v, z));
  for (let i = 1; i < projected.length; i++) {
    const a = projected[i - 1]!;
    const b = projected[i]!;
    line(ctx, [a[0], a[1] + 0.8], [b[0], b[1] + 0.8], shade(color, 0.58), 5.2);
    line(ctx, a, b, color, 4.1);
    line(ctx, [a[0] - 0.4, a[1] - 0.8], [b[0] - 0.4, b[1] - 0.8], shade(color, 1.28), 1.5, 0.9);
  }

  // White splashdown foam where the slide enters the pool
  const end = projected[projected.length - 1]!;
  ctx.g.ellipse(end[0], end[1] + 1, 5.5, 2.6).fill({ color: 0xffffff, alpha: 0.78 });
  ctx.g.ellipse(end[0] + 1.5, end[1] + 1.6, 3.2, 1.4).fill({ color: 0xe0f2fe, alpha: 0.9 });
}
