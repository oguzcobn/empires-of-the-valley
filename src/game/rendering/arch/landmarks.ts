import type { LandmarkId } from '../../core/types';
import { LANDMARKS } from '../../data/landmarks';
import { MATERIALS, MONUMENT_MODELS } from '../../data/monumentModels';
import { P, shade } from '../iso';
import type { Pt } from '../iso';
import type { SeasonPalette } from '../palette';
import {
  ROOF_HEX,
  STONE,
  box,
  drawDome,
  drawRoof,
  drawTurret,
  drawWindow,
  faceL,
  faceR,
  fp,
  line,
  paintWall,
  poly,
  quad,
  rnd,
} from './kit';
import type { DrawCtx } from './kit';

/**
 * Original simplified portraits of six historic monuments. Each keeps the silhouette features
 * that make the real building recognisable (crag and round battery, golden great hall, Gothic
 * spire, cliff-face monastery, conical tower, four slender minarets) without copying any artwork.
 */

// ------------------------------------------------------------------ helpers

function cylinder(ctx: DrawCtx, cu: number, cv: number, z0: number, z1: number, r: number, color: number): { top: Pt; rx: number; ry: number } {
  const b = P(cu, cv, z0);
  const t = P(cu, cv, z1);
  const rx = r * 45;
  const ry = r * 22.6;
  const body: Pt[] = [[t[0] - rx, t[1]], [b[0] - rx, b[1]]];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI - (Math.PI * i) / 12;
    body.push([b[0] + rx * Math.cos(a), b[1] + ry * Math.sin(a)]);
  }
  body.push([t[0] + rx, t[1]]);
  poly(ctx, body, shade(color, 0.86));
  const lit: Pt[] = [[t[0] - rx, t[1]], [b[0] - rx, b[1]]];
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI - (Math.PI * 0.5 * i) / 6;
    lit.push([b[0] + rx * Math.cos(a), b[1] + ry * Math.sin(a)]);
  }
  lit.push([t[0] - rx * 0.1, t[1] + ry]);
  poly(ctx, lit, shade(color, 1.06));
  ctx.g.ellipse(t[0], t[1], rx, ry).fill(shade(color, 1.12));
  if (ctx.detail >= 1)
    for (let z = z0 + 4; z < z1 - 1; z += 4.2) {
      const c = P(cu, cv, z);
      line(ctx, [c[0] - rx, c[1]], [c[0] + rx, c[1]], shade(color, 0.7), 0.5, 0.5);
    }
  if (t[1] - ry < ctx.topY) ctx.topY = t[1] - ry;
  return { top: t, rx, ry };
}

function cone(ctx: DrawCtx, top: Pt, rx: number, ry: number, h: number, color: number): Pt {
  const apex: Pt = [top[0], top[1] - h];
  const base: Pt[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = (Math.PI * i) / 12;
    base.push([top[0] + rx * Math.cos(a), top[1] + ry * Math.sin(a)]);
  }
  poly(ctx, [...base, apex], shade(color, 0.85));
  poly(ctx, [[top[0] - rx, top[1]], [top[0] - rx * 0.15, top[1] + ry], apex], shade(color, 1.12));
  if (ctx.snow) poly(ctx, [[top[0] - rx * 0.4, top[1] - h * 0.55], [top[0] + rx * 0.4, top[1] - h * 0.55], apex], 0xf4f7fa, 0.85);
  if (apex[1] < ctx.topY) ctx.topY = apex[1];
  return apex;
}

/** Crenellated parapet along the two visible faces of a box top. */
function battlements(ctx: DrawCtx, u0: number, v0: number, u1: number, v1: number, z: number, color: number): void {
  const L = faceL(u0, u1, v1);
  const R = faceR(v0, v1, u1);
  for (const f of [L, R]) {
    const n = Math.max(2, Math.round((f.b - f.a) / 0.1));
    for (let i = 0; i < n; i += 2) {
      const ta = f.a + ((f.b - f.a) * i) / n;
      const tb = f.a + ((f.b - f.a) * (i + 1)) / n;
      quad(ctx, f, ta, tb, z, z + 3, shade(color, f.light));
    }
  }
}

function rockBase(ctx: DrawCtx, u0: number, v0: number, u1: number, v1: number, h: number, color: number): void {
  // irregular volcanic rock: lumpy faces in two tones plus cracks
  const L = faceL(u0, u1, v1);
  const R = faceR(v0, v1, u1);
  for (const f of [L, R]) {
    const n = 7;
    const pts: Pt[] = [fp(f, f.a, 0)];
    for (let i = 0; i <= n; i++) pts.push(fp(f, f.a + ((f.b - f.a) * i) / n, h * (0.75 + rnd(ctx.seed, i + (f.side === 'L' ? 0 : 20)) * 0.3)));
    pts.push(fp(f, f.b, 0));
    poly(ctx, pts, shade(color, f.light));
    if (ctx.detail >= 1)
      for (let i = 1; i < n; i++) {
        const t = f.a + ((f.b - f.a) * i) / n;
        line(ctx, fp(f, t, 0), fp(f, t + 0.03, h * 0.7), shade(color, f.light * 0.7), 0.7, 0.7);
      }
  }
  poly(ctx, [P(u0, v0, h), P(u1, v0, h), P(u1, v1, h), P(u0, v1, h)], shade(color, 1.1));
}

function block(
  ctx: DrawCtx,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  z0: number,
  z1: number,
  wall: Parameters<typeof paintWall>[4],
  facade: Parameters<typeof paintWall>[5],
  windows: 'sash' | 'small' | 'arched',
  spacing = 0.22,
): void {
  const L = faceL(u0, u1, v1);
  const R = faceR(v0, v1, u1);
  paintWall(ctx, L, z0, z1, wall, facade);
  paintWall(ctx, R, z0, z1, wall, facade);
  for (const f of [L, R]) {
    const n = Math.max(1, Math.floor((f.b - f.a) / spacing));
    for (let z = z0 + 3; z < z1 - 7; z += 9)
      for (let i = 0; i < n; i++) drawWindow(ctx, f, f.a + ((i + 0.5) * (f.b - f.a)) / n, z, windows);
  }
}

// ------------------------------------------------------------------ the six monuments

function edinburgh(ctx: DrawCtx): void {
  const rock = 0x5b5852;
  rockBase(ctx, 0.15, 0.15, 2.85, 2.85, 20, rock);
  const z = 20;
  const stone = 0x9b958a;
  // back-left keep tower drawn BEFORE the palace block in front of it
  box(ctx, 0.25, 0.3, 0.55, 0.6, z, z + 38, stone);
  battlements(ctx, 0.25, 0.3, 0.55, 0.6, z + 38, stone);
  block(ctx, 0.45, 0.35, 1.55, 1.05, z, z + 26, 'granite', 'grey', 'small');
  drawRoof(ctx, { u0: 0.45, v0: 0.35, u1: 1.55, v1: 1.05, z: z + 26 }, 'crow_step', 'slate', stone, { axis: 'u' });
  // great hall along the ridge
  block(ctx, 1.6, 0.35, 2.6, 0.95, z, z + 18, 'sandstone', 'grey', 'arched', 0.3);
  drawRoof(ctx, { u0: 1.6, v0: 0.35, u1: 2.6, v1: 0.95, z: z + 18 }, 'gable', 'slate', 0xb0a796, { axis: 'u' });
  // long barracks block in front
  block(ctx, 0.4, 1.2, 1.9, 1.75, z, z + 15, 'granite', 'grey', 'small', 0.25);
  drawRoof(ctx, { u0: 0.4, v0: 1.2, u1: 1.9, v1: 1.75, z: z + 15 }, 'gable', 'slate', stone, { axis: 'u' });
  // curtain wall with battlements along the front edges
  const wallH = 12;
  paintWall(ctx, faceL(0.2, 2.1, 2.75), z - 2, z + wallH, 'granite', 'grey');
  paintWall(ctx, faceR(1.95, 2.75, 2.1), z - 2, z + wallH, 'granite', 'grey');
  battlements(ctx, 0.2, 2.6, 2.1, 2.75, z + wallH, stone);
  // the round Half Moon Battery facing the town
  const bat = cylinder(ctx, 2.35, 2.05, z - 4, z + 14, 0.42, stone);
  void bat;
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.05 + (i * 0.9) / 6);
    const c = P(2.35, 2.05, z + 14);
    const rx = 0.42 * 45;
    const ry = 0.42 * 22.6;
    ctx.g.rect(c[0] + rx * Math.cos(a) - 1.5, c[1] + ry * Math.sin(a) - 3, 3, 3).fill(shade(stone, 0.95));
  }
  // gatehouse with turrets
  box(ctx, 0.9, 2.55, 1.35, 2.85, z - 2, z + 22, stone);
  drawTurret(ctx, 0.92, 2.83, z + 14, z + 24, 0.07, stone, ROOF_HEX.slate);
  drawTurret(ctx, 1.33, 2.83, z + 14, z + 24, 0.07, stone, ROOF_HEX.slate);
  const gate = faceL(0.9, 1.35, 2.85);
  quad(ctx, gate, 1.05, 1.2, z - 2, z + 6, 0x2a221a);
  ctx.flags.push({ at: P(0.4, 0.45, z + 41), color: 0x2f5fa7 });
}

