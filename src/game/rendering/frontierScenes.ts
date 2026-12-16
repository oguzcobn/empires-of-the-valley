import { Container, Graphics } from 'pixi.js';
import type { GameState, Province } from '../core/types';
import { HEIGHT_PX } from '../data/balance';
import { tileAt } from '../systems/grid';
import { wildlife } from '../systems/frontier';
import type { Animal } from '../systems/frontier';
import { isoX, isoY, shade } from './iso';
import { COLORS } from './palette';
import { PERSON_SCALE } from './scale';
import { markPerson } from './people';

/**
 * Renders the frontier layer on the main Pixi scene:
 *  - realistic shaded wild game herds (antlered deer, crouched hares, bristled wild boars)
 *    with natural grazing/head-bobbing/walking animations;
 *  - hunting parties of realistically clothed hunters marching to and from their target;
 *  - the built rail line and cargo train (with locomotive, coal tender & freight cars);
 *  - the paved airstrip and passenger airliner gliding smoothly down the runway and into the sky.
 */
export class FrontierScenes {
  private readonly ground: Graphics;
  private readonly objects: Container;
  private readonly animals = new Container();
  private readonly hunters = new Container();
  private readonly train = new Graphics();
  private readonly plane = new Graphics();
  private railKey = '';
  private airKey = '';
  private wildlifeKey = '';
  private huntKey = '';
  private clock = 0;
  private animalPhase = -1;

  constructor(ground: Graphics, objects: Container) {
    this.ground = ground;
    this.objects = objects;
    this.objects.addChild(this.animals, this.hunters, this.train, this.plane);
  }

  setTint(tint: number): void {
    this.ground.tint = tint;
    this.animals.tint = tint;
    this.hunters.tint = tint;
    this.train.tint = tint;
    this.plane.tint = tint;
  }

  update(state: GameState, p: Province, stepSec: number, huntMode: boolean, spotsOverride?: readonly Animal[]): void {
    this.clock += stepSec;
    this.syncWildlife(state, p, huntMode, spotsOverride);
    this.syncHunt(state, p);
    this.syncTransitGround(p);
    this.syncTrain(p);
    this.syncPlane(p);
  }

  private syncWildlife(state: GameState, p: Province, huntMode: boolean, spotsOverride?: readonly Animal[]): void {
    const spots = spotsOverride ?? wildlife(p, state.seed, state.tick);
    const animStep = Math.floor(this.clock * 4.5);
    const key = `${huntMode ? 1 : 0}|${spots.map((a) => `${a.x},${a.y},${a.kind}`).join(';')}`;
    if (key === this.wildlifeKey && animStep === this.animalPhase) return;
    this.wildlifeKey = key;
    this.animalPhase = animStep;
    this.animals.removeChildren().forEach((c) => c.destroy({ children: true }));
    for (let sIdx = 0; sIdx < spots.length; sIdx++) {
      const a = spots[sIdx]!;
      const tile = tileAt(p, a.x, a.y);
      const lift = (tile?.height ?? 0) * HEIGHT_PX;
      const g = new Graphics();
      const ox = isoX(a.x + 0.5, a.y + 0.5);
      const oy = isoY(a.x + 0.5, a.y + 0.5) - lift;
      if (huntMode) {
        g.ellipse(0, 2, 18, 9).fill({ color: 0xf4c84b, alpha: 0.22 }).stroke({ color: 0xf4c84b, width: 1.5, alpha: 0.9 });
      }
      const members = a.kind === 'deer'
        ? [[-8, -2, 1, 1.0, true], [7, 4, -1, 0.86, false], [0, -6, 1, 0.72, false]] as const
        : a.kind === 'boar'
          ? [[-6, -1, 1, 1.0, true], [7, 3, -1, 0.85, false]] as const
          : [[-7, -2, 1, 1.0, false], [6, 3, -1, 0.9, false], [1, -5, 1, 0.82, false]] as const;
      members.forEach(([dx, dy, dir, sc, stag], mIdx) => {
        const phase = this.clock * 1.6 + sIdx * 1.9 + mIdx * 2.3;
        drawWildAnimal(g, a.kind, dx, dy, dir, sc, phase, stag);
      });
      g.position.set(ox, oy);
      g.zIndex = a.x + a.y + 0.25;
      this.animals.addChild(g);
    }
  }

