import { Container, Graphics, Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { Season } from '../game/core/time';
import { CinematicFx } from '../game/rendering/cinematicFx';
import {
  boatBuoyancy,
  sampleWaveHeight,
  sampleWindField,
  treeBendAt,
  weatherWindScale,
} from '../game/rendering/naturePhysics';
import { SEASON_PALETTE } from '../game/rendering/palette';
import {
  drawForestUndergrowth,
  drawGroundTile,
  drawRocks,
  drawTree,
} from '../game/rendering/sprites';
import {
  analyzeMountainRanges,
  drawMountainMassif,
  drawMountainSaddle,
} from '../game/rendering/mountainRange';
import {
  createSeamlessTerrainPatterns,
  drawOrganicBiomeSeams,
  drawOrganicFertilePatch,
  drawOrganicWaterTile,
  fbmNoise2D,
  sampleContinuousGrass,
  smoothNoise2D,
} from '../game/rendering/terrainBlend';
import { createNewGame } from '../game/scenarios/newGame';
import { homeProvince } from '../game/systems/economy';

describe('realistic geography physics, animations, and procedural models', () => {
  it('scales valley wind strength by weather and season and propagates spatial gust fronts', () => {
    expect(weatherWindScale('rain', 'summer')).toBeGreaterThan(weatherWindScale('clear', 'summer'));
    expect(weatherWindScale('snow', 'winter')).toBeGreaterThan(weatherWindScale('clear', 'spring'));
    expect(weatherWindScale('overcast', 'autumn')).toBeGreaterThan(weatherWindScale('overcast', 'summer'));

    let calmSum = 0;
    let rainSum = 0;
    const forcesAcrossMap = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const t = i * 0.7;
      const calm = sampleWindField(i * 120, i * 85, t, 'clear', 'summer');
      const rain = sampleWindField(i * 120, i * 85, t, 'rain', 'autumn');
      calmSum += calm.force;
      rainSum += rain.force;
      expect(calm.gust).toBeGreaterThanOrEqual(0);
      expect(calm.gust).toBeLessThanOrEqual(1);
      forcesAcrossMap.add(calm.force.toFixed(3));
    }

    expect(rainSum).toBeGreaterThan(calmSum * 1.8);
    expect(forcesAcrossMap.size).toBeGreaterThan(6);
  });

  it('bends supple trees more than stiff evergreens and stays within safe visual bounds', () => {
    let suppleTotal = 0;
    let stiffTotal = 0;
    let clearTotal = 0;
    let stormTotal = 0;

    for (let i = 0; i < 16; i++) {
      const t = i * 0.45;
      const supple = treeBendAt(240, 180, t, 'rain', 'autumn', 0.78, 1.1);
      const stiff = treeBendAt(240, 180, t, 'rain', 'autumn', 1.32, 1.1);
      const clear = treeBendAt(240, 180, t, 'clear', 'summer', 1.0, 0.5);
      const storm = treeBendAt(240, 180, t, 'rain', 'autumn', 1.0, 0.5);

      suppleTotal += Math.abs(supple.skewX);
      stiffTotal += Math.abs(stiff.skewX);
      clearTotal += Math.abs(clear.skewX);
      stormTotal += Math.abs(storm.skewX);

      for (const b of [supple, stiff, clear, storm]) {
        expect(b.skewX).toBeGreaterThanOrEqual(-0.15);
        expect(b.skewX).toBeLessThanOrEqual(0.16);
        expect(b.rotation).toBeGreaterThanOrEqual(-0.08);
        expect(b.rotation).toBeLessThanOrEqual(0.09);
        expect(b.scaleY).toBeGreaterThanOrEqual(0.96);
        expect(b.scaleY).toBeLessThanOrEqual(1.0);
      }
    }

    expect(suppleTotal).toBeGreaterThan(stiffTotal * 1.25);
    expect(stormTotal).toBeGreaterThan(clearTotal * 1.5);
  });

  it('computes open-sea swells stronger than sheltered lakes and realistic bounded boat buoyancy', () => {
    let seaAmp = 0;
    let lakeAmp = 0;
    let rainWhitecap = 0;
    let clearLakeWhitecap = 0;

    for (let i = 0; i < 30; i++) {
      const t = i * 0.35;
      const seaClear = sampleWaveHeight(6, 10, t, false, 'clear');
      const lakeClear = sampleWaveHeight(6, 10, t, true, 'clear');
      const seaRain = sampleWaveHeight(6, 10, t, false, 'rain');
      seaAmp += Math.abs(seaClear.elevation);
      lakeAmp += Math.abs(lakeClear.elevation);
      rainWhitecap += seaRain.whitecap;
      clearLakeWhitecap += lakeClear.whitecap;

      const seaBoat = boatBuoyancy(6, 10, t, false, 'rain');
      const lakeBoat = boatBuoyancy(6, 10, t, true, 'clear');
      expect(Number.isFinite(seaBoat.heaveY)).toBe(true);
      expect(Math.abs(seaBoat.pitchRad)).toBeLessThanOrEqual(0.11);
      expect(Math.abs(lakeBoat.pitchRad)).toBeLessThanOrEqual(0.11);
    }

    expect(seaAmp).toBeGreaterThan(lakeAmp * 1.5);
    expect(rainWhitecap).toBeGreaterThan(clearLakeWhitecap);
  });

  it('renders all 4 tree species, forest undergrowth, rocks, coastal wet-sand, and connected alpine massifs cleanly', () => {
    const seasons: Season[] = ['spring', 'summer', 'autumn', 'winter'];
    for (const season of seasons) {
      const pal = SEASON_PALETTE[season];
      for (let species = 0; species < 4; species++) {
        const g = new Graphics();
        expect(() => drawTree(g, pal, species, 0.95)).not.toThrow();
        g.destroy();
      }

      const under = new Graphics();
      expect(() => drawForestUndergrowth(under, pal, 2)).not.toThrow();
      under.destroy();

      const rockG = new Graphics();
      expect(() => drawRocks(rockG, 1, true)).not.toThrow();
      expect(() => drawRocks(rockG, 0, false)).not.toThrow();
      rockG.destroy();

      const mtnG = new Graphics();
      expect(() =>
        drawGroundTile(mtnG, 5, 6, 'mountain', 3, false, pal, {
          height: 3,
          frontLeft: 1,
          frontRight: 2,
          mtnNegX: true,
          mtnPosX: true,
          mtnNegY: true,
          mtnPosY: true,
          mtnCount: 4,
        }),
      ).not.toThrow();
      mtnG.destroy();

      const coastG = new Graphics();
      expect(() =>
        drawGroundTile(coastG, 4, 8, 'sand', 1, false, pal, {
          height: 0,
          frontLeft: 0,
          frontRight: 0,
          wetNegX: true,
          wetPosY: true,
        }),
      ).not.toThrow();
      coastG.destroy();
    }
  });

  it('drifts wind-driven alpine ridge mist over mountain tiles and cleans up cleanly on destroy', () => {
    const worldShadows = new Container();
    const worldNightGlow = new Container();
    const worldActionFx = new Container();
    const screenAtmosphere = new Container();
    const fx = new CinematicFx(
      worldShadows,
      worldNightGlow,
      worldActionFx,
      screenAtmosphere,
      () => ({ tex: Texture.WHITE, x: 0, y: 0 }),
    );

    const game = createNewGame({ seed: 99, mode: 'campaign', culture: 'turkish' });
    const prov = homeProvince(game);
    const mountainTiles: [number, number][] = [
      [1, 1],
      [2, 1],
      [3, 1],
      [2, 2],
      [3, 2],
      [4, 2],
    ];

    for (let i = 0; i < 6; i++) {
      fx.update({
        province: prov,
        hour: 7.2,
        season: 'autumn',
        weather: 'overcast',
        night: 0.05,
        motion: true,
        dt: 50,
        time: i * 50,
        speedFactor: 1,
        detail: 2,
        lowQuality: false,
        screenWidth: 1280,
        screenHeight: 720,
        worldBounds: { minX: -2000, maxX: 2000, minY: -2000, maxY: 2000 },
        forestTiles: [[6, 6], [7, 6]],
        mountainTiles,
      });
    }

    // Alpine ridge mist sprites should be attached to worldActionFx and remain alive cleanly
    expect(worldActionFx.children.length).toBeGreaterThan(0);

    fx.destroy();
    expect(worldActionFx.children.length).toBe(0);
  });

  it('merges adjacent mountain tiles into monumental multi-tile massifs and connecting ridge saddles instead of one tiny cone per tile', () => {
    const game = createNewGame({ seed: 42, mode: 'campaign', culture: 'turkish' });
    const prov = homeProvince(game);
    const totalMtnTiles = prov.tiles.filter((t) => t.terrain === 'mountain' && !t.road).length;
    expect(totalMtnTiles).toBeGreaterThan(8);

    const layout = analyzeMountainRanges(prov);
    // Multi-tile massifs dramatically reduce tile-grid repetition (far fewer monumental peaks than tiles)
    expect(layout.peaks.length).toBeGreaterThan(0);
    expect(layout.peaks.length).toBeLessThan(totalMtnTiles * 0.5);

    // Every peak should have monumental scale, valid left-to-right isometric lower hull, and realistic slope
    const maxHeight = Math.max(...layout.peaks.map((p) => p.peakHeight));
    const maxMass = Math.max(...layout.peaks.map((p) => p.mass));
    expect(maxHeight).toBeGreaterThan(85);
    expect(maxMass).toBeGreaterThanOrEqual(3);
    for (const peak of layout.peaks) {
      expect(peak.lowerHull.length).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < peak.lowerHull.length; i++) {
        expect(peak.lowerHull[i]!.x).toBeGreaterThan(peak.lowerHull[i - 1]!.x);
      }
    }

    // Adjacent summits in a long mountain chain should be stitched together by concave saddles behind both peaks
    expect(layout.saddles.length).toBeGreaterThan(0);
    const peakById = new Map(layout.peaks.map((p) => [p.id, p]));
    for (const saddle of layout.saddles) {
      expect(saddle.colY).toBeLessThan(saddle.baseColY - 12);
      expect(saddle.colY).toBeGreaterThan(Math.min(saddle.ay, saddle.by));
      // Extract the two peak IDs from saddle.id = `saddle-${pa.id}-${pb.id}` and verify zIndex sits behind BOTH
      const match = /^saddle-(mtn-\d+-\d+)-(mtn-\d+-\d+)$/.exec(saddle.id);
      expect(match).not.toBeNull();
      const pa = peakById.get(match![1]!)!;
      const pb = peakById.get(match![2]!)!;
      expect(saddle.zIndex).toBeLessThan(pa.zIndex);
      expect(saddle.zIndex).toBeLessThan(pb.zIndex);
    }

    // Every massif and saddle renders cleanly across all 4 seasons and detail levels
    const seasons: Season[] = ['spring', 'summer', 'autumn', 'winter'];
    for (const season of seasons) {
      const pal = SEASON_PALETTE[season];
      for (const peak of layout.peaks) {
        const g = new Graphics();
        expect(() => drawMountainMassif(g, peak, pal, 2)).not.toThrow();
        g.destroy();
      }
      for (const saddle of layout.saddles) {
        const g = new Graphics();
        expect(() => drawMountainSaddle(g, saddle, pal, 2)).not.toThrow();
        g.destroy();
      }
    }

    // Summit coordinates also anchor high-altitude mist in CinematicFx cleanly
    const worldShadows = new Container();
    const worldNightGlow = new Container();
    const worldActionFx = new Container();
    const screenAtmosphere = new Container();
    const fx = new CinematicFx(
      worldShadows,
      worldNightGlow,
      worldActionFx,
      screenAtmosphere,
      () => ({ tex: Texture.WHITE, x: 0, y: 0 }),
    );

    fx.update({
      province: prov,
      hour: 6.9,
      season: 'spring',
      weather: 'overcast',
      night: 0,
      motion: true,
      dt: 50,
      time: 500,
      speedFactor: 1,
      detail: 2,
      lowQuality: false,
      screenWidth: 1280,
      screenHeight: 720,
      worldBounds: { minX: -2500, maxX: 2500, minY: -2500, maxY: 2500 },
      forestTiles: [],
      mountainSummits: layout.peaks.map((p) => ({ x: p.summitX, y: p.summitY, height: p.peakHeight })),
    });
    expect(worldActionFx.children.length).toBeGreaterThan(0);
    fx.destroy();
  });

  it('produces smooth continuous meadow tones without checkerboard alternation and renders curved shorelines and organic biome blends', () => {
    // Noise values are deterministic and bounded in [0, 1]
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const n = smoothNoise2D(x * 0.35, y * 0.35);
        const f = fbmNoise2D(x * 0.25, y * 0.25);
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThanOrEqual(1);
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThanOrEqual(1);
      }
    }

    // Continuous grass changes gently between neighboring tiles (no harsh chessboard jump)
    const summer = SEASON_PALETTE.summer;
    const channelDiff = (a: number, b: number): number =>
      Math.abs(((a >> 16) & 255) - ((b >> 16) & 255)) +
      Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)) +
      Math.abs((a & 255) - (b & 255));
    const uniqueMeadowShades = new Set<number>();
    for (let y = 0; y < 6; y++) {
      for (let x = 0; x < 6; x++) {
        const c = sampleContinuousGrass(x, y, summer);
        const right = sampleContinuousGrass(x + 1, y, summer);
        uniqueMeadowShades.add(c);
        expect(channelDiff(c, right)).toBeLessThan(28);
      }
    }
    expect(uniqueMeadowShades.size).toBeGreaterThan(10);

    // Headless pattern creation returns null cleanly without throwing
    expect(() => createSeamlessTerrainPatterns()).not.toThrow();

    // Curved inner-corner water banks, rounded fertile plots, peninsula rounding & dune/moss seams render cleanly across all seasons
    const seasons: Season[] = ['spring', 'summer', 'autumn', 'winter'];
    for (const season of seasons) {
      const pal = SEASON_PALETTE[season];
      const g = new Graphics();
      expect(() =>
        drawOrganicWaterTile(
          g,
          0,
          0,
          4,
          5,
          'water',
          pal,
          {
            waterDepth: 0,
            coastNegX: true,
            coastNegY: true,
            coastPosX: true,
            coastPosY: true,
            shoreSandNegX: true,
            diagLandBottom: true,
          },
          2,
        ),
      ).not.toThrow();
      expect(() =>
        drawOrganicFertilePatch(
          g,
          64,
          32,
          5,
          5,
          'fertile',
          sampleContinuousGrass(5, 5, pal),
          pal,
          { sameFertileNegX: true, sameFertilePosX: false, sameFertileNegY: false, sameFertilePosY: true },
          2,
        ),
      ).not.toThrow();
      expect(() =>
        drawOrganicBiomeSeams(
          g,
          128,
          64,
          6,
          6,
          'sand',
          sampleContinuousGrass(6, 6, pal),
          pal,
          { wetNegX: true, wetNegY: true, sameSandPosX: false, sameSandPosY: false },
          2,
        ),
      ).not.toThrow();
      expect(() =>
        drawOrganicBiomeSeams(
          g,
          192,
          96,
          7,
          7,
          'grass',
          sampleContinuousGrass(7, 7, pal),
          pal,
          { wetPosX: true, adjSandNegX: true, adjForestNegY: true },
          2,
        ),
      ).not.toThrow();
      g.destroy();
    }
  });
});