function stirling(ctx: DrawCtx): void {
  const rock = 0x6a6358;
  rockBase(ctx, 0.15, 0.15, 2.85, 2.85, 10, rock);
  const z = 10;
  const stone = 0xa79f90;
  // royal palace (grey) at the back
  block(ctx, 0.4, 0.35, 1.4, 1.2, z, z + 22, 'sandstone', 'grey', 'sash');
  drawRoof(ctx, { u0: 0.4, v0: 0.35, u1: 1.4, v1: 1.2, z: z + 22 }, 'gable', 'slate', stone, { axis: 'v' });
  // the Great Hall in golden limewash, its signature colour
  const gold = 0xe0b54a;
  const L = faceL(1.45, 2.6, 1.3);
  const R = faceR(0.4, 1.3, 2.6);
  paintWall(ctx, L, z, z + 22, 'harl', 'honey');
  paintWall(ctx, R, z, z + 22, 'harl', 'honey');
  quad(ctx, L, L.a, L.b, z + 3, z + 22, gold, 0.55);
  quad(ctx, R, R.a, R.b, z + 3, z + 22, gold, 0.55);
  for (const t of [1.6, 1.85, 2.1, 2.35]) drawWindow(ctx, L, t, z + 9, 'arched');
  drawWindow(ctx, R, 0.65, z + 9, 'arched');
  drawWindow(ctx, R, 1.05, z + 9, 'arched');
  drawRoof(ctx, { u0: 1.45, v0: 0.4, u1: 2.6, v1: 1.3, z: z + 22 }, 'gable', 'slate', 0xd9b56e, { axis: 'u', pitch: 32 });
  drawTurret(ctx, 2.58, 1.28, z + 14, z + 28, 0.07, 0xd9b56e, ROOF_HEX.slate);
  // curtain wall and the Forework gatehouse with round towers
  paintWall(ctx, faceL(0.2, 2.75, 2.7), z - 2, z + 10, 'granite', 'grey');
  paintWall(ctx, faceR(1.6, 2.7, 2.75), z - 2, z + 10, 'granite', 'grey');
  battlements(ctx, 0.2, 2.55, 2.75, 2.7, z + 10, stone);
  for (const u of [0.8, 1.6]) {
    const tw = cylinder(ctx, u, 2.62, z - 2, z + 20, 0.17, stone);
    cone(ctx, tw.top, tw.rx + 1, tw.ry + 0.5, 14, ROOF_HEX.slate);
  }
  const gate = faceL(0.95, 1.45, 2.72);
  paintWall(ctx, gate, z - 2, z + 16, 'granite', 'grey');
  quad(ctx, gate, 1.12, 1.28, z - 2, z + 7, 0x2a221a);
  ctx.flags.push({ at: P(0.9, 0.8, z + 36), color: 0xd8b13a });
}

function scott(ctx: DrawCtx, pal: SeasonPalette): void {
  // garden: lawn, paths and a few shrubs
  poly(ctx, [P(0.05, 0.05), P(1.95, 0.05), P(1.95, 1.95), P(0.05, 1.95)], pal.snow ? 0xe9eef2 : shade(pal.grass[0]!, 1.05));
  poly(ctx, [P(0.9, 0.05), P(1.1, 0.05), P(1.1, 1.95), P(0.9, 1.95)], 0xd9c7a1);
  poly(ctx, [P(0.05, 0.9), P(1.95, 0.9), P(1.95, 1.1), P(0.05, 1.1)], 0xd9c7a1);
  const dark = 0x5d5448; // sandstone blackened by a century of smoke
  const c = 1;
  // stepped plinth
  box(ctx, c - 0.5, c - 0.5, c + 0.5, c + 0.5, 0, 3, shade(dark, 1.15));
  // back three corner piers -> white marble statue inside -> front-most corner pier
  const drawPier = (u: number, v: number): void => {
    box(ctx, u, v, u + 0.14, v + 0.14, 3, 38, dark);
    poly(ctx, [P(u, v + 0.14, 38), P(u + 0.14, v + 0.14, 38), P(u + 0.07, v + 0.07, 52)], shade(dark, 1.1));
  };
  for (const [u, v] of [
    [c - 0.42, c - 0.42],
    [c + 0.28, c - 0.42],
    [c - 0.42, c + 0.28],
  ] as const) drawPier(u, v);
  // statue of the writer under the canopy (white marble)
  const st = P(c, c, 6);
  ctx.g.roundRect(st[0] - 3, st[1] - 14, 6, 11, 2).fill(0xf1eee6);
  ctx.g.circle(st[0], st[1] - 16, 2.4).fill(0xf1eee6);
  drawPier(c + 0.28, c + 0.28);
  // canopy arches and the tapering spire in tiers
  let half = 0.42;
  let z = 38;
  for (let tier = 0; tier < 5; tier++) {
    const hgt = tier === 0 ? 8 : 12 - tier;
    box(ctx, c - half, c - half, c + half, c + half, z, z + hgt, shade(dark, 1 + tier * 0.03));
    const L = faceL(c - half, c + half, c + half);
    const R = faceR(c - half, c + half, c + half);
    if (ctx.detail >= 1)
      for (const f of [L, R]) {
        quad(ctx, f, c - half * 0.4, c + half * 0.4, z + 1.5, z + hgt - 1.5, 0x241f19);
        line(ctx, fp(f, c - half * 0.4, z + hgt - 1.5), fp(f, c, z + hgt + 1.5), shade(dark, 1.2), 0.8);
        line(ctx, fp(f, c + half * 0.4, z + hgt - 1.5), fp(f, c, z + hgt + 1.5), shade(dark, 1.2), 0.8);
      }
    for (const [u, v] of [
      [c - half, c + half],
      [c + half, c + half],
      [c + half, c - half],
    ] as const) {
      const p = P(u, v, z + hgt);
      poly(ctx, [[p[0] - 1.4, p[1]], [p[0] + 1.4, p[1]], [p[0], p[1] - 7]], shade(dark, 1.15));
    }
    z += hgt;
    half *= 0.78;
  }
  const apex = P(c, c, z + 26);
  poly(ctx, [P(c - half, c + half, z), P(c + half, c + half, z), apex], shade(dark, 1.08));
  poly(ctx, [P(c + half, c + half, z), P(c + half, c - half, z), apex], shade(dark, 0.85));
  line(ctx, apex, [apex[0], apex[1] - 4], 0x3a3a3a, 1);
  if (apex[1] - 4 < ctx.topY) ctx.topY = apex[1] - 4;
}