  private syncHunt(state: GameState, p: Province): void {
    const hunt = p.hunt;
    if (!hunt || !hunt.route.length) {
      if (this.huntKey) {
        this.huntKey = '';
        this.hunters.removeChildren().forEach((c) => c.destroy({ children: true }));
      }
      return;
    }
    const route = hunt.route;
    const span = Math.max(1, hunt.endTick - hunt.startTick);
    const progress = Math.max(0, Math.min(1, (state.tick - hunt.startTick) / span));
    const phase = progress < 0.45 ? progress / 0.45 : progress > 0.55 ? (1 - progress) / 0.45 : 1;
    const carrying = progress > 0.55;
    const idx = Math.min(route.length - 1, Math.floor(phase * (route.length - 1)));
    const next = Math.min(route.length - 1, idx + 1);
    const frac = phase * (route.length - 1) - idx;
    const a = route[idx]!;
    const b = route[next]!;
    const x = a.x + (b.x - a.x) * frac;
    const y = a.y + (b.y - a.y) * frac;
    const key = `${hunt.workers}|${carrying ? 1 : 0}`;
    if (key !== this.huntKey) {
      this.huntKey = key;
      this.hunters.removeChildren().forEach((c) => c.destroy({ children: true }));
      for (let i = 0; i < hunt.workers; i++) {
        const c = new Container();
        const g = new Graphics();
        drawHunter(g, carrying, i);
        c.addChild(g);
        c.scale.set(PERSON_SCALE);
        markPerson(c, { kind: 'citizen', index: i + 1 }, carrying ? 'Avdan etle dönüyor' : 'Yaban avına çıkıyor', 24);
        this.hunters.addChild(c);
      }
    }
    const lift = (tileAt(p, Math.round(x), Math.round(y))?.height ?? 0) * HEIGHT_PX;
    this.hunters.children.forEach((child, i) => {
      const ox = (i - (hunt.workers - 1) / 2) * 8;
      const bob = Math.abs(Math.sin(this.clock * 7 + i)) * 1.1;
      child.position.set(isoX(x + 0.5, y + 0.5) + ox, isoY(x + 0.5, y + 0.5) - lift - bob);
      child.zIndex = x + y + 0.3;
    });
  }

