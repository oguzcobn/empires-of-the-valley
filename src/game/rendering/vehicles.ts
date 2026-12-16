import type { Graphics } from 'pixi.js';
import type { Season } from '../core/time';
import { P, shade } from './iso';
import { COLORS } from './palette';
import { drawCityCar } from './trafficSprites';

/**
 * Rich, realistic street traffic fleet & commercial airliner.
 * Numeric model indices keep full compatibility with the renderer and test suite:
 *   0..5 = passenger cars (sedan, hatchback, SUV, van, pickup, coupe/sedan),
 *   6 = TAXI, 7 = BUS, 8 = LORRY, 9 = MOTORBIKE, 10 = BICYCLE,
 *   11 = GARBAGE, 12 = ICE_CREAM, 13 = PLOUGH.
 */

export const TAXI = 6;
export const BUS = 7;
export const LORRY = 8;
export const MOTORBIKE = 9;
export const BICYCLE = 10;
export const GARBAGE = 11;
export const ICE_CREAM = 12;
export const PLOUGH = 13;
export const MODEL_COUNT = 14;

interface VehicleFrame {
  at(u: number, v: number, z: number): number[];
  /** +1 or -1: the side facing the camera (larger screen y). */
  near: number;
  far: number;
  /** True when the front (+u) faces the camera; false when heading away. */
  frontNear: boolean;
}

function vehicleFrame(dx: number, dy: number): VehicleFrame {
  const len = Math.hypot(dx, dy);
  const ux = len > 1e-4 ? dx / len : 1;
  const uy = len > 1e-4 ? dy / len : 0;
  const at = (u: number, v: number, z: number): number[] => P(u * ux - v * uy, u * uy + v * ux, z);
  const near = at(0, 1, 0)[1]! >= at(0, -1, 0)[1]! ? 1 : -1;
  const frontNear = at(1, 0, 0)[1]! >= at(-1, 0, 0)[1]!;
  return { at, near, far: -near, frontNear };
}

const quad = (g: Graphics, pts: number[][], color: number, alpha = 1): void => {
  g.poly(pts.flat()).fill({ color, alpha });
};

const strokeSeg = (g: Graphics, a: number[], b: number[], color: number, width: number, alpha = 1): void => {
  g.moveTo(a[0]!, a[1]!).lineTo(b[0]!, b[1]!).stroke({ color, width, alpha, cap: 'round' });
};

/** Heavy commercial wheel with recessed dark arch, rubber tire and silver hub. */
function drawHeavyWheel(g: Graphics, f: VehicleFrame, u: number, v: number, radius = 3.4, arch = true): void {
  const c = f.at(u, v, radius * 0.92);
  if (arch) g.ellipse(c[0]!, c[1]! - 0.5, radius * 1.28, radius * 1.12).fill(0x161a1f);
  g.ellipse(c[0]!, c[1]!, radius * 1.06, radius * 0.98).fill(0x1f2329);
  g.ellipse(c[0]!, c[1]!, radius * 0.58, radius * 0.54).fill(0xcbd3dc);
  g.ellipse(c[0]!, c[1]!, radius * 0.30, radius * 0.28).fill(0x4a5562);
}

/** Draws a depth-sorted 3D box in vehicle-local coordinates. */
function box(
  g: Graphics, f: VehicleFrame,
  u0: number, u1: number, v0: number, v1: number, z0: number, z1: number,
  color: number,
): void {
  const { at, near, far, frontNear } = f;
  const nearV = near > 0 ? v1 : v0;
  const farV = far > 0 ? v1 : v0;
  const endFar = frontNear ? u0 : u1;
  const endNear = frontNear ? u1 : u0;
  quad(g, [at(u0, farV, z0), at(u1, farV, z0), at(u1, farV, z1), at(u0, farV, z1)], shade(color, 0.68));
  quad(g, [at(endFar, v0, z0), at(endFar, v1, z0), at(endFar, v1, z1), at(endFar, v0, z1)], shade(color, 0.74));
  quad(g, [at(u0, nearV, z0), at(u1, nearV, z0), at(u1, nearV, z1), at(u0, nearV, z1)], shade(color, near > 0 ? 0.92 : 0.84));
  quad(g, [at(endNear, v0, z0), at(endNear, v1, z0), at(endNear, v1, z1), at(endNear, v0, z1)], shade(color, frontNear ? 0.98 : 0.88));
  quad(g, [at(u0, v0, z1), at(u1, v0, z1), at(u1, v1, z1), at(u0, v1, z1)], shade(color, 1.12));
}

