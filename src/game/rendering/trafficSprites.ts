import type { Graphics } from 'pixi.js';
import type { MatchDay } from '../data/matchDays';
import { P, shade } from './iso';
import { COLORS } from './palette';

const face = (g: Graphics, pts: number[][], color: number, alpha = 1): void => {
  g.poly(pts.flat()).fill({ color, alpha });
};

const seg = (g: Graphics, a: number[], b: number[], color: number, width: number, alpha = 1): void => {
  g.moveTo(a[0]!, a[1]!).lineTo(b[0]!, b[1]!).stroke({ color, width, alpha, cap: 'round' });
};

/** Helper: unit vehicle-local frame (u along travel, v across, z up in pixels) with painter's order flags. */
function makeCarFrame(dx: number, dy: number) {
  const len = Math.hypot(dx, dy);
  const ux = len > 1e-4 ? dx / len : 1;
  const uy = len > 1e-4 ? dy / len : 0;
  const at = (u: number, v: number, z: number): number[] => P(u * ux - v * uy, u * uy + v * ux, z);
  const nearV = at(0, 1, 0)[1]! >= at(0, -1, 0)[1]! ? 1 : -1;
  const frontNear = at(1, 0, 0)[1]! >= at(-1, 0, 0)[1]!;
  return { at, nearV, farV: -nearV, frontNear };
}

/** Draws a sculpted rubber tire with recessed dark wheel arch and metallic alloy rim. */
function drawWheel(g: Graphics, at: (u: number, v: number, z: number) => number[], u: number, v: number, radius = 2.95, arch = true): void {
  const c = at(u, v, radius * 0.92);
  if (arch) {
    // Dark recessed fender well behind the tire
    g.ellipse(c[0]!, c[1]! - 0.55, radius * 1.28, radius * 1.12).fill(0x16191e);
  }
  // Tire sidewall & dark tread depth
  g.ellipse(c[0]!, c[1]!, radius * 1.06, radius * 0.98).fill(0x21252b);
  g.ellipse(c[0]!, c[1]!, radius * 0.88, radius * 0.82).fill(0x2d323a);
  // Metallic alloy rim + 5-spoke glint + center hubcap
  g.ellipse(c[0]!, c[1]!, radius * 0.58, radius * 0.54).fill(0xcfd6de);
  g.ellipse(c[0]!, c[1]!, radius * 0.42, radius * 0.38).fill(0x525c68);
  g.ellipse(c[0]!, c[1]!, radius * 0.22, radius * 0.2).fill(0xe4eaf0);
}

/**
 * Draws a sculpted, realistic passenger or utility vehicle in exact isometric painter's order.
 * Supports 5 distinct silhouettes:
 *   0 = Sedan, 1 = Compact Hatchback, 2 = SUV, 3 = Commercial Van, 4 = Pickup Truck.
 */