function sumela(ctx: DrawCtx, pal: SeasonPalette): void {
  // the sheer cliff the monastery is built into, rising behind it
  const rock = 0x7d776c;
  const cliff: Pt[] = [P(0, 0.2, 0), P(3, 0.2, 0)];
  for (let i = 0; i <= 8; i++) cliff.push(P(3 - (3 * i) / 8, 0.2, 70 + rnd(ctx.seed, i) * 22));
  poly(ctx, cliff, shade(rock, 0.95));
  if (ctx.detail >= 1)
    for (let i = 0; i < 9; i++) {
      const u = 0.2 + i * 0.33;
      line(ctx, P(u, 0.2, 10), P(u + 0.1, 0.2, 60 + rnd(ctx.seed, i + 40) * 20), shade(rock, 0.72), 1, 0.7);
    }
  // a cave mouth darkens the centre of the rock face
  ctx.g.ellipse(...P(1.6, 0.2, 58), 22, 12).fill({ color: 0x2b2722, alpha: 0.8 });
  // terraces with retaining walls stepping DOWN from cliff to valley floor
  for (let k = 0; k < 3; k++) {
    const v0 = 0.3 + k * 0.42;
    const v1 = v0 + 0.42;
    const h = (3 - k) * 7;
    poly(ctx, [P(0.15, v0, h), P(2.85, v0, h), P(2.85, v1, h), P(0.15, v1, h)], 0x9b958a);
    paintWall(ctx, faceL(0.15, 2.85, v1), 0, h, 'granite', 'grey');
  }
  // the monastery: tall cream facades with rows of windows and red roofs, stacked up the rock
  const cream = 'cream';
  const levels: [number, number, number, number, number, number][] = [
    [0.4, 0.3, 1.5, 0.72, 21, 50],
    [1.5, 0.3, 2.6, 0.7, 21, 44],
    [0.7, 0.72, 2.2, 1.14, 14, 34],
  ];
  for (const [u0, v0, u1, v1, zb, h] of levels) {
    block(ctx, u0, v0, u1, v1, zb, zb + h, 'plaster', cream, 'arched', 0.18);
    drawRoof(ctx, { u0, v0, u1, v1, z: zb + h }, 'hip', 'clay', 0xeee2c4, { axis: 'u', overhang: 0.05, pitch: 12 });
  }
  // aqueduct arches on the left, bringing water along the cliff
  for (let i = 0; i < 4; i++) {
    const u = 0.1 + i * 0.12;
    box(ctx, u, 1.6, u + 0.05, 1.7, 0, 24, STONE.granite);
  }
  box(ctx, 0.08, 1.58, 0.6, 1.72, 24, 28, STONE.granite);
  // forest at the foot
  for (const [u, v] of [
    [2.5, 1.7],
    [2.8, 1.5],
    [0.3, 1.85],
  ] as const) {
    const p = P(u, v);
    for (let i = 0; i < 3; i++) poly(ctx, [[p[0] - 7 + i, p[1] - i * 6], [p[0] + 7 - i, p[1] - i * 6], [p[0], p[1] - 12 - i * 6]], pal.snow ? 0xdfe8e4 : shade(pal.pine, 1 + i * 0.08));
  }
}

function galata(ctx: DrawCtx): void {
  const stone = 0xc2b39a;
  box(ctx, 0.35, 0.35, 1.65, 1.65, 0, 4, shade(stone, 0.95));
  const body = cylinder(ctx, 1, 1, 4, 74, 0.5, stone);
  // narrow windows spiralling up the shaft
  if (ctx.detail >= 1)
    for (let z = 14; z < 66; z += 12) {
      const c = P(1, 1, z);
      ctx.g.rect(c[0] - 8 + ((z / 12) % 2) * 6, c[1] - 6, 2.2, 5).fill(0x2f2a25);
    }
  // the gallery: arched openings and a balcony ring under the cone
  const g0 = P(1, 1, 74);
  ctx.g.ellipse(g0[0], g0[1] + 1, body.rx + 4, body.ry + 2).fill(shade(stone, 0.8));
  const gal = cylinder(ctx, 1, 1, 74, 86, 0.47, shade(stone, 1.05));
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.08 + (i * 0.84) / 6);
    const c = P(1, 1, 76);
    const x = c[0] + gal.rx * Math.cos(a);
    const y = c[1] + gal.ry * Math.sin(a);
    ctx.g.roundRect(x - 2, y - 8, 4, 8, 2).fill(0x2a2a30);
    ctx.lights.push([[x - 1.5, y - 7], [x + 1.5, y - 7], [x + 1.5, y - 1], [x - 1.5, y - 1]]);
  }
  ctx.g.ellipse(gal.top[0], gal.top[1], gal.rx + 3, gal.ry + 1.5).fill(shade(stone, 0.9));
  const apex = cone(ctx, gal.top, gal.rx + 3, gal.ry + 1.5, 42, 0x6c7b8a);
  line(ctx, apex, [apex[0], apex[1] - 6], 0xc9a23a, 1.2);
  ctx.g.circle(apex[0], apex[1] - 7, 1.2).fill(0xd9b84a);
  if (apex[1] - 8 < ctx.topY) ctx.topY = apex[1] - 8;
}

function minaret(ctx: DrawCtx, u: number, v: number, z0: number, h: number, stone: number): void {
  const shaft = cylinder(ctx, u, v, z0, z0 + h, 0.06, stone);
  for (const k of [0.55, 0.72, 0.88]) {
    const c = P(u, v, z0 + h * k);
    ctx.g.ellipse(c[0], c[1], shaft.rx + 2.2, shaft.ry + 1.1).fill(shade(stone, 0.85));
    line(ctx, [c[0] - shaft.rx - 2, c[1] - 1.5], [c[0] + shaft.rx + 2, c[1] - 1.5], shade(stone, 0.7), 0.6);
  }
  const apex = cone(ctx, shaft.top, shaft.rx + 0.6, shaft.ry + 0.3, 20, ROOF_HEX.lead);
  line(ctx, apex, [apex[0], apex[1] - 4], 0xc9a23a, 1);
  if (apex[1] - 5 < ctx.topY) ctx.topY = apex[1] - 5;
}

function selimiye(ctx: DrawCtx): void {
  const stone = 0xe6d5b0;
  // back minarets and prayer hall drawn BEFORE the foreground courtyard & arcade
  minaret(ctx, 0.35, 0.35, 0, 120, stone);
  minaret(ctx, 3.65, 0.35, 0, 120, stone);
  const L = faceL(0.6, 3.4, 2.4);
  const R = faceR(0.6, 2.4, 3.4);
  paintWall(ctx, L, 0, 30, 'sandstone', 'cream');
  paintWall(ctx, R, 0, 30, 'sandstone', 'cream');
  for (const f of [L, R]) {
    const n = Math.round((f.b - f.a) / 0.32);
    for (let i = 0; i < n; i++) {
      const tc = f.a + ((i + 0.5) * (f.b - f.a)) / n;
      drawWindow(ctx, f, tc, 6, 'arched');
      drawWindow(ctx, f, tc, 19, 'arched');
    }
  }
  poly(ctx, [P(0.6, 0.6, 30), P(3.4, 0.6, 30), P(3.4, 2.4, 30), P(0.6, 2.4, 30)], ROOF_HEX.lead);
  for (const [u, v] of [
    [0.8, 0.8],
    [3.2, 0.8],
    [0.8, 2.2],
    [3.2, 2.2],
  ] as const) {
    const t = cylinder(ctx, u, v, 30, 42, 0.09, stone);
    cone(ctx, t.top, t.rx, t.ry, 8, ROOF_HEX.lead);
  }
  drawDome(ctx, 2, 2.15, 30, 0.42);
  drawDome(ctx, 3.0, 1.5, 30, 0.38);
  // octagonal drum carrying the great dome
  const drum = cylinder(ctx, 2, 1.5, 30, 46, 0.78, stone);
  if (ctx.detail >= 1)
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.06 + (i * 0.88) / 8);
      const x = drum.top[0] + drum.rx * Math.cos(a);
      const y = drum.top[1] + drum.ry * Math.sin(a) + 10;
      ctx.g.roundRect(x - 1.6, y - 7, 3.2, 7, 1.6).fill(0x3b5266);
      ctx.lights.push([[x - 1.2, y - 6], [x + 1.2, y - 6], [x + 1.2, y - 1], [x - 1.2, y - 1]]);
    }
  drawDome(ctx, 2, 1.5, 46, 0.74);
  // foreground courtyard, fountain, and front arcade walls
  poly(ctx, [P(0.1, 2.4), P(3.9, 2.4), P(3.9, 3.9), P(0.1, 3.9)], 0xeadfc6);
  const sad = P(2, 3.15, 0);
  ctx.g.ellipse(sad[0], sad[1], 12, 6).fill(shade(stone, 0.92));
  ctx.g.ellipse(sad[0], sad[1] - 4, 9, 4.5).fill(ROOF_HEX.lead);
  const arcade = faceL(0.15, 3.85, 3.85);
  paintWall(ctx, arcade, 0, 9, 'sandstone', 'cream');
  for (let i = 0; i < 9; i++) {
    const t = 0.35 + i * 0.4;
    quad(ctx, arcade, t - 0.1, t + 0.1, 0, 6, 0x5b4a36);
  }
  paintWall(ctx, faceR(2.4, 3.85, 3.85), 0, 9, 'sandstone', 'cream');
  minaret(ctx, 0.35, 2.65, 0, 120, stone);
  minaret(ctx, 3.65, 2.65, 0, 120, stone);
}