function shadow(g: Graphics, f: VehicleFrame, L: number, W: number): void {
  quad(g, [f.at(-L - 0.04, -W - 0.04, 0), f.at(L + 0.04, -W - 0.04, 0), f.at(L + 0.04, W + 0.04, 0), f.at(-L - 0.04, W + 0.04, 0)], COLORS.shadow, 0.34);
}

/** Realistic city bus: panoramic tinted windows, LED destination board, side mirrors, roof AC pods & livery. */
export function drawBus(g: Graphics, dx: number, dy: number, culture = 'turkish'): void {
  const f = vehicleFrame(dx, dy);
  const L = 0.64, W = 0.175, H = 19.6;
  const body = culture === 'scottish' ? 0x9b2c32 : 0xe4e8ec;
  const stripe = culture === 'scottish' ? 0xe5d6b8 : 0x1d70b8;
  const skirt = culture === 'scottish' ? 0x5c1a20 : 0x3b4856;
  shadow(g, f, L, W);

  drawHeavyWheel(g, f, -0.38, f.far * (W - 0.01), 3.3, false);
  drawHeavyWheel(g, f, 0.36, f.far * (W - 0.01), 3.3, false);

  box(g, f, -L, L, -W, W, 3.2, H, body);

  const nv = f.near * (W + 0.004);
  quad(g, [f.at(-L, nv, 3.2), f.at(L, nv, 3.2), f.at(L, nv, 5.4), f.at(-L, nv, 5.4)], skirt);
  quad(g, [f.at(-L, nv, 5.8), f.at(L, nv, 5.8), f.at(L, nv, 8.6), f.at(-L, nv, 8.6)], stripe);

  quad(g, [f.at(-0.56, nv, 9.6), f.at(0.56, nv, 9.6), f.at(0.56, nv, 16.8), f.at(-0.56, nv, 16.8)], 0x1e3547);
  strokeSeg(g, f.at(-0.54, nv, 16.2), f.at(0.54, nv, 16.2), 0x8bc6e6, 0.85, 0.38);
  for (const mu of [-0.32, -0.06, 0.18, 0.42]) {
    strokeSeg(g, f.at(mu, nv, 9.5), f.at(mu, nv, 16.9), shade(body, 0.76), 1.15);
  }
  strokeSeg(g, f.at(0.48, nv, 3.8), f.at(0.48, nv, 16.5), 0x26323e, 0.9);
  strokeSeg(g, f.at(-0.02, nv, 3.8), f.at(-0.02, nv, 16.5), 0x26323e, 0.9);

  if (f.frontNear) {
    quad(g, [f.at(L + 0.005, -W * 0.88, 9.0), f.at(L + 0.005, W * 0.88, 9.0), f.at(L + 0.005, W * 0.88, 16.5), f.at(L + 0.005, -W * 0.88, 16.5)], 0x1e364a);
    quad(g, [f.at(L + 0.006, -W * 0.45, 9.4), f.at(L + 0.006, -W * 0.05, 9.4), f.at(L + 0.006, W * 0.25, 16.2), f.at(L + 0.006, -W * 0.15, 16.2)], 0x95cde8, 0.34);
    quad(g, [f.at(L + 0.008, -W * 0.68, 17.0), f.at(L + 0.008, W * 0.68, 17.0), f.at(L + 0.008, W * 0.68, 18.7), f.at(L + 0.008, -W * 0.68, 18.7)], 0x191d22);
    strokeSeg(g, f.at(L + 0.01, -W * 0.52, 17.85), f.at(L + 0.01, W * 0.42, 17.85), 0xf6b93b, 1.15);
    quad(g, [f.at(L + 0.008, -W * 0.86, 4.8), f.at(L + 0.008, -W * 0.54, 4.8), f.at(L + 0.008, -W * 0.54, 6.6), f.at(L + 0.008, -W * 0.86, 6.6)], 0xfff5cb);
    quad(g, [f.at(L + 0.008, W * 0.54, 4.8), f.at(L + 0.008, W * 0.86, 4.8), f.at(L + 0.008, W * 0.86, 6.6), f.at(L + 0.008, W * 0.54, 6.6)], 0xfff5cb);
    const ml = f.at(L + 0.04, f.near * (W * 1.18), 14.5);
    strokeSeg(g, f.at(L, f.near * W, 16.2), ml, 0x262c32, 0.9);
    g.ellipse(ml[0]!, ml[1]!, 1.1, 1.8).fill(0x262c32);
  } else {
    quad(g, [f.at(-L - 0.006, -W * 0.72, 10.6), f.at(-L - 0.006, W * 0.72, 10.6), f.at(-L - 0.006, W * 0.72, 16.6), f.at(-L - 0.006, -W * 0.72, 16.6)], 0x23384a);
    quad(g, [f.at(-L - 0.008, -W * 0.88, 5.2), f.at(-L - 0.008, -W * 0.66, 5.2), f.at(-L - 0.008, -W * 0.66, 9.0), f.at(-L - 0.008, -W * 0.88, 9.0)], 0xd9362b);
    quad(g, [f.at(-L - 0.008, W * 0.66, 5.2), f.at(-L - 0.008, W * 0.88, 5.2), f.at(-L - 0.008, W * 0.88, 9.0), f.at(-L - 0.008, W * 0.66, 9.0)], 0xd9362b);
  }

  drawHeavyWheel(g, f, -0.38, f.near * (W + 0.004), 3.4, true);
  drawHeavyWheel(g, f, 0.36, f.near * (W + 0.004), 3.4, true);

  box(g, f, -0.26, 0.22, -0.105, 0.105, H, H + 2.3, 0xd8dee4);
  quad(g, [f.at(-0.18, -0.07, H + 2.35), f.at(0.14, -0.07, H + 2.35), f.at(0.14, 0.07, H + 2.35), f.at(-0.18, 0.07, H + 2.35)], 0x8e99a4);
}

