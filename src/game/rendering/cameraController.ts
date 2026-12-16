import { HEIGHT_PX, MAX_HEIGHT } from '../data/balance';
import { TH, TW } from './iso';

export const CAMERA_MIN_ZOOM = 0.24;
export const CAMERA_MAX_ZOOM = 2.6;

const INERTIA_FRICTION = 7.2;
const STOP_VELOCITY_PX = 12;
const MAX_INERTIA_SPEED = 2400;
const EASE_RATE = 13.5;
const SPRING_BACK_RATE = 12.5;
const OVERSCROLL_PX = 140;
const VELOCITY_WINDOW_MS = 95;
const RELEASE_FRESHNESS_MS = 85;

export interface CameraSnapshot {
  x: number;
  y: number;
  zoom: number;
}

interface CameraTarget {
  x: number;
  y: number;
  zoom: number;
}

interface PanSample {
  dx: number;
  dy: number;
  t: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function finiteOr(v: number, fallback: number): number {
  return Number.isFinite(v) ? v : fallback;
}

/**
 * Frame-rate independent camera kinematics engine for the isometric valley.
 * Supports 1:1 drag panning with soft elastic edge resistance, swipe momentum
 * inertia, smooth eased zoom/focus transitions, and safe reduced-motion snapping.
 */
export class CameraController {
  x = 0;
  y = 0;
  zoom = 1;
  vx = 0;
  vy = 0;

  private viewportWidth = 0;
  private viewportHeight = 0;
  private mapSize = 32;
  private dragging = false;
  private target: CameraTarget | null = null;
  private samples: PanSample[] = [];

  setViewport(width: number, height: number): void {
    const w = Math.max(1, finiteOr(width, 1));
    const h = Math.max(1, finiteOr(height, 1));
    if (this.viewportWidth === 0 || this.viewportHeight === 0) {
      this.viewportWidth = w;
      this.viewportHeight = h;
      return;
    }
    const dx = (w - this.viewportWidth) / 2;
    const dy = (h - this.viewportHeight) / 2;
    this.viewportWidth = w;
    this.viewportHeight = h;
    this.x += dx;
    this.y += dy;
    if (this.target) {
      this.target.x += dx;
      this.target.y += dy;
      this.clampTarget();
    }
    if (!this.dragging) {
      this.clampImmediate();
    }
  }

  setMapSize(size: number): void {
    this.mapSize = Math.max(4, finiteOr(size, 32));
  }

  get viewport(): { width: number; height: number } {
    return { width: this.viewportWidth, height: this.viewportHeight };
  }

  get isDragging(): boolean {
    return this.dragging;
  }

  get hasMotion(): boolean {
    if (this.target !== null) return true;
    if (Math.hypot(this.vx, this.vy) >= STOP_VELOCITY_PX) return true;
    const b = this.legalBounds(this.zoom);
    return (
      this.x < b.minX - 0.5 ||
      this.x > b.maxX + 0.5 ||
      this.y < b.minY - 0.5 ||
      this.y > b.maxY + 0.5
    );
  }

  /** Legal screen-space offset bounds keeping the valley center inside the map box. */
  legalBounds(scale: number): { minX: number; maxX: number; minY: number; maxY: number } {
    const s = clamp(finiteOr(scale, 1), CAMERA_MIN_ZOOM, CAMERA_MAX_ZOOM);
    const half = (this.mapSize * TW) / 2;
    const minX = this.viewportWidth / 2 - half * s;
    const maxX = this.viewportWidth / 2 + half * s;
    const minY = this.viewportHeight / 2 - this.mapSize * TH * s;
    const maxY = this.viewportHeight / 2;
    return { minX, maxX, minY, maxY };
  }

  /** Computes an ergonomic fit-to-viewport scale and center for the full valley. */
  computeResetTarget(width = this.viewportWidth, height = this.viewportHeight): CameraTarget {
    const w = Math.max(1, finiteOr(width, 800));
    const h = Math.max(1, finiteOr(height, 600));
    const compact = w <= 600 || h <= 600;
    const usableWidth = Math.max(160, w - (compact ? 24 : 48));
    const usableHeight = Math.max(160, h - (compact ? 132 : 146));
    const boundsWidth = this.mapSize * TW;
    const boundsHeight = this.mapSize * TH + MAX_HEIGHT * HEIGHT_PX;
    const zoom = clamp(
      Math.min(1.2, usableWidth / boundsWidth, usableHeight / boundsHeight),
      CAMERA_MIN_ZOOM,
      CAMERA_MAX_ZOOM,
    );
    const cx = this.mapSize / 2;
    const cy = this.mapSize / 2 + 0.5;
    const wx = (cx - cy) * (TW / 2);
    const wy = (cx + cy) * (TH / 2);
    const tx = w / 2 - wx * zoom;
    const ty = h / 2 - wy * zoom;
    const b = this.legalBoundsFor(w, h, zoom);
    return {
      x: clamp(tx, b.minX, b.maxX),
      y: clamp(ty, b.minY, b.maxY),
      zoom,
    };
  }