  private syncTransitGround(p: Province): void {
    const rail = p.transit?.rail;
    const air = p.transit?.air;
    const rKey = rail ? rail.route.map((pt) => `${pt.x},${pt.y}`).join('|') : '';
    const aKey = air ? air.route.map((pt) => `${pt.x},${pt.y}`).join('|') : '';
    if (rKey === this.railKey && aKey === this.airKey) return;
    this.railKey = rKey;
    this.airKey = aKey;
    this.ground.clear();

    if (rail && rail.route.length) {
      for (let i = 0; i < rail.route.length; i++) {
        const pt = rail.route[i]!;
        const lift = (tileAt(p, pt.x, pt.y)?.height ?? 0) * HEIGHT_PX;
        const x = isoX(pt.x + 0.5, pt.y + 0.5);
        const y = isoY(pt.x + 0.5, pt.y + 0.5) - lift;
        this.ground.poly([x - 12, y - 4, x + 12, y - 4, x + 14, y + 5, x - 14, y + 5]).fill({ color: 0x5c5145, alpha: 0.72 });
        if (i > 0) {
          const prev = rail.route[i - 1]!;
          const plift = (tileAt(p, prev.x, prev.y)?.height ?? 0) * HEIGHT_PX;
          const px = isoX(prev.x + 0.5, prev.y + 0.5);
          const py = isoY(prev.x + 0.5, prev.y + 0.5) - plift;
          for (let s = 0; s < 5; s++) {
            const t = s / 5;
            const sx = px + (x - px) * t;
            const sy = py + (y - py) * t;
            this.ground.moveTo(sx - 5, sy + 2).lineTo(sx + 5, sy - 2).stroke({ color: 0x4b3b2c, width: 2.2 });
          }
          this.ground.moveTo(px - 2.5, py - 1.2).lineTo(x - 2.5, y - 1.2).stroke({ color: 0xbac2ca, width: 1.4 });
          this.ground.moveTo(px + 2.5, py + 1.2).lineTo(x + 2.5, y + 1.2).stroke({ color: 0xbac2ca, width: 1.4 });
        }
      }
      const end = rail.route[rail.route.length - 1]!;
      const elift = (tileAt(p, end.x, end.y)?.height ?? 0) * HEIGHT_PX;
      const ex = isoX(end.x + 0.5, end.y + 0.5);
      const ey = isoY(end.x + 0.5, end.y + 0.5) - elift;
      this.ground.roundRect(ex - 14, ey - 16, 28, 12, 2).fill(0xcab69b).stroke({ color: 0x5c4734, width: 1 });
      this.ground.poly([ex - 16, ey - 16, ex, ey - 24, ex + 16, ey - 16]).fill(0x8c3c2e);
    }

    if (air && air.route.length >= 2) {
      const first = air.route[0]!;
      const last = air.route[air.route.length - 1]!;
      const lift = (tileAt(p, first.x, first.y)?.height ?? 0) * HEIGHT_PX;
      const ax = isoX(first.x + 0.5, first.y + 0.5);
      const ay = isoY(first.x + 0.5, first.y + 0.5) - lift;
      const bx = isoX(last.x + 0.5, last.y + 0.5);
      const by = isoY(last.x + 0.5, last.y + 0.5) - lift;
      this.ground.moveTo(ax, ay).lineTo(bx, by).stroke({ color: 0x3a4048, width: 19, cap: 'butt' });
      for (let i = 0; i < 9; i++) {
        const t0 = i / 9;
        const t1 = t0 + 0.055;
        this.ground
          .moveTo(ax + (bx - ax) * t0, ay + (by - ay) * t0)
          .lineTo(ax + (bx - ax) * t1, ay + (by - ay) * t1)
          .stroke({ color: 0xf4f1e6, width: 1.6 });
      }
      this.ground.roundRect(ax - 16, ay - 28, 22, 11, 2).fill(0xd9e1e8).stroke({ color: 0x4d5a66, width: 1 });
      this.ground.rect(ax - 13, ay - 25, 16, 4.5).fill(0x5d8eb0);
      this.ground.rect(ax + 8, ay - 36, 7, 19).fill(0xe4e0d5).stroke({ color: 0x4d5a66, width: 0.9 });
      this.ground.rect(ax + 6, ay - 41, 11, 5.5).fill(0x5280a2);
    }
  }

  private syncTrain(p: Province): void {
    const rail = p.transit?.rail;
    this.train.clear();
    if (!rail || rail.route.length < 2) return;
    const cycle = (this.clock * 0.085) % 2;
    const pos = cycle <= 1 ? cycle : 2 - cycle;
    const dir = cycle <= 1 ? 1 : -1;
    const drawCar = (offset: number, color: number, loco: boolean): void => {
      const t = Math.max(0, Math.min(1, pos - offset * dir));
      const idx = Math.min(rail.route.length - 2, Math.floor(t * (rail.route.length - 1)));
      const frac = t * (rail.route.length - 1) - idx;
      const a = rail.route[idx]!;
      const b = rail.route[idx + 1]!;
      const lift = ((tileAt(p, a.x, a.y)?.height ?? 0) * (1 - frac) + (tileAt(p, b.x, b.y)?.height ?? 0) * frac) * HEIGHT_PX;
      const x = isoX(a.x + (b.x - a.x) * frac + 0.5, a.y + (b.y - a.y) * frac + 0.5);
      const y = isoY(a.x + (b.x - a.x) * frac + 0.5, a.y + (b.y - a.y) * frac + 0.5) - lift;
      this.train.ellipse(x, y + 1, 9.5, 4).fill({ color: COLORS.shadow, alpha: 0.28 });
      this.train.roundRect(x - 9, y - 9, 18, 9, 2.2).fill(color).stroke({ color: 0x262d36, width: 0.85 });
      this.train.rect(x - 8, y - 4.5, 16, 1.5).fill(loco ? 0xe5b842 : shade(color, 1.25));
      if (loco) {
        this.train.roundRect(x - 7, y - 13, 8, 5, 1).fill(0x2b3947);
        this.train.rect(x - 5.8, y - 12, 4.6, 2.5).fill(0xa8d4f0);
        this.train.rect(x + 4, y - 12.5, 3, 4.2).fill(0x262a2e);
        this.train.circle(x + 8.6, y - 5.5, 1.3).fill(0xfff1a8);
      } else {
        this.train.rect(x - 6, y - 8, 4.5, 2.8).fill(0x9ac5e0);
        this.train.rect(x + 1.2, y - 8, 4.5, 2.8).fill(0x9ac5e0);
      }
      this.train.zIndex = a.x + a.y + 0.6;
    };
    const cargoColor = rail.cargo === 'food' ? 0xd0a241 : rail.cargo === 'wood' ? 0x8f6239 : rail.cargo === 'stone' ? 0x89929b : 0x3b6c94;
    drawCar(0.14, cargoColor, false);
    drawCar(0.07, cargoColor, false);
    drawCar(0, 0xb83b32, true);
  }