/** Realistic European articulated freight lorry: detailed tractor cab + ribbed long cargo trailer. */
export function drawLorry(g: Graphics, dx: number, dy: number, trailerCol = 0xeaece9, cabCol = 0x37474f): void {
  const f = vehicleFrame(dx, dy);
  const L = 0.62, W = 0.175;
  shadow(g, f, L, W);

  for (const wu of [-0.42, -0.22, 0.40]) drawHeavyWheel(g, f, wu, f.far * (W - 0.01), 3.4, false);

  const trailer = (): void => {
    box(g, f, -L, 0.18, -W, W, 5.2, 21.6, trailerCol);
    const nv = f.near * (W + 0.004);
    quad(g, [f.at(-L + 0.04, nv, 3.6), f.at(0.16, nv, 3.6), f.at(0.16, nv, 5.3), f.at(-L + 0.04, nv, 5.3)], 0x384048);
    quad(g, [f.at(-L + 0.02, nv, 11.0), f.at(0.16, nv, 11.0), f.at(0.16, nv, 14.2), f.at(-L + 0.02, nv, 14.2)], cabCol);
    strokeSeg(g, f.at(-L + 0.03, nv, 6.2), f.at(0.16, nv, 6.2), 0xe6b83c, 1.0, 0.85);
    for (const ru of [-0.46, -0.28, -0.10, 0.06]) {
      strokeSeg(g, f.at(ru, nv, 5.6), f.at(ru, nv, 21.2), shade(trailerCol, 0.82), 0.65, 0.7);
    }
    if (!f.frontNear) {
      strokeSeg(g, f.at(-L - 0.005, 0, 5.5), f.at(-L - 0.005, 0, 21.2), 0x626b75, 0.8);
      quad(g, [f.at(-L - 0.008, -W * 0.86, 4.2), f.at(-L - 0.008, -W * 0.56, 4.2), f.at(-L - 0.008, -W * 0.56, 5.6), f.at(-L - 0.008, -W * 0.86, 5.6)], 0xd9362b);
      quad(g, [f.at(-L - 0.008, W * 0.56, 4.2), f.at(-L - 0.008, W * 0.86, 4.2), f.at(-L - 0.008, W * 0.86, 5.6), f.at(-L - 0.008, W * 0.56, 5.6)], 0xd9362b);
    }
  };

  const cab = (): void => {
    box(g, f, 0.22, L, -W * 0.96, W * 0.96, 3.6, 17.6, cabCol);
    box(g, f, 0.22, 0.44, -W * 0.86, W * 0.86, 17.6, 20.6, shade(cabCol, 1.08));
    const nv = f.near * (W * 0.96 + 0.004);
    quad(g, [f.at(0.28, nv, 10.6), f.at(0.56, nv, 10.6), f.at(0.56, nv, 16.0), f.at(0.28, nv, 16.0)], 0x20384c);
    quad(g, [f.at(0.16, nv, 3.6), f.at(0.30, nv, 3.6), f.at(0.30, nv, 6.4), f.at(0.16, nv, 6.4)], 0x9aa4ae);
    if (f.frontNear) {
      quad(g, [f.at(L + 0.006, -W * 0.84, 10.6), f.at(L + 0.006, W * 0.84, 10.6), f.at(L + 0.006, W * 0.84, 16.0), f.at(L + 0.006, -W * 0.84, 16.0)], 0x20384c);
      quad(g, [f.at(L + 0.008, -W * 0.88, 15.8), f.at(L + 0.008, W * 0.88, 15.8), f.at(L + 0.008, W * 0.88, 17.1), f.at(L + 0.008, -W * 0.88, 17.1)], 0x1e242b);
      quad(g, [f.at(L + 0.006, -W * 0.62, 4.6), f.at(L + 0.006, W * 0.62, 4.6), f.at(L + 0.006, W * 0.62, 9.6), f.at(L + 0.006, -W * 0.62, 9.6)], 0x1d232a);
      for (const gz of [5.8, 7.2, 8.6]) {
        strokeSeg(g, f.at(L + 0.01, -W * 0.52, gz), f.at(L + 0.01, W * 0.52, gz), 0xcbd3dc, 0.75);
      }
      quad(g, [f.at(L + 0.01, -W * 0.88, 4.8), f.at(L + 0.01, -W * 0.64, 4.8), f.at(L + 0.01, -W * 0.64, 6.6), f.at(L + 0.01, -W * 0.88, 6.6)], 0xfff4c4);
      quad(g, [f.at(L + 0.01, W * 0.64, 4.8), f.at(L + 0.01, W * 0.88, 4.8), f.at(L + 0.01, W * 0.88, 6.6), f.at(L + 0.01, W * 0.64, 6.6)], 0xfff4c4);
    }
  };

  if (f.frontNear) { trailer(); cab(); } else { cab(); trailer(); }

  for (const wu of [-0.42, -0.22, 0.40]) drawHeavyWheel(g, f, wu, f.near * (W + 0.005), 3.45, true);
}