export function drawCityCar(g: Graphics, paint: number, electric: boolean, dx = 1, dy = 0, variant = 0): void {
  const { at, nearV, farV, frontNear } = makeCarFrame(dx, dy);
  const v = ((variant % 5) + 5) % 5;

  // Vehicle proportions in tile space (u: length, v: half-width, z: pixels high)
  const L = v === 1 ? 0.34 : v === 2 ? 0.43 : v === 3 ? 0.46 : v === 4 ? 0.46 : 0.41;
  const W = v === 2 || v === 3 || v === 4 ? 0.165 : v === 1 ? 0.145 : 0.152;
  const clearance = v === 2 || v === 4 ? 3.2 : 2.3;
  const beltZ = v === 2 ? 9.2 : v === 3 ? 9.6 : v === 4 ? 9.0 : 7.8;
  const hoodZ = v === 2 ? 8.3 : v === 3 ? 8.4 : v === 4 ? 8.1 : 6.9;
  const roofZ = v === 2 ? 15.0 : v === 3 ? 16.4 : v === 4 ? 14.3 : v === 1 ? 13.0 : 12.8;
  const cabFront = v === 3 ? 0.28 : v === 4 ? 0.18 : v === 1 ? 0.16 : 0.16;
  const cabRear = v === 3 ? -0.43 : v === 4 ? -0.11 : v === 1 ? -0.32 : v === 2 ? -0.37 : -0.27;
  const roofFront = cabFront - (v === 3 ? 0.08 : 0.12);
  const roofRear = cabRear + (v === 3 ? 0.03 : v === 4 ? 0.03 : v === 1 ? 0.07 : 0.09);
  const roofW = W * (v === 3 ? 0.88 : 0.78);
  const wheelU = v === 1 ? 0.21 : 0.27;
  const wheelR = v === 2 || v === 4 ? 3.25 : 2.85;

  // Paint & material shading palette
  const roofCol = shade(paint, 1.15);
  const hoodCol = shade(paint, 1.07);
  const nearSideCol = nearV > 0 ? shade(paint, 0.94) : shade(paint, 0.82);
  const farSideCol = shade(paint, 0.68);
  const frontCol = shade(paint, frontNear ? 0.98 : 0.74);
  const rearCol = shade(paint, frontNear ? 0.72 : 0.90);
  const glassDark = 0x203547;
  const glassMid = 0x355873;
  const glassGlint = 0x9fd0ea;
  const trimCol = 0x252a30;
  const chromeCol = 0xdbe2e8;

  // 1. Soft directional ground contact shadow
  face(g, [at(-L - 0.05, -W - 0.04, 0), at(L + 0.05, -W - 0.04, 0), at(L + 0.05, W + 0.04, 0), at(-L - 0.05, W + 0.04, 0)], COLORS.shadow, 0.22);
  face(g, [at(-L, -W, 0), at(L, -W, 0), at(L, W, 0), at(-L, W, 0)], COLORS.shadow, 0.24);

  // 2. Far-side wheels (peeking underneath)
  drawWheel(g, at, -wheelU, farV * (W - 0.01), wheelR * 0.92, false);
  drawWheel(g, at, wheelU, farV * (W - 0.01), wheelR * 0.92, false);

  // 3. Far-side lower hull & rear/front far face
  const drawLowerEnd = (isFront: boolean): void => {
    const u = isFront ? L : -L;
    const uBump = isFront ? L + 0.025 : -L - 0.025;
    const zTop = isFront ? hoodZ : beltZ;
    const col = isFront ? frontCol : rearCol;
    // Lower bumper apron
    face(g, [at(uBump, -W * 0.96, clearance), at(uBump, W * 0.96, clearance), at(u, W, clearance + 2.3), at(u, -W, clearance + 2.3)], trimCol);
    // Painted fascia panel
    face(g, [at(u, -W, clearance + 1.8), at(u, W, clearance + 1.8), at(u, W * 0.95, zTop), at(u, -W * 0.95, zTop)], col);
    if (isFront) {
      // Radiator grille with metallic horizontal trim or EV cyan accent
      face(g, [at(u + 0.008, -W * 0.56, clearance + 2.1), at(u + 0.008, W * 0.56, clearance + 2.1), at(u + 0.008, W * 0.52, zTop - 1.3), at(u + 0.008, -W * 0.52, zTop - 1.3)], 0x1e242b);
      seg(g, at(u + 0.012, -W * 0.46, clearance + 3.2), at(u + 0.012, W * 0.46, clearance + 3.2), electric ? 0x56d8e8 : chromeCol, 0.75);
      // Crisp twin LED headlamps
      face(g, [at(u + 0.01, -W * 0.92, zTop - 2.3), at(u + 0.01, -W * 0.58, zTop - 2.3), at(u + 0.01, -W * 0.55, zTop - 0.8), at(u + 0.01, -W * 0.88, zTop - 0.8)], 0xfff6d2);
      face(g, [at(u + 0.01, W * 0.58, zTop - 2.3), at(u + 0.01, W * 0.92, zTop - 2.3), at(u + 0.01, W * 0.88, zTop - 0.8), at(u + 0.01, W * 0.55, zTop - 0.8)], 0xfff6d2);
      // Number plate
      face(g, [at(u + 0.015, -W * 0.25, clearance + 0.8), at(u + 0.015, W * 0.25, clearance + 0.8), at(u + 0.015, W * 0.25, clearance + 2.1), at(u + 0.015, -W * 0.25, clearance + 2.1)], 0xf3f4f6);
    } else {
      // Rear brake & tail light clusters + license plate
      face(g, [at(u - 0.01, -W * 0.92, zTop - 2.4), at(u - 0.01, -W * 0.56, zTop - 2.4), at(u - 0.01, -W * 0.54, zTop - 0.9), at(u - 0.01, -W * 0.88, zTop - 0.9)], 0xd9362b);
      face(g, [at(u - 0.01, W * 0.56, zTop - 2.4), at(u - 0.01, W * 0.92, zTop - 2.4), at(u - 0.01, W * 0.88, zTop - 0.9), at(u - 0.01, W * 0.54, zTop - 0.9)], 0xd9362b);
      // Amber indicator corner ticks
      face(g, [at(u - 0.012, -W * 0.90, zTop - 1.5), at(u - 0.012, -W * 0.74, zTop - 1.5), at(u - 0.012, -W * 0.74, zTop - 0.95), at(u - 0.012, -W * 0.90, zTop - 0.95)], 0xf5b13d);
      face(g, [at(u - 0.012, W * 0.74, zTop - 1.5), at(u - 0.012, W * 0.90, zTop - 1.5), at(u - 0.012, W * 0.90, zTop - 0.95), at(u - 0.012, W * 0.74, zTop - 0.95)], 0xf5b13d);
      face(g, [at(u - 0.015, -W * 0.26, clearance + 1.8), at(u - 0.015, W * 0.26, clearance + 1.8), at(u - 0.015, W * 0.26, clearance + 3.2), at(u - 0.015, -W * 0.26, clearance + 3.2)], 0xf0f2f5);
    }
  };

  // Far body side
  face(g, [at(-L, farV * W, clearance), at(L, farV * W, clearance), at(L, farV * W, hoodZ), at(cabFront, farV * W, beltZ), at(-L, farV * W, beltZ)], farSideCol);
  drawLowerEnd(!frontNear);

  // 4. Horizontal lower surfaces: sloped bonnet/hood & rear deck (or pickup truck open cargo bed)
  if (v === 4) {
    // Pickup open dark cargo bed with inner side walls & ribbed floor
    face(g, [at(-L + 0.03, -W * 0.86, beltZ - 2.4), at(cabRear - 0.02, -W * 0.86, beltZ - 2.4), at(cabRear - 0.02, W * 0.86, beltZ - 2.4), at(-L + 0.03, W * 0.86, beltZ - 2.4)], 0x2a3038);
    for (const rv of [-0.45, 0, 0.45]) {
      seg(g, at(-L + 0.05, W * rv, beltZ - 2.3), at(cabRear - 0.04, W * rv, beltZ - 2.3), 0x3f4752, 0.65);
    }
    // Chrome roll bar behind cab
    seg(g, at(cabRear - 0.03, -W * 0.78, beltZ), at(cabRear - 0.03, -W * 0.72, roofZ - 0.4), chromeCol, 1.0);
    seg(g, at(cabRear - 0.03, W * 0.78, beltZ), at(cabRear - 0.03, W * 0.72, roofZ - 0.4), chromeCol, 1.0);
    seg(g, at(cabRear - 0.03, -W * 0.72, roofZ - 0.4), at(cabRear - 0.03, W * 0.72, roofZ - 0.4), chromeCol, 1.0);
  } else if (cabRear > -L + 0.02) {
    // Trunk / rear deck
    face(g, [at(-L, -W * 0.95, beltZ), at(cabRear, -W * 0.94, beltZ + 0.3), at(cabRear, W * 0.94, beltZ + 0.3), at(-L, W * 0.95, beltZ)], hoodCol);
  }
  // Sloped sculpted front bonnet (hood) with subtle center crease highlight
  face(g, [at(cabFront, -W * 0.95, beltZ), at(L, -W * 0.95, hoodZ), at(L, W * 0.95, hoodZ), at(cabFront, W * 0.95, beltZ)], hoodCol);
  seg(g, at(cabFront + 0.02, -W * 0.45, beltZ - 0.2), at(L - 0.03, -W * 0.4, hoodZ + 0.1), shade(paint, 1.2), 0.6, 0.55);
  seg(g, at(cabFront + 0.02, W * 0.45, beltZ - 0.2), at(L - 0.03, W * 0.4, hoodZ + 0.1), shade(paint, 1.2), 0.6, 0.55);

  // 5. Near-side lower body hull with rocker trim, door seam, character crease & handles
  face(g, [at(-L, nearV * W, clearance), at(L, nearV * W, clearance), at(L, nearV * W, hoodZ), at(cabFront, nearV * W, beltZ), at(-L, nearV * W, beltZ)], nearSideCol);
  // Dark lower rocker sill strip
  face(g, [at(-L + 0.04, nearV * (W + 0.004), clearance), at(L - 0.04, nearV * (W + 0.004), clearance), at(L - 0.04, nearV * (W + 0.004), clearance + 1.3), at(-L + 0.04, nearV * (W + 0.004), clearance + 1.3)], trimCol);
  // Metallic shoulder highlight crease along side doors
  seg(g, at(-L + 0.05, nearV * (W + 0.004), beltZ - 1.3), at(L - 0.05, nearV * (W + 0.004), hoodZ - 0.9), shade(paint, 1.2), 0.75, 0.55);
  // Door gap & chrome/dark door handles
  const doorMid = (cabFront + cabRear) * 0.45;
  seg(g, at(doorMid, nearV * (W + 0.004), clearance + 1.5), at(doorMid, nearV * (W + 0.004), beltZ - 0.2), shade(paint, 0.58), 0.55, 0.7);
  seg(g, at(doorMid - 0.04, nearV * (W + 0.005), beltZ - 1.5), at(doorMid - 0.09, nearV * (W + 0.005), beltZ - 1.5), trimCol, 0.85);
  if (v !== 4 && v !== 3) {
    seg(g, at(cabRear + 0.08, nearV * (W + 0.005), beltZ - 1.5), at(cabRear + 0.03, nearV * (W + 0.005), beltZ - 1.5), trimCol, 0.85);
  }
  if (v === 3) {
    // Van sliding-door rail & panel rib
    seg(g, at(-L + 0.06, nearV * (W + 0.005), beltZ - 0.8), at(0.02, nearV * (W + 0.005), beltZ - 0.8), 0x3b444e, 0.85);
  }

  // 6. Near end (front or rear facing camera)
  drawLowerEnd(frontNear);

  // 7. Near-side wheels (recessed arches + rubber tires + alloy rims)
  drawWheel(g, at, -wheelU, nearV * (W + 0.005), wheelR, true);
  drawWheel(g, at, wheelU, nearV * (W + 0.005), wheelR, true);

  // 8. Upper Greenhouse / Cabin (painter's order: far side, far glass, near side, near glass, roof)
  const drawCabinEnd = (isFront: boolean): void => {
    const uBot = isFront ? cabFront : cabRear;
    const uTop = isFront ? roofFront : roofRear;
    // Frame surround
    face(g, [at(uBot, -W * 0.92, beltZ), at(uBot, W * 0.92, beltZ), at(uTop, roofW, roofZ), at(uTop, -roofW, roofZ)], isFront ? frontCol : rearCol);
    // Tinted glass windshield / rear window (cargo van has solid rear panel with small windows)
    if (!isFront && v === 3) {
      face(g, [at(uBot - 0.005, -W * 0.72, beltZ + 1.2), at(uBot - 0.005, -W * 0.08, beltZ + 1.2), at(uTop - 0.005, -roofW * 0.08, roofZ - 1.1), at(uTop - 0.005, -roofW * 0.74, roofZ - 1.1)], glassDark);
      face(g, [at(uBot - 0.005, W * 0.08, beltZ + 1.2), at(uBot - 0.005, W * 0.72, beltZ + 1.2), at(uTop - 0.005, roofW * 0.74, roofZ - 1.1), at(uTop - 0.005, roofW * 0.08, roofZ - 1.1)], glassDark);
      return;
    }
    const gCol = isFront ? glassMid : glassDark;
    face(g, [at(uBot, -W * 0.80, beltZ + 0.6), at(uBot, W * 0.80, beltZ + 0.6), at(uTop, roofW * 0.84, roofZ - 0.7), at(uTop, -roofW * 0.84, roofZ - 0.7)], gCol);
    // Diagonal sky-reflection sheen across windshield
    face(g, [at(uBot, -W * 0.55, beltZ + 0.8), at(uBot, -W * 0.15, beltZ + 0.8), at(uTop, roofW * 0.12, roofZ - 0.8), at(uTop, -roofW * 0.25, roofZ - 0.8)], glassGlint, 0.34);
    if (isFront) {
      // Subtle wiper blades at base of windshield
      seg(g, at(uBot + 0.005, -W * 0.58, beltZ + 0.9), at(uBot + 0.005, -W * 0.05, beltZ + 1.5), 0x161b20, 0.55);
      seg(g, at(uBot + 0.005, W * 0.08, beltZ + 0.9), at(uBot + 0.005, W * 0.56, beltZ + 1.5), 0x161b20, 0.55);
    }
  };

  // Far cabin side & far windshield/rear glass
  face(g, [at(cabRear, farV * W * 0.92, beltZ), at(cabFront, farV * W * 0.92, beltZ), at(roofFront, farV * roofW, roofZ), at(roofRear, farV * roofW, roofZ)], farSideCol);
  drawCabinEnd(!frontNear);

  // Near cabin side + sculpted tinted side windows & B/C pillars
  face(g, [at(cabRear, nearV * W * 0.92, beltZ), at(cabFront, nearV * W * 0.92, beltZ), at(roofFront, nearV * roofW, roofZ), at(roofRear, nearV * roofW, roofZ)], nearSideCol);
  const winBack = v === 3 ? 0.02 : roofRear - 0.02;
  const winFront = cabFront - 0.03;
  face(g, [
    at(winBack, nearV * (W * 0.92 + 0.003), beltZ + 0.7),
    at(winFront, nearV * (W * 0.92 + 0.003), beltZ + 0.7),
    at(roofFront - 0.01, nearV * (roofW + 0.003), roofZ - 0.8),
    at(winBack + (v === 3 ? 0 : 0.04), nearV * (roofW + 0.003), roofZ - 0.8),
  ], glassDark);
  // Subtle sky reflection strip along side window top
  seg(g, at(winBack + 0.03, nearV * (roofW + 0.005), roofZ - 1.2), at(roofFront - 0.02, nearV * (roofW + 0.005), roofZ - 1.2), glassGlint, 0.7, 0.35);
  // B-pillar separating front & rear door glass
  if (v !== 3 && v !== 4) {
    seg(g, at(doorMid, nearV * (W * 0.93), beltZ + 0.5), at(doorMid - 0.01, nearV * (roofW + 0.005), roofZ - 0.5), trimCol, 1.05);
  }
  // Sculpted side wing mirror on near front door
  const mBase = at(cabFront - 0.03, nearV * (W * 0.96), beltZ + 0.9);
  const mOut = at(cabFront - 0.04, nearV * (W * 1.18), beltZ + 1.3);
  seg(g, mBase, mOut, trimCol, 0.75);
  g.ellipse(mOut[0]!, mOut[1]!, 1.35, 0.85).fill(paint);

  // Near windshield or rear window
  drawCabinEnd(frontNear);

  // 9. Roof panel with subtle specular sheen + variant-specific roof hardware
  face(g, [at(roofRear, -roofW, roofZ), at(roofFront, -roofW, roofZ), at(roofFront, roofW, roofZ), at(roofRear, roofW, roofZ)], roofCol);
  // Sunroof glass on sedans & SUVs
  if (v === 0 || v === 2) {
    face(g, [
      at(roofFront - 0.14, -roofW * 0.62, roofZ + 0.1),
      at(roofFront - 0.03, -roofW * 0.62, roofZ + 0.1),
      at(roofFront - 0.03, roofW * 0.62, roofZ + 0.1),
      at(roofFront - 0.14, roofW * 0.62, roofZ + 0.1),
    ], 0x253848, 0.75);
  }
  // Roof rails on SUV
  if (v === 2) {
    seg(g, at(roofRear + 0.03, -roofW * 0.82, roofZ + 0.7), at(roofFront - 0.03, -roofW * 0.82, roofZ + 0.7), chromeCol, 0.9);
    seg(g, at(roofRear + 0.03, roofW * 0.82, roofZ + 0.7), at(roofFront - 0.03, roofW * 0.82, roofZ + 0.7), chromeCol, 0.9);
  }
  // Utility roof rack bars on commercial van
  if (v === 3) {
    for (const ru of [-0.30, -0.10, 0.08]) {
      seg(g, at(ru, -roofW * 0.86, roofZ + 0.8), at(ru, roofW * 0.86, roofZ + 0.8), 0x454e58, 0.95);
    }
  }
  // Subtle roof edge highlight or EV cyan roof trim
  seg(g, at(roofRear + 0.02, nearV * roofW * 0.9, roofZ + 0.1), at(roofFront - 0.02, nearV * roofW * 0.9, roofZ + 0.1), electric ? 0x5bd9e8 : shade(paint, 1.32), 0.75, 0.72);
}

