import type { Graphics, GraphicsContext } from 'pixi.js';
import { COLORS } from './palette';
import { shade } from './iso';

/**
 * Small working townspeople cached into GraphicsContext frames:
 * realistic proportions, shaded trade gear (hard hats, straw farm hats,
 * reflective safety vests, aprons, work boots), articulated arms and detailed
 * tools (forged axes, steel pickaxes, hoes, timber logs, golden wheat sheaves, stone blocks).
 */

export type WorkerJob = 'logging' | 'farming' | 'quarrying';
export type WorkerPose = 'walk' | 'work' | 'carry';

/** How many frames a worker pose caches into GraphicsContexts. */
export const WORKER_FRAMES = 10;

type Canvas = Graphics | GraphicsContext;

const line = (g: Canvas, x0: number, y0: number, x1: number, y1: number, color: number, width: number): void => {
  g.moveTo(x0, y0).lineTo(x1, y1).stroke({ color, width, cap: 'round' });
};

/** Draws one articulated production worker into a Graphics or GraphicsContext. Feet sit at (0, 0). */
export function drawWorker(
  g: Canvas,
  job: WorkerJob,
  pose: WorkerPose,
  frame: number,
  variant = 0,
): void {
  const t = ((frame % WORKER_FRAMES) + WORKER_FRAMES) % WORKER_FRAMES / WORKER_FRAMES;
  const skin = variant % 2 === 0 ? 0xf0c5a2 : 0xd59a72;
  const hair = variant % 2 === 0 ? 0x3a281d : 0x6f4d32;
  const tunic =
    job === 'logging' ? (variant % 2 === 0 ? 0x9c3e32 : 0x3b664b)
      : job === 'farming' ? (variant % 2 === 0 ? 0x4b7752 : 0xb88b46)
        : (variant % 2 === 0 ? 0x455a73 : 0xd6842c);
  const trouser = job === 'quarrying' ? 0x2e3744 : 0x3f4650;
  const hat = job === 'farming' ? 'straw' : job === 'quarrying' ? 'helmet' : 'cap';
  const apron = job === 'farming' ? 0xd9cbb0 : undefined;

  const wave = Math.sin(t * Math.PI * 2);
  const swing = pose === 'work' ? Math.pow(Math.sin(t * Math.PI), 2) : 0;
  const stride = pose === 'walk' || pose === 'carry' ? wave * 2.5 : 0;
  const lean = pose === 'work' ? (job === 'farming' ? 1.8 + swing * 1.4 : swing * 2.2) : pose === 'carry' ? -0.6 : 0;
  const bob = pose === 'walk' || pose === 'carry' ? Math.abs(wave) * 0.55 : swing * 0.65;

  // Ground shadow
  g.ellipse(0, 0.4, 4.8, 2.0).fill({ color: COLORS.shadow, alpha: 0.28 });

  // Articulated legs (thigh + calf + work boot with tread)
  const drawLeg = (hipX: number, footX: number, lift: number, cloth: number): void => {
    const kneeX = (hipX + footX) * 0.5 + (stride !== 0 ? 0.4 : 0);
    const kneeY = -3.4 - lift * 0.4;
    line(g, hipX, -6.2 - bob, kneeX, kneeY, cloth, 2.0);
    line(g, kneeX, kneeY, footX, -0.7 - lift, shade(cloth, 0.9), 1.7);
    g.ellipse(footX + 0.5, -0.4 - lift, 1.55, 0.72).fill(0x2c221b);
    line(g, footX - 0.7, -0.05 - lift, footX + 1.4, -0.05 - lift, 0x4b3b2c, 0.45);
  };
  const liftA = pose === 'walk' || pose === 'carry' ? Math.max(0, wave) * 0.65 : 0;
  const liftB = pose === 'walk' || pose === 'carry' ? Math.max(0, -wave) * 0.65 : 0;
  drawLeg(-1.1, -1.1 - stride, liftB, shade(trouser, 0.78));
  drawLeg(1.1, 1.1 + stride, liftA, trouser);

  // Sculpted torso with work jacket, side shading, collar, belt & trade vest/apron
  const tx = lean * 0.55;
  const topY = -12.6 + bob;
  const hipY = -6.0 + bob;
  g.poly([tx - 2.5, hipY, tx + 2.5, hipY, tx + 2.9, topY, tx - 2.9, topY]).fill(tunic);
  g.poly([tx + 0.4, hipY, tx + 2.5, hipY, tx + 2.9, topY, tx + 0.5, topY]).fill({ color: 0x101820, alpha: 0.22 });
  g.poly([tx - 0.9, topY, tx + 0.9, topY, tx, topY + 1.6]).fill(0xe8ecee);
  line(g, tx - 2.5, hipY - 0.5, tx + 2.5, hipY - 0.5, 0x2b221a, 0.85);
  if (apron) {
    g.roundRect(tx - 1.9, topY + 1.6, 3.8, 5.2, 0.6).fill(apron);
    line(g, tx - 1.6, topY + 2.8, tx + 1.6, topY + 2.8, shade(apron, 1.25), 0.55);
  } else if (hat === 'helmet') {
    line(g, tx - 2.3, topY + 2.2, tx + 2.3, topY + 2.2, 0xe8f058, 0.75);
    line(g, tx - 2.1, topY + 4.0, tx + 2.1, topY + 4.0, 0xe8f058, 0.75);
  }

  // Head, neck, facial shading & trade headgear
  const hx = lean * 0.72, hy = -15.0 + bob;
  g.rect(hx - 0.6, topY - 1.2, 1.2, 1.3).fill(shade(skin, 0.88));
  g.ellipse(hx, hy, 2.2, 2.4).fill(skin);
  g.ellipse(hx + 0.6, hy + 0.2, 1.1, 1.8).fill({ color: shade(skin, 0.86), alpha: 0.28 });
  g.ellipse(hx - 0.5, hy - 1.3, 2.2, 1.2).fill(hair);
  g.circle(hx + 0.85, hy - 0.15, 0.34).fill(0x281e18);
  g.circle(hx - 0.15, hy - 0.15, 0.34).fill(0x281e18);
  line(g, hx + 0.1, hy + 0.9, hx + 0.85, hy + 0.9, shade(skin, 0.68), 0.35);

  if (hat === 'straw') {
    g.ellipse(hx, hy - 1.4, 4.3, 1.3).fill(0xdab866);
    g.ellipse(hx, hy - 2.2, 2.4, 1.15).fill(0xe4c678);
    line(g, hx - 2.2, hy - 1.7, hx + 2.2, hy - 1.7, 0x8e4232, 0.65);
  } else if (hat === 'cap') {
    g.ellipse(hx, hy - 1.5, 2.4, 1.15).fill(shade(tunic, 0.78));
    g.ellipse(hx + 1.1, hy - 1.1, 2.2, 0.55).fill(shade(tunic, 0.62));
  } else {
    g.ellipse(hx, hy - 1.6, 2.6, 1.45).fill(0xe8b931);
    g.ellipse(hx, hy - 1.0, 3.0, 0.58).fill(0xc99a20);
    g.ellipse(hx - 0.5, hy - 2.2, 1.1, 0.45).fill(0xf9df7b);
  }

  // Articulated arms & trade tools / carried loads
  const armBaseX = tx + 1.3, armBaseY = topY + 1.4;
  if (pose === 'work' && (job === 'logging' || job === 'quarrying')) {
    const raise = -7.2 + swing * 10.6;
    const handX = 4.8 + swing * 2.2, handY = -10.8 + raise;
    const elbowX = (armBaseX + handX) * 0.5 - 0.6, elbowY = (armBaseY + handY) * 0.5 + 1.0;
    line(g, armBaseX, armBaseY, elbowX, elbowY, tunic, 1.75);
    line(g, elbowX, elbowY, handX, handY, skin, 1.45);
    g.circle(handX, handY, 0.75).fill(0x5a4632);
    const tipX = handX + 5.6, tipY = handY + (swing > 0.55 ? 5.2 : -5.6);
    line(g, handX - 1.2, handY + 0.8, tipX, tipY, 0x6b4728, 1.4);
    if (job === 'logging') {
      g.poly([tipX - 1.2, tipY - 1.4, tipX + 2.4, tipY - 2.2, tipX + 2.8, tipY + 1.5, tipX - 0.8, tipY + 1.2]).fill(0x7c8792);
      line(g, tipX + 2.4, tipY - 2.1, tipX + 2.8, tipY + 1.4, 0xe8eff5, 0.75);
    } else {
      g.moveTo(tipX - 3.2, tipY - 2.4).quadraticCurveTo(tipX, tipY - 0.6, tipX + 3.2, tipY + 2.4)
        .stroke({ color: 0x67727d, width: 1.9, cap: 'round' });
      g.circle(tipX, tipY - 0.2, 0.85).fill(0x4d5660);
    }
    if (swing > 0.82) {
      const chip = job === 'logging' ? 0xd9a86c : 0xcbd2d9;
      g.circle(tipX + 2.2, tipY + 1.6, 1.1).fill(chip);
      g.circle(tipX + 3.4, tipY - 0.4, 0.85).fill(chip);
      g.circle(tipX + 1.2, tipY - 1.4, 0.65).fill(0xffffff);
    }
  } else if (pose === 'work' && job === 'farming') {
    const reach = 4.2 + swing * 2.8;
    const handX = reach, handY = -7.6 + swing * 1.4;
    line(g, armBaseX, armBaseY, handX, handY, tunic, 1.6);
    g.circle(handX, handY, 0.7).fill(skin);
    line(g, handX - 1.6, handY - 3.6, handX + 3.6, -1.0, 0x6b4728, 1.35);
    g.poly([handX + 2.6, -1.4, handX + 4.8, -0.4, handX + 4.2, 0.7, handX + 2.2, -0.3]).fill(0x88949e);
  } else if (pose === 'carry') {
    line(g, armBaseX, armBaseY, 3.8, -10.8 + bob, tunic, 1.75);
    drawLoad(g, job, 3.0, -11.4 + bob);
  } else {
    const handX = 1.8 + stride * 0.75;
    const handY = -6.6 + bob;
    line(g, armBaseX, armBaseY, 1.9 + stride * 0.3, -9.2 + bob, tunic, 1.65);
    line(g, 1.9 + stride * 0.3, -9.2 + bob, handX, handY, skin, 1.35);
  }
}

