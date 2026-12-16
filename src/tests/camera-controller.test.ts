import { describe, expect, it } from 'vitest';
import { Graphics } from 'pixi.js';
import { CameraController, CAMERA_MAX_ZOOM, CAMERA_MIN_ZOOM } from '../game/rendering/cameraController';
import { pedestrianSidewalkOffset, smoothPedestrianSidewalkOffset } from '../game/rendering/trafficMath';
import { drawGroundTile } from '../game/rendering/sprites';
import { SEASON_PALETTE } from '../game/rendering/palette';

describe('CameraController smooth physics and bounds', () => {
  const makeCamera = (w = 390, h = 844) => {
    const cam = new CameraController();
    cam.setMapSize(32);
    cam.setViewport(w, h);
    cam.reset(true);
    return cam;
  };

  it('coasts with smooth inertia after a pan flick and decelerates to rest', () => {
    const cam = makeCamera();
    cam.zoomToward(2, 195, 422, true);
    const startX = cam.x;

    cam.beginGesture();
    cam.applyDragPan(24, 0, 100);
    cam.applyDragPan(24, 0, 116);
    cam.applyDragPan(24, 0, 132);
    const afterDragX = cam.x;
    expect(afterDragX).toBeGreaterThan(startX);

    cam.endGesture(140, true);
    expect(cam.vx).toBeGreaterThan(100);

    for (let i = 0; i < 120; i++) cam.step(16, false);
    expect(cam.x).toBeGreaterThan(afterDragX);
    expect(cam.vx).toBe(0);
    expect(cam.vy).toBe(0);
  });

  it('produces zero drift if the finger pauses before releasing', () => {
    const cam = makeCamera();
    cam.zoomToward(2, 195, 422, true);
    cam.beginGesture();
    cam.applyDragPan(30, 10, 100);
    cam.endGesture(350, true); // 250ms pause before lift
    expect(cam.vx).toBe(0);
    expect(cam.vy).toBe(0);
  });

  it('applies soft elastic resistance past edges and springs smoothly back inside bounds', () => {
    const cam = makeCamera();
    cam.zoomToward(1.6, 195, 422, true);
    const bounds = cam.legalBounds(cam.zoom);

    cam.beginGesture();
    for (let i = 0; i < 40; i++) cam.applyDragPan(80, 0, i * 16);
    // Soft overscroll allows pulling slightly beyond maxX without teleporting to infinity
    expect(cam.x).toBeGreaterThan(bounds.maxX);
    expect(cam.x).toBeLessThanOrEqual(bounds.maxX + 141);

    cam.endGesture(40 * 16, false);
    for (let i = 0; i < 80; i++) cam.step(16, false);
    expect(cam.x).toBeCloseTo(bounds.maxX, 0);
  });

  it('eases zoom smoothly around a focal screen anchor and respects zoom clamps', () => {
    const cam = makeCamera(844, 390);
    const initialZoom = cam.zoom;
    cam.zoomToward(1.5, 500, 200, false);
    // Not snapped on frame 0
    expect(cam.zoom).toBe(initialZoom);
    for (let i = 0; i < 60; i++) cam.step(16, false);
    expect(cam.zoom).toBeCloseTo(Math.min(CAMERA_MAX_ZOOM, initialZoom * 1.5), 2);

    cam.zoomToward(0.01, 422, 195, true);
    expect(cam.zoom).toBe(CAMERA_MIN_ZOOM);
    cam.zoomToward(100, 422, 195, true);
    expect(cam.zoom).toBe(CAMERA_MAX_ZOOM);
  });

  it('tracks two-finger pinch zoom around the finger midpoint', () => {
    const cam = makeCamera(390, 844);
    const anchorX = 240;
    const anchorY = 380;
    const worldBeforeX = (anchorX - cam.x) / cam.zoom;
    const worldBeforeY = (anchorY - cam.y) / cam.zoom;

    cam.applyPinch(1.35, anchorX, anchorY, 0, 0);
    const worldAfterX = (anchorX - cam.x) / cam.zoom;
    const worldAfterY = (anchorY - cam.y) / cam.zoom;

    expect(worldAfterX).toBeCloseTo(worldBeforeX, 3);
    expect(worldAfterY).toBeCloseTo(worldBeforeY, 3);
  });

  it('snaps immediately without momentum when reducedMotion is enabled', () => {
    const cam = makeCamera();
    cam.zoomToward(1.4, 195, 422, false);
    cam.step(16, true);
    expect(cam.hasMotion).toBe(false);
    expect(cam.zoom).toBeGreaterThan(0.24);
  });

  it('preserves valley center across portrait <-> landscape orientation resize and stays finite', () => {
    const cam = makeCamera(390, 844);
    cam.zoomToward(1.5, 195, 422, true);
    const centerBeforeX = (390 / 2 - cam.x) / cam.zoom;
    const centerBeforeY = (844 / 2 - cam.y) / cam.zoom;

    cam.setViewport(844, 390);
    const centerAfterX = (844 / 2 - cam.x) / cam.zoom;
    const centerAfterY = (390 / 2 - cam.y) / cam.zoom;

    expect(centerAfterX).toBeCloseTo(centerBeforeX, 3);
    expect(centerAfterY).toBeCloseTo(centerBeforeY, 3);

    cam.step(NaN, false);
    cam.applyDragPan(NaN, Infinity, NaN);
    expect(Number.isFinite(cam.x)).toBe(true);
    expect(Number.isFinite(cam.y)).toBe(true);
    expect(Number.isFinite(cam.zoom)).toBe(true);
  });
});