/**
 * Draws realistic emergency and delivery service vehicles (ambulance, police patrol SUV, delivery box truck)
 * with proper painter's order, alloy wheels, reflective markings, and sculpted LED lightbars.
 */
export function drawServiceVehicle(g: Graphics, kind: 'ambulance' | 'patrol' | 'delivery', dx = 1, dy = 0): void {
  const { at, nearV, farV, frontNear } = makeCarFrame(dx, dy);

  if (kind === 'patrol') {
    // Sleek police patrol SUV with dark tactical body, white doors, blue-red LED bar & push bumper
    drawCityCar(g, 0x1e2c3d, false, dx, dy, 2);
    // White side door livery panel
    face(g, [at(-0.18, nearV * 0.168, 3.8), at(0.14, nearV * 0.168, 3.8), at(0.14, nearV * 0.168, 9.0), at(-0.18, nearV * 0.168, 9.0)], 0xf3f5f8);
    // Crisp blue-and-yellow reflective police battenburg stripe
    seg(g, at(-0.36, nearV * 0.17, 6.2), at(0.36, nearV * 0.17, 6.2), 0x2f7ae5, 1.4);
    seg(g, at(-0.16, nearV * 0.171, 6.2), at(0.12, nearV * 0.171, 6.2), 0xf4c842, 1.1);
    // Sculpted aerodynamic roof LED lightbar (red + white center + blue)
    face(g, [at(-0.07, -0.105, 15.2), at(0.03, -0.105, 15.2), at(0.03, -0.02, 16.9), at(-0.07, -0.02, 16.9)], 0xe53935);
    face(g, [at(-0.07, -0.02, 15.2), at(0.03, -0.02, 15.2), at(0.03, 0.02, 16.9), at(-0.07, 0.02, 16.9)], 0xf0f4f8);
    face(g, [at(-0.07, 0.02, 15.2), at(0.03, 0.02, 15.2), at(0.03, 0.105, 16.9), at(-0.07, 0.105, 16.9)], 0x1e88e5);
    // Front bull-bar
    if (frontNear) {
      seg(g, at(0.44, -0.10, 3.8), at(0.44, -0.10, 8.2), 0x171a1f, 1.1);
      seg(g, at(0.44, 0.10, 3.8), at(0.44, 0.10, 8.2), 0x171a1f, 1.1);
      seg(g, at(0.44, -0.10, 7.6), at(0.44, 0.10, 7.6), 0x171a1f, 1.0);
    }
    return;
  }

  // Box-body ambulance or commercial delivery van-truck with cab + raised box module
  const isAmb = kind === 'ambulance';
  const bodyCol = isAmb ? 0xf5f7f9 : 0xdedad2;
  const cabCol = isAmb ? 0xf5f7f9 : 0x3b638a;
  const L = 0.48;
  const W = 0.175;
  const cabU = 0.14;
  const boxZ = 17.5;
  const cabZ = 15.0;
  const beltZ = 8.4;

  // Ground shadow
  face(g, [at(-L - 0.04, -W - 0.04, 0), at(L + 0.04, -W - 0.04, 0), at(L + 0.04, W + 0.04, 0), at(-L - 0.04, W + 0.04, 0)], COLORS.shadow, 0.34);

  // Far wheels
  drawWheel(g, at, -0.31, farV * (W - 0.01), 3.1, false);
  drawWheel(g, at, 0.31, farV * (W - 0.01), 3.1, false);

  // Far faces of box & cab
  face(g, [at(-L, farV * W, 3.2), at(cabU, farV * W, 3.2), at(cabU, farV * W, boxZ), at(-L, farV * W, boxZ)], shade(bodyCol, 0.72));
  face(g, [at(cabU, farV * (W * 0.94), 3.0), at(L, farV * (W * 0.94), 3.0), at(L, farV * (W * 0.94), beltZ), at(cabU + 0.18, farV * (W * 0.88), cabZ), at(cabU, farV * (W * 0.88), cabZ)], shade(cabCol, 0.7));

  const drawRearBox = (): void => {
    face(g, [at(-L, -W, 3.2), at(-L, W, 3.2), at(-L, W, boxZ), at(-L, -W, boxZ)], shade(bodyCol, frontNear ? 0.74 : 0.9));
    // Double cargo doors split & bumper step
    seg(g, at(-L - 0.005, 0, 3.6), at(-L - 0.005, 0, boxZ - 0.6), 0x454e58, 0.75);
    face(g, [at(-L - 0.02, -W * 0.96, 2.5), at(-L - 0.02, W * 0.96, 2.5), at(-L, W * 0.96, 3.9), at(-L, -W * 0.96, 3.9)], 0x2c3238);
    face(g, [at(-L - 0.008, -W * 0.88, 4.4), at(-L - 0.008, -W * 0.56, 4.4), at(-L - 0.008, -W * 0.56, 6.2), at(-L - 0.008, -W * 0.88, 6.2)], 0xd9362b);
    face(g, [at(-L - 0.008, W * 0.56, 4.4), at(-L - 0.008, W * 0.88, 4.4), at(-L - 0.008, W * 0.88, 6.2), at(-L - 0.008, W * 0.56, 6.2)], 0xd9362b);
    if (isAmb) {
      seg(g, at(-L - 0.008, -W * 0.84, 9.2), at(-L - 0.008, W * 0.84, 9.2), 0xd83232, 2.1);
    }
  };

  const drawFrontCab = (): void => {
    face(g, [at(L, -W * 0.94, 3.0), at(L, W * 0.94, 3.0), at(L, W * 0.94, beltZ), at(L, -W * 0.94, beltZ)], shade(cabCol, frontNear ? 0.98 : 0.76));
    face(g, [at(L, -W * 0.55, 4.0), at(L, W * 0.55, 4.0), at(L, W * 0.55, beltZ - 1.2), at(L, -W * 0.55, beltZ - 1.2)], 0x1e242b);
    face(g, [at(L + 0.01, -W * 0.9, 5.2), at(L + 0.01, -W * 0.58, 5.2), at(L + 0.01, -W * 0.58, 7.0), at(L + 0.01, -W * 0.9, 7.0)], 0xfff4cc);
    face(g, [at(L + 0.01, W * 0.58, 5.2), at(L + 0.01, W * 0.9, 5.2), at(L + 0.01, W * 0.9, 7.0), at(L + 0.01, W * 0.58, 7.0)], 0xfff4cc);
    // Sloped front cab windshield
    face(g, [at(L - 0.02, -W * 0.88, beltZ), at(L - 0.02, W * 0.88, beltZ), at(cabU + 0.16, W * 0.82, cabZ - 0.6), at(cabU + 0.16, -W * 0.82, cabZ - 0.6)], 0x2b4a62);
    face(g, [at(L - 0.02, -W * 0.45, beltZ + 0.4), at(L - 0.02, -W * 0.05, beltZ + 0.4), at(cabU + 0.16, W * 0.15, cabZ - 0.9), at(cabU + 0.16, -W * 0.2, cabZ - 0.9)], 0x9cd0ea, 0.34);
  };

  if (frontNear) drawRearBox();
  else drawFrontCab();

  // Near-side box & cab panels
  const sideShade = nearV > 0 ? 0.94 : 0.84;
  face(g, [at(-L, nearV * W, 3.2), at(cabU, nearV * W, 3.2), at(cabU, nearV * W, boxZ), at(-L, nearV * W, boxZ)], shade(bodyCol, sideShade));
  face(g, [at(cabU, nearV * (W * 0.95), 3.0), at(L, nearV * (W * 0.95), 3.0), at(L, nearV * (W * 0.95), beltZ), at(cabU + 0.16, nearV * (W * 0.88), cabZ), at(cabU, nearV * (W * 0.88), cabZ)], shade(cabCol, sideShade));
  // Cab side window
  face(g, [at(cabU + 0.04, nearV * (W * 0.95 + 0.004), beltZ + 0.5), at(L - 0.06, nearV * (W * 0.95 + 0.004), beltZ + 0.5), at(cabU + 0.16, nearV * (W * 0.89), cabZ - 0.8), at(cabU + 0.04, nearV * (W * 0.89), cabZ - 0.8)], 0x22384c);

  // Livery stripes & emblems on near side
  if (isAmb) {
    seg(g, at(-L + 0.03, nearV * (W + 0.005), 8.2), at(L - 0.04, nearV * (W + 0.005), 8.2), 0xd83232, 2.2);
    seg(g, at(-L + 0.03, nearV * (W + 0.005), 10.6), at(cabU - 0.02, nearV * (W + 0.005), 10.6), 0x1e6fd9, 1.1);
    // Bold medical cross on box side
    const cx = -0.17, cz = 13.5;
    seg(g, at(cx - 0.075, nearV * (W + 0.006), cz), at(cx + 0.075, nearV * (W + 0.006), cz), 0xd83232, 2.2);
    seg(g, at(cx, nearV * (W + 0.006), cz - 2.2), at(cx, nearV * (W + 0.006), cz + 2.2), 0xd83232, 2.2);
  } else {
    // Delivery logistics blue & amber livery stripe
    seg(g, at(-L + 0.04, nearV * (W + 0.005), 9.4), at(cabU - 0.03, nearV * (W + 0.005), 9.4), 0x2d6296, 2.4);
    seg(g, at(-L + 0.04, nearV * (W + 0.005), 11.4), at(cabU - 0.03, nearV * (W + 0.005), 11.4), 0xe8a838, 1.1);
  }

  if (frontNear) drawFrontCab();
  else drawRearBox();

  // Near-side wheels
  drawWheel(g, at, -0.31, nearV * (W + 0.004), 3.25, true);
  drawWheel(g, at, 0.31, nearV * (W + 0.004), 3.25, true);

  // Roof surfaces & emergency lightbars
  face(g, [at(-L, -W, boxZ), at(cabU, -W, boxZ), at(cabU, W, boxZ), at(-L, W, boxZ)], shade(bodyCol, 1.1));
  face(g, [at(cabU, -W * 0.88, cabZ), at(cabU + 0.16, -W * 0.84, cabZ), at(cabU + 0.16, W * 0.84, cabZ), at(cabU, W * 0.88, cabZ)], shade(cabCol, 1.14));
  if (isAmb) {
    face(g, [at(cabU + 0.04, -0.11, cabZ + 0.4), at(cabU + 0.14, -0.11, cabZ + 0.4), at(cabU + 0.14, 0.11, cabZ + 2.2), at(cabU + 0.04, 0.11, cabZ + 2.2)], 0x2584f4);
    face(g, [at(-L + 0.03, -0.09, boxZ + 0.2), at(-L + 0.11, -0.09, boxZ + 0.2), at(-L + 0.11, 0.09, boxZ + 1.8), at(-L + 0.03, 0.09, boxZ + 1.8)], 0x2584f4);
  }
}