/** City taxi: yellow Turkish sedan with chequered side trim or classic black Scottish cab with glowing TAXI beacon. */
export function drawTaxi(g: Graphics, dx: number, dy: number, culture = 'turkish'): void {
  const uk = culture === 'scottish';
  drawCityCar(g, uk ? 0x1d2229 : 0xf0be2e, false, dx, dy, uk ? 2 : 0);
  const f = vehicleFrame(dx, dy);
  const roofZ = uk ? 15.1 : 12.9;
  box(g, f, -0.06, 0.07, -0.055, 0.055, roofZ, roofZ + 2.3, uk ? 0xffcb45 : 0xfdfef8);
  if (!uk) {
    const nv = f.near * 0.156;
    for (let i = 0; i < 6; i++) {
      const u = -0.18 + i * 0.065;
      quad(g, [f.at(u, nv, 5.4), f.at(u + 0.032, nv, 5.4), f.at(u + 0.032, nv, 6.4), f.at(u, nv, 6.4)], 0x1e2228);
    }
  }
}

/** Realistic motorbike / sport scooter with spoked alloy wheels, sculpted fairing, headlamp & helmeted rider. */
export function drawMotorbike(g: Graphics, paint: number, dx: number, dy: number): void {
  const f = vehicleFrame(dx, dy);
  const { at } = f;
  shadow(g, f, 0.24, 0.065);
  for (const u of [-0.15, 0.15]) {
    const w = at(u, 0, 2.8);
    g.ellipse(w[0]!, w[1]!, 3.0, 2.8).fill(0x1f242b);
    g.ellipse(w[0]!, w[1]!, 1.6, 1.5).fill(0xbac3cc);
    g.ellipse(w[0]!, w[1]!, 0.75, 0.7).fill(0x3a434e);
  }
  strokeSeg(g, at(-0.14, f.near * 0.03, 3.0), at(-0.01, f.near * 0.03, 4.2), 0xd4dce2, 1.4);
  quad(g, [at(-0.18, -0.035, 5.4), at(0.18, -0.035, 6.6), at(0.14, 0.035, 9.6), at(-0.15, 0.035, 7.6)], paint);
  quad(g, [at(-0.14, -0.03, 7.2), at(0.02, -0.03, 7.4), at(0.02, 0.03, 8.2), at(-0.14, 0.03, 8.0)], 0x26292e);
  strokeSeg(g, at(0.15, 0, 2.8), at(0.09, 0, 10.6), 0x9aa4ae, 1.15);
  strokeSeg(g, at(0.09, -0.07, 10.2), at(0.09, 0.07, 10.2), 0x262b30, 1.0);
  const lamp = at(0.18, 0, 8.6);
  g.circle(lamp[0]!, lamp[1]!, 1.15).fill(0xfff5c8);
  const foot = at(-0.02, f.near * 0.04, 3.8);
  const knee = at(0.03, f.near * 0.045, 7.2);
  const hip = at(-0.07, 0, 8.2);
  const shoulder = at(-0.01, 0, 13.8);
  const hand = at(0.09, f.near * 0.06, 10.3);
  strokeSeg(g, hip, knee, 0x2e3a4c, 1.8);
  strokeSeg(g, knee, foot, 0x252e3d, 1.5);
  strokeSeg(g, hip, shoulder, 0x2a313a, 3.0);
  strokeSeg(g, shoulder, hand, 0x353f4a, 1.45);
  const head = at(0.02, 0, 16.4);
  g.circle(head[0]!, head[1]!, 2.25).fill(shade(paint, 1.18));
  g.ellipse(head[0]! + (f.frontNear ? 0.6 : -0.4), head[1]! - 0.1, 1.15, 0.72).fill(0x1b2632);
}