  private syncPlane(p: Province): void {
    const air = p.transit?.air;
    this.plane.clear();
    if (!air || air.route.length < 2) return;
    const first = air.route[0]!;
    const last = air.route[air.route.length - 1]!;
    const lift = (tileAt(p, first.x, first.y)?.height ?? 0) * HEIGHT_PX;
    const ax = isoX(first.x + 0.5, first.y + 0.5);
    const ay = isoY(first.x + 0.5, first.y + 0.5) - lift;
    const bx = isoX(last.x + 0.5, last.y + 0.5);
    const by = isoY(last.x + 0.5, last.y + 0.5) - lift;
    const phase = (this.clock * 0.12) % 1;
    const travel = -0.35 + phase * 1.9;
    const alt = travel < 0.2 ? Math.max(0, (0.2 - travel) * 85) : travel > 0.78 ? (travel - 0.78) * 95 : 0;
    const px = ax + (bx - ax) * travel;
    const py = ay + (by - ay) * travel;
    const angle = Math.atan2(by - ay, bx - ax);
    this.plane.ellipse(px, py + 2, Math.max(4, 10 - alt * 0.07), Math.max(2, 4 - alt * 0.03)).fill({ color: COLORS.shadow, alpha: Math.max(0.06, 0.26 - alt * 0.002) });
    const sy = py - 8 - alt;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const pt = (lx: number, ly: number): [number, number] => [px + lx * cos - ly * sin, sy + lx * sin + ly * cos];
    const wingL = pt(-2, -16);
    const wingR = pt(-2, 16);
    const nose = pt(15, 0);
    const tail = pt(-13, 0);
    const tailL = pt(-14, -6.5);
    const tailR = pt(-14, 6.5);
    this.plane.poly([...pt(3, 0), ...wingL, ...pt(-4, -3), ...pt(-4, 3), ...wingR]).fill(0xd9e1e8).stroke({ color: 0x5c6976, width: 0.7 });
    this.plane.poly([...pt(-10, 0), ...tailL, ...tail, ...tailR]).fill(0xb93c34);
    this.plane.moveTo(...tail).lineTo(...nose).stroke({ color: 0xf7f9fb, width: 4.5, cap: 'round' });
    this.plane.circle(...pt(9.5, 0), 1.4).fill(0x28435a);
    this.plane.zIndex = last.x + last.y + 30;
  }

  destroy(): void {
    this.animals.destroy({ children: true });
    this.hunters.destroy({ children: true });
    this.train.destroy();
    this.plane.destroy();
  }
}