/**
 * Red fire engine with sculpted forward cab, metallic equipment shutters, twin beacons,
 * and an extendable silver aerial ladder with rungs mounted along the roof.
 */
export function drawFireTruck(g: Graphics, dx = 1, dy = 0, flash = false): void {
  const { at, nearV, farV, frontNear } = makeCarFrame(dx, dy);
  const L = 0.56, W = 0.185, H = 18.2;
  const red = 0xc92c28;
  const redSide = nearV > 0 ? 0xb52420 : 0x9b1e1b;

  // Ground shadow
  face(g, [at(-L - 0.05, -W - 0.04, 0), at(L + 0.05, -W - 0.04, 0), at(L + 0.05, W + 0.04, 0), at(-L - 0.05, W + 0.04, 0)], COLORS.shadow, 0.36);

  // Far wheels (3 axles)
  for (const wu of [-0.36, -0.16, 0.36]) drawWheel(g, at, wu, farV * (W - 0.01), 3.3, false);

  // Far body side
  face(g, [at(-L, farV * W, 3.2), at(L, farV * W, 3.2), at(L, farV * W, H), at(-L, farV * W, H)], 0x801a17);

  const drawEnd = (isFront: boolean): void => {
    const u = isFront ? L : -L;
    face(g, [at(u, -W, 3.2), at(u, W, 3.2), at(u, W, H), at(u, -W, H)], isFront ? 0xbd2622 : 0x8f1d1a);
    if (isFront) {
      // Wide windshield, chrome grille, twin headlights & bumper
      face(g, [at(u + 0.008, -W * 0.86, 9.6), at(u + 0.008, W * 0.86, 9.6), at(u + 0.008, W * 0.84, H - 1.6), at(u + 0.008, -W * 0.84, H - 1.6)], 0x223c52);
      face(g, [at(u + 0.008, -W * 0.52, 4.4), at(u + 0.008, W * 0.52, 4.4), at(u + 0.008, W * 0.52, 8.2), at(u + 0.008, -W * 0.52, 8.2)], 0xd4dce2);
      face(g, [at(u + 0.012, -W * 0.90, 5.2), at(u + 0.012, -W * 0.58, 5.2), at(u + 0.012, -W * 0.58, 7.2), at(u + 0.012, -W * 0.90, 7.2)], 0xfff5c8);
      face(g, [at(u + 0.012, W * 0.58, 5.2), at(u + 0.012, W * 0.90, 5.2), at(u + 0.012, W * 0.90, 7.2), at(u + 0.012, W * 0.58, 7.2)], 0xfff5c8);
    } else {
      // Rear chevron warning stripes & pump bay
      face(g, [at(u - 0.008, -W * 0.85, 4.2), at(u - 0.008, W * 0.85, 4.2), at(u - 0.008, W * 0.85, 7.4), at(u - 0.008, -W * 0.85, 7.4)], 0xf4c842);
      seg(g, at(u - 0.01, -W * 0.7, 4.4), at(u - 0.01, -W * 0.3, 7.2), red, 1.4);
      seg(g, at(u - 0.01, W * 0.7, 4.4), at(u - 0.01, W * 0.3, 7.2), red, 1.4);
    }
  };

  drawEnd(!frontNear);

  // Near body side with metallic roller equipment shutters & crisp white stripe
  face(g, [at(-L, nearV * W, 3.2), at(L, nearV * W, 3.2), at(L, nearV * W, H), at(-L, nearV * W, H)], redSide);
  for (const [u0, u1] of [[-0.48, -0.22], [-0.18, 0.08]] as const) {
    face(g, [at(u0, nearV * (W + 0.004), 5.6), at(u1, nearV * (W + 0.004), 5.6), at(u1, nearV * (W + 0.004), H - 2.6), at(u0, nearV * (W + 0.004), H - 2.6)], 0xb9c3cc);
    for (const rz of [8.0, 10.6, 13.2]) {
      seg(g, at(u0 + 0.01, nearV * (W + 0.006), rz), at(u1 - 0.01, nearV * (W + 0.006), rz), 0x7b8691, 0.65);
    }
  }
  // Crew cab window
  face(g, [at(0.18, nearV * (W + 0.004), 10.2), at(L - 0.04, nearV * (W + 0.004), 10.2), at(L - 0.04, nearV * (W + 0.004), H - 1.8), at(0.18, nearV * (W + 0.004), H - 1.8)], 0x223c52);
  seg(g, at(-L + 0.02, nearV * (W + 0.005), 8.2), at(L - 0.02, nearV * (W + 0.005), 8.2), 0xf6f7f9, 2.0);

  drawEnd(frontNear);

  // Near wheels (3 axles with metallic rims)
  for (const wu of [-0.36, -0.16, 0.36]) drawWheel(g, at, wu, nearV * (W + 0.005), 3.4, true);

  // Roof deck + aerial ladder with rungs + flashing LED beacon bar
  face(g, [at(-L, -W, H), at(L, -W, H), at(L, W, H), at(-L, W, H)], 0xdc3b36);
  const railA = [at(-0.50, -0.075, H + 2.4), at(0.28, -0.075, H + 2.4)];
  const railB = [at(-0.50, 0.075, H + 2.4), at(0.28, 0.075, H + 2.4)];
  seg(g, railA[0]!, railA[1]!, 0xe8eef4, 1.35);
  seg(g, railB[0]!, railB[1]!, 0xd0d8e0, 1.35);
  for (let i = 0; i < 6; i++) {
    const u = -0.44 + i * 0.13;
    seg(g, at(u, -0.075, H + 2.4), at(u, 0.075, H + 2.4), 0xcad3dc, 0.85);
  }
  const beaconL = flash ? 0x3b82f6 : 0xff3b30;
  const beaconR = flash ? 0xff3b30 : 0x3b82f6;
  face(g, [at(0.36, -0.12, H + 0.4), at(0.46, -0.12, H + 0.4), at(0.46, -0.01, H + 2.5), at(0.36, -0.01, H + 2.5)], beaconL);
  face(g, [at(0.36, 0.01, H + 0.4), at(0.46, 0.01, H + 0.4), at(0.46, 0.12, H + 2.5), at(0.36, 0.12, H + 2.5)], beaconR);
}

