import type { Graphics } from 'pixi.js';
import { COLORS } from './palette';
import { shade } from './iso';

/**
 * Animated townspeople walking the streets: men, women, elders and children with
 * realistic proportions, sculpted shaded garments, articulated limbs, varied
 * hairstyles/headwear, and detailed everyday props (animated breed dogs on leashes,
 * baby strollers, multi-rib umbrellas, coffee cups, shopping bags, phones, backpacks).
 * Feet sit at (0, 0); scaled with PERSON_SCALE at the caller.
 */

export type PedKind = 'man' | 'woman' | 'elder' | 'child';
export type PedExtra = 'none' | 'bag' | 'backpack' | 'briefcase' | 'umbrella' | 'dog' | 'phone' | 'coffee' | 'pram' | 'cane';

export interface PedLook {
  kind: PedKind;
  /** True for women and girls (drives coat/dress cut, hair length and palette). */
  woman?: boolean;
  skin: number;
  hair: number;
  /** Top / coat / jacket colour. */
  top: number;
  trouser: number;
  /** Held or accompanying accessory. */
  extra: PedExtra;
  hat: boolean;
  /** Scarf colour (optional, adds layered neckline detail). */
  scarf?: number;
  /** Dog breed variant (0: golden, 1: shepherd, 2: spotted terrier, 3: black lab). */
  dogBreed?: number;
}

const SKINS = [0xf2cbb0, 0xe8b896, 0xd8a078, 0xc3845d, 0x9b654a, 0xf6d8c2];
const HAIRS = [0x26201d, 0x4b3424, 0x7b5436, 0xb88b4a, 0x8e472d, 0x1e2228];
const COATS = [0x2f5378, 0x9c3e36, 0x3b664b, 0x6f5578, 0xc99640, 0x454f5e, 0x8a5b3e, 0x386a72, 0x6c424c, 0xd6cfc2, 0x2a3b4c, 0xa85d3c];
const TROUSERS = [0x2c3645, 0x3c434d, 0x4d4136, 0x262b33, 0x4b5563, 0x5c4f41];
const SCARVES = [0xb93838, 0xd8a848, 0x3a6e82, 0xe8e2d5, 0x4d7353, 0x7e4c68];

const pick = <T,>(a: readonly T[], r: () => number): T => a[Math.floor(r() * a.length)]!;

/** Builds a varied townsperson; rain hands out umbrellas, age/sex match the citizen roster. */
export function randomPedLook(r: () => number, rain = false, who?: { kind?: PedKind; woman?: boolean }): PedLook {
  const roll = r();
  const kind: PedKind = who?.kind ?? (roll < 0.14 ? 'child' : roll < 0.28 ? 'elder' : roll < 0.64 ? 'woman' : 'man');
  const woman = who?.woman ?? (kind === 'woman' || (kind !== 'man' && r() < 0.5));
  let extra: PedExtra = 'none';
  if (rain && r() < 0.72) extra = 'umbrella';
  else if (kind === 'elder') extra = r() < 0.45 ? 'cane' : r() < 0.7 ? 'bag' : 'none';
  else if (kind === 'child') extra = r() < 0.6 ? 'backpack' : 'none';
  else {
    const p = r();
    if (p < 0.14) extra = 'dog';
    else if (p < 0.25) extra = 'bag';
    else if (p < 0.36) extra = 'backpack';
    else if (p < 0.46) extra = 'phone';
    else if (p < 0.56) extra = 'coffee';
    else if (p < 0.66) extra = kind === 'man' ? 'briefcase' : 'pram';
  }
  const hasScarf = r() < 0.32;
  return {
    kind,
    woman,
    skin: pick(SKINS, r),
    hair: kind === 'elder' ? (r() < 0.72 ? 0xd2d6dc : 0x9aa0a8) : pick(HAIRS, r),
    top: pick(COATS, r),
    trouser: pick(TROUSERS, r),
    extra,
    hat: r() < (kind === 'elder' ? 0.38 : 0.22),
    scarf: hasScarf ? pick(SCARVES, r) : undefined,
    dogBreed: Math.floor(r() * 4),
  };
}