/** Draws a realistically proportioned shaded wild animal (deer, hare, or wild boar) with natural posture & motion. */
function drawWildAnimal(
  g: Graphics,
  kind: Animal['kind'],
  ox: number,
  oy: number,
  dir: 1 | -1,
  scale: number,
  phase: number,
  stag: boolean,
): void {
  const X = (v: number): number => ox + v * dir * scale;
  const Y = (v: number): number => oy + v * scale;
  const graze = Math.sin(phase) > 0.35 ? (Math.sin(phase) - 0.35) / 0.65 : 0;
  const step = Math.sin(phase * 1.4) * 0.55;

  if (kind === 'deer') {
    const coat = stag ? 0x8e5d34 : 0xa67346;
    const dark = shade(coat, 0.72);
    const belly = 0xe8d5b8;
    g.ellipse(ox, oy + 0.5 * scale, 6.8 * scale, 2.3 * scale).fill({ color: COLORS.shadow, alpha: 0.24 });

    g.moveTo(X(-3.2), Y(-5.2)).lineTo(X(-3.6 - step * 0.5), Y(-2.4)).lineTo(X(-3.3 - step), Y(-0.2))
      .stroke({ color: dark, width: 1.05 * scale, cap: 'round', join: 'round' });
    g.moveTo(X(2.6), Y(-5.2)).lineTo(X(2.8 + step * 0.5), Y(-2.4)).lineTo(X(2.5 + step), Y(-0.2))
      .stroke({ color: dark, width: 1.05 * scale, cap: 'round', join: 'round' });

    g.poly([X(-4.8), Y(-6.6), X(-6.4), Y(-6.2), X(-5.6), Y(-4.9)]).fill(0xf3efe8);
    g.poly([X(-4.8), Y(-6.6), X(-6.2), Y(-6.3), X(-5.4), Y(-5.7)]).fill(dark);

    g.poly([
      X(-4.9), Y(-6.6),
      X(-2.2), Y(-7.6),
      X(1.8), Y(-7.7),
      X(4.1), Y(-6.4),
      X(3.5), Y(-4.4),
      X(0.2), Y(-4.7),
      X(-3.8), Y(-4.5),
    ]).fill(coat);
    g.ellipse(X(0.3), Y(-4.9), 2.8 * scale, 0.85 * scale).fill({ color: belly, alpha: 0.82 });
    g.ellipse(X(-0.8), Y(-6.8), 2.5 * scale, 0.9 * scale).fill({ color: shade(coat, 1.15), alpha: 0.45 });
    if (!stag) {
      g.circle(X(-2.0), Y(-6.4), 0.42 * scale).fill(0xf0e0c6);
      g.circle(X(-0.5), Y(-6.8), 0.38 * scale).fill(0xf0e0c6);
      g.circle(X(0.9), Y(-6.3), 0.4 * scale).fill(0xf0e0c6);
    }

    g.moveTo(X(-3.5), Y(-5.2)).lineTo(X(-4.2 + step * 0.5), Y(-2.5)).lineTo(X(-3.7 + step), Y(0))
      .stroke({ color: coat, width: 1.15 * scale, cap: 'round', join: 'round' });
    g.moveTo(X(2.9), Y(-5.2)).lineTo(X(3.2 - step * 0.5), Y(-2.5)).lineTo(X(3.0 - step), Y(0))
      .stroke({ color: coat, width: 1.15 * scale, cap: 'round', join: 'round' });
    g.circle(X(-3.7 + step), Y(0), 0.45 * scale).fill(0x28211b);
    g.circle(X(3.0 - step), Y(0), 0.45 * scale).fill(0x28211b);

    const headDip = graze * 4.4;
    const headFwd = graze * 2.2;
    const hx = 4.6 + headFwd;
    const hy = -10.8 + headDip;
    g.poly([
      X(2.0), Y(-7.2),
      X(4.0), Y(-5.8),
      X(hx + 0.4), Y(hy + 1.0),
      X(hx - 1.1), Y(hy + 0.5),
    ]).fill(coat);
    g.moveTo(X(3.4), Y(-6.0)).lineTo(X(hx + 0.1), Y(hy + 1.2))
      .stroke({ color: belly, width: 0.75 * scale, alpha: 0.7 });

    g.ellipse(X(hx + 0.4), Y(hy), 1.75 * scale, 1.1 * scale).fill(coat);
    g.poly([X(hx + 1.3), Y(hy - 0.5), X(hx + 3.0), Y(hy + 0.1), X(hx + 2.7), Y(hy + 0.8), X(hx + 1.0), Y(hy + 0.8)]).fill(shade(coat, 0.92));
    g.circle(X(hx + 2.95), Y(hy + 0.25), 0.35 * scale).fill(0x1b1613);
    g.circle(X(hx + 0.9), Y(hy - 0.2), 0.28 * scale).fill(0x181310);
    g.poly([X(hx - 0.4), Y(hy - 0.8), X(hx - 1.3), Y(hy - 2.6), X(hx + 0.3), Y(hy - 1.1)]).fill(coat);
    g.poly([X(hx - 0.3), Y(hy - 0.9), X(hx - 1.0), Y(hy - 2.1), X(hx + 0.1), Y(hy - 1.1)]).fill(0xe4c6ae);

    if (stag) {
      g.moveTo(X(hx + 0.2), Y(hy - 0.9))
        .lineTo(X(hx + 0.4), Y(hy - 3.4))
        .lineTo(X(hx + 1.8), Y(hy - 4.8))
        .moveTo(X(hx + 0.4), Y(hy - 2.4))
        .lineTo(X(hx + 1.8), Y(hy - 3.1))
        .moveTo(X(hx + 0.3), Y(hy - 3.2))
        .lineTo(X(hx - 0.9), Y(hy - 4.5))
        .stroke({ color: 0xddd0b8, width: 0.75 * scale, cap: 'round' });
    }
    return;
  }

  if (kind === 'boar') {
    const coat = 0x4c4037;
    const dark = 0x2e2620;
    g.ellipse(ox, oy + 0.5 * scale, 6.2 * scale, 2.2 * scale).fill({ color: COLORS.shadow, alpha: 0.28 });

    g.moveTo(X(-2.8), Y(-3.6)).lineTo(X(-3.0 - step * 0.6), Y(-0.2)).stroke({ color: dark, width: 1.35 * scale, cap: 'round' });
    g.moveTo(X(2.4), Y(-3.8)).lineTo(X(2.6 + step * 0.6), Y(-0.2)).stroke({ color: dark, width: 1.35 * scale, cap: 'round' });

    g.moveTo(X(-4.6), Y(-4.6)).quadraticCurveTo(X(-5.8), Y(-5.2), X(-5.6), Y(-3.7))
      .stroke({ color: dark, width: 0.8 * scale, cap: 'round' });

    g.poly([
      X(-4.7), Y(-4.8),
      X(-2.2), Y(-6.2),
      X(1.6), Y(-6.9),
      X(4.2), Y(-5.4),
      X(3.8), Y(-2.9),
      X(-3.6), Y(-2.8),
    ]).fill(coat);
    g.poly([X(-2.2), Y(-6.2), X(0.4), Y(-7.6), X(2.6), Y(-7.3), X(3.6), Y(-6.1), X(1.2), Y(-6.4)]).fill(dark);
    g.ellipse(X(0.2), Y(-3.3), 3.4 * scale, 1.0 * scale).fill({ color: dark, alpha: 0.45 });

    g.moveTo(X(-3.0), Y(-3.4)).lineTo(X(-3.2 + step * 0.6), Y(0)).stroke({ color: coat, width: 1.45 * scale, cap: 'round' });
    g.moveTo(X(2.2), Y(-3.6)).lineTo(X(2.4 - step * 0.6), Y(0)).stroke({ color: coat, width: 1.45 * scale, cap: 'round' });

    const rootDip = graze * 1.4;
    g.poly([
      X(2.8), Y(-6.4 + rootDip * 0.4),
      X(6.4), Y(-4.4 + rootDip),
      X(6.1), Y(-3.1 + rootDip),
      X(3.2), Y(-3.1 + rootDip * 0.4),
    ]).fill(shade(coat, 0.92));
    g.ellipse(X(6.35), Y(-3.75 + rootDip), 0.55 * scale, 0.78 * scale).fill(0x8e726a);
    g.moveTo(X(5.1), Y(-3.3 + rootDip)).quadraticCurveTo(X(6.1), Y(-3.4 + rootDip), X(5.9), Y(-4.7 + rootDip))
      .stroke({ color: 0xf4efe2, width: 0.85 * scale, cap: 'round' });
    g.poly([X(3.1), Y(-6.1 + rootDip * 0.4), X(2.5), Y(-7.6 + rootDip * 0.4), X(3.9), Y(-6.4 + rootDip * 0.4)]).fill(dark);
    g.circle(X(4.4), Y(-4.9 + rootDip * 0.6), 0.28 * scale).fill(0x161210);
    return;
  }

  const coat = 0xa89174;
  const dark = 0x7a654b;
  const hop = Math.max(0, Math.sin(phase * 1.8)) * 0.9;
  g.ellipse(ox, oy + 0.4 * scale, 3.8 * scale, 1.4 * scale).fill({ color: COLORS.shadow, alpha: 0.22 });
  g.circle(X(-3.1), Y(-2.4 - hop), 0.95 * scale).fill(0xf3f0e8);
  g.ellipse(X(-0.9), Y(-2.6 - hop), 2.5 * scale, 1.9 * scale).fill(coat);
  g.ellipse(X(-1.3), Y(-1.9 - hop), 1.65 * scale, 1.2 * scale).fill(shade(coat, 0.86));
  g.moveTo(X(1.3), Y(-2.1 - hop)).lineTo(X(2.0), Y(-0.2 - hop * 0.5)).stroke({ color: dark, width: 0.9 * scale, cap: 'round' });
  g.ellipse(X(-0.8), Y(-0.4 - hop * 0.4), 1.6 * scale, 0.55 * scale).fill(dark);
  g.ellipse(X(1.7), Y(-3.9 - hop), 1.35 * scale, 1.05 * scale).fill(coat);
  g.circle(X(2.2), Y(-4.1 - hop), 0.28 * scale).fill(0x1a1612);
  g.circle(X(3.0), Y(-3.8 - hop), 0.22 * scale).fill(0xc48b84);
  g.ellipse(X(1.1), Y(-5.9 - hop), 0.52 * scale, 1.65 * scale).fill(coat);
  g.ellipse(X(1.75), Y(-5.7 - hop), 0.45 * scale, 1.45 * scale).fill(shade(coat, 0.9));
  g.circle(X(1.1), Y(-7.2 - hop), 0.42 * scale).fill(0x2c2620);
}