/**
 * Football supporter in realistic sculpted proportions wearing club jersey & scarf,
 * waving a club flag and carrying a match-day flare.
 */
export function drawFootballSupporter(g: Graphics, match: MatchDay, index: number): void {
  const skin = [0xf0c7a6, 0xd8a078, 0xe8b894, 0x9b654a][index % 4]!;
  const hair = [0x261f1b, 0x5c3e26, 0x9c743c, 0x1e2228][(index + 1) % 4]!;
  const swing = index % 2 === 0 ? 1 : -1;
  g.ellipse(0.4, 0.2, 4.4, 1.8).fill({ color: COLORS.shadow, alpha: 0.26 });

  // Tapered jeans & sneakers
  g.moveTo(-1.4, -4.6).lineTo(-1.6 + swing * 0.5, -0.7).stroke({ color: 0x2d3748, width: 2.0, cap: 'round' });
  g.moveTo(1.4, -4.6).lineTo(1.6 - swing * 0.5, -0.7).stroke({ color: 0x1f2836, width: 2.0, cap: 'round' });
  g.ellipse(-1.4 + swing * 0.5, -0.4, 1.45, 0.7).fill(0xf2f4f7);
  g.ellipse(1.8 - swing * 0.5, -0.4, 1.45, 0.7).fill(0xf2f4f7);

  // Sculpted club jersey with vertical stripe & side shadow
  g.poly([-3.2, -4.4, 3.2, -4.4, 2.9, -10.8, -2.9, -10.8]).fill(match.jersey);
  g.rect(-1.05, -10.8, 2.1, 6.4).fill(match.stripe);
  g.poly([0.5, -4.4, 3.2, -4.4, 2.9, -10.8, 0.6, -10.8]).fill({ color: 0x101820, alpha: 0.2 });

  // Club scarf draped across neck with fluttering ends
  g.roundRect(-2.6, -11.4, 5.2, 1.5, 0.6).fill(match.stripe);
  g.poly([-2.2, -10.2, -1.0, -10.2, -1.5, -6.2, -2.6, -6.5]).fill(match.jersey);
  g.poly([-2.4, -7.8, -1.2, -7.8, -1.3, -6.7, -2.5, -6.9]).fill(match.stripe);

  // Raised arms (left waving flag, right holding flare)
  g.moveTo(-2.8, -9.8).lineTo(-5.0, -13.6 + swing).stroke({ color: match.jersey, width: 1.7, cap: 'round' });
  g.circle(-5.1, -13.9 + swing, 0.75).fill(skin);
  g.moveTo(2.8, -9.8).lineTo(4.9, -14.2 - swing * 0.6).stroke({ color: match.jersey, width: 1.7, cap: 'round' });
  g.circle(5.0, -14.5 - swing * 0.6, 0.75).fill(skin);

  // Head, hair & cheerful expression
  g.ellipse(0, -13.3, 2.5, 2.9).fill(skin);
  g.ellipse(-0.3, -15.0, 2.6, 1.4).fill(hair);
  g.circle(0.9, -13.3, 0.34).fill(0x281e18);
  g.circle(-0.8, -13.3, 0.34).fill(0x281e18);

  // Waving club flag on wooden pole
  const poleX = -5.1;
  g.moveTo(poleX, -13.6 + swing).lineTo(poleX - 1.4, -29.5 + swing).stroke({ color: 0x4b3828, width: 1.25 });
  g.poly([poleX - 1.4, -29.5 + swing, poleX - 12.2, -27.2 + swing, poleX - 11.4, -21.0 + swing, poleX - 0.8, -22.8 + swing]).fill(match.jersey);
  g.poly([poleX - 1.2, -26.8 + swing, poleX - 11.9, -24.8 + swing, poleX - 11.6, -22.4 + swing, poleX - 1.0, -24.2 + swing]).fill(match.stripe);

  // Handheld torch / flare stick
  g.moveTo(5.0, -14.4 - swing * 0.6).lineTo(6.3, -18.8 - swing * 0.6).stroke({ color: 0x3b3532, width: 1.45, cap: 'round' });
}

