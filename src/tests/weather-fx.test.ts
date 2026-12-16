import { describe, expect, it } from 'vitest';
import { Container, Texture } from 'pixi.js';
import { weatherProfileFor, weatherWind } from '../game/rendering/weather';
import { DynamicWeatherFx } from '../game/rendering/weatherFx';

describe('dynamic isometric weather effects', () => {
  it('activates gentle rain showers, autumn falling leaves, and winter snow drifts per season', () => {
    const rainSpring = weatherProfileFor('spring', 'rain', true);
    expect(rainSpring.rain).toBeGreaterThan(0.6);
    expect(rainSpring.rainSplashes).toBeGreaterThan(0.6);
    expect(rainSpring.snow).toBe(0);
    expect(rainSpring.autumnLeaves).toBe(0);

    const autumnClear = weatherProfileFor('autumn', 'clear', true);
    expect(autumnClear.autumnLeaves).toBeGreaterThan(0.7);
    expect(autumnClear.snowDrifts).toBe(0);

    const winterSnow = weatherProfileFor('winter', 'snow', true);
    expect(winterSnow.snow).toBe(1);
    expect(winterSnow.snowDrifts).toBe(1);
    expect(winterSnow.autumnLeaves).toBe(0);

    const winterClear = weatherProfileFor('winter', 'clear', true);
    expect(winterClear.snow).toBe(0);
    expect(winterClear.snowDrifts).toBeGreaterThan(0.2);

    const disabled = weatherProfileFor('autumn', 'rain', false);
    expect(disabled).toEqual({
      rain: 0,
      rainSplashes: 0,
      snow: 0,
      snowDrifts: 0,
      autumnLeaves: 0,
      springPetals: 0,
    });
  });

  it('produces smooth isometric-aligned wind gusts', () => {
    const wWinter = weatherWind(4200, 'snow', 'winter');
    const wAutumn = weatherWind(4200, 'overcast', 'autumn');
    expect(wWinter.x).toBeLessThan(0);
    expect(wAutumn.x).toBeGreaterThan(0);
    expect(wWinter.y).toBeCloseTo(Math.abs(wWinter.x) * 0.48, 5);
    expect(wWinter.gust).toBeGreaterThanOrEqual(0);
    expect(wWinter.gust).toBeLessThanOrEqual(1);
  });

  it('spawns and cleans up pooled particles across rain, autumn leaves, and winter snow drifts', () => {
    const worldGround = new Container();
    const worldAir = new Container();
    const screenFx = new Container();
    const fx = new DynamicWeatherFx(worldGround, worldAir, screenFx, () => ({ tex: Texture.WHITE }));

    const baseCtx = {
      day: 12,
      enabled: true,
      motion: true,
      dt: 250,
      time: 1000,
      speedFactor: 1,
      detail: 2 as const,
      lowQuality: false,
      screenWidth: 1280,
      screenHeight: 720,
      worldBounds: { minX: -400, maxX: 400, minY: 0, maxY: 600 },
      waterTiles: [[4, 4], [5, 4]] as const,
      forestTiles: [[6, 5], [7, 5]] as const,
    };

    // Rain shower + ground/water splashes
    for (let i = 0; i < 6; i++) fx.update({ ...baseCtx, season: 'spring', weather: 'rain', time: 1000 + i * 250 });
    expect(fx.particleCount).toBeGreaterThan(20);
    expect(screenFx.children.length).toBeGreaterThan(0);
    expect(worldGround.children.length).toBeGreaterThan(0);

    // Autumn falling leaves
    for (let i = 0; i < 8; i++) fx.update({ ...baseCtx, season: 'autumn', weather: 'clear', time: 3000 + i * 250 });
    expect(worldAir.children.length).toBeGreaterThan(0);

    // Winter snowfall + ground-skimming snow drifts
    for (let i = 0; i < 8; i++) fx.update({ ...baseCtx, season: 'winter', weather: 'snow', time: 6000 + i * 250 });
    expect(fx.particleCount).toBeGreaterThan(20);

    // Reduced motion immediately clears active particles
    fx.update({ ...baseCtx, season: 'winter', weather: 'snow', motion: false, time: 9000 });
    expect(fx.particleCount).toBe(0);
    fx.destroy();
  });
});