/** Number of stride frames in one full walk cycle. */
export const WALK_FRAMES = 8;

/** Draws a realistic small-to-medium dog trotting beside its owner. */
function drawLeashedDog(
  g: Graphics,
  dx: number,
  phase: number,
  mirror: number,
  breed: number,
): void {
  const palettes = [
    { coat: 0xc99654, belly: 0xe6c896, ear: 0x9d6c34, spot: 0xb07c3c, collar: 0xc63832 }, // golden retriever
    { coat: 0x7d654e, belly: 0xc9b498, ear: 0x3b2e24, spot: 0x3a2e25, collar: 0x2c6ba0 }, // shepherd
    { coat: 0xebe8e0, belly: 0xf7f5f0, ear: 0x4b382c, spot: 0x5c4230, collar: 0xc9483b }, // spotted terrier
    { coat: 0x36393f, belly: 0x4c5159, ear: 0x23252a, spot: 0x282b30, collar: 0xd99b2a }, // black lab
  ];
  const pal = palettes[breed % palettes.length]!;
  const X = (v: number): number => (dx + v) * mirror;
  const trot = Math.sin(phase * 1.5);
  const bounce = Math.abs(Math.cos(phase * 1.5)) * 0.45;

  // Ground shadow under dog
  g.ellipse(X(0), 0.2, 4.4, 1.5).fill({ color: COLORS.shadow, alpha: 0.22 });

  // Far legs (back-far, front-far)
  const leg = (ox: number, swing: number, color: number): void => {
    const hipX = X(ox), hipY = -3.4 - bounce;
    const kneeX = X(ox + swing * 0.55), kneeY = -1.7 - bounce * 0.5;
    const pawX = X(ox + swing * 1.05), pawY = -0.2 - Math.max(0, swing * 0.4);
    g.moveTo(hipX, hipY).lineTo(kneeX, kneeY).lineTo(pawX, pawY)
      .stroke({ color, width: 1.05, cap: 'round', join: 'round' });
    g.circle(pawX, pawY, 0.5).fill(shade(color, 0.85));
  };
  leg(-2.1, -trot * 1.25, shade(pal.coat, 0.72));
  leg(1.9, trot * 1.25, shade(pal.coat, 0.72));

  // Wagging tail
  const wag = Math.sin(phase * 3.2) * 0.9;
  g.moveTo(X(-3.1), -4.1 - bounce)
    .quadraticCurveTo(X(-4.6), -5.6 - bounce + wag * 0.4, X(-5.0), -6.8 - bounce + wag)
    .stroke({ color: pal.coat, width: 1.05, cap: 'round' });

  // Muscular body: deep chest + tucked waist + rounded haunch
  g.poly([
    X(-3.3), -4.3 - bounce,
    X(-1.4), -5.0 - bounce,
    X(1.6), -5.2 - bounce,
    X(3.0), -4.3 - bounce,
    X(2.4), -2.6 - bounce,
    X(0.0), -2.9 - bounce,
    X(-2.5), -2.8 - bounce,
  ]).fill(pal.coat);
  g.ellipse(X(0.5), -3.2 - bounce, 2.1, 0.9).fill({ color: pal.belly, alpha: 0.78 });
  g.ellipse(X(-0.6), -4.5 - bounce, 1.5, 0.75).fill({ color: pal.spot, alpha: 0.55 });

  // Near legs (back-near, front-near)
  leg(-2.2, trot * 1.35, pal.coat);
  leg(1.8, -trot * 1.35, pal.coat);

  // Arched neck & collar
  g.poly([
    X(1.5), -4.7 - bounce,
    X(3.0), -4.2 - bounce,
    X(3.8), -6.0 - bounce,
    X(2.4), -6.4 - bounce,
  ]).fill(pal.coat);
  g.moveTo(X(2.2), -5.5 - bounce).lineTo(X(3.5), -5.0 - bounce)
    .stroke({ color: pal.collar, width: 1.05, cap: 'round' });

  // Sculpted dog head, snout, nose, eye & ear
  const hx = X(3.6), hy = -6.5 - bounce;
  g.ellipse(hx, hy, 1.45, 1.15).fill(pal.coat);
  g.poly([
    X(4.4), hy - 0.55,
    X(5.9), hy - 0.15,
    X(5.7), hy + 0.65,
    X(4.2), hy + 0.75,
  ]).fill(shade(pal.coat, 0.94));
  g.circle(X(5.85), hy - 0.05, 0.36).fill(0x1b1a19);
  g.circle(X(4.1), hy - 0.35, 0.25).fill(0x1f1916);
  if (breed === 1) {
    g.poly([X(2.8), hy - 0.7, X(3.3), hy - 2.2, X(3.9), hy - 0.8]).fill(pal.ear);
  } else {
    g.ellipse(X(2.85), hy + 0.25, 0.7, 1.15).fill(pal.ear);
  }
}