function stadium(ctx: DrawCtx, pal: SeasonPalette): void {
  // Akyazı's chamfered bowl, exposed plinth and faceted white membrane shell.
  const outline: Pt[] = [[0.4, 0.22], [3.6, 0.22], [3.88, 0.55], [3.88, 3.45],
    [3.6, 3.78], [0.4, 3.78], [0.12, 3.45], [0.12, 0.55]];
  const at = ([u, v]: Pt, scale: number, z: number): Pt => P(2 + (u - 2) * scale, 2 + (v - 2) * scale, z);
  const lerp = ([x, y]: Pt, [u, v]: Pt, t: number): Pt => [x + (u - x) * t, y + (v - y) * t];
  poly(ctx, [P(0, 0), P(4, 0), P(4, 4), P(0, 4)], 0xb4b2a8);
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!, b = outline[(i + 1) % outline.length]!;
    if (i < 1 || i > 5) continue;
    poly(ctx, [at(a, 1, 0), at(b, 1, 0), at(b, 1, 23), at(a, 1, 23)], 0x68777f);
    const count = i % 2 === 0 ? 9 : 1;
    for (let j = 0; j < count; j++) {
      const u = lerp(a, b, j / count);
      const v = lerp(a, b, (j + 1) / count);
      const m = lerp(u, v, 0.5);
      poly(ctx, [at(u, 1, 4), at(v, 1, 4), at(m, 1.035, 16)], 0xa7b9bc);
      poly(ctx, [at(u, 1, 22), at(v, 1, 22), at(m, 1.035, 16)], 0xe0e7e8);
      line(ctx, at(u, 1, 4), at(m, 1.035, 16), 0xe9f0ed, 1.25);
    }
  }

  const seats: Pt[] = [[0.81, 0.66], [3.19, 0.66], [3.43, 0.9], [3.43, 3.10],
    [3.19, 3.34], [0.81, 3.34], [0.57, 3.10], [0.57, 0.9]];
  for (let i = 0; i < seats.length; i++) {
    const a = seats[i]!, b = seats[(i + 1) % seats.length]!;
    const color = i % 2 ? 0x7e2d4b : 0x629ec3;
    poly(ctx, [at(a, 0.67, 4), at(b, 0.67, 4), at(b, 1, 23), at(a, 1, 23)], color);
    for (const row of [0.74, 0.8, 0.86, 0.92, 0.98]) {
      const altitude = 4 + (row - 0.67) * 57;
      line(ctx, at(a, row, altitude), at(b, row, altitude), shade(color, 1.34), 0.65);
    }
  }
  const minX = 0.96, maxX = 3.04, minY = 1.32, maxY = 2.68;
  const pitch = (u: number, v: number): Pt => P(u, v, 5);
  const turf = pal.snow ? 0xdfe8e4 : 0x3f9654;
  for (let i = 0; i < 10; i++) {
    const x = minX + (maxX - minX) * i / 10;
    const right = minX + (maxX - minX) * (i + 1) / 10;
    poly(ctx, [pitch(x, minY), pitch(right, minY), pitch(right, maxY), pitch(x, maxY)], shade(turf, i % 2 ? 1.1 : 0.93));
  }
  const white = 0xfffef2;
  const paint = (u: number, v: number, x: number, y: number): void => line(ctx, pitch(u, v), pitch(x, y), white, 0.85);
  paint(minX, minY, maxX, minY); paint(minX, maxY, maxX, maxY);
  paint(minX, minY, minX, maxY); paint(maxX, minY, maxX, maxY);
  paint(2, minY, 2, maxY);
  const [mx, my] = pitch(2, 2);
  ctx.g.ellipse(mx, my, 7, 3.5).stroke({ color: white, width: 0.8 });
  for (const [x, inside] of [[minX, minX + 0.33], [maxX, maxX - 0.33]] as const) {
    paint(x, 1.65, inside, 1.65); paint(x, 2.35, inside, 2.35); paint(inside, 1.65, inside, 2.35);
  }

  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!, b = outline[(i + 1) % outline.length]!;
    const count = i % 2 === 0 ? 9 : 2;
    for (let j = 0; j < count; j++) {
      const left = lerp(a, b, j / count), right = lerp(a, b, (j + 1) / count);
      const tip = lerp(left, right, 0.5);
      const outerL = at(left, 1.02, 23), outerR = at(right, 1.02, 23);
      const innerL = at(left, 0.73, 28), innerR = at(right, 0.73, 28);
      const fold = at(tip, 0.89, 34);
      poly(ctx, [outerL, outerR, fold], 0xd5dee3);
      poly(ctx, [outerL, fold, innerL], 0xf1f3f2);
      poly(ctx, [fold, outerR, innerR], 0xfafbf5);
      poly(ctx, [innerL, fold, innerR], 0xe6eced);
      ctx.topY = Math.min(ctx.topY, outerL[1], innerL[1], fold[1]);
    }
    const [x, y] = at(a, 0.73, 28);
    ctx.lights.push([[x - 2, y - 1], [x + 2, y - 1], [x + 2, y + 1], [x - 2, y + 1]]);
  }
}


/** Sort 3D monument parts in valid isometric painter's order (camera at +X, +Y, +Z). */
export function sortMonumentParts<T extends readonly [string, number, number, number, number, number, number, string, number?]>(parts: readonly T[]): T[] {
  const n = parts.length;
  const eps = 0.05;
  const boxes = parts.map((p, idx) => ({
    idx,
    x0: p[1] - p[3] / 2,
    x1: p[1] + p[3] / 2,
    z0: p[2] - p[4] / 2,
    z1: p[2] + p[4] / 2,
    y0: p[5],
    y1: p[5] + p[6],
    isGround:
      p[0] === 'wall'
      && p[5] <= 0.01
      && p[6] <= 0.36
      && (p[7] === 'water' || p[7] === 'gravel' || p[7] === 'cliff' || p[7] === 'foliage' || p[3] * p[4] >= 12),
  }));
  const adj: number[][] = Array.from({ length: n }, () => []);
  const indeg = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const a = boxes[i]!;
    for (let j = i + 1; j < n; j++) {
      const b = boxes[j]!;
      const aBehindB = a.x1 <= b.x0 + eps || a.y1 <= b.y0 + eps || a.z1 <= b.z0 + eps;
      const bBehindA = b.x1 <= a.x0 + eps || b.y1 <= a.y0 + eps || b.z1 <= a.z0 + eps;
      if (aBehindB && !bBehindA) {
        adj[i]!.push(j);
        indeg[j]!++;
      } else if (bBehindA && !aBehindB) {
        adj[j]!.push(i);
        indeg[i]!++;
      }
    }
  }
  const done = new Uint8Array(n);
  const out: T[] = [];
  const rank = (i: number): number => (boxes[i]!.isGround ? 0 : 1) * 10000 + i;
  for (let step = 0; step < n; step++) {
    let pick = -1;
    let bestRank = Infinity;
    for (let i = 0; i < n; i++) {
      if (done[i] || indeg[i] !== 0) continue;
      const r = rank(i);
      if (r < bestRank) {
        bestRank = r;
        pick = i;
      }
    }
    if (pick === -1) {
      let bestKey = Infinity;
      for (let i = 0; i < n; i++) {
        if (done[i]) continue;
        const b = boxes[i]!;
        const key = (b.isGround ? -1000 : 0) + b.y0 * 10 + (parts[i]![1] + parts[i]![2]) + i * 0.001;
        if (key < bestKey) {
          bestKey = key;
          pick = i;
        }
      }
    }
    done[pick] = 1;
    out.push(parts[pick]!);
    for (const next of adj[pick]!) indeg[next]!--;
  }
  return out;
}

/** Draw an isometric arched opening along a face (true semicircular/pointed arch instead of rectangular slits). */
function drawArchedOpening(
  ctx: DrawCtx,
  face: ReturnType<typeof faceL>,
  a: number,
  b: number,
  z0: number,
  z1: number,
  archColor: number,
  trimColor: number,
): void {
  const spring = z0 + (z1 - z0) * 0.54;
  const mid = (a + b) / 2;
  const archPts: Pt[] = [fp(face, a, z0), fp(face, a, spring)];
  const segs = 6;
  for (let i = 1; i < segs; i++) {
    const ang = Math.PI - (Math.PI * i) / segs;
    const t = mid + ((b - a) / 2) * Math.cos(ang);
    const z = spring + (z1 - spring) * Math.sin(ang);
    archPts.push(fp(face, t, z));
  }
  archPts.push(fp(face, b, spring), fp(face, b, z0));
  poly(ctx, archPts, archColor);
  // Subtle recessed shadow reveal on inner jamb & voussoir rim highlight
  if (ctx.detail >= 1) {
    for (let i = 1; i < archPts.length - 2; i++) {
      line(ctx, archPts[i]!, archPts[i + 1]!, trimColor, 0.75, 0.8);
    }
  }
}