  private legalBoundsFor(w: number, h: number, scale: number): { minX: number; maxX: number; minY: number; maxY: number } {
    const half = (this.mapSize * TW) / 2;
    return {
      minX: w / 2 - half * scale,
      maxX: w / 2 + half * scale,
      minY: h / 2 - this.mapSize * TH * scale,
      maxY: h / 2,
    };
  }

  reset(immediate = false): void {
    const goal = this.computeResetTarget();
    this.vx = 0;
    this.vy = 0;
    this.samples.length = 0;
    if (immediate) {
      this.x = goal.x;
      this.y = goal.y;
      this.zoom = goal.zoom;
      this.target = null;
    } else {
      this.target = goal;
    }
  }

  /** Sets camera immediately to a world-space point and optional zoom (used on mount/rotation). */
  setImmediate(wx: number, wy: number, zoom = this.zoom): void {
    const z = clamp(finiteOr(zoom, this.zoom), CAMERA_MIN_ZOOM, CAMERA_MAX_ZOOM);
    this.zoom = z;
    this.x = this.viewportWidth / 2 - finiteOr(wx, 0) * z;
    this.y = this.viewportHeight / 2 - finiteOr(wy, 0) * z;
    this.vx = 0;
    this.vy = 0;
    this.target = null;
    this.samples.length = 0;
    this.clampImmediate();
  }

  /** Smoothly centers the camera on a world-space coordinate (or snaps when immediate). */
  focusWorld(wx: number, wy: number, immediate = false): void {
    const baseZoom = this.target ? this.target.zoom : this.zoom;
    const b = this.legalBounds(baseZoom);
    const tx = clamp(this.viewportWidth / 2 - finiteOr(wx, 0) * baseZoom, b.minX, b.maxX);
    const ty = clamp(this.viewportHeight / 2 - finiteOr(wy, 0) * baseZoom, b.minY, b.maxY);
    this.vx = 0;
    this.vy = 0;
    this.samples.length = 0;
    if (immediate) {
      this.x = tx;
      this.y = ty;
      this.zoom = baseZoom;
      this.target = null;
    } else {
      this.target = { x: tx, y: ty, zoom: baseZoom };
    }
  }

  /** Smoothly zooms around a screen-space anchor (e.g. cursor, viewport center, or button). */
  zoomToward(factor: number, sx = this.viewportWidth / 2, sy = this.viewportHeight / 2, immediate = false): void {
    if (!Number.isFinite(factor) || factor <= 0) return;
    const anchorX = finiteOr(sx, this.viewportWidth / 2);
    const anchorY = finiteOr(sy, this.viewportHeight / 2);
    const baseX = this.target ? this.target.x : this.x;
    const baseY = this.target ? this.target.y : this.y;
    const baseZoom = this.target ? this.target.zoom : this.zoom;
    const nextZoom = clamp(baseZoom * factor, CAMERA_MIN_ZOOM, CAMERA_MAX_ZOOM);
    const wx = (anchorX - baseX) / baseZoom;
    const wy = (anchorY - baseY) / baseZoom;
    const b = this.legalBounds(nextZoom);
    const nextX = clamp(anchorX - wx * nextZoom, b.minX, b.maxX);
    const nextY = clamp(anchorY - wy * nextZoom, b.minY, b.maxY);
    this.vx = 0;
    this.vy = 0;
    if (immediate) {
      this.x = nextX;
      this.y = nextY;
      this.zoom = nextZoom;
      this.target = null;
    } else {
      this.target = { x: nextX, y: nextY, zoom: nextZoom };
    }
  }