/** Animated glowing match-day flare flame, sparks & warm halo drawn on top of a supporter. */
export function drawSupporterFlare(g: Graphics, timeMs: number, phase: number, primary: number, secondary: number): void {
  g.clear();
  const flicker = Math.sin(timeMs / 55 + phase * 3) * 0.25 + 0.85;
  const sway = Math.sin(timeMs / 130 + phase) * 1.4;
  const fx = 6.3;
  const fy = -19.2;
  g.circle(fx, fy, 9.5 * flicker).fill({ color: primary, alpha: 0.22 });
  g.circle(fx, fy - 1, 5.2 * flicker).fill({ color: secondary, alpha: 0.44 });
  g.circle(fx, fy - 1.5, 2.8 * flicker).fill({ color: 0xfff8d6, alpha: 0.95 });
  g.circle(fx + sway * 1.3, fy - 6.5, 1.1).fill({ color: 0xffe49c, alpha: 0.85 });
  g.circle(fx - sway, fy - 9.2, 0.85).fill({ color: 0xffffff, alpha: 0.72 });
  g.ellipse(fx + sway * 1.5, fy - 11.8, 4.4, 2.7).fill({ color: primary, alpha: 0.3 });
  g.ellipse(fx + sway * 2.1, fy - 16.5, 5.6, 3.3).fill({ color: secondary, alpha: 0.22 });
}