/** Realistic city commuter bicycle with slender spoked wheels, diamond frame, handlebars & cyclist. */
export function drawBicycle(g: Graphics, paint: number, dx: number, dy: number): void {
  const f = vehicleFrame(dx, dy);
  const { at } = f;
  shadow(g, f, 0.21, 0.045);
  for (const u of [-0.13, 0.13]) {
    const w = at(u, 0, 2.7);
    g.circle(w[0]!, w[1]!, 2.7).stroke({ color: 0x262c32, width: 1.05 });
    g.circle(w[0]!, w[1]!, 2.1).stroke({ color: 0xbac3cc, width: 0.45, alpha: 0.8 });
    g.circle(w[0]!, w[1]!, 0.55).fill(0x525d68);
  }
  const rear = at(-0.13, 0, 2.7), front = at(0.13, 0, 2.7);
  const crank = at(-0.01, 0, 2.8), seat = at(-0.06, 0, 8.0), stem = at(0.08, 0, 8.8);
  strokeSeg(g, rear, crank, paint, 1.0);
  strokeSeg(g, rear, seat, paint, 1.0);
  strokeSeg(g, crank, seat, paint, 1.1);
  strokeSeg(g, crank, stem, paint, 1.1);
  strokeSeg(g, seat, stem, paint, 1.0);
  strokeSeg(g, front, stem, paint, 1.0);
  strokeSeg(g, at(0.08, -0.065, 9.2), at(0.08, 0.065, 9.2), 0x2d333b, 0.9);
  const hip = at(-0.06, 0, 8.8);
  const shoulder = at(0.0, 0, 14.2);
  const hand = at(0.08, f.near * 0.055, 9.2);
  strokeSeg(g, hip, at(0.01, f.near * 0.03, 5.5), 0x3b4858, 1.4);
  strokeSeg(g, at(0.01, f.near * 0.03, 5.5), crank, 0x2f3a48, 1.2);
  strokeSeg(g, hip, shoulder, shade(paint, 0.82), 2.5);
  strokeSeg(g, shoulder, hand, shade(paint, 0.9), 1.25);
  const head = at(0.02, 0, 16.7);
  g.circle(head[0]!, head[1]!, 1.7).fill(0xebc19e);
  g.ellipse(head[0]!, head[1]! - 0.85, 1.85, 1.0).fill(0x3a7ca5);
}

/** Municipal refuse compactor truck with orange/green cab, ribbed compactor body & amber warning beacon. */
export function drawGarbageTruck(g: Graphics, dx: number, dy: number): void {
  const f = vehicleFrame(dx, dy);
  const L = 0.56, W = 0.175;
  shadow(g, f, L, W);
  drawHeavyWheel(g, f, -0.34, f.far * (W - 0.01), 3.3, false);
  drawHeavyWheel(g, f, 0.34, f.far * (W - 0.01), 3.3, false);

  const compactor = (): void => {
    box(g, f, -L, 0.16, -W, W, 4.4, 19.2, 0x3b7a4b);
    box(g, f, -L - 0.08, -L + 0.04, -W * 0.92, W * 0.92, 4.0, 14.5, 0x2e5f3a);
    const nv = f.near * (W + 0.004);
    quad(g, [f.at(-L + 0.04, nv, 9.5), f.at(0.14, nv, 9.5), f.at(0.14, nv, 11.4), f.at(-L + 0.04, nv, 11.4)], 0xf0f4ee);
  };
  const cab = (): void => {
    box(g, f, 0.20, L, -W * 0.96, W * 0.96, 3.6, 16.8, 0xe87b22);
    const nv = f.near * (W * 0.96 + 0.004);
    quad(g, [f.at(0.28, nv, 10.0), f.at(0.50, nv, 10.0), f.at(0.50, nv, 15.0), f.at(0.28, nv, 15.0)], 0x21384a);
    if (f.frontNear) {
      quad(g, [f.at(L + 0.006, -W * 0.84, 10.0), f.at(L + 0.006, W * 0.84, 10.0), f.at(L + 0.006, W * 0.84, 15.0), f.at(L + 0.006, -W * 0.84, 15.0)], 0x21384a);
      quad(g, [f.at(L + 0.008, -W * 0.86, 4.8), f.at(L + 0.008, -W * 0.60, 4.8), f.at(L + 0.008, -W * 0.60, 6.4), f.at(L + 0.008, -W * 0.86, 6.4)], 0xfff4c4);
      quad(g, [f.at(L + 0.008, W * 0.60, 4.8), f.at(L + 0.008, W * 0.86, 4.8), f.at(L + 0.008, W * 0.86, 6.4), f.at(L + 0.008, W * 0.60, 6.4)], 0xfff4c4);
    }
    box(g, f, 0.34, 0.44, -0.05, 0.05, 16.8, 19.0, 0xf6b93b);
  };
  if (f.frontNear) { compactor(); cab(); } else { cab(); compactor(); }
  drawHeavyWheel(g, f, -0.34, f.near * (W + 0.005), 3.4, true);
  drawHeavyWheel(g, f, 0.34, f.near * (W + 0.005), 3.4, true);
}