  /** Smooth keyboard / programmatic pan step. */
  nudgePan(dx: number, dy: number, immediate = false): void {
    const baseX = this.target ? this.target.x : this.x;
    const baseY = this.target ? this.target.y : this.y;
    const baseZoom = this.target ? this.target.zoom : this.zoom;
    const b = this.legalBounds(baseZoom);
    const nextX = clamp(baseX + finiteOr(dx, 0), b.minX, b.maxX);
    const nextY = clamp(baseY + finiteOr(dy, 0), b.minY, b.maxY);
    this.vx = 0;
    this.vy = 0;
    if (immediate) {
      this.x = nextX;
      this.y = nextY;
      this.target = null;
    } else {
      this.target = { x: nextX, y: nextY, zoom: baseZoom };
    }
  }

  /** Call when a pointer starts interacting with the canvas to stop any active glide immediately. */
  beginGesture(): void {
    this.dragging = true;
    this.vx = 0;
    this.vy = 0;
    this.target = null;
    this.samples.length = 0;
  }

  /** 1:1 drag panning with soft rubber-band resistance beyond the valley edges. */
  applyDragPan(dx: number, dy: number, nowMs: number): void {
    const ddx = finiteOr(dx, 0);
    const ddy = finiteOr(dy, 0);
    const b = this.legalBounds(this.zoom);

    const resisted = (val: number, delta: number, min: number, max: number): number => {
      if (val < min && delta < 0) {
        const over = min - val;
        return Math.max(min - OVERSCROLL_PX, val + delta / (1 + over / 55));
      }
      if (val > max && delta > 0) {
        const over = val - max;
        return Math.min(max + OVERSCROLL_PX, val + delta / (1 + over / 55));
      }
      return clamp(val + delta, min - OVERSCROLL_PX, max + OVERSCROLL_PX);
    };

    const prevX = this.x;
    const prevY = this.y;
    this.x = resisted(this.x, ddx, b.minX, b.maxX);
    this.y = resisted(this.y, ddy, b.minY, b.maxY);

    if (Number.isFinite(nowMs)) {
      this.samples.push({ dx: this.x - prevX, dy: this.y - prevY, t: nowMs });
      if (this.samples.length > 10) this.samples.shift();
    }
  }

  /** 1:1 two-finger pinch zoom anchored at the midpoint between fingers with simultaneous pan. */
  applyPinch(scaleFactor: number, anchorX: number, anchorY: number, panDx = 0, panDy = 0): void {
    this.dragging = true;
    this.vx = 0;
    this.vy = 0;
    this.target = null;
    this.samples.length = 0;
    if (!Number.isFinite(scaleFactor) || scaleFactor <= 0) return;
    const old = this.zoom;
    const next = clamp(old * scaleFactor, CAMERA_MIN_ZOOM, CAMERA_MAX_ZOOM);
    const ax = finiteOr(anchorX, this.viewportWidth / 2);
    const ay = finiteOr(anchorY, this.viewportHeight / 2);
    const wx = (ax - this.x) / old;
    const wy = (ay - this.y) / old;
    this.zoom = next;
    const b = this.legalBounds(next);
    this.x = clamp(ax - wx * next + finiteOr(panDx, 0), b.minX - OVERSCROLL_PX, b.maxX + OVERSCROLL_PX);
    this.y = clamp(ay - wy * next + finiteOr(panDy, 0), b.minY - OVERSCROLL_PX, b.maxY + OVERSCROLL_PX);
  }

  /** Releases active drag gesture and launches smooth inertial velocity from recent swipe samples. */
  endGesture(nowMs: number, withInertia = true): void {
    this.dragging = false;
    if (!withInertia || !this.samples.length || !Number.isFinite(nowMs)) {
      this.vx = 0;
      this.vy = 0;
      this.samples.length = 0;
      return;
    }
    const last = this.samples[this.samples.length - 1]!;
    if (nowMs - last.t > RELEASE_FRESHNESS_MS) {
      this.vx = 0;
      this.vy = 0;
      this.samples.length = 0;
      return;
    }
    const cutoff = nowMs - VELOCITY_WINDOW_MS;
    let sumDx = 0;
    let sumDy = 0;
    let firstT = last.t;
    for (const s of this.samples) {
      if (s.t >= cutoff) {
        sumDx += s.dx;
        sumDy += s.dy;
        if (s.t < firstT) firstT = s.t;
      }
    }
    const spanSec = Math.max(0.016, (nowMs - firstT) / 1000);
    let vx = sumDx / spanSec;
    let vy = sumDy / spanSec;
    const speed = Math.hypot(vx, vy);
    if (speed > MAX_INERTIA_SPEED) {
      const k = MAX_INERTIA_SPEED / speed;
      vx *= k;
      vy *= k;
    }
    if (speed < STOP_VELOCITY_PX * 2) {
      this.vx = 0;
      this.vy = 0;
    } else {
      this.vx = vx;
      this.vy = vy;
    }
    this.samples.length = 0;
  }