function drawLoad(g: Canvas, job: WorkerJob, x: number, y: number): void {
  if (job === 'logging') {
    g.roundRect(x - 6, y - 2.3, 12, 3.2, 1.0).fill(0x7a512d);
    line(g, x - 5, y - 1.2, x + 5, y - 1.2, 0x56381e, 0.6);
    g.ellipse(x + 6, y - 0.7, 1.1, 1.6).fill(0xe4c28d);
    g.circle(x + 6, y - 0.7, 0.45).fill(0x9a6f42);
  } else if (job === 'farming') {
    g.ellipse(x, y - 0.6, 5.2, 2.5).fill(0xe4be55);
    g.ellipse(x - 0.8, y - 1.2, 3.5, 1.4).fill(0xf3d478);
    line(g, x, y - 3.0, x, y + 1.8, 0x8f5b2c, 1.0);
  } else {
    g.poly([x - 3.4, y + 1.4, x - 2.4, y - 2.4, x + 2.2, y - 2.8, x + 3.6, y + 0.4, x + 1.8, y + 1.8]).fill(0x8e949c);
    g.poly([x - 2.4, y - 2.4, x + 2.2, y - 2.8, x + 0.8, y - 0.4, x - 2.2, y]).fill(0xb6bcc4);
  }
}