/** Summer pastel ice-cream van with serving window awning, striped trim & sculpted cone sign on the roof. */
export function drawIceCreamVan(g: Graphics, dx: number, dy: number): void {
  drawCityCar(g, 0xf8f3eb, false, dx, dy, 3);
  const f = vehicleFrame(dx, dy);
  const nv = f.near * 0.169;
  quad(g, [f.at(-0.42, nv, 5.2), f.at(0.42, nv, 5.2), f.at(0.42, nv, 7.6), f.at(-0.42, nv, 7.6)], 0xea7c9e);
  quad(g, [f.at(-0.34, nv, 9.6), f.at(0.06, nv, 9.6), f.at(0.06, nv, 14.5), f.at(-0.34, nv, 14.5)], 0x2a4558);
  quad(g, [f.at(-0.36, nv, 14.6), f.at(0.08, nv, 14.6), f.at(0.08, f.near * 0.22, 13.6), f.at(-0.36, f.near * 0.22, 13.6)], 0xf47194);
  const base = f.at(-0.08, 0, 16.8);
  g.poly([base[0]! - 2.0, base[1]! - 3.6, base[0]! + 2.0, base[1]! - 3.6, base[0]!, base[1]! + 0.5]).fill(0xd9a864);
  g.circle(base[0]!, base[1]! - 4.8, 2.3).fill(0xffc0cb);
  g.circle(base[0]! - 0.5, base[1]! - 5.4, 0.9).fill(0xfff5f7);
}

/** Winter municipal snow plough with angled yellow steel blade, salt hopper & amber roof beacon. */
export function drawSnowPlough(g: Graphics, dx: number, dy: number): void {
  const f = vehicleFrame(dx, dy);
  const L = 0.46, W = 0.175;
  shadow(g, f, L, W);
  drawHeavyWheel(g, f, -0.28, f.far * (W - 0.01), 3.3, false);
  drawHeavyWheel(g, f, 0.26, f.far * (W - 0.01), 3.3, false);

  const blade = (): void => {
    const { at } = f;
    quad(g, [at(L + 0.08, -W * 1.32, 1.4), at(L + 0.19, W * 1.32, 1.4), at(L + 0.17, W * 1.32, 8.8), at(L + 0.06, -W * 1.32, 8.8)], 0xeab62d);
    strokeSeg(g, at(L + 0.08, -W * 1.32, 1.4), at(L + 0.19, W * 1.32, 1.4), 0x2c3238, 1.5);
  };
  const truck = (): void => {
    box(g, f, -L, 0.08, -W * 0.94, W * 0.94, 4.4, 14.5, 0x67727d);
    box(g, f, -L + 0.04, 0.04, -W * 0.8, W * 0.8, 14.5, 16.5, 0xe4e8ed);
    box(g, f, 0.10, L, -W, W, 3.6, 16.6, 0xd96624);
    const nv = f.near * (W + 0.004);
    quad(g, [f.at(0.18, nv, 10.0), f.at(0.42, nv, 10.0), f.at(0.42, nv, 14.8), f.at(0.18, nv, 14.8)], 0x22394c);
    box(g, f, 0.24, 0.34, -0.05, 0.05, 16.6, 18.8, 0xf7b92e);
  };
  if (f.frontNear) { truck(); blade(); } else { blade(); truck(); }
  drawHeavyWheel(g, f, -0.28, f.near * (W + 0.005), 3.4, true);
  drawHeavyWheel(g, f, 0.26, f.near * (W + 0.005), 3.4, true);
}