/** Draws a realistic frontier hunter with leather tunic, quiver/bow or carried game pack. */
function drawHunter(g: Graphics, carrying: boolean, idx: number): void {
  const coats = [0x4c5d3a, 0x625039, 0x3f544a];
  const coat = coats[idx % coats.length]!;
  g.ellipse(0, 0.3, 4.2, 1.7).fill({ color: COLORS.shadow, alpha: 0.28 });
  g.moveTo(-1.1, -9.2).lineTo(-1.3, -1.0).stroke({ color: 0x3a3228, width: 1.7, cap: 'round' });
  g.moveTo(1.1, -9.2).lineTo(1.3, -1.0).stroke({ color: 0x4b4032, width: 1.7, cap: 'round' });
  g.ellipse(-1.1, -0.5, 1.35, 0.65).fill(0x282019);
  g.ellipse(1.5, -0.5, 1.35, 0.65).fill(0x282019);
  g.poly([-2.2, -8.5, 2.2, -8.5, 2.5, -14.8, -2.5, -14.8]).fill(coat);
  g.poly([0.4, -8.5, 2.2, -8.5, 2.5, -14.8, 0.5, -14.8]).fill({ color: 0x101812, alpha: 0.22 });
  g.moveTo(-1.8, -14.6).lineTo(1.8, -9.0).stroke({ color: 0x6c4828, width: 0.85 });
  g.ellipse(0, -17.0, 1.45, 1.65).fill(0xe4b58f);
  g.ellipse(0, -18.2, 1.75, 0.95).fill(0x4a3824);
  g.ellipse(0.4, -17.8, 2.2, 0.45).fill(0x3a2a1b);
  if (carrying) {
    g.ellipse(0.5, -15.4, 4.6, 2.0).fill(0x9a5c3a);
    g.ellipse(-0.4, -15.8, 2.4, 0.9).fill(0xb8764e);
  } else {
    g.moveTo(2.4, -15.6).quadraticCurveTo(4.8, -11.6, 2.4, -7.6).stroke({ color: 0x6b4522, width: 1.1 });
    g.moveTo(2.4, -15.6).lineTo(2.4, -7.6).stroke({ color: 0xd9d2c4, width: 0.35 });
  }
}