/** Project the same architectural parts used in the 3D viewer into the city's tile space with rich architectural detail. */
function drawCityLandmark(ctx: DrawCtx, id: LandmarkId): void {
  const parts = MONUMENT_MODELS[id];
  if (!parts) return;
  const [w, d] = LANDMARKS[id].footprint;
  const extent = (axis: 1 | 2, size: 3 | 4) => Math.max(...parts.map((p) => Math.abs(p[axis]) + p[size] / 2));
  const scale = Math.min((w / 2 - .07) / extent(1, 3), (d / 2 - .07) / extent(2, 4));
  const scaleY = scale * 42;
  const ordered = sortMonumentParts(parts);
  const toPt = (px: number, pz: number, py: number): Pt => P(w / 2 + px * scale, d / 2 + pz * scale, 2 + py * scaleY);

  // Grounded stone plinth pad with subtle dark ambient shadow bevel
  box(ctx, .02, .02, w - .02, d - .02, 0, 2, 0x827d6e);

  for (const [shape, x, z, width, depth, base, height, mat, bays] of ordered) {
    const u = w / 2 + x * scale, v = d / 2 + z * scale;
    const u0 = u - width * scale / 2, u1 = u + width * scale / 2;
    const v0 = v - depth * scale / 2, v1 = v + depth * scale / 2;
    const y = 2 + base * scaleY, top = y + height * scaleY;
    const color = MATERIALS[mat].color;

    // ----------------------------------------------------------------- ROOFS
    if (shape === 'hip' || shape === 'gable' || shape === 'eave' || shape === 'pagodaRoof' || shape === 'mansard') {
      const ring = (along: number, across: number, elev: number): Pt[] => {
        const du = (u1 - u0) * (width >= depth ? along : across) / 2;
        const dv = (v1 - v0) * (width >= depth ? across : along) / 2;
        return [
          P(u - du, v - dv, elev),
          P(u + du, v - dv, elev),
          P(u + du, v + dv, elev),
          P(u - du, v + dv, elev),
        ];
      };
      const h = top - y;
      const ridgeRatio =
        shape === 'gable' ? 1
          : shape === 'pagodaRoof' ? .52
            : shape === 'eave' ? .58
              : shape === 'mansard' ? .66
                : .48;
      const rings: Pt[][] =
        shape === 'pagodaRoof'
          ? [
              ring(1.06, 1.06, y + h * .09),
              ring(.94, .94, y + h * .02),
              ring(.78, .74, y + h * .28),
              ring(.62, .42, y + h * .64),
              ring(ridgeRatio, .05, top),
            ]
          : shape === 'eave'
            ? [ring(1, 1, y), ring(.83, .77, y + h * .18), ring(ridgeRatio, 0, top)]
            : shape === 'mansard'
              ? [ring(1, 1, y), ring(.82, .76, y + h * .76), ring(ridgeRatio, .44, top)]
              : [ring(1, 1, y), ring(ridgeRatio, 0, top)];

      // Draw back faces first, then front-facing sunlit slopes
      const sides = [0, 3, 1, 2];
      for (const sIdx of sides) {
        const next = (sIdx + 1) % 4;
        for (let r = 1; r < rings.length; r++) {
          const face = [rings[r - 1]![sIdx]!, rings[r - 1]![next]!, rings[r]![next]!, rings[r]![sIdx]!];
          const light = sIdx === 2 ? 1.14 : sIdx === 1 ? .82 : .94;
          poly(ctx, face, shade(color, light));
          if (ctx.snow && r === rings.length - 1) poly(ctx, face, 0xf4f7fa, .52);
        }
      }
      if (shape === 'mansard') {
        const topDeck = rings[rings.length - 1]!;
        poly(ctx, topDeck, shade(color, 1.05));
        // Subtle classical mansard dormer accents on front-visible slope
        if (ctx.detail >= 1 && h > 5) {
          const low = rings[0]!;
          const mid = rings[1]!;
          for (const [sIdx, count] of [[2, Math.max(2, Math.round(width))], [1, Math.max(1, Math.round(depth * .7))]] as const) {
            const next = (sIdx + 1) % 4;
            for (let k = 0; k < count; k++) {
              const t = (k + .5) / count;
              const bx = low[sIdx]![0] + (low[next]![0] - low[sIdx]![0]) * t;
              const by = low[sIdx]![1] + (low[next]![1] - low[sIdx]![1]) * t;
              const tx = mid[sIdx]![0] + (mid[next]![0] - mid[sIdx]![0]) * t;
              const ty = mid[sIdx]![1] + (mid[next]![1] - mid[sIdx]![1]) * t;
              const mx = (bx + tx) * .5, my = (by + ty) * .5;
              ctx.g.rect(mx - 1.3, my - 1.8, 2.6, 3.2).fill(0xd9ceb8).stroke({ color: shade(color, .65), width: .5 });
              ctx.g.rect(mx - .8, my - 1.2, 1.6, 2.1).fill(0x2d3b46);
            }
          }
        }
      }
      if (shape === 'pagodaRoof') {
        // Crisp upturned flying eaves highlight & Japanese ridge beam (mune)
        const topRing = rings[rings.length - 1]!;
        const rA: Pt = [(topRing[0]![0] + topRing[3]![0]) / 2, (topRing[0]![1] + topRing[3]![1]) / 2];
        const rB: Pt = [(topRing[1]![0] + topRing[2]![0]) / 2, (topRing[1]![1] + topRing[2]![1]) / 2];
        const alongU = width >= depth;
        line(ctx, alongU ? rA : [(topRing[0]![0] + topRing[1]![0]) / 2, (topRing[0]![1] + topRing[1]![1]) / 2],
          alongU ? rB : [(topRing[2]![0] + topRing[3]![0]) / 2, (topRing[2]![1] + topRing[3]![1]) / 2],
          shade(color, 1.32), 1.5);
        // Subtle ribbed tile lines on front-visible slopes
        if (ctx.detail >= 1) {
          const eaveR = rings[0]!;
          const midR = rings[rings.length - 1]!;
          for (const sIdx of [2, 1]) {
            const next = (sIdx + 1) % 4;
            for (let k = 1; k < 5; k++) {
              const t = k / 5;
              const p0: Pt = [eaveR[sIdx]![0] + (eaveR[next]![0] - eaveR[sIdx]![0]) * t, eaveR[sIdx]![1] + (eaveR[next]![1] - eaveR[sIdx]![1]) * t];
              const p1: Pt = [midR[sIdx]![0] + (midR[next]![0] - midR[sIdx]![0]) * t, midR[sIdx]![1] + (midR[next]![1] - midR[sIdx]![1]) * t];
              line(ctx, p0, p1, shade(color, .65), .55, .45);
            }
          }
        }
      }
      ctx.topY = Math.min(ctx.topY, ...rings[rings.length - 1]!.map((pt) => pt[1]));
      continue;
    }

    // --------------------------------------------------------- TWISTING GLASS
    if (shape === 'glassTower') {
      const radius = (width + depth) * scale / 4;
      const steps = 7;
      const rAt = (t: number) => radius * (1 - 0.36 * Math.sin(t * Math.PI));
      const lean = (t: number) => (t - 0.5) * 0.06;
      for (let i = 0; i < steps; i++) {
        const t0 = i / steps, t1 = (i + 1) / steps;
        const z0 = y + (top - y) * t0, z1 = y + (top - y) * t1;
        const c0 = P(u + lean(t0), v, z0), c1 = P(u + lean(t1), v, z1);
        const rx0 = rAt(t0) * 45, rx1 = rAt(t1) * 45;
        const ry0 = rAt(t0) * 22.6, ry1 = rAt(t1) * 22.6;
        poly(ctx, [[c0[0] - rx0, c0[1]], [c0[0] + rx0, c0[1]], [c1[0] + rx1, c1[1]], [c1[0] - rx1, c1[1]]], shade(color, 1.04 + (i % 2) * 0.08));
        poly(ctx, [[c0[0] - rx0 * .15, c0[1] + ry0 * .6], [c0[0] + rx0, c0[1]], [c1[0] + rx1, c1[1]], [c1[0] - rx1 * .15, c1[1] + ry1 * .6]], shade(color, 0.78));
        // Diagonal glass reflection highlight & chrome mullions
        line(ctx, [c0[0] - rx0 * .5, c0[1]], [c1[0] - rx1 * .45, c1[1]], 0xcfe8f0, .7, .55);
        if (i > 0) ctx.g.ellipse(c0[0], c0[1], rx0, ry0).stroke({ color: 0x3b444c, width: .95 });
        if (i === steps - 1) ctx.g.ellipse(c1[0], c1[1], rx1, ry1).fill(shade(color, 1.15)).stroke({ color: 0x3b444c, width: .85 });
      }
      ctx.topY = Math.min(ctx.topY, P(u, v, top)[1] - radius * 22.6);
      continue;
    }

    // --------------------------------------------------- ROUND / DOME / CONE
    if (shape === 'cylinder' || shape === 'column' || shape === 'dome' || shape === 'spire' || shape === 'truncCone' || shape === 'onionDome') {
      const radius = (width + depth) * scale / 4;
      if (shape === 'dome') {
        drawDome(ctx, u, v, y, radius, color, top - y);
        // Subtle meridian ribs on grand stone/terracotta/lead domes
        if (ctx.detail >= 1 && radius > 0.14) {
          const baseC = P(u, v, y);
          const rx = radius * 45, ry = radius * 22.6, dh = top - y;
          for (const k of [-.55, 0, .55]) {
            line(ctx, [baseC[0] + rx * k, baseC[1] + ry * .6], [baseC[0], baseC[1] - dh], shade(color, .72), .6, .45);
          }
        }
      } else if (shape === 'onionDome') {
        // Authentic bulbous Baroque onion dome (St Vitus South Tower, Balmoral, Prague Castle)
        const baseC = P(u, v, y);
        const rx = radius * 45, ry = radius * 22.6, dh = top - y;
        const prof: [number, number][] = [
          [.92, 0], [1.14, .22], [1.06, .46], [.72, .68], [.34, .84], [.12, .94], [0, 1],
        ];
        const leftEdge = prof.map(([f, t]): Pt => [baseC[0] - rx * f, baseC[1] - dh * t]);
        const rightEdge = [...prof].reverse().map(([f, t]): Pt => [baseC[0] + rx * f, baseC[1] - dh * t]);
        poly(ctx, [...leftEdge, ...rightEdge], shade(color, .88));
        const lit = prof.map(([f, t]): Pt => [baseC[0] - rx * f * .9, baseC[1] - dh * t]);
        const mid = [...prof].reverse().map(([f, t]): Pt => [baseC[0] - rx * f * .1, baseC[1] - dh * t + ry * (1 - t) * .35]);
        poly(ctx, [...lit, ...mid], shade(color, 1.18));
        ctx.topY = Math.min(ctx.topY, baseC[1] - dh);
      } else if (shape === 'truncCone') {
        // Flat-topped truncated cone (Ginkaku-ji Kogetsudai sand cone)
        const b = P(u, v, y), t = P(u, v, top);
        const rx0 = radius * 45, ry0 = radius * 22.6;
        const rx1 = rx0 * .52, ry1 = ry0 * .52;
        poly(ctx, [[t[0] - rx1, t[1]], [b[0] - rx0, b[1]], [b[0], b[1] + ry0], [b[0] + rx0, b[1]], [t[0] + rx1, t[1]]], shade(color, .86));
        poly(ctx, [[t[0] - rx1, t[1]], [b[0] - rx0, b[1]], [b[0] - rx0 * .05, b[1] + ry0], [t[0] - rx1 * .05, t[1] + ry1]], shade(color, 1.07));
        ctx.g.ellipse(t[0], t[1], rx1, ry1).fill(shade(color, 1.16)).stroke({ color: shade(color, .82), width: .7 });
        ctx.topY = Math.min(ctx.topY, t[1] - ry1);
      } else if (shape === 'spire') {
        const apex = cone(ctx, P(u, v, y), radius * 45, radius * 22.6, top - y, color);
        ctx.topY = Math.min(ctx.topY, apex[1]);
      } else {
        const cyl = cylinder(ctx, u, v, y, top, radius, color);
        if (shape === 'column') {
          // Classical base plinth & capital echinus + subtle vertical fluting
          const b = P(u, v, y);
          ctx.g.ellipse(b[0], b[1], cyl.rx * 1.24, cyl.ry * 1.24).fill(shade(color, .94));
          ctx.g.ellipse(cyl.top[0], cyl.top[1], cyl.rx * 1.26, cyl.ry * 1.26).fill(shade(color, 1.16));
          if (ctx.detail >= 1 && cyl.rx >= 2.2) {
            line(ctx, [b[0] - cyl.rx * .35, b[1]], [cyl.top[0] - cyl.rx * .35, cyl.top[1]], shade(color, .75), .55, .5);
            line(ctx, [b[0] + cyl.rx * .25, b[1]], [cyl.top[0] + cyl.rx * .25, cyl.top[1]], shade(color, .68), .55, .5);
          }
        } else if (bays && top - y > 7 && cyl.rx >= 4) {
          // Arched clerestory / turret windows wrapped around the visible curved surface
          const floors = Math.max(1, Math.min(4, Math.floor((top - y) / 9)));
          const count = Math.min(7, Math.max(3, Math.round(bays * .65)));
          for (let f = 0; f < floors; f++) {
            const wz = y + ((f + .5) / floors) * (top - y);
            const wc = P(u, v, wz);
            for (let k = 0; k < count; k++) {
              const ang = Math.PI * (.12 + (.76 * k) / Math.max(1, count - 1));
              const wx = wc[0] + cyl.rx * .94 * Math.cos(ang);
              const wy = wc[1] + cyl.ry * .94 * Math.sin(ang);
              ctx.g.roundRect(wx - 1.4, wy - 3.2, 2.8, 5.2, 1.2).fill(0x283540);
            }
          }
        }
      }
      continue;
    }

    // --------------------------------------------------- ENGINEERING / GOTHIC
    if (shape === 'cantilever') {
      // Forth Bridge iconic diamond steel cantilever projected directly in 3D isometric space
      const deckY = base + height * .24;
      const topY = base + height;
      const tHalf = width * .15;
      const tipHalf = width * .5;
      for (const sideDir of [-1, 1]) {
        const zB = z + sideDir * depth * .46;
        const zT = z + sideDir * depth * .24;
        const pBL = toPt(x - tHalf, zB, base);
        const pBR = toPt(x + tHalf, zB, base);
        const pTL = toPt(x - tHalf * .72, zT, topY);
        const pTR = toPt(x + tHalf * .72, zT, topY);
        const tipL = toPt(x - tipHalf, zT, deckY);
        const tipR = toPt(x + tipHalf, zT, deckY);
        const tint = sideDir === 1 ? color : shade(color, .78);
        // Main heavy tubular steel chords forming the iconic double-diamond silhouette
        line(ctx, pBL, pTL, tint, 2.8);
        line(ctx, pBR, pTR, tint, 2.8);
        line(ctx, pTL, pTR, tint, 2.4);
        line(ctx, pBL, pTR, tint, 1.4);
        line(ctx, pBR, pTL, tint, 1.4);
        line(ctx, pTL, tipL, tint, 2.6);
        line(ctx, pBL, tipL, tint, 2.6);
        line(ctx, pTR, tipR, tint, 2.6);
        line(ctx, pBR, tipR, tint, 2.6);
        // Internal diagonal steel lattice struts
        const midTL: Pt = [(pTL[0] + tipL[0]) / 2, (pTL[1] + tipL[1]) / 2];
        const midBL: Pt = [(pBL[0] + tipL[0]) / 2, (pBL[1] + tipL[1]) / 2];
        const midTR: Pt = [(pTR[0] + tipR[0]) / 2, (pTR[1] + tipR[1]) / 2];
        const midBR: Pt = [(pBR[0] + tipR[0]) / 2, (pBR[1] + tipR[1]) / 2];
        line(ctx, midTL, midBL, tint, 1.4);
        line(ctx, midTR, midBR, tint, 1.4);
        line(ctx, pBL, midTL, tint, 1.2);
        line(ctx, pBR, midTR, tint, 1.2);
        ctx.topY = Math.min(ctx.topY, pTL[1], pTR[1]);
      }
      // Top cross-ties linking front and back cantilevers
      line(ctx, toPt(x - tHalf * .72, z - depth * .24, topY), toPt(x - tHalf * .72, z + depth * .24, topY), shade(color, 1.15), 2.0);
      line(ctx, toPt(x + tHalf * .72, z - depth * .24, topY), toPt(x + tHalf * .72, z + depth * .24, topY), shade(color, 1.15), 2.0);
      continue;
    }

    if (shape === 'latticeTower') {
      // Gracefully curving Eiffel-style Petřín Tower iron lattice
      const levels = 7;
      const rAt = (t: number) => .5 * (.22 + .78 * Math.pow(1 - t, 1.65));
      const corners = (t: number): Pt[] => {
        const r = rAt(t);
        const elev = base + t * height;
        return [
          toPt(x - width * r, z - depth * r, elev),
          toPt(x + width * r, z - depth * r, elev),
          toPt(x + width * r, z + depth * r, elev),
          toPt(x - width * r, z + depth * r, elev),
        ];
      };
      // Graceful curved base arches connecting the 4 splayed legs
      const baseC = corners(0);
      const lv1C = corners(1 / levels);
      for (const [a, b] of [[3, 2], [2, 1]] as const) {
        const archMid: Pt = [(baseC[a]![0] + baseC[b]![0]) / 2, (lv1C[a]![1] + lv1C[b]![1]) / 2 + 2];
        line(ctx, baseC[a]!, archMid, shade(color, .82), 1.6);
        line(ctx, archMid, baseC[b]!, shade(color, .82), 1.6);
      }
      for (let lv = 0; lv < levels; lv++) {
        const c0 = corners(lv / levels);
        const c1 = corners((lv + 1) / levels);
        const lw = Math.max(1.1, 2.3 - lv * .15);
        for (let i = 0; i < 4; i++) {
          const ni = (i + 1) % 4;
          const tint = i === 2 || i === 3 ? shade(color, 1.1) : shade(color, .78);
          line(ctx, c0[i]!, c1[i]!, tint, lw);
          line(ctx, c1[i]!, c1[ni]!, tint, lw * .75);
          if (lv > 0) {
            line(ctx, c0[i]!, c1[ni]!, tint, .85, .85);
            line(ctx, c0[ni]!, c1[i]!, tint, .85, .85);
          }
        }
        ctx.topY = Math.min(ctx.topY, ...c1.map((p) => p[1]));
      }
      continue;
    }

    if (shape === 'crownSteeple') {
      // St Giles Cathedral Scottish Crown Steeple: 8 arched flying buttresses converging to central lantern crown
      const hw = width / 2, hd = depth / 2;
      const apex = toPt(x, z, base + height * .78);
      const tip = toPt(x, z, base + height * 1.12);
      const anchors: [number, number][] = [
        [-hw, -hd], [hw, -hd], [-hw, hd], [hw, hd],
        [0, -hd], [hw, 0], [0, hd], [-hw, 0],
      ];
      for (let i = 0; i < anchors.length; i++) {
        const [ax, az] = anchors[i]!;
        const p0 = toPt(x + ax, z + az, base);
        const mid = toPt(x + ax * .62, z + az * .62, base + height * .58);
        const tint = az >= 0 ? shade(color, 1.1) : shade(color, .82);
        line(ctx, p0, mid, tint, 2.0);
        line(ctx, mid, apex, tint, 1.8);
        // Corner Gothic stone pinnacles
        if (i < 4) {
          const pTop = toPt(x + ax, z + az, base + height * .64);
          line(ctx, p0, pTop, shade(color, 1.05), 2.4);
          poly(ctx, [[pTop[0] - 1.5, pTop[1]], [pTop[0] + 1.5, pTop[1]], [pTop[0], pTop[1] - 5]], shade(color, 1.15));
        }
      }
      // Central crown stone lantern & pinnacle
      poly(ctx, [[apex[0] - 3.5, apex[1] + 2], [apex[0] + 3.5, apex[1] + 2], [apex[0] + 2.8, apex[1] - 5], [apex[0] - 2.8, apex[1] - 5]], shade(color, 1.08));
      poly(ctx, [[apex[0] - 3.2, apex[1] - 5], [apex[0] + 3.2, apex[1] - 5], tip], shade(color, 1.18));
      ctx.topY = Math.min(ctx.topY, tip[1]);
      continue;
    }

    // --------------------------------------------------- LANDSCAPE / PROPS
    if (shape === 'cliff') {
      // Craggy layered mountain rock cliff mass
      const L = faceL(u0, u1, v1);
      const R = faceR(v0, v1, u1);
      const h = top - y;
      for (const f of [L, R]) {
        const n = 6;
        const pts: Pt[] = [fp(f, f.a, y)];
        for (let i = 0; i <= n; i++) {
          const ridge = h * (.72 + rnd(ctx.seed + Math.round(x * 13), i + (f.side === 'L' ? 0 : 17)) * .34);
          pts.push(fp(f, f.a + ((f.b - f.a) * i) / n, y + ridge));
        }
        pts.push(fp(f, f.b, y));
        poly(ctx, pts, shade(color, f.light));
        if (ctx.detail >= 1) {
          for (let i = 1; i < n; i++) {
            const t = f.a + ((f.b - f.a) * i) / n;
            line(ctx, fp(f, t, y), fp(f, t + (f.b - f.a) * .04, y + h * .72), shade(color, f.light * .68), .8, .7);
          }
        }
      }
      poly(ctx, [P(u0, v0, y + h * .82), P(u1, v0, y + h * .86), P(u1, v1, y + h * .78), P(u0, v1, y + h * .8)], shade(color, 1.08));
      ctx.topY = Math.min(ctx.topY, P(u0, v0, top)[1]);
      continue;
    }

    if (shape === 'stair') {
      const steps = 4;
      const dv = (v1 - v0) / steps;
      const dh = (top - y) / steps;
      for (let s = 0; s < steps; s++) {
        const sv0 = v0 + s * dv;
        const sv1 = sv0 + dv;
        const sz = top - s * dh;
        box(ctx, u0, sv0, u1, sv1, y, sz, shade(color, 1.04 - s * .03));
      }
      continue;
    }

    if (shape === 'tree') {
      const baseP = P(u, v, y);
      const h = Math.max(8, top - y);
      const spread = Math.max(4.5, width * scale * 22);
      const leafColor = ctx.snow && mat === 'foliage' ? 0xdbe5e0 : color;
      // Trunk
      line(ctx, baseP, [baseP[0], baseP[1] - h * .34], 0x5c402c, Math.max(1.4, spread * .22));
      // Three layered sunlit/shaded foliage tiers
      for (let tier = 0; tier < 3; tier++) {
        const tw = spread * (1 - tier * .22);
        const ty = baseP[1] - h * (.24 + tier * .22);
        const peak = ty - h * (.36 - tier * .04);
        poly(ctx, [[baseP[0] - tw, ty], [baseP[0] + tw, ty], [baseP[0], peak]], shade(leafColor, .86 + tier * .07));
        poly(ctx, [[baseP[0] - tw, ty], [baseP[0], ty + tw * .22], [baseP[0], peak]], shade(leafColor, 1.1 + tier * .05));
      }
      ctx.topY = Math.min(ctx.topY, baseP[1] - h);
      continue;
    }

    // --------------------------------------------------- DIALS / WINDOWS
    const front = faceL(u0, u1, v1);
    const side = faceR(v0, v1, u1);

    if (shape === 'clock') {
      const c = P(u, v1, (y + top) / 2);
      const radius = Math.max(2.2, (top - y) / 2);
      ctx.g.ellipse(c[0], c[1], radius * .86, radius).fill(0x2e2d29);
      ctx.g.ellipse(c[0], c[1], radius * .72, radius * .86).fill(color);
      // 12 crisp dial hour ticks + hands
      if (mat !== 'gold') {
        for (let k = 0; k < 12; k++) {
          const a = (k * Math.PI) / 6;
          const x1 = c[0] + Math.sin(a) * radius * .54, y1 = c[1] - Math.cos(a) * radius * .64;
          const x2 = c[0] + Math.sin(a) * radius * .66, y2 = c[1] - Math.cos(a) * radius * .78;
          line(ctx, [x1, y1], [x2, y2], 0x2a2a26, .6);
        }
        line(ctx, c, [c[0] - radius * .36, c[1] - radius * .24], 0x1e2022, 1.0);
        line(ctx, c, [c[0] + radius * .44, c[1] - radius * .28], 0x1e2022, .85);
      } else {
        // Golden sunburst chalice medallion (Týn Church)
        ctx.g.circle(c[0], c[1], radius * .44).fill(0xfff1a8);
      }
      ctx.topY = Math.min(ctx.topY, c[1] - radius);
      continue;
    }

    if (shape === 'orloj') {
      // Prague Astronomical Clock: ornate Gothic surround + blue-gold Astronomical Dial + Calendar Dial!
      quad(ctx, front, u0, u1, y, top, shade(MATERIALS.sandstone.color, 1.02));
      const dialR = Math.max(2.4, Math.min((top - y) * .21, (u1 - u0) * 18));
      const astroC = P(u, v1, y + (top - y) * .7);
      const calC = P(u, v1, y + (top - y) * .26);
      // Upper blue & gold Astronomical Dial
      ctx.g.ellipse(astroC[0], astroC[1], dialR * .94, dialR * 1.08).fill(0xd9a83e);
      ctx.g.ellipse(astroC[0], astroC[1], dialR * .78, dialR * .9).fill(0x1b457d);
      ctx.g.ellipse(astroC[0] + dialR * .1, astroC[1] - dialR * .06, dialR * .48, dialR * .56).stroke({ color: 0xf4c851, width: 1.0 });
      line(ctx, astroC, [astroC[0] + dialR * .52, astroC[1] - dialR * .38], 0xf8d96e, 1.0);
      // Tiny apostle windows above the dial
      for (const du of [-.22, .22]) {
        const aw = P(u + du * (u1 - u0), v1, top - (top - y) * .08);
        ctx.g.rect(aw[0] - 1.2, aw[1] - 1.6, 2.4, 3.0).fill(0x203554).stroke({ color: 0xd9a83e, width: .6 });
      }
      // Lower golden Calendar Dial
      ctx.g.ellipse(calC[0], calC[1], dialR * .84, dialR * .96).fill(0xd9a83e);
      ctx.g.ellipse(calC[0], calC[1], dialR * .68, dialR * .78).fill(0xede0c2);
      ctx.g.ellipse(calC[0], calC[1], dialR * .36, dialR * .42).fill(0xc49438);
      ctx.topY = Math.min(ctx.topY, astroC[1] - dialR);
      continue;
    }

    if (shape === 'roseWindow') {
      // Gothic circular stained-glass Rose Window with radiating limestone tracery spokes
      const c = P(u, v1, (y + top) / 2);
      const r = Math.max(2.2, (top - y) / 2);
      ctx.g.ellipse(c[0], c[1], r * .88, r).fill(0xc8bea6);
      ctx.g.ellipse(c[0], c[1], r * .74, r * .86).fill(0x284d7a);
      ctx.g.ellipse(c[0], c[1], r * .44, r * .52).fill(0x9b3648);
      ctx.g.ellipse(c[0], c[1], r * .22, r * .26).fill(0xeab949);
      for (let k = 0; k < 6; k++) {
        const ang = (k * Math.PI) / 6;
        line(
          ctx,
          [c[0] - Math.cos(ang) * r * .74, c[1] - Math.sin(ang) * r * .86],
          [c[0] + Math.cos(ang) * r * .74, c[1] + Math.sin(ang) * r * .86],
          0xd8ceb8,
          .65,
        );
      }
      ctx.topY = Math.min(ctx.topY, c[1] - r);
      continue;
    }

    // ------------------------------------------- ARCH GATE / ARCADE / TRUSS
    if (shape === 'archGate' || shape === 'arcade') {
      const count = Math.max(1, bays ?? 3);
      const solidGate = shape === 'archGate';
      // Solid outer masonry box first (gives realistic thick fortress walls instead of hollow sticks!)
      box(ctx, u0, v0, u1, v1, y, top, color);
      if (ctx.detail >= 1 && (mat === 'rubble' || mat === 'sandstone' || mat === 'limestone' || mat === 'darkStone')) {
        for (const face of [front, side]) {
          for (let row = y + 2.8; row < top - 1; row += 3.6) {
            line(ctx, fp(face, face.a, row), fp(face, face.b, row), shade(color, .62), .55, .36);
          }
        }
      }
      // Carve true arched vaults across the primary front face (and side face when deep/wide enough)
      const facesToPierce = width >= depth * 1.45 ? [front] : depth >= width * 1.45 ? [side] : [front, side];
      for (const face of facesToPierce) {
        const n = face === front
          ? count
          : width >= depth * 1.45
            ? 1
            : Math.max(1, Math.round((depth / width) * count));
        const span = (face.b - face.a) / n;
        const inset = solidGate && n === 1 ? span * .24 : span * .16;
        const archTop = y + (top - y) * (solidGate && n === 1 ? .78 : .82);
        for (let k = 0; k < n; k++) {
          const left = face.a + k * span + inset;
          const right = face.a + (k + 1) * span - inset;
          drawArchedOpening(ctx, face, left, right, y, archTop, 0x1f1c19, shade(color, 1.24));
        }
      }
      ctx.topY = Math.min(ctx.topY, P(u0, v0, top)[1]);
      continue;
    }

    if (shape === 'truss') {
      const count = bays ?? 4;
      const beamH = Math.min(2.6, (top - y) * .18);
      for (const face of [front, side]) {
        const n = face === front ? count : Math.max(1, Math.round(depth / width * count));
        const step = (face.b - face.a) / n;
        for (let k = 0; k < n; k++) {
          const left = face.a + k * step, right = left + step;
          const tint = shade(color, face.light);
          line(ctx, fp(face, left, y), fp(face, left, top), tint, 1.5);
          if (k === n - 1) line(ctx, fp(face, right, y), fp(face, right, top), tint, 1.5);
          line(ctx, fp(face, left, y), fp(face, right, y), tint, 1.2);
          line(ctx, fp(face, left, (y + top) / 2), fp(face, right, (y + top) / 2), tint, 1.1);
          line(ctx, fp(face, left, y), fp(face, right, top), tint, 1.3);
          line(ctx, fp(face, right, y), fp(face, left, top), tint, 1.3);
          quad(ctx, face, left, right, top - beamH, top, tint);
        }
      }
      ctx.topY = Math.min(ctx.topY, P(u0, v0, top)[1]);
      continue;
    }

    if (shape === 'battlement') {
      battlements(ctx, u0, v0, u1, v1, y, color);
      continue;
    }

    // --------------------------------------------------- STANDARD WALL / SLAB
    box(ctx, u0, v0, u1, v1, y, top, color);

    // Special surface textures for water ponds & raked Zen gravel gardens
    if (mat === 'water' && height <= 0.25) {
      for (let k = 0; k < 4; k++) {
        const fv = v0 + (v1 - v0) * (.2 + k * .2);
        line(ctx, P(u0 + (u1 - u0) * .12, fv, top + .1), P(u1 - (u1 - u0) * .14, fv, top + .1), 0x8ad0d4, .75, .45);
      }
      continue;
    }
    if (mat === 'gravel' && height <= 0.35 && ctx.detail >= 1) {
      for (let k = 1; k < 7; k++) {
        const fv = v0 + (v1 - v0) * (k / 7);
        line(ctx, P(u0 + .05, fv, top + .1), P(u1 - .05, fv, top + .1), shade(color, .86), .55, .45);
      }
      continue;
    }

    // Architectural stone courses & floor cornice lines
    if (ctx.detail >= 1) {
      if (mat === 'rubble' || mat === 'sandstone' || mat === 'limestone' || mat === 'darkStone') {
        for (const face of [front, side]) {
          for (let row = y + 2.8; row < top - 1; row += 3.6) {
            line(ctx, fp(face, face.a, row), fp(face, face.b, row), shade(color, .62), .58, .36);
          }
        }
      } else if (mat === 'whitePlaster' || mat === 'plaster' || mat === 'pinkStone') {
        for (const face of [front, side]) {
          line(ctx, fp(face, face.a, top - .6), fp(face, face.b, top - .6), shade(color, 1.15), .9, .75);
        }
      }
    }

    // Crisp architectural windows (arched / shuttered / shoji / kato-mado)
    if (bays && top - y > 6.5) {
      const winStyle = mat === 'sandstone' || mat === 'darkStone' || mat === 'pinkStone' ? 'arched' : 'small';
      const trimTint = mat === 'gold' ? 0x3b2a1d : mat === 'whitePlaster' ? 0xdad4c5 : shade(color, 1.16);
      for (const face of [front, side]) {
        const n = Math.max(
          1,
          Math.min(face === front ? bays : Math.ceil(bays * depth / width), Math.floor((face.b - face.a) / .13)),
        );
        const stepZ = top - y > 18 ? 8.2 : 7.2;
        for (let row = y + 1.4; row < top - 5.2; row += stepZ) {
          for (let k = 0; k < n; k++) {
            drawWindow(ctx, face, face.a + (face.b - face.a) * (k + .5) / n, row, winStyle, trimTint);
          }
        }
      }
    }
  }
}

export function drawLandmark(ctx: DrawCtx, id: LandmarkId, pal: SeasonPalette): void {
  switch (id) {
    case 'edinburgh_castle':
      return edinburgh(ctx);
    case 'stirling_castle':
      return stirling(ctx);
    case 'scott_monument':
      return scott(ctx, pal);
    case 'sumela_monastery':
      return sumela(ctx, pal);
    case 'galata_tower':
      return galata(ctx);
    case 'selimiye_mosque':
      return selimiye(ctx);
    case 'trabzon_stadium':
      return stadium(ctx, pal);
    default:
      return drawCityLandmark(ctx, id);
  }
}