/**
 * Realistic narrow-body passenger jet airliner aligned along any runway axis (dx, dy),
 * with swept wings, twin underwing turbofan engines, livery tailfin, cockpit glass,
 * and glowing night navigation/landing lights + illuminated cabin portholes.
 */
export function drawAirliner(g: Graphics, dx: number, dy: number, livery = 0xc8102e, night = false): void {
  const f = vehicleFrame(dx, dy);
  const { at } = f;
  // Soft shadow on runway
  quad(g, [at(-0.85, -0.18, 0), at(0.90, -0.18, 0), at(0.90, 0.18, 0), at(-0.85, 0.18, 0)], COLORS.shadow, 0.24);
  quad(g, [at(0.16, -0.82, 0), at(-0.22, -0.82, 0), at(-0.22, 0.82, 0), at(0.16, 0.82, 0)], COLORS.shadow, 0.16);

  // Far swept wing + underwing turbofan engine pod
  const drawWing = (side: number, col: number): void => {
    quad(g, [at(0.24, side * 0.12, 7.2), at(-0.14, side * 0.12, 7.2), at(-0.34, side * 0.84, 9.2), at(-0.18, side * 0.86, 9.2)], col);
    // Wingtip sharklet
    quad(g, [at(-0.32, side * 0.83, 9.2), at(-0.19, side * 0.85, 9.2), at(-0.26, side * 0.88, 12.6), at(-0.35, side * 0.86, 12.2)], livery);
    // Underwing turbofan nacelle
    const eng = at(0.06, side * 0.36, 5.2);
    g.ellipse(eng[0]!, eng[1]!, 4.6, 2.3).fill(0xcbd3dc);
    g.ellipse(eng[0]! + (f.frontNear ? 1.5 : -1.5), eng[1]!, 1.8, 1.5).fill(0x232a32);
  };

  drawWing(f.far, 0xcad3dc);
  // Horizontal tailplanes
  quad(g, [at(-0.56, -0.34, 9.8), at(-0.74, -0.36, 9.8), at(-0.74, 0.36, 9.8), at(-0.56, 0.34, 9.8)], 0xd5dde6);

  // Cylindrical shaded fuselage (lower belly + crisp white upper fuselage + nose cone)
  quad(g, [at(-0.78, -0.14, 5.5), at(0.74, -0.14, 5.5), at(0.90, 0, 7.2), at(0.74, 0.14, 5.5), at(-0.78, 0.14, 5.5)], 0xc8d2dc);
  quad(g, [at(-0.78, -0.13, 8.2), at(0.74, -0.13, 8.2), at(0.92, 0, 8.4), at(0.74, 0.13, 8.2), at(-0.78, 0.13, 8.2)], 0xf7f9fb);
  quad(g, [at(-0.76, f.near * 0.135, 6.2), at(0.72, f.near * 0.135, 6.2), at(0.72, f.near * 0.135, 11.4), at(-0.76, f.near * 0.135, 11.4)], 0xf0f4f8);
  // Airline cheatline stripe + cockpit windshield + passenger window row
  strokeSeg(g, at(-0.70, f.near * 0.14, 8.0), at(0.74, f.near * 0.14, 8.0), livery, 1.3);
  quad(g, [at(0.68, -0.09, 9.2), at(0.84, -0.04, 8.6), at(0.84, 0.04, 8.6), at(0.68, 0.09, 9.2)], 0x1c3244);
  for (let i = 0; i < 8; i++) {
    const wu = -0.46 + i * 0.14;
    const p = at(wu, f.near * 0.142, 9.6);
    g.circle(p[0]!, p[1]!, 0.72).fill(night ? 0xffe896 : 0x264158);
  }

  // Tall vertical tail stabilizer in airline livery
  quad(g, [at(-0.46, 0, 10.6), at(-0.78, 0, 10.6), at(-0.88, 0, 22.8), at(-0.68, 0, 22.8)], livery);
  strokeSeg(g, at(-0.66, 0, 12.8), at(-0.80, 0, 21.0), 0xf7f9fb, 1.35, 0.85);

  // Near swept wing on top
  drawWing(f.near, 0xe2e8ef);

  // Night lighting: red port / green starboard wingtip strobes, bright nose landing light & tail logo spotlight
  if (night) {
    const portTip = at(-0.24, -0.86, 9.8);
    const stbdTip = at(-0.24, 0.86, 9.8);
    const noseLt = at(0.92, 0, 7.6);
    g.circle(portTip[0]!, portTip[1]!, 2.2).fill({ color: 0xff3b30, alpha: 0.9 });
    g.circle(stbdTip[0]!, stbdTip[1]!, 2.2).fill({ color: 0x34d399, alpha: 0.9 });
    g.circle(noseLt[0]!, noseLt[1]!, 3.0).fill({ color: 0xfff6d2, alpha: 0.92 });
    quad(g, [at(0.92, -0.08, 3.0), at(0.92, 0.08, 3.0), at(1.65, 0.42, 0.4), at(1.65, -0.42, 0.4)], 0xfff4c2, 0.2);
  }
}