  /** Advances inertia, smooth easing targets, and soft elastic boundary spring-back. */
  step(dtMs: number, reducedMotion = false): CameraSnapshot {
    const dtSec = clamp(finiteOr(dtMs, 0), 0, 100) / 1000;

    if (this.dragging) {
      return { x: this.x, y: this.y, zoom: this.zoom };
    }

    if (this.target) {
      if (reducedMotion || dtSec <= 0) {
        if (reducedMotion) {
          this.x = this.target.x;
          this.y = this.target.y;
          this.zoom = this.target.zoom;
          this.target = null;
          this.clampImmediate();
        }
        return { x: this.x, y: this.y, zoom: this.zoom };
      }
      const alpha = 1 - Math.exp(-EASE_RATE * dtSec);
      this.x += (this.target.x - this.x) * alpha;
      this.y += (this.target.y - this.y) * alpha;
      this.zoom += (this.target.zoom - this.zoom) * alpha;
      if (
        Math.abs(this.target.x - this.x) < 0.35 &&
        Math.abs(this.target.y - this.y) < 0.35 &&
        Math.abs(this.target.zoom - this.zoom) < 0.0015
      ) {
        this.x = this.target.x;
        this.y = this.target.y;
        this.zoom = this.target.zoom;
        this.target = null;
      }
      return { x: this.x, y: this.y, zoom: this.zoom };
    }

    if (reducedMotion) {
      this.vx = 0;
      this.vy = 0;
      this.clampImmediate();
      return { x: this.x, y: this.y, zoom: this.zoom };
    }

    if (dtSec <= 0) {
      return { x: this.x, y: this.y, zoom: this.zoom };
    }

    const b = this.legalBounds(this.zoom);

    // 1. Inertial glide with exponential damping
    if (this.vx !== 0 || this.vy !== 0) {
      this.x += this.vx * dtSec;
      this.y += this.vy * dtSec;

      const decay = Math.exp(-INERTIA_FRICTION * dtSec);
      this.vx *= decay;
      this.vy *= decay;

      // Extra braking if momentum carries the camera into the soft overscroll margin
      const outBrake = Math.exp(-22 * dtSec);
      if ((this.x < b.minX && this.vx < 0) || (this.x > b.maxX && this.vx > 0)) this.vx *= outBrake;
      if ((this.y < b.minY && this.vy < 0) || (this.y > b.maxY && this.vy > 0)) this.vy *= outBrake;

      this.x = clamp(this.x, b.minX - OVERSCROLL_PX, b.maxX + OVERSCROLL_PX);
      this.y = clamp(this.y, b.minY - OVERSCROLL_PX, b.maxY + OVERSCROLL_PX);

      if (Math.hypot(this.vx, this.vy) < STOP_VELOCITY_PX) {
        this.vx = 0;
        this.vy = 0;
      }
    }

    // 2. Smooth spring-back from soft overscroll margin into legal valley bounds
    const spring = 1 - Math.exp(-SPRING_BACK_RATE * dtSec);
    if (this.x < b.minX) {
      this.x += (b.minX - this.x) * spring;
      if (b.minX - this.x < 0.4) this.x = b.minX;
    } else if (this.x > b.maxX) {
      this.x += (b.maxX - this.x) * spring;
      if (this.x - b.maxX < 0.4) this.x = b.maxX;
    }
    if (this.y < b.minY) {
      this.y += (b.minY - this.y) * spring;
      if (b.minY - this.y < 0.4) this.y = b.minY;
    } else if (this.y > b.maxY) {
      this.y += (b.maxY - this.y) * spring;
      if (this.y - b.maxY < 0.4) this.y = b.maxY;
    }

    return { x: this.x, y: this.y, zoom: this.zoom };
  }

  private clampTarget(): void {
    if (!this.target) return;
    const b = this.legalBounds(this.target.zoom);
    this.target.x = clamp(this.target.x, b.minX, b.maxX);
    this.target.y = clamp(this.target.y, b.minY, b.maxY);
  }

  clampImmediate(): void {
    const b = this.legalBounds(this.zoom);
    this.x = clamp(this.x, b.minX, b.maxX);
    this.y = clamp(this.y, b.minY, b.maxY);
  }
}