/**
 * Draws a lifelike shaded pedestrian at stride `frame` (0..7) moving along tile step (dx, dy).
 * Sculpted limbs with knee bends, tailored garments with collars/folds, hairstyles, and rich props.
 */
export function drawPedestrian(g: Graphics, look: PedLook, frame: number, dx = 0, dy = 0): void {
  g.clear();
  const s = look.kind === 'child' ? 0.72 : look.kind === 'elder' ? 0.94 : 1;
  const moving = dx !== 0 || dy !== 0;
  const mirror = dx - dy < 0 ? -1 : 1;
  const back = moving && dx + dy < 0;
  const phase = ((frame % WALK_FRAMES) / WALK_FRAMES) * Math.PI * 2;
  const stride = moving ? Math.sin(phase) * 2.15 * s : 0;
  const swing = moving ? Math.sin(phase) * 1.85 * s : 0;
  const liftA = moving ? Math.max(0, Math.cos(phase)) * 0.7 * s : 0;
  const liftB = moving ? Math.max(0, -Math.cos(phase)) * 0.7 * s : 0;
  const bob = moving ? Math.abs(Math.cos(phase)) * 0.45 * s : 0;
  const stoop = look.kind === 'elder' ? 0.85 : 0;
  const isDress = !!(look.woman && look.kind !== 'man' && (look.top & 1) === 1);
  const X = (x: number): number => x * s * mirror;
  const Y = (y: number): number => y * s - bob;

  // Soft elliptical contact shadow
  g.ellipse(0, 0.2, 3.8 * s, 1.55 * s).fill({ color: COLORS.shadow, alpha: 0.28 });

  // Detailed dog on a natural curved leash
  if (look.extra === 'dog') {
    const dogOffset = 7.4;
    g.moveTo(X(1.7), Y(-9.8))
      .quadraticCurveTo(X(4.4), Y(-6.8), X(dogOffset + 2.6), Y(-5.2))
      .stroke({ color: 0x5c422c, width: 0.65, alpha: 0.9 });
    drawLeashedDog(g, dogOffset * s, phase, mirror, look.dogBreed ?? 0);
  }

  // Detailed baby stroller / pram
  if (look.extra === 'pram') {
    const px = X(4.4);
    g.ellipse(px, 0.2, 3.6 * s, 1.3 * s).fill({ color: COLORS.shadow, alpha: 0.22 });
    for (const wx of [px - 1.9 * mirror * s, px + 2.0 * mirror * s]) {
      g.circle(wx, -1.2 * s, 1.25 * s).fill(0x23282e);
      g.circle(wx, -1.2 * s, 0.55 * s).fill(0xd0d6dc);
    }
    g.moveTo(X(1.6), Y(-9.6)).lineTo(X(2.9), Y(-7.8)).lineTo(px - 1.8 * mirror * s, -1.5 * s)
      .stroke({ color: 0x626b75, width: 0.9 * s, cap: 'round' });
    g.moveTo(px - 1.8 * mirror * s, -2.5 * s).lineTo(px + 2.0 * mirror * s, -1.5 * s)
      .stroke({ color: 0x626b75, width: 0.85 * s });
    g.roundRect(px - 2.6 * s, Y(-7.2), 5.2 * s, 3.4 * s, 1.2 * s).fill(0x3b5875);
    g.roundRect(px - 2.3 * s, Y(-6.8), 4.6 * s, 1.1 * s, 0.5 * s).fill(0x4f7192);
    g.poly([
      px - 2.5 * mirror * s, Y(-7.0),
      px - 2.2 * mirror * s, Y(-9.6),
      px + 0.4 * mirror * s, Y(-9.8),
      px + 0.9 * mirror * s, Y(-7.0),
    ]).fill(0x2c4259);
    g.circle(px + 0.9 * mirror * s, Y(-7.6), 0.95 * s).fill(look.skin);
    g.ellipse(px + 0.7 * mirror * s, Y(-8.1), 0.9 * s, 0.55 * s).fill(0xf0d78c);
  }

  // Sculpted articulated legs (thigh + calf + realistic shoe with pale sole)
  const drawLeg = (hipOff: number, sign: number, lift: number, cloth: number): void => {
    const hipX = X(hipOff);
    const hipY = Y(-9.0);
    const footX = hipX + stride * sign * mirror * 0.65;
    const footY = Y(-0.7) - lift;
    const kneeX = (hipX + footX) * 0.5 + (moving ? Math.max(0, stride * sign) * 0.32 * mirror : 0);
    const kneeY = Y(-4.6) - lift * 0.4;
    const legCol = isDress ? look.skin : cloth;
    g.moveTo(hipX, hipY).lineTo(kneeX, kneeY)
      .stroke({ color: legCol, width: (isDress ? 1.25 : 1.75) * s, cap: 'round' });
    g.moveTo(kneeX, kneeY).lineTo(footX, footY)
      .stroke({ color: shade(legCol, 0.92), width: (isDress ? 1.05 : 1.45) * s, cap: 'round' });
    const shoeCol = look.kind === 'child' ? 0x3b5978 : 0x2a2420;
    g.ellipse(footX + mirror * 0.45 * s, footY + 0.25 * s, 1.35 * s, 0.65 * s).fill(shoeCol);
    g.moveTo(footX - 0.65 * s, footY + 0.65 * s).lineTo(footX + 1.45 * mirror * s, footY + 0.65 * s)
      .stroke({ color: 0xd9dde0, width: 0.35 * s });
  };
  drawLeg(-0.85, 1, liftA, shade(look.trouser, 0.78));
  drawLeg(0.85, -1, liftB, look.trouser);

  // Far arm behind torso
  const drawArm = (sx: number, sy: number, ex: number, ey: number, hx: number, hy: number, sleeveCol: number): void => {
    g.moveTo(X(sx), Y(sy)).lineTo(X(ex), Y(ey))
      .stroke({ color: sleeveCol, width: 1.3 * s, cap: 'round' });
    g.moveTo(X(ex), Y(ey)).lineTo(X(hx), Y(hy))
      .stroke({ color: shade(sleeveCol, 0.94), width: 1.08 * s, cap: 'round' });
    g.circle(X(hx), Y(hy), 0.6 * s).fill(look.skin);
  };
  const backHandY = look.extra === 'umbrella' ? -13.6 : -9.0;
  drawArm(-1.75, -14.3, -2.0 - swing * 0.28, -11.7, -1.85 - swing * 0.62, backHandY, shade(look.top, 0.78));

  // Backpack behind shoulders when seen from front
  if (look.extra === 'backpack' && !back) {
    g.roundRect(X(-2.6) - (mirror < 0 ? 0 : 1.5 * s), Y(-14.6), 1.6 * s, 4.4 * s, 0.65 * s).fill(0x5d4633);
    g.roundRect(X(-2.5) - (mirror < 0 ? 0 : 1.2 * s), Y(-13.8), 1.1 * s, 1.8 * s, 0.35 * s).fill(0x765a42);
  }

  // Sculpted torso: tailored coat / jacket / dress with waist taper, side shading, collar & belt
  const coatDark = shade(look.top, 0.76);
  const coatLit = shade(look.top, 1.12);
  const shoulderW = look.woman ? 1.85 : 2.15;
  const waistW = look.woman ? 1.55 : 1.85;
  const hemW = isDress ? 2.85 : look.woman ? 2.15 : 1.95;
  const hemY = isDress ? -5.8 : -8.5;
  g.poly([
    X(-hemW), Y(hemY),
    X(hemW), Y(hemY),
    X(waistW), Y(-11.0),
    X(shoulderW), Y(-14.7),
    X(-shoulderW), Y(-14.7),
    X(-waistW), Y(-11.0),
  ]).fill(look.top);
  g.poly([
    X(0.35), Y(hemY),
    X(hemW), Y(hemY),
    X(waistW), Y(-11.0),
    X(shoulderW), Y(-14.7),
    X(0.45), Y(-14.7),
  ]).fill({ color: 0x101820, alpha: 0.2 });
  g.poly([
    X(-shoulderW + 0.15), Y(-14.6),
    X(-0.2), Y(-14.6),
    X(-0.35), Y(-11.2),
    X(-waistW + 0.2), Y(-11.2),
  ]).fill({ color: coatLit, alpha: 0.32 });

  if (!back) {
    g.poly([X(-0.7), Y(-14.8), X(0.7), Y(-14.8), X(0), Y(-13.0)]).fill(0xeef0f2);
    g.moveTo(X(0), Y(-13.0)).lineTo(X(0), Y(hemY + 0.5))
      .stroke({ color: coatDark, width: 0.45 * s, alpha: 0.7 });
    if (!isDress) {
      g.moveTo(X(-waistW), Y(-9.4)).lineTo(X(waistW), Y(-9.4))
        .stroke({ color: 0x26211d, width: 0.75 * s });
      g.rect(X(-0.35), Y(-9.75), 0.7 * s, 0.7 * s).fill(0xcab176);
    } else {
      g.moveTo(X(-1.1), Y(-9.2)).lineTo(X(-1.5), Y(hemY))
        .moveTo(X(0.9), Y(-9.2)).lineTo(X(1.3), Y(hemY))
        .stroke({ color: coatDark, width: 0.45 * s, alpha: 0.5 });
    }
  } else if (look.extra === 'backpack') {
    const bx = X(-1.7) - (mirror < 0 ? 3.4 * s : 0);
    g.roundRect(bx, Y(-14.8), 3.4 * s, 4.9 * s, 0.8 * s).fill(0x5d4633);
    g.roundRect(bx + 0.45 * s, Y(-12.2), 2.5 * s, 1.8 * s, 0.45 * s).fill(0x755940);
    g.moveTo(bx + 0.5 * s, Y(-13.8)).lineTo(bx + 2.9 * s, Y(-13.8))
      .stroke({ color: 0xd0b892, width: 0.45 * s });
  }

  if (look.scarf) {
    g.roundRect(X(-1.45), Y(-15.3), 2.9 * s, 1.15 * s, 0.55 * s).fill(look.scarf);
    if (!back) {
      g.poly([X(0.35), Y(-14.4), X(1.2), Y(-14.4), X(1.35), Y(-11.8), X(0.55), Y(-11.9)]).fill(shade(look.scarf, 0.9));
    }
  }

  // Near arm + handheld props
  const raised = look.extra === 'phone' || look.extra === 'coffee' || look.extra === 'pram';
  const handX = raised ? 2.1 : 1.7 + swing * 0.6;
  const handY = look.extra === 'phone' ? -12.3 : look.extra === 'coffee' ? -11.5 : look.extra === 'pram' ? -9.8 : -9.0;
  const elbowX = raised ? 2.3 : 1.9 + swing * 0.25;
  const elbowY = raised ? -11.9 : -11.6;
  drawArm(1.75, -14.3, elbowX, elbowY, handX, handY, look.top);

  if (look.extra === 'bag') {
    const bx = X(handX) - 1.35 * s;
    g.roundRect(bx, Y(handY + 0.7), 2.7 * s, 3.2 * s, 0.4 * s).fill(0xd99e4b);
    g.rect(bx + 1.6 * s, Y(handY + 0.7), 1.1 * s, 3.2 * s).fill(0xbe8436);
    g.moveTo(X(handX) - 0.6 * s, Y(handY + 0.7)).quadraticCurveTo(X(handX), Y(handY - 0.8), X(handX) + 0.6 * s, Y(handY + 0.7))
      .stroke({ color: 0x5c3c20, width: 0.45 * s });
  } else if (look.extra === 'briefcase') {
    const bx = X(handX) - 1.9 * s;
    g.roundRect(bx, Y(handY + 0.6), 3.8 * s, 2.7 * s, 0.4 * s).fill(0x4b3320);
    g.rect(bx + 0.4 * s, Y(handY + 1.3), 3.0 * s, 0.35 * s).fill(0x362415);
    g.circle(X(handX), Y(handY + 1.5), 0.35 * s).fill(0xd6b45c);
  } else if (look.extra === 'phone') {
    g.roundRect(X(handX) - 0.45 * s, Y(handY - 1.4), 1.0 * s, 1.55 * s, 0.22 * s).fill(0x1f242c);
    g.rect(X(handX) - 0.32 * s, Y(handY - 1.2), 0.72 * s, 1.15 * s).fill(0x9bd7ff);
  } else if (look.extra === 'coffee') {
    g.poly([X(handX) - 0.55 * s, Y(handY - 1.4), X(handX) + 0.55 * s, Y(handY - 1.4), X(handX) + 0.4 * s, Y(handY + 0.2), X(handX) - 0.4 * s, Y(handY + 0.2)]).fill(0xf3eee6);
    g.rect(X(handX) - 0.48 * s, Y(handY - 0.9), 0.96 * s, 0.55 * s).fill(0xa97c52);
    g.rect(X(handX) - 0.62 * s, Y(handY - 1.65), 1.24 * s, 0.32 * s).fill(0x2d2a28);
  } else if (look.extra === 'cane') {
    g.moveTo(X(handX), Y(handY - 0.4)).lineTo(X(handX + 0.9), Y(-0.1))
      .stroke({ color: 0x5c3d22, width: 0.75 * s, cap: 'round' });
    g.moveTo(X(handX - 0.4), Y(handY - 0.5)).quadraticCurveTo(X(handX), Y(handY - 1.1), X(handX + 0.3), Y(handY - 0.4))
      .stroke({ color: 0x3b2614, width: 0.7 * s, cap: 'round' });
  }

  // Neck, sculpted head, ear, facial contour, hairstyle & hat
  const hx = X(stoop * 0.45);
  const hy = Y(-17.1 + stoop * 0.3);
  g.rect(hx - 0.5 * s, Y(-15.8 + stoop * 0.2), 1.0 * s, 1.25 * s).fill(shade(look.skin, 0.88));
  g.circle(hx - mirror * 1.15 * s, hy + 0.1 * s, 0.42 * s).fill(shade(look.skin, 0.92));
  g.ellipse(hx, hy, 1.4 * s, 1.65 * s).fill(look.skin);
  g.ellipse(hx + mirror * 0.5 * s, hy + 0.2 * s, 0.85 * s, 1.3 * s).fill({ color: shade(look.skin, 0.86), alpha: 0.32 });

  if (back) {
    g.ellipse(hx, hy - 0.25 * s, 1.5 * s, 1.6 * s).fill(look.hair);
    if (look.woman) {
      g.roundRect(hx - 1.35 * s, hy + 0.1 * s, 2.7 * s, 2.5 * s, 0.8 * s).fill(look.hair);
      g.circle(hx, hy + 1.1 * s, 0.42 * s).fill(look.top);
    }
  } else {
    g.ellipse(hx - mirror * 0.15 * s, hy - 1.05 * s, 1.52 * s, 0.95 * s).fill(look.hair);
    g.ellipse(hx - mirror * 1.0 * s, hy - 0.35 * s, 0.65 * s, 1.0 * s).fill(look.hair);
    if (look.woman) {
      g.roundRect(hx - mirror * 1.55 * s - (mirror < 0 ? 0.8 * s : 0), hy - 0.7 * s, 0.95 * s, 2.8 * s, 0.45 * s).fill(look.hair);
      g.roundRect(hx + mirror * 0.85 * s - (mirror < 0 ? 0.7 * s : 0), hy - 0.4 * s, 0.75 * s, 2.2 * s, 0.35 * s).fill(shade(look.hair, 0.85));
    }
    g.circle(hx + mirror * 0.58 * s, hy - 0.05 * s, 0.22 * s).fill(0x261c16);
    g.circle(hx - mirror * 0.18 * s, hy - 0.05 * s, 0.22 * s).fill(0x261c16);
    g.moveTo(hx + mirror * 0.35 * s, hy - 0.48 * s).lineTo(hx + mirror * 0.82 * s, hy - 0.44 * s)
      .stroke({ color: shade(look.hair, 0.85), width: 0.24 * s });
    g.moveTo(hx - mirror * 0.05 * s, hy + 0.75 * s).lineTo(hx + mirror * 0.5 * s, hy + 0.75 * s)
      .stroke({ color: shade(look.skin, 0.68), width: 0.28 * s, cap: 'round' });
  }

  if (look.hat) {
    const hatCol = shade(look.top, 0.72);
    g.ellipse(hx, hy - 1.35 * s, 1.65 * s, 0.9 * s).fill(hatCol);
    g.ellipse(hx + mirror * 0.45 * s, hy - 0.95 * s, 2.15 * s, 0.45 * s).fill(shade(hatCol, 0.82));
    g.moveTo(hx - 1.3 * s, hy - 1.15 * s).lineTo(hx + 1.3 * s, hy - 1.15 * s)
      .stroke({ color: shade(hatCol, 1.3), width: 0.4 * s });
  }

  if (look.extra === 'umbrella') {
    const ux = X(-1.2), uy = Y(-20.4);
    g.moveTo(X(-1.85), Y(-13.6)).lineTo(ux, uy - 1.2 * s)
      .stroke({ color: 0x3b3532, width: 0.65 * s });
    const canopy = shade(look.top, 1.18);
    g.poly([
      ux - 5.4 * s, uy + 1.1 * s,
      ux - 3.6 * s, uy - 1.9 * s,
      ux, uy - 3.0 * s,
      ux + 3.6 * s, uy - 1.9 * s,
      ux + 5.4 * s, uy + 1.1 * s,
      ux + 2.4 * s, uy + 0.4 * s,
      ux, uy + 0.9 * s,
      ux - 2.4 * s, uy + 0.4 * s,
    ]).fill(canopy);
    g.poly([ux, uy - 3.0 * s, ux + 3.6 * s, uy - 1.9 * s, ux + 5.4 * s, uy + 1.1 * s, ux + 2.4 * s, uy + 0.4 * s, ux, uy + 0.9 * s])
      .fill({ color: 0x101820, alpha: 0.2 });
    g.poly([ux - 3.6 * s, uy - 1.9 * s, ux, uy - 3.0 * s, ux - 1.2 * s, uy + 0.6 * s, ux - 2.4 * s, uy + 0.4 * s])
      .fill({ color: 0xffffff, alpha: 0.18 });
    g.moveTo(ux, uy - 3.6 * s).lineTo(ux, uy - 2.8 * s).stroke({ color: 0xd0d5da, width: 0.6 * s });
    g.moveTo(ux, uy - 2.9 * s).lineTo(ux - 2.4 * s, uy + 0.4 * s)
      .moveTo(ux, uy - 2.9 * s).lineTo(ux + 2.4 * s, uy + 0.4 * s)
      .stroke({ color: shade(canopy, 0.68), width: 0.35 * s, alpha: 0.65 });
  }
}