/**
 * Dual soft volumetric headlight beams projecting onto the road surface ahead of the car at dusk/night.
 */
export function drawHeadlights(g: Graphics, dx: number, dy: number, nose = 0.42): void {
  const { at } = vehicleFrame(dx, dy);
  const reach = nose + 0.98;
  quad(g, [at(nose, -0.14, 0.6), at(nose, 0.14, 0.6), at(reach, 0.44, 0.4), at(reach, -0.44, 0.4)], 0xfff0b2, 0.12);
  quad(g, [at(nose, -0.12, 0.8), at(nose, -0.04, 0.8), at(reach * 0.88, -0.04, 0.5), at(reach * 0.88, -0.34, 0.5)], 0xfff8d8, 0.22);
  quad(g, [at(nose, 0.04, 0.8), at(nose, 0.12, 0.8), at(reach * 0.88, 0.34, 0.5), at(reach * 0.88, 0.04, 0.5)], 0xfff8d8, 0.22);
}

/** Picks a varied numeric vehicle model (0..13) shaped by city size, time of day and season. */
export function trafficModel(
  slot: number,
  seed: number,
  roadTiles: number,
  hour = 12,
  season: Season = 'summer',
  snow = false,
  hasBusDepot = false,
): number {
  if ((snow || season === 'winter') && slot === 0 && roadTiles >= 6) return PLOUGH;
  if (season === 'summer' && hour >= 12 && hour < 19 && slot === 1 && roadTiles >= 8) return ICE_CREAM;
  if (hour >= 5 && hour < 9 && slot === 0 && roadTiles >= 8) return GARBAGE;
  if (hasBusDepot && slot === 0 && roadTiles >= 8) return BUS;
  if (slot % 7 === 2 && roadTiles >= 14) return BUS;
  const r = (slot * 17 + seed * 31) % 100;
  if (r < 8) return BICYCLE;
  if (r < 17) return MOTORBIKE;
  if (r < 27) return TAXI;
  if (r < 36 && roadTiles >= 10) return LORRY;
  if (r < 52) return 0; // sedan
  if (r < 66) return 1; // hatchback
  if (r < 79) return 2; // SUV
  if (r < 90) return 3; // van
  return 4; // pickup
}

/** Relative road speed: bicycles cruise slowly, motorbikes zip along, lorries and ploughs take it steady. */
export function modelSpeed(model: number): number {
  if (model === BICYCLE) return 0.52;
  if (model === PLOUGH || model === GARBAGE) return 0.62;
  if (model === BUS || model === LORRY || model === ICE_CREAM) return 0.78;
  if (model === MOTORBIKE) return 1.18;
  return 1;
}

/** Body length class for following distance: 0 = two-wheeler, 1 = car, 2 = bus/lorry. */
export function modelLength(model: number): 0 | 1 | 2 {
  if (model === BICYCLE || model === MOTORBIKE) return 0;
  if (model === BUS || model === LORRY || model === GARBAGE) return 2;
  return 1;
}

/** Dispatches any numeric traffic model (0..13) to its drawing routine. */
export function drawTrafficVehicle(
  g: Graphics, model: number, paint: number, electric: boolean, dx: number, dy: number, culture = 'turkish',
): void {
  switch (model) {
    case TAXI: drawTaxi(g, dx, dy, culture); break;
    case BUS: drawBus(g, dx, dy, culture); break;
    case LORRY: drawLorry(g, dx, dy, 0xeaece9, paint); break;
    case MOTORBIKE: drawMotorbike(g, paint, dx, dy); break;
    case BICYCLE: drawBicycle(g, paint, dx, dy); break;
    case GARBAGE: drawGarbageTruck(g, dx, dy); break;
    case ICE_CREAM: drawIceCreamVan(g, dx, dy); break;
    case PLOUGH: drawSnowPlough(g, dx, dy); break;
    default: drawCityCar(g, paint, electric, dx, dy, model % 5); break;
  }
}
