import { describe, expect, it } from 'vitest';
import { Box3, Mesh, Vector3 } from 'three';
import { URBAN_IDS, URBAN_MODELS } from '../game/data/urbanBuildingModels';
import { portSpectrum } from '../game/rendering/three/portSpectrum';
import { createUrbanBuilding } from '../game/rendering/three/urbanBuildingGeometry';

describe('urban architectural meshes', () => {
  it('generates a repeatable spectral port surface at the intended RMS', () => {
    const waves = portSpectrum();
    expect(waves.rms).toBeCloseTo(.04, 6);
    expect(waves.bytes.length).toBe(waves.size ** 2 * 4);
    expect(waves.bytes).toEqual(portSpectrum().bytes);
    expect(waves.bytes.some((b, i) => i % 4 === 0 && Math.abs(b - 128) > 3)).toBe(true);
  });

  it.each(URBAN_IDS)('%s builds finite, material-batched geometry', id => {
    const model = createUrbanBuilding(id);
    const bounds = new Box3().setFromObject(model);
    const size = bounds.getSize(new Vector3());
    expect([...bounds.min, ...bounds.max].every(Number.isFinite)).toBe(true);
    expect(size.x).toBeLessThanOrEqual(URBAN_MODELS[id].width);
    expect(size.z).toBeLessThanOrEqual(URBAN_MODELS[id].depth);
    expect(size.y).toBeGreaterThan(3);
    expect(model.children.length).toBeGreaterThan(3);
    expect(model.children.length).toBeLessThan(23);
    for (const mesh of model.children) {
      if (!(mesh instanceof Mesh)) throw new Error('Unexpected non-mesh asset');
      expect(mesh.geometry.getAttribute('normal').count).toBe(mesh.geometry.getAttribute('position').count);
      expect(mesh.geometry.getAttribute('position').count).toBeGreaterThan(2);
    }
  });

  it('maintains valid isometric painter order for government_hall, high_school, port, and storefronts', () => {
    const gov = URBAN_MODELS.government_hall.parts;
    const stringcourses = gov.filter(
      p => p.shape === 'box' && p.mat === 'stucco' && p.size[2] > 8 && p.size[1] < 0.3 && p.p[1] > 1,
    );
    expect(stringcourses).toHaveLength(3);
    for (const band of stringcourses) expect(band.shape === 'box' && band.omitMapTop).toBe(true);
    const govDoorGlass = gov.findIndex(p => p.shape === 'box' && p.mat === 'clearGlass' && p.p[2] > 4 && p.p[2] < 5);
    const govFrontCol = gov.findIndex(p => p.shape === 'cylinder' && p.p[2] === 7);
    expect(govDoorGlass).toBeGreaterThan(-1);
    expect(govFrontCol).toBeGreaterThan(govDoorGlass);

    const school = URBAN_MODELS.high_school.parts;
    const leftWing = school.findIndex(p => p.shape === 'box' && p.mat === 'brick' && p.p[0] === -8.65 && p.size[1] > 7);
    const centerPavilion = school.findIndex(p => p.shape === 'box' && p.mat === 'stucco' && p.p[0] === 0 && p.size[1] > 9);
    const rightWing = school.findIndex(p => p.shape === 'box' && p.mat === 'brick' && p.p[0] === 8.65 && p.size[1] > 7);
    expect(leftWing).toBeGreaterThan(-1);
    expect(centerPavilion).toBeGreaterThan(leftWing);
    expect(rightWing).toBeGreaterThan(centerPavilion);

    const port = URBAN_MODELS.port.parts;
    const backContainer = port.findIndex(p => p.shape === 'box' && p.p[2] === -9.1);
    const warehouse = port.findIndex(p => p.shape === 'box' && p.p[2] === -8.7 && p.size[0] === 9.5);
    const frontContainer = port.findIndex(p => p.shape === 'box' && p.p[2] === -6.5);
    expect(backContainer).toBeGreaterThan(-1);
    expect(warehouse).toBeGreaterThan(backContainer);
    expect(frontContainer).toBeGreaterThan(warehouse);

    for (const id of ['barber_shop', 'coffee_shop', 'tech_store', 'clothing_store'] as const) {
      const parts = URBAN_MODELS[id].parts;
      const glassIdx = parts.findIndex(p => p.shape === 'box' && p.mat === 'clearGlass');
      const glassPart = parts[glassIdx];
      expect(glassIdx, id).toBeGreaterThan(-1);
      const glassZ = glassPart && glassPart.shape === 'box' ? glassPart.p[2] : 0;
      const interiorIdx = parts.findIndex(
        p => p.shape === 'box' && p.p[2] < glassZ && p.p[1] > 0.1 && p.p[1] < 2.2 && p.size[1] < 2.2,
      );
      expect(interiorIdx, id).toBeGreaterThan(-1);
      expect(glassIdx, id).toBeGreaterThan(interiorIdx);
    }
  });
});

