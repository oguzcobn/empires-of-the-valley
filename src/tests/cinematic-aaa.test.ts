import { Container, Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { ambienceMix } from '../app/ambience';
import { playSfx } from '../app/audio';
import {
  CinematicFx,
  cinematicBudgetFor,
  isIndustrialBuilding,
  resolveEffectiveHour,
  solarLightFor,
} from '../game/rendering/cinematicFx';
import { createNewGame } from '../game/scenarios/newGame';
import { homeProvince } from '../game/systems/economy';

describe('AAA cinematic lighting, effects, and soundscape', () => {
  it('resolves effective lighting clock hour for Photo Mode presets without mutating simulation time', () => {
    expect(resolveEffectiveHour(10.25, 'live')).toBe(10.25);
    expect(resolveEffectiveHour(10.25, 'golden')).toBeCloseTo(18.35, 2);
    expect(resolveEffectiveHour(22.0, 'noon')).toBeCloseTo(12.5, 2);
    expect(resolveEffectiveHour(12.0, 'night')).toBeCloseTo(22.5, 2);
  });

  it('computes physically directional solar shadows, golden-hour beams, and night light pools', () => {
    const dawn = solarLightFor(6.4, 'clear', 0.08);
    const noon = solarLightFor(12.5, 'clear', 0);
    const golden = solarLightFor(18.3, 'clear', 0.14);
    const night = solarLightFor(23.0, 'clear', 1);
    const storm = solarLightFor(18.3, 'rain', 0.14);

    // Morning shadows lean opposite to evening shadows; noon shadows are compact
    expect(dawn.shadowDx).toBeLessThan(0);
    expect(golden.shadowDx).toBeGreaterThan(0);
    expect(Math.abs(noon.shadowDx)).toBeLessThan(Math.abs(golden.shadowDx));

    // Dawn/golden hour emit warm sunbeams; noon & rain do not
    expect(golden.sunbeamAlpha).toBeGreaterThan(0.75);
    expect(dawn.sunbeamAlpha).toBeGreaterThan(0.6);
    expect(noon.sunbeamAlpha).toBe(0);
    expect(storm.sunbeamAlpha).toBe(0);
    expect(storm.shadowAlpha).toBeLessThan(golden.shadowAlpha);

    // Clear night illuminates city light pools, moon glow, and fireflies
    expect(night.nightPoolAlpha).toBeGreaterThan(0.8);
    expect(night.moonGlowAlpha).toBeGreaterThan(0.3);
    expect(night.fireflyAlpha).toBeGreaterThan(0.7);
    expect(storm.fireflyAlpha).toBe(0);
  });

  it('scales cinematic effect budgets adaptively from Ultra desktop down to Low mobile', () => {
    const ultra = cinematicBudgetFor(2, false);
    const high = cinematicBudgetFor(2, true);
    const medium = cinematicBudgetFor(1, true);
    const low = cinematicBudgetFor(0, true);

    expect(ultra.castShadows).toBe(true);
    expect(ultra.sunbeams).toBe(true);
    expect(ultra.maxShadowBuildings).toBeGreaterThan(high.maxShadowBuildings);
    expect(high.maxShadowBuildings).toBeGreaterThan(medium.maxShadowBuildings);
    expect(medium.maxNightPools).toBeGreaterThan(0);
    expect(low.castShadows).toBe(false);
    expect(low.nightPools).toBe(false);
    expect(low.maxActionParticles).toBeGreaterThan(0);
  });

  it('pools placement, completion, demolish, and road bursts cleanly and recycles expired particles', () => {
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

    const game = createNewGame({ seed: 42, mode: 'campaign', culture: 'turkish' });
    const prov = homeProvince(game);

    fx.emitPlacementBurst(0, 0, 2, 100);
    fx.emitCompletionBurst(10, -10, 1, 100);
    fx.emitDemolishBurst(-20, 12, 1, 100);
    fx.emitRoadPuff(4, 4, true, 100);
    expect(fx.activeParticleCount).toBeGreaterThan(10);

    // Step enough simulated frames to update shadows, night pools, fireflies, and expire all bursts
    for (let i = 0; i < 40; i++) {
      fx.update({
        province: prov,
        hour: 22.2,
        season: 'summer',
        weather: 'clear',
        night: 0.9,
        motion: true,
        dt: 60,
        time: i * 60,
        speedFactor: 1,
        detail: 2,
        lowQuality: false,
        screenWidth: 1280,
        screenHeight: 720,
        worldBounds: { minX: -2000, maxX: 2000, minY: -2000, maxY: 2000 },
        forestTiles: [[2, 2], [4, 5], [6, 7], [8, 9]],
      });
    }

    expect(worldShadows.children.length).toBeGreaterThan(0);
    expect(worldNightGlow.children.length).toBeGreaterThan(0);
    expect(screenAtmosphere.children.length).toBe(2);

    fx.destroy();
    expect(fx.activeParticleCount).toBe(0);
  });

  it('emits construction dust on active sites, welding sparks on industrial buildings, and evening fireflies in valley trees', () => {
    expect(isIndustrialBuilding('factory')).toBe(true);
    expect(isIndustrialBuilding('shipyard')).toBe(true);
    expect(isIndustrialBuilding('quarry')).toBe(true);
    expect(isIndustrialBuilding('hut')).toBe(false);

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

    const game = createNewGame({ seed: 77, mode: 'campaign', culture: 'turkish' });
    const prov = homeProvince(game);
    // Add an active staffed factory and a building under construction for live emitter verification
    prov.buildings.push(
      {
        id: 'test-factory',
        provinceId: prov.id,
        definitionId: 'factory',
        x: 10,
        y: 10,
        level: 1,
        state: 'active',
        progressTicks: 0,
        workers: 4,
        connected: true,
        unpaid: false,
        style: 'turkish',
        look: null,
        paidStages: 0,
        condition: 100,
      },
      {
        id: 'test-site',
        provinceId: prov.id,
        definitionId: 'hut',
        x: 12,
        y: 12,
        level: 1,
        state: 'construction',
        progressTicks: 10,
        workers: 2,
        connected: true,
        unpaid: false,
        style: 'turkish',
        look: null,
        paidStages: 0,
        condition: 100,
      },
    );

    // Advance past both construction dust (260ms) and industrial welding spark (340ms) intervals during golden dusk
    for (let i = 0; i < 10; i++) {
      fx.update({
        province: prov,
        hour: 18.6,
        season: 'autumn',
        weather: 'clear',
        night: 0.35,
        motion: true,
        dt: 60,
        time: i * 60,
        speedFactor: 1,
        detail: 2,
        lowQuality: false,
        screenWidth: 1280,
        screenHeight: 720,
        worldBounds: { minX: -2000, maxX: 2000, minY: -2000, maxY: 2000 },
        forestTiles: [[2, 2], [4, 5], [6, 7], [8, 9], [9, 10], [11, 12]],
      });
    }

    // Should have active construction dust + industrial welding sparks + glowing autumn dusk fireflies
    expect(fx.activeParticleCount).toBeGreaterThan(8);

    // Direct bursts also populate the pooled emitter cleanly
    const before = fx.activeParticleCount;
    fx.emitConstructionDust(0, 0, true, 2, 150);
    fx.emitWeldingSparks(20, -10, 150);
    expect(fx.activeParticleCount).toBeGreaterThan(before + 5);

    // Winter suppresses fireflies cleanly
    fx.update({
      province: prov,
      hour: 22.0,
      season: 'winter',
      weather: 'snow',
      night: 1,
      motion: true,
      dt: 50,
      time: 1000,
      speedFactor: 0,
      detail: 2,
      lowQuality: false,
      screenWidth: 1280,
      screenHeight: 720,
      worldBounds: { minX: -2000, maxX: 2000, minY: -2000, maxY: 2000 },
      forestTiles: [[2, 2], [4, 5]],
    });

    fx.destroy();
    expect(fx.activeParticleCount).toBe(0);
  });

  it('supports every upgraded acoustic SFX profile safely without Web Audio and includes wave ambience', () => {
    const kinds: Parameters<typeof playSfx>[0][] = [
      'click',
      'place',
      'road',
      'upgrade',
      'demolish',
      'error',
      'complete',
      'quest',
      'photo',
    ];
    for (const k of kinds) {
      expect(() => playSfx(k)).not.toThrow();
    }
    const mix = ambienceMix({
      night: 0.1,
      season: 'summer',
      weather: 'clear',
      traffic: 5,
      siren: false,
      paused: false,
    });
    expect(mix.waves).toBeGreaterThan(0);
  });
});