describe('sidewalk visuals and pedestrian sidewalk routing', () => {
  it('places pedestrians squarely on sidewalks outside vehicle lanes and on bridge decks', () => {
    expect(pedestrianSidewalkOffset(1, 0, 1, 'street')).toEqual([0, 0.39]);
    expect(pedestrianSidewalkOffset(1, 0, -1, 'street')).toEqual([0, -0.39]);
    expect(pedestrianSidewalkOffset(1, 0, 1, 'bridge')).toEqual([0, 0.28]);
    expect(pedestrianSidewalkOffset(0, 1, 1, 'narrow')).toEqual([-0.24, 0]);
  });

  it('smoothly curves pedestrians around corners and street-to-bridge transitions', () => {
    const start = smoothPedestrianSidewalkOffset(1, 0, 0, 1, 0, 1, 'street', 'street');
    const mid = smoothPedestrianSidewalkOffset(1, 0, 0, 1, 0.225, 1, 'street', 'street');
    const end = smoothPedestrianSidewalkOffset(1, 0, 0, 1, 0.45, 1, 'street', 'street');
    expect(start).toEqual([0, 0.39]);
    expect(end).toEqual([-0.39, 0]);
    expect(mid[0]).toBeCloseTo(-0.195, 3);
    expect(mid[1]).toBeCloseTo(0.195, 3);

    const bridgeMid = smoothPedestrianSidewalkOffset(1, 0, 1, 0, 0.225, 1, 'street', 'bridge');
    expect(bridgeMid[1]).toBeCloseTo((0.39 + 0.28) / 2, 3);
    expect(smoothPedestrianSidewalkOffset(1, 0, 0, 1, NaN, 1)).toEqual([0, 0.39]);
  });

  it('draws sidewalks cleanly on both unpaved dirt roads and paved streets across topologies', () => {
    const linkCases = [
      { negX: false, posX: false, negY: false, posY: false },
      { negX: true, posX: true, negY: false, posY: false },
      { negX: true, posX: false, negY: true, posY: false },
      { negX: true, posX: true, negY: true, posY: true },
    ];
    for (const paved of [false, true]) {
      for (const links of linkCases) {
        const g = new Graphics();
        drawGroundTile(g, 8, 8, 'grass', 1, true, SEASON_PALETTE.spring, { height: 0, frontLeft: 0, frontRight: 0 }, 'dirt', 2, paved, links);
        expect(g.context.instructions.length).toBeGreaterThan(8);
        g.destroy();
      }
    }
  });
});
