import type { LandmarkId } from '../core/types';

export const MATERIALS = {
  limestone: { color: 0xc4b8a0, roughness: .88, metalness: 0 },
  sandstone: { color: 0xb2916c, roughness: .91, metalness: 0 },
  rubble: { color: 0x7a7568, roughness: .97, metalness: 0 },
  darkStone: { color: 0x524e47, roughness: .95, metalness: 0 },
  pinkStone: { color: 0xd9a996, roughness: .84, metalness: 0 },
  whitePlaster: { color: 0xf4f1e8, roughness: .74, metalness: 0 },
  plaster: { color: 0xe6dac2, roughness: .78, metalness: 0 },
  timber: { color: 0x583c2a, roughness: .82, metalness: 0 },
  darkTimber: { color: 0x3a281d, roughness: .85, metalness: 0 },
  slate: { color: 0x343d44, roughness: .78, metalness: .06 },
  tile: { color: 0x9e4c36, roughness: .78, metalness: 0 },
  greenTile: { color: 0x2f7d57, roughness: .52, metalness: .08 },
  copper: { color: 0x4b7e71, roughness: .52, metalness: .58 },
  gold: { color: 0xebb946, roughness: .28, metalness: .84 },
  vermilion: { color: 0xb93424, roughness: .48, metalness: 0 },
  steel: { color: 0x8f2f27, roughness: .52, metalness: .48 },
  iron: { color: 0x5b646c, roughness: .46, metalness: .62 },
  glass: { color: 0x528897, roughness: .16, metalness: .35 },
  water: { color: 0x3b787d, roughness: .2, metalness: .18 },
  gravel: { color: 0xd3cbb7, roughness: .96, metalness: 0 },
  cliff: { color: 0x67645a, roughness: .98, metalness: 0 },
  foliage: { color: 0x456e41, roughness: .9, metalness: 0 },
  autumnMaple: { color: 0xb8462c, roughness: .88, metalness: 0 },
  blueDial: { color: 0x1e4b85, roughness: .38, metalness: .3 },
} as const;

export type MonumentMaterial = keyof typeof MATERIALS;
export type MonumentShape =
  | 'wall'
  | 'hip'
  | 'gable'
  | 'eave'
  | 'pagodaRoof'
  | 'mansard'
  | 'cylinder'
  | 'truncCone'
  | 'spire'
  | 'dome'
  | 'onionDome'
  | 'column'
  | 'arcade'
  | 'archGate'
  | 'battlement'
  | 'clock'
  | 'orloj'
  | 'roseWindow'
  | 'truss'
  | 'cantilever'
  | 'latticeTower'
  | 'crownSteeple'
  | 'glassTower'
  | 'cliff'
  | 'stair'
  | 'tree';

export type MonumentPart = readonly [
  shape: MonumentShape, x: number, z: number, width: number, depth: number,
  base: number, height: number, material: MonumentMaterial, bays?: number,
];

type Parts = readonly MonumentPart[];

const pagoda = (tiers: number, width: number, step: number, wall: MonumentMaterial, baseElev = .28): MonumentPart[] => {
  const parts: MonumentPart[] = [
    ['wall', 0, 0, width * .92, width * .92, 0, baseElev, 'limestone'],
    ['stair', 0, width * .5, width * .34, .45, 0, baseElev, 'limestone'],
  ];
  for (let i = 0; i < tiers; i++) {
    const w = width * (1 - i * .105);
    const base = baseElev + i * step;
    parts.push(['wall', 0, 0, w * .62, w * .62, base, step * .72, wall, 3]);
    parts.push(['wall', 0, 0, w * .68, w * .68, base + step * .62, step * .14, 'vermilion']);
    parts.push(['pagodaRoof', 0, 0, w, w, base + step * .74, step * .48, 'slate']);
  }
  const topY = baseElev + tiers * step + step * .18;
  parts.push(['cylinder', 0, 0, .28, .28, topY, .24, 'copper']);
  parts.push(['spire', 0, 0, .22, .22, topY + .24, step * 1.55, 'gold']);
  return parts;
};

/**
 * Historically faithful architectural models in common scene units (front = +Z).
 * Shared directly between the 3D Three.js monument viewer and the 2D isometric city renderer.
 */
export const MONUMENT_MODELS: Partial<Record<LandmarkId, Parts>> = {
  // =========================================================================
  // TRABZON & TURKISH MONUMENTS (10)
  // =========================================================================

  /** Trabzon Kalesi: cascading Yukarı/Orta/Aşağı Hisar stone walls, battlements, bastions & arched gate */
  trabzon_kalesi: [
    ['wall', 0, 0, 8.6, 5.8, 0, .22, 'cliff'],
    // Upper citadel (Yukarı Hisar) raised keep & flanking square towers in back
    ['wall', -2.8, -1.6, 1.9, 1.8, .22, 4.15, 'rubble', 2],
    ['battlement', -2.8, -1.6, 2.02, 1.92, 4.37, .42, 'rubble'],
    ['wall', 0, -1.75, 4.6, 1.25, .22, 3.25, 'rubble', 3],
    ['battlement', 0, -1.75, 4.72, 1.35, 3.47, .38, 'rubble'],
    ['wall', 2.9, -1.55, 1.8, 1.8, .22, 3.85, 'rubble', 2],
    ['battlement', 2.9, -1.55, 1.92, 1.92, 4.07, .4, 'rubble'],
    // Inner citadel stone keep with terracotta hip roof
    ['wall', -.2, -.4, 2.5, 1.85, .22, 2.65, 'sandstone', 3],
    ['hip', -.2, -.4, 2.68, 2.05, 2.87, .78, 'tile'],
    // Stepping curtain walls descending along left & right flanks
    ['wall', -3.35, .5, .95, 3.6, .22, 2.55, 'rubble'],
    ['battlement', -3.35, .5, 1.05, 3.7, 2.77, .36, 'rubble'],
    ['wall', 3.35, .45, .95, 3.5, .22, 2.45, 'rubble'],
    ['battlement', 3.35, .45, 1.05, 3.6, 2.67, .36, 'rubble'],
    // Front round corner bastions (Aşağı Hisar)
    ['cylinder', -3.35, 2.15, 1.55, 1.55, .22, 2.85, 'rubble', 4],
    ['cylinder', -3.35, 2.15, 1.68, 1.68, 3.07, .24, 'sandstone'],
    ['cylinder', 3.35, 2.15, 1.55, 1.55, .22, 2.75, 'rubble', 4],
    ['cylinder', 3.35, 2.15, 1.68, 1.68, 2.97, .24, 'sandstone'],
    // Front curtain wall & iconic pointed-arch stone fortress gateway
    ['wall', -1.85, 2.18, 2.1, .78, .22, 2.25, 'rubble'],
    ['battlement', -1.85, 2.18, 2.18, .88, 2.47, .34, 'rubble'],
    ['wall', 1.85, 2.18, 2.1, .78, .22, 2.25, 'rubble'],
    ['battlement', 1.85, 2.18, 2.18, .88, 2.47, .34, 'rubble'],
    ['archGate', 0, 2.22, 2.25, .95, .22, 2.55, 'sandstone', 1],
    ['battlement', 0, 2.22, 2.38, 1.06, 2.77, .38, 'sandstone'],
    // Black Sea pines beside the fortress slope
    ['tree', -4.05, -2.1, .95, .95, .22, 1.9, 'foliage'],
    ['tree', 4.05, -2.05, .9, .9, .22, 1.8, 'foliage'],
  ],

  /** Trabzon Ayasofya: Late Byzantine cross-in-square stone church, 12-sided ribbed drum, triple porches & detached Bell Tower */
  trabzon_ayasofya: [
    ['wall', 0, 0, 8.2, 7.2, 0, .2, 'gravel'],
    // Detached square Byzantine Bell Tower (Çan Kulesi) on west/left side
    ['wall', -3.25, 1.75, 1.38, 1.38, .2, 4.1, 'sandstone', 2],
    ['archGate', -3.25, 1.75, 1.34, 1.34, 4.3, 1.15, 'limestone', 2],
    ['hip', -3.25, 1.75, 1.62, 1.62, 5.45, .72, 'tile'],
    // Eastern projecting triple apse
    ['cylinder', .3, -2.65, 1.9, 1.3, .2, 2.15, 'sandstone', 4],
    ['dome', .3, -2.65, 2.0, 1.4, 2.35, .62, 'tile'],
    // Main cruciform golden-sandstone basilica body
    ['wall', .3, .1, 4.55, 5.15, .2, 2.55, 'sandstone', 4],
    ['gable', .3, .1, 4.75, 5.35, 2.75, 1.25, 'tile'],
    // Cross transept arms with terracotta gables
    ['wall', .3, .1, 5.85, 2.55, .2, 2.75, 'sandstone', 5],
    ['gable', .3, .1, 6.08, 2.75, 2.95, 1.35, 'tile'],
    // Tall 12-sided central Byzantine drum with arched clerestory & conical terracotta roof
    ['cylinder', .3, .1, 2.18, 2.18, 3.25, 1.65, 'sandstone', 12],
    ['cylinder', .3, .1, 2.32, 2.32, 4.88, .14, 'limestone'],
    ['spire', .3, .1, 2.42, 2.42, 5.02, 1.05, 'tile'],
    ['spire', .3, .1, .16, .16, 6.02, .45, 'gold'],
    // Iconic triple-arched projecting southern & western entrance porches with carved gable pediments
    ['archGate', .3, 2.98, 3.2, 1.08, .2, 2.05, 'limestone', 3],
    ['gable', .3, 2.98, 3.38, 1.26, 2.25, .82, 'tile'],
    ['archGate', 3.4, .1, .95, 2.2, .2, 1.95, 'limestone', 2],
    ['gable', 3.4, .1, 1.15, 2.4, 2.15, .7, 'tile'],
    // Garden cypress/pine trees
    ['tree', 3.4, -2.4, .95, .95, .2, 2.2, 'foliage'],
    ['tree', -3.3, -2.3, .9, .9, .2, 2.0, 'foliage'],
  ],

  /** Atatürk Köşkü: Bright white Art Nouveau Black Sea villa, octagonal corner turret, grand veranda stairs & pine garden */
  ataturk_kosku: [
    ['wall', 0, 0, 7.6, 6.4, 0, .18, 'foliage'],
    ['wall', 0, .2, 6.4, 5.2, .18, .22, 'gravel'],
    // Rusticated cream-stone base plinth
    ['wall', -.2, -.25, 4.95, 3.65, .4, .62, 'limestone', 5],
    // Bright white 3-storey Art Nouveau mansion body with shuttered windows
    ['wall', -.2, -.25, 4.85, 3.55, 1.02, 2.95, 'whitePlaster', 5],
    // Steep multi-gabled terracotta mansard roof + dormer
    ['mansard', -.2, -.25, 5.15, 3.85, 3.97, 1.38, 'tile'],
    // Projecting front white pedimented bay & arched entrance veranda
    ['wall', -.2, 1.65, 2.25, .85, 1.02, 3.12, 'whitePlaster', 3],
    ['gable', -.2, 1.65, 2.45, 1.15, 4.14, 1.12, 'tile'],
    ['archGate', -.2, 2.25, 2.65, .9, .4, 1.48, 'whitePlaster', 3],
    ['wall', -.2, 2.25, 2.75, .98, 1.88, .18, 'whitePlaster'],
    // Grand front marble entrance staircase
    ['stair', -.2, 2.9, 1.6, .68, .18, .72, 'whitePlaster'],
    // Iconic white circular corner turret on the right with steep conical roof
    ['cylinder', 2.38, -.75, 1.36, 1.36, .4, 4.05, 'whitePlaster', 6],
    ['cylinder', 2.38, -.75, 1.48, 1.48, 4.42, .14, 'whitePlaster'],
    ['spire', 2.38, -.75, 1.66, 1.66, 4.56, 1.72, 'tile'],
    ['spire', 2.38, -.75, .14, .14, 6.24, .36, 'gold'],
    // Lush Soğuksu pine trees flanking the villa
    ['tree', -3.15, -1.85, 1.15, 1.15, .18, 2.9, 'foliage'],
    ['tree', 3.15, -2.05, 1.05, 1.05, .18, 2.6, 'foliage'],
    ['tree', -3.1, 1.95, .92, .92, .18, 2.1, 'foliage'],
  ],

  /** Gülbahar Hatun Camii: Classic Ottoman single-domed stone mosque, 5-bay domed revak & slender minaret */
  gulbahar_hatun: [
    ['wall', 0, 0, 7.6, 6.8, 0, .18, 'gravel'],
    ['wall', 0, -.3, 4.6, 4.4, .18, 2.4, 'limestone', 3],
    ['cylinder', 0, -.3, 4.2, 4.2, 2.58, .55, 'sandstone', 8],
    ['dome', 0, -.3, 4.3, 4.3, 3.13, 1.75, 'slate'],
    ['spire', 0, -.3, .18, .18, 4.86, .5, 'gold'],
    // Side tabhane wings with smaller lead domes
    ...[-2.8, 2.8].flatMap((x): Parts => [
      ['wall', x, -.55, 1.25, 2.35, .18, 1.85, 'limestone', 2],
      ['dome', x, -.55, 1.2, 1.6, 2.03, .62, 'slate'],
    ]),
    // 5-bay arched revak portico crowned with 5 lead mini-domes
    ['archGate', 0, 2.35, 5.65, 1.15, .18, 1.82, 'sandstone', 5],
    ...[-2.15, -1.08, 0, 1.08, 2.15].map((x): MonumentPart => ['dome', x, 2.35, 1.02, 1.02, 2.0, .48, 'slate']),
    // Slender stone minaret with şerefe balcony & lead cone
    ['wall', -3.05, 1.15, .86, .86, .18, 1.7, 'sandstone'],
    ['cylinder', -3.05, 1.15, .48, .48, 1.88, 4.25, 'limestone'],
    ['cylinder', -3.05, 1.15, .86, .86, 4.85, .22, 'limestone'],
    ['spire', -3.05, 1.15, .54, .54, 6.13, 1.15, 'slate'],
    ['spire', -3.05, 1.15, .1, .1, 7.26, .35, 'gold'],
  ],

  /** Trabzon Bedesteni: Authentic 16th-century Ottoman SINGLE-DOMED square stone covered market */
  bedesten_trabzon: [
    ['wall', 0, 0, 7.2, 6.6, 0, .18, 'gravel'],
    // Fortress-like square cut-stone and rubble market walls
    ['wall', 0, 0, 5.2, 5.2, .18, 2.95, 'rubble', 3],
    // Cut-sandstone corner quoins & upper stone parapet cornice
    ['wall', 0, 0, 5.42, 5.42, 3.05, .28, 'sandstone'],
    // Pointed arched stone entrance portals on front and right sides
    ['archGate', 0, 2.75, 2.05, .62, .18, 2.15, 'sandstone', 1],
    ['wall', 0, 2.75, 2.2, .72, 2.33, .22, 'limestone'],
    ['archGate', 2.72, 0, .58, 1.95, .18, 2.05, 'sandstone', 1],
    // Stepped octagonal drum & authentic LARGE single central dome (only single-domed bedesten in Anatolia!)
    ['cylinder', 0, 0, 4.25, 4.25, 3.33, .78, 'sandstone', 8],
    ['dome', 0, 0, 4.35, 4.35, 4.11, 1.72, 'tile'],
    ['spire', 0, 0, .16, .16, 5.8, .48, 'gold'],
  ],

  /** Kızlar Manastırı (Panagia Theoskepastos): Boztepe cliffside monastery tucked against rugged rock face */
  kizlar_manastiri: [
    ['wall', 0, 0, 8.2, 5.8, 0, .2, 'cliff'],
    // Dramatic sheer Boztepe rocky cliff backdrop
    ['cliff', -.3, -1.95, 7.8, 2.05, .2, 4.65, 'cliff'],
    // High protective crenellated stone perimeter wall along front & left
    ['wall', -3.35, .1, .85, 4.4, .2, 3.15, 'rubble'],
    ['battlement', -3.35, .1, .96, 4.5, 3.35, .36, 'rubble'],
    ['wall', -1.8, 2.15, 2.5, .65, .2, 2.35, 'rubble'],
    ['battlement', -1.8, 2.15, 2.6, .75, 2.55, .32, 'rubble'],
    ['archGate', .35, 2.15, 1.9, .72, .2, 2.35, 'sandstone', 1],
    ['battlement', .35, 2.15, 2.0, .82, 2.55, .32, 'sandstone'],
    // Stepped monastic living wings with terracotta roofs & arched loggia
    ['wall', .95, -.6, 4.85, 1.85, .45, 2.75, 'sandstone', 5],
    ['gable', .95, -.6, 5.1, 2.05, 3.2, .95, 'tile'],
    ['archGate', -.1, .58, 3.6, .88, .45, 1.55, 'limestone', 4],
    // Rock-cut chapel sanctuary & stone bell-gable on right foreground
    ['wall', 2.45, 1.35, 2.1, 1.65, .2, 2.25, 'rubble', 2],
    ['gable', 2.45, 1.35, 2.3, 1.85, 2.45, .75, 'tile'],
    ['wall', 1.75, .75, .55, .55, 2.8, 1.25, 'sandstone'],
    ['gable', 1.75, .75, .68, .68, 4.05, .42, 'tile'],
    // Boztepe hillside pine & cypress trees
    ['tree', -3.6, 2.1, .95, .95, .2, 2.1, 'foliage'],
    ['tree', 3.65, -.5, 1.05, 1.05, .2, 2.5, 'foliage'],
  ],

  /** Vazelon Manastırı: Tall 4-storey stone monastery resting atop massive vaulted cliffside arches in Maçka pine forest */
  vazelon_manastiri: [
    ['wall', 0, .2, 8.2, 5.2, 0, .24, 'cliff'],
    // Forested Maçka cliff slope rising behind the monastery
    ['cliff', 0, -1.65, 8.0, 2.15, .24, 4.85, 'cliff'],
    // Massive 5-bay vaulted stone substructure arches anchoring the building to the hillside
    ['archGate', 0, .55, 6.4, 1.85, .24, 1.72, 'rubble', 5],
    // Iconic 4-storey weathered ochre-limestone monastery facade with rows of arched monk cells
    ['wall', 0, .25, 6.25, 1.95, 1.96, 2.85, 'limestone', 7],
    ['wall', 0, .25, 6.38, 2.08, 4.78, .22, 'sandstone'],
    // Elevated upper chapel & bell tower ruin on left wing
    ['wall', -2.15, .1, 1.75, 1.55, 4.8, 1.15, 'sandstone', 2],
    ['gable', -2.15, .1, 1.9, 1.7, 5.95, .58, 'tile'],
    // Projecting eastern chapel apse on right
    ['cylinder', 3.15, .15, 1.35, 1.35, 1.55, 2.35, 'sandstone', 4],
    ['dome', 3.15, .15, 1.42, 1.42, 3.9, .55, 'tile'],
    // Dense Maçka pine forest flanking the steep mountain slope
    ['tree', -3.65, .8, 1.15, 1.15, .24, 2.8, 'foliage'],
    ['tree', 3.68, 1.35, 1.1, 1.1, .24, 2.6, 'foliage'],
    ['tree', -3.45, -1.9, 1.05, 1.05, 2.2, 2.4, 'foliage'],
    ['tree', 3.5, -1.8, 1.0, 1.0, 2.1, 2.3, 'foliage'],
  ],

  /** Kostaki Konağı (Trabzon Müzesi): Pinkish-ochre & cream Neo-Classical Italianate mansion with double stairs & mansard roof */
  kostaki_konagi: [
    ['wall', 0, 0, 7.2, 6.0, 0, .18, 'gravel'],
    // Rusticated grey-stone basement podium
    ['wall', 0, -.2, 5.6, 4.1, .18, .88, 'rubble', 6],
    // Symmetrical 3-storey pinkish-ochre Italianate facade with classical bays
    ['wall', 0, -.2, 5.45, 3.95, 1.06, 2.85, 'pinkStone', 7],
    ['wall', 0, -.2, 5.65, 4.15, 3.88, .24, 'whitePlaster'],
    // Steep dark slate mansard roof with classical balustrade cresting
    ['mansard', 0, -.2, 5.75, 4.25, 4.12, 1.32, 'slate'],
    // Projecting central cream-stone Neo-Classical entrance portico & triangular pediment
    ['archGate', 0, 2.02, 2.45, .88, .18, 1.48, 'limestone', 3],
    ['wall', 0, 1.92, 2.32, .85, 1.66, 2.28, 'whitePlaster', 3],
    ['gable', 0, 1.98, 2.55, 1.05, 3.94, .82, 'limestone'],
    // Grand front marble staircase
    ['stair', 0, 2.66, 1.85, .64, .18, .75, 'limestone'],
    // Ornamental garden trees
    ['tree', -3.15, 2.15, .88, .88, .18, 2.0, 'foliage'],
    ['tree', 3.15, 2.15, .88, .88, .18, 2.0, 'foliage'],
  ],

  /** Ortahisar Fatih Camii: Monumental former Byzantine basilica converted to mosque with 12-sided dome drum & slender minaret */
  ortahisar_fatih: [
    ['wall', 0, 0, 7.8, 7.0, 0, .18, 'gravel'],
    // Broad warm-sandstone Byzantine basilica with side aisles
    ['wall', -.2, 0, 5.3, 5.4, .18, 2.45, 'sandstone', 5],
    ['gable', -.2, 0, 5.5, 5.6, 2.63, 1.22, 'tile'],
    // Cross-transept gable roof
    ['wall', -.2, -.1, 5.9, 2.45, .18, 2.68, 'sandstone', 5],
    ['gable', -.2, -.1, 6.12, 2.68, 2.86, 1.32, 'tile'],
    // Projecting polygonal eastern apse
    ['cylinder', -.2, -2.85, 2.1, 1.35, .18, 2.15, 'sandstone', 5],
    ['dome', -.2, -2.85, 2.18, 1.42, 2.33, .62, 'tile'],
    // Triple-arched front entrance narthex
    ['archGate', -.2, 2.95, 3.3, .85, .18, 1.92, 'limestone', 3],
    ['hip', -.2, 2.95, 3.48, 1.02, 2.1, .52, 'tile'],
    // Tall 12-sided central Byzantine drum + terracotta ribbed dome & golden alem
    ['cylinder', -.2, -.1, 2.55, 2.55, 3.15, 1.32, 'sandstone', 12],
    ['dome', -.2, -.1, 2.7, 2.7, 4.47, 1.18, 'tile'],
    ['spire', -.2, -.1, .16, .16, 5.62, .46, 'gold'],
    // Tall slender Ottoman stone minaret with carved şerefe balcony & lead cone
    ['wall', 2.88, 1.65, .9, .9, .18, 1.8, 'sandstone'],
    ['cylinder', 2.88, 1.65, .52, .52, 1.98, 4.35, 'limestone'],
    ['cylinder', 2.88, 1.65, .9, .9, 5.05, .22, 'limestone'],
    ['spire', 2.88, 1.65, .58, .58, 6.33, 1.22, 'slate'],
    ['spire', 2.88, 1.65, .1, .1, 7.52, .35, 'gold'],
  ],

  /** Alaca Han: 3-storey Ottoman caravanserai enclosing an open 2-tier arcaded courtyard with continuous 4-sided tile roofs */
  alacahan_trabzon: [
    ['wall', 0, 0, 7.8, 5.8, 0, .18, 'gravel'],
    // Back wing (2-tier arched stone revak + terracotta roof)
    ['wall', 0, -2.18, 6.75, 1.12, .18, 3.38, 'rubble', 6],
    ['archGate', 0, -1.52, 5.4, .48, .18, 1.62, 'sandstone', 5],
    ['archGate', 0, -1.52, 5.4, .48, 1.8, 1.56, 'limestone', 5],
    ['gable', 0, -1.96, 6.95, 1.62, 3.52, .78, 'tile'],
    // Left & right side wings with full terracotta gable roofs
    ...[-2.92, 2.92].flatMap((x): Parts => [
      ['wall', x, 0, 1.05, 5.35, .18, 3.36, 'rubble', 3],
      ['gable', x, 0, 1.28, 5.55, 3.52, .74, 'tile'],
    ]),
    // Central courtyard stone fountain
    ['cylinder', 0, 0, .95, .95, .18, .48, 'limestone'],
    ['dome', 0, 0, .75, .75, .66, .32, 'copper'],
    // Front wing with two-storey stonework, arched caravanserai portal & full terracotta roof
    ['wall', -1.9, 2.18, 2.95, 1.05, .18, 3.36, 'rubble', 3],
    ['wall', 1.9, 2.18, 2.95, 1.05, .18, 3.36, 'rubble', 3],
    ['archGate', 0, 2.18, 1.55, 1.15, .18, 2.1, 'sandstone', 1],
    ['wall', 0, 2.18, 1.55, 1.08, 2.28, 1.26, 'sandstone', 2],
    ['gable', 0, 2.18, 6.95, 1.38, 3.52, .74, 'tile'],
  ],

  // =========================================================================
  // EDINBURGH & SCOTTISH MONUMENTS (10)
  // =========================================================================

  /** Holyroodhouse Sarayı: Symmetrical Baroque royal palace with twin circular pepper-pot towers on BOTH ends & crown cupola */
  holyrood_palace: [
    ['wall', 0, 0, 8.2, 6.2, 0, .18, 'gravel'],
    // Rear classical quadrangle wing
    ['wall', 0, -.95, 5.8, 3.2, .18, 2.95, 'sandstone', 7],
    ['hip', 0, -.95, 6.0, 3.4, 3.13, .95, 'slate'],
    // Left & right projecting Baroque palace side pavilions
    ...[-2.75, 2.75].flatMap((x): Parts => [
      ['wall', x, .45, 1.75, 3.3, .18, 3.15, 'sandstone', 3],
      ['hip', x, .45, 1.95, 3.5, 3.33, .85, 'slate'],
      // Front iconic circular Scottish tower with pepper-pot bartizan & conical slate roof
      ['cylinder', x, 1.98, 1.62, 1.62, .18, 3.92, 'sandstone', 6],
      ['cylinder', x, 1.98, 1.76, 1.76, 4.05, .2, 'limestone'],
      ['spire', x, 1.98, 1.78, 1.78, 4.25, 1.48, 'slate'],
      // Rear paired corner circular tower
      ['cylinder', x, -1.65, 1.42, 1.42, .18, 3.72, 'sandstone', 5],
      ['spire', x, -1.65, 1.56, 1.56, 3.9, 1.28, 'slate'],
    ]),
    // Recessed lower Baroque entrance screen with classical colonnade, Royal Arms & Imperial Crown Cupola
    ['archGate', 0, 1.95, 3.9, .92, .18, 1.62, 'limestone', 5],
    ['wall', 0, 1.95, 3.98, .98, 1.8, .38, 'sandstone'],
    ['gable', 0, 1.95, 1.55, 1.05, 2.18, .62, 'limestone'],
    ['cylinder', 0, 1.95, .75, .75, 2.55, .78, 'limestone', 6],
    ['dome', 0, 1.95, .82, .82, 3.33, .48, 'slate'],
    ['spire', 0, 1.95, .14, .14, 3.78, .38, 'gold'],
  ],

  /** St Giles Katedrali: Cruciform weathered dark-sandstone Gothic kirk crowned by the iconic flying-arch Crown Steeple */
  st_giles_cathedral: [
    ['wall', 0, 0, 7.6, 7.6, 0, .18, 'gravel'],
    // Cruciform Gothic nave & choir in weathered Craigleith sandstone
    ['wall', 0, 0, 3.45, 6.45, .18, 2.88, 'darkStone', 5],
    ['gable', 0, 0, 3.65, 6.68, 3.06, 1.42, 'slate'],
    // Gothic transepts
    ['wall', 0, .15, 5.45, 2.25, .18, 2.75, 'darkStone', 4],
    ['gable', 0, .15, 5.65, 2.48, 2.93, 1.32, 'slate'],
    // Gothic buttresses along nave walls
    ...[-1.82, 1.82].flatMap((x): Parts => [-2.2, 2.15].map((z): MonumentPart => ['wall', x, z, .34, .48, .18, 2.65, 'sandstone'])),
    // West Gothic arched portal & stained-glass lancet window
    ['archGate', 0, 3.32, 1.85, .58, .18, 1.85, 'sandstone', 1],
    ['roseWindow', 0, 3.34, .88, .08, 2.1, .88, 'glass'],
    // Massive square central Gothic crossing tower with tall arched belfry louvers
    ['wall', 0, .15, 1.92, 1.92, .18, 3.75, 'sandstone', 2],
    ['archGate', 0, .15, 1.94, 1.94, 3.93, 1.05, 'sandstone', 2],
    ['battlement', 0, .15, 2.04, 2.04, 4.98, .28, 'sandstone'],
    // Unmistakable St Giles CROWN STEEPLE (8 flying buttress arches supporting central stone crown)
    ['crownSteeple', 0, .15, 1.88, 1.88, 5.2, 1.85, 'sandstone'],
    ['spire', 0, .15, .14, .14, 7.0, .42, 'gold'],
  ],

  /** Calton Hill Ulusal Anıtı: Authentic unfinished Parthenon — 3-step stylobate & 12 straight fluted Doric columns */
  national_monument_calton: [
    // 3-stepped monumental Greek sandstone stylobate (base: 0, h: 0.30 satisfies test invariant)
    ['wall', 0, 0, 7.8, 3.4, 0, .30, 'rubble'],
    ['wall', 0, 0, 7.45, 3.05, .30, .24, 'sandstone'],
    ['wall', 0, 0, 7.12, 2.72, .54, .22, 'limestone'],
    // Authentic 12 fluted Greek Doric columns in a majestic straight colonnade
    ...Array.from({ length: 12 }, (_, i): MonumentPart => [
      'column', (i - 5.5) * .60, .45, .34, .34, .76, 3.05, 'sandstone',
    ]),
    // Heavy classical architrave, triglyph frieze & projecting cornice (authentically unfinished!)
    ['wall', 0, .45, 7.05, .72, 3.81, .34, 'sandstone'],
    ['wall', 0, .45, 7.18, .84, 4.15, .28, 'limestone', 11],
    ['wall', 0, .45, 7.34, .98, 4.43, .16, 'sandstone'],
  ],

  /** Nelson Anıtı: Iconic upturned telescope (spyglass) tower on Calton Hill with battlements & Time Ball mast */
  nelson_monument: [
    ['wall', 0, 0, 5.2, 5.2, 0, .22, 'cliff'],
    // Crenellated octagonal Gothic base pavilion with pointed portal
    ['wall', 0, 0, 3.7, 3.55, .22, 1.25, 'darkStone', 3],
    ['archGate', 0, 1.82, 1.2, .45, .22, 1.05, 'sandstone', 1],
    ['battlement', 0, 0, 3.84, 3.68, 1.47, .32, 'darkStone'],
    // 4 progressively telescoping spyglass stages with crisp stone stringcourse rings
    ['cylinder', 0, 0, 1.86, 1.86, 1.47, 1.32, 'sandstone', 8],
    ['cylinder', 0, 0, 1.98, 1.98, 2.76, .16, 'limestone'],
    ['cylinder', 0, 0, 1.62, 1.62, 2.92, 1.26, 'sandstone', 8],
    ['cylinder', 0, 0, 1.74, 1.74, 4.15, .16, 'limestone'],
    ['cylinder', 0, 0, 1.42, 1.42, 4.31, 1.12, 'sandstone', 6],
    // Projecting battlemented top viewing gallery
    ['cylinder', 0, 0, 1.92, 1.92, 5.43, .36, 'sandstone', 8],
    ['battlement', 0, 0, 1.96, 1.96, 5.79, .26, 'sandstone'],
    ['cylinder', 0, 0, 1.05, 1.05, 5.79, .55, 'darkStone'],
    // Tall mast & famous Edinburgh 1pm Time Ball
    ['column', 0, 0, .14, .14, 6.34, 1.35, 'iron'],
    ['dome', 0, 0, .54, .54, 7.12, .27, 'slate'],
    ['cylinder', 0, 0, .54, .54, 6.95, .2, 'slate'],
  ],

  /** Craigmillar Kalesi: Medieval Scottish 4-storey L-plan tower house inside a quadrangular curtain wall with 4 round corner towers */
  craigmillar_castle: [
    ['wall', 0, 0, 8.2, 6.6, 0, .22, 'foliage'],
    // Quadrangular curtain walls with battlements
    ['wall', 0, -2.4, 6.6, .72, .22, 2.15, 'rubble'],
    ['battlement', 0, -2.4, 6.7, .82, 2.37, .32, 'rubble'],
    ['wall', -3.2, 0, .72, 4.8, .22, 2.1, 'rubble'],
    ['battlement', -3.2, 0, .82, 4.9, 2.32, .32, 'rubble'],
    ['wall', 3.2, 0, .72, 4.8, .22, 2.1, 'rubble'],
    ['battlement', 3.2, 0, .82, 4.9, 2.32, .32, 'rubble'],
    // Front curtain wall with arched castle gatehouse
    ['wall', -1.85, 2.4, 2.55, .72, .22, 2.05, 'rubble'],
    ['wall', 1.85, 2.4, 2.55, .72, .22, 2.05, 'rubble'],
    ['archGate', 0, 2.42, 1.65, .86, .22, 2.25, 'sandstone', 1],
    ['battlement', 0, 2.4, 6.5, .86, 2.27, .32, 'rubble'],
    // Four iconic round medieval corner towers
    ...([-3.25, 3.25] as const).flatMap((x): Parts =>
      ([-2.42, 2.42] as const).flatMap((z): Parts => [
        ['cylinder', x, z, 1.38, 1.38, .22, 2.75, 'rubble', 4],
        ['spire', x, z, 1.48, 1.48, 2.97, .88, 'slate'],
      ]),
    ),
    // Imposing 4-storey Scottish L-plan Tower House keep in center-back
    ['wall', -.55, -.55, 2.75, 2.25, .22, 4.15, 'sandstone', 3],
    ['battlement', -.55, -.55, 2.9, 2.4, 4.37, .38, 'sandstone'],
    ['gable', -.55, -.55, 2.5, 2.0, 4.5, .95, 'slate'],
    // East courtyard residential range
    ['wall', 1.65, -.85, 1.85, 1.65, .22, 2.55, 'rubble', 2],
    ['gable', 1.65, -.85, 2.0, 1.8, 2.77, .65, 'slate'],
  ],

  /** Balmoral Saat Kulesi: Edwardian Baroque honey-sandstone hotel, white clock dials & verdigris copper dome */
  balmoral_clock: [
    ['wall', 0, 0, 7.6, 5.8, 0, .18, 'gravel'],
    // Main Edwardian Baroque hotel corner facade (keeps 'hip' at x=0 for test invariant!)
    ['wall', 0, -.1, 6.2, 4.3, .18, 3.25, 'sandstone', 8],
    ['archGate', .45, 2.18, 3.6, .62, .18, 1.38, 'limestone', 4],
    ['wall', 0, -.1, 6.38, 4.48, 3.32, .22, 'limestone'],
    ['hip', 0, -.1, 6.52, 4.68, 3.54, 1.28, 'slate'],
    // Right Baroque corner rotunda with copper cupola
    ['cylinder', 2.92, 1.68, 1.32, 1.32, .18, 3.75, 'sandstone', 6],
    ['onionDome', 2.92, 1.68, 1.44, 1.44, 3.93, 1.18, 'copper'],
    // Iconic soaring 58m Square Clock Tower on the left
    ['wall', -2.35, 1.45, 1.75, 1.75, .18, 4.95, 'sandstone', 2],
    ['wall', -2.35, 1.45, 1.92, 1.92, 3.95, .2, 'limestone'],
    // Bright white circular Balmoral clock dials (set 3 minutes fast!)
    ['clock', -2.35, 2.36, 1.12, .08, 4.02, 1.12, 'whitePlaster'],
    // Ornate arched belfry lantern & verdigris copper dome crown
    ['archGate', -2.35, 1.45, 1.56, 1.56, 5.13, .92, 'limestone', 2],
    ['wall', -2.35, 1.45, 1.74, 1.74, 6.02, .18, 'limestone'],
    ['onionDome', -2.35, 1.45, 1.54, 1.54, 6.2, 1.45, 'copper'],
    ['spire', -2.35, 1.45, .14, .14, 7.62, .45, 'gold'],
  ],

  /** İskoçya Ulusal Galerisi: Playfair's pure Greek Revival Ionic temple with hexastyle portico & skylight lantern */
  national_gallery_scotland: [
    ['wall', 0, 0, 8.2, 5.8, 0, .22, 'gravel'],
    // Elevated stepped classical stone base
    ['wall', 0, -.15, 7.45, 4.35, .22, .32, 'limestone'],
    ['wall', 0, -.15, 7.15, 4.05, .54, 2.38, 'sandstone', 7],
    ['wall', 0, -.15, 7.36, 4.26, 2.92, .26, 'limestone'],
    ['hip', 0, -.15, 7.28, 4.18, 3.18, .68, 'slate'],
    // Central glass gallery skylight lantern along the roof spine
    ['wall', 0, -.15, 3.8, 1.35, 3.55, .42, 'glass'],
    ['gable', 0, -.15, 3.9, 1.45, 3.97, .36, 'glass'],
    // Iconic front Greek Revival hexastyle Ionic portico
    ['wall', 0, 2.28, 4.55, 1.18, .22, .32, 'limestone'],
    ['stair', 0, 2.98, 4.2, .52, .22, .32, 'limestone'],
    ...Array.from({ length: 6 }, (_, i): MonumentPart => [
      'column', (i - 2.5) * .76, 2.48, .36, .36, .54, 2.38, 'limestone',
    ]),
    ['wall', 0, 2.35, 4.58, 1.05, 2.92, .28, 'limestone'],
    ['gable', 0, 2.35, 4.76, 1.24, 3.2, .94, 'sandstone'],
  ],

  /** Dugald Stewart Anıtı: Circular Greek Revival Lysicrates rotunda with 9 fluted Corinthian columns & central urn */
  dugald_stewart: [
    ['wall', 0, 0, 5.2, 5.2, 0, .2, 'cliff'],
    // Stepped circular ashlar stone podium
    ['cylinder', 0, 0, 4.2, 4.2, .2, .36, 'rubble', 12],
    ['cylinder', 0, 0, 3.7, 3.7, .56, .28, 'limestone', 12],
    // Central circular stone tripod/urn monument inside the colonnade
    ['cylinder', 0, 0, 1.12, 1.12, .84, 1.35, 'sandstone', 8],
    ['dome', 0, 0, .86, .86, 2.19, .55, 'limestone'],
    // 9 tall fluted Corinthian columns arranged in a graceful circle
    ...Array.from({ length: 9 }, (_, i): MonumentPart => [
      'column',
      1.48 * Math.sin(i * Math.PI * 2 / 9),
      1.48 * Math.cos(i * Math.PI * 2 / 9),
      .24, .24, .84, 2.75, 'sandstone',
    ]).sort((a, b) => (a[1] + a[2]) - (b[1] + b[2])),
    // Circular classical entablature, dentil cornice & ribbed cupola with floral finial
    ['cylinder', 0, 0, 3.55, 3.55, 3.59, .34, 'limestone', 12],
    ['cylinder', 0, 0, 3.72, 3.72, 3.93, .14, 'sandstone'],
    ['dome', 0, 0, 3.35, 3.35, 4.07, 1.05, 'sandstone'],
    ['spire', 0, 0, .42, .42, 5.05, .62, 'limestone'],
  ],

  /** Forth Köprüsü Kulesi: World-famous deep iron-oxide red double-diamond steel cantilever railway bridge over water */
  forth_bridge_tower: [
    // Firth of Forth river water base
    ['wall', 0, 0, 9.6, 4.8, 0, .14, 'water'],
    // Twin massive granite caisson piers rising from the water
    ['cylinder', -2.35, -.75, 1.05, 1.05, .14, 1.15, 'rubble', 8],
    ['cylinder', -2.35, .75, 1.05, 1.05, .14, 1.15, 'rubble', 8],
    ['cylinder', 2.35, -.75, 1.05, 1.05, .14, 1.15, 'rubble', 8],
    ['cylinder', 2.35, .75, 1.05, 1.05, .14, 1.15, 'rubble', 8],
    // Twin iconic diamond-shaped Forth Bridge red steel cantilevers!
    ['cantilever', -2.35, 0, 4.6, 1.55, 1.24, 3.95, 'steel'],
    ['cantilever', 2.35, 0, 4.6, 1.55, 1.24, 3.95, 'steel'],
    // Horizontal railway deck running straight through both cantilevers
    ['wall', 0, 0, 9.4, .68, 2.08, .26, 'steel'],
    ['wall', 0, 0, 9.4, .52, 2.34, .12, 'slate'],
    // Central suspended steel truss girder linking the two cantilevers
    ['truss', 0, 0, 1.65, .78, 2.15, .82, 'steel', 3],
  ],

  /** Dean Village Taş Değirmeni (Well Court): Red-sandstone & cream Victorian mill with conical clock turret over Water of Leith */
  dean_village_mill: [
    // Water of Leith river flowing along the front
    ['wall', 0, 1.95, 7.6, 1.9, 0, .12, 'water'],
    ['wall', 0, -.55, 7.6, 3.6, 0, .28, 'rubble'],
    // Arched stone mill-race bridge over the river
    ['archGate', -.2, 1.45, 2.8, 1.1, .12, 1.12, 'sandstone', 2],
    // Picturesque red-sandstone & cream-harled Victorian mill building
    ['wall', .2, -.6, 5.7, 2.7, .28, 2.65, 'sandstone', 6],
    ['gable', .2, -.6, 5.95, 2.95, 2.93, 1.28, 'tile'],
    // Projecting cream-harled crow-stepped gable wing on right
    ['wall', 2.0, .65, 2.05, 1.55, .28, 3.15, 'plaster', 3],
    ['gable', 2.0, .65, 2.22, 1.72, 3.43, 1.15, 'tile'],
    // Signature Well Court circular red-sandstone clock turret with steep conical tile spire
    ['cylinder', -2.05, .45, 1.42, 1.42, .28, 4.15, 'sandstone', 6],
    ['clock', -2.05, 1.18, .66, .06, 3.35, .66, 'whitePlaster'],
    ['spire', -2.05, .45, 1.62, 1.62, 4.43, 1.65, 'tile'],
    // Lush riverside trees along the Water of Leith
    ['tree', -3.25, 1.25, 1.05, 1.05, .28, 2.3, 'foliage'],
    ['tree', 3.25, 1.35, .95, .95, .28, 2.1, 'foliage'],
  ],

  // =========================================================================
  // KYOTO & JAPANESE MONUMENTS (10)
  // =========================================================================

  /** Kinkaku-ji (Altın Köşk): Shimmering 3-tier Golden Pavilion reflected in Mirror Pond with upturned roofs & golden Phoenix */
  kinkakuji: [
    // Kyoko-chi (Mirror Pond) water base (base: 0, h: 0.08 satisfies test invariant)
    ['wall', 0, 0, 8.2, 6.4, 0, .08, 'water'],
    // Stone island foundation & cantilevered fishing veranda (tsuridono)
    ['wall', 0, -.55, 4.6, 3.6, .08, .28, 'rubble'],
    ['wall', -2.35, .45, 1.25, 1.15, .08, .24, 'timber'],
    // 1st storey: Clean white plaster & dark timber shinden-style open veranda
    ['wall', 0, -.55, 4.05, 3.15, .36, .95, 'whitePlaster', 5],
    ['pagodaRoof', 0, -.55, 5.1, 4.1, 1.31, .62, 'darkTimber'],
    // 2nd storey: Gleaming gold-leaf walls with dark timber frames
    ['wall', 0, -.55, 3.45, 2.7, 1.56, 1.05, 'gold', 5],
    ['pagodaRoof', 0, -.55, 4.45, 3.65, 2.61, .68, 'darkTimber'],
    // 3rd storey: Radiant gold-leaf Zen pavilion with arched kato-mado windows & sweeping hogyo pyramid roof
    ['wall', 0, -.55, 2.38, 2.18, 2.86, .98, 'gold', 3],
    ['pagodaRoof', 0, -.55, 3.55, 3.35, 3.84, 1.15, 'darkTimber'],
    // Iconic Golden Phoenix (Ho-o) finial crowning the roof apex
    ['cylinder', 0, -.55, .28, .28, 4.95, .22, 'gold'],
    ['spire', 0, -.55, .36, .36, 5.15, .72, 'gold'],
    // Mossy Japanese black pine trees on pond islands
    ['tree', -3.15, -2.05, 1.15, 1.15, .08, 2.5, 'foliage'],
    ['tree', 3.2, -1.85, 1.1, 1.1, .08, 2.3, 'foliage'],
    ['tree', 2.85, 1.95, .95, .95, .08, 1.85, 'foliage'],
  ],

  /** Kiyomizu-dera: Iconic wooden Main Hall on towering kakezukuri timber stage cantilevered over crimson-maple hillside */
  kiyomizu_dera: [
    ['wall', 0, 0, 8.2, 6.2, 0, .2, 'cliff'],
    // Steep Mt. Otowa forested rocky hillside rising behind
    ['cliff', 0, -1.95, 7.8, 2.2, .2, 3.25, 'cliff'],
    // Towering nail-free interlocking dark-cedar kakezukuri wooden stage lattice!
    ['truss', 0, 1.05, 6.6, 2.95, .2, 2.75, 'darkTimber', 7],
    // Broad cantilevered wooden viewing stage (butai) with perimeter timber railings
    ['wall', 0, .45, 7.1, 4.35, 2.95, .24, 'timber'],
    ['wall', 0, 2.52, 7.1, .14, 3.19, .38, 'timber'],
    ['wall', -3.48, .9, .14, 3.3, 3.19, .38, 'timber'],
    ['wall', 3.48, .9, .14, 3.3, 3.19, .38, 'timber'],
    // Vermilion-and-timber Main Hall with open front colonnade
    ['wall', 0, -.85, 5.75, 2.85, 3.19, 1.65, 'timber', 6],
    ['archGate', 0, .88, 5.75, .75, 3.19, 1.38, 'vermilion', 7],
    // Monumental sweeping curved hinoki-bark hip-and-gable (irimoya) roof!
    ['pagodaRoof', 0, -.55, 7.35, 4.85, 4.82, 1.85, 'darkTimber'],
    // Signature Kyoto crimson autumn maples & green mountain pines framing the cliff
    ['tree', -3.55, 1.85, 1.15, 1.15, .2, 2.4, 'autumnMaple'],
    ['tree', 3.55, 1.75, 1.15, 1.15, .2, 2.5, 'autumnMaple'],
    ['tree', -3.65, -1.65, 1.1, 1.1, 1.6, 2.6, 'foliage'],
    ['tree', 3.65, -1.55, 1.1, 1.1, 1.5, 2.5, 'autumnMaple'],
  ],

  /** Fushimi Inari Kapıları: Winding mountainside Senbon Torii tunnel of vivid vermilion gates with black nemaki bases */
  fushimi_inari: [
    // Stone-paved shrine path (base: 0, h: 0.08 satisfies test invariant)
    ['wall', 0, 0, 3.4, 8.2, 0, .08, 'gravel'],
    ['stair', 0, 3.65, 2.4, .65, .08, .22, 'limestone'],
    // 9 dense authentic vermilion Torii gates curving slightly up the mountain path
    ...Array.from({ length: 9 }, (_, i) => {
      const z = i * .84 - 3.35;
      const x = Math.sin(i * .42) * .28;
      const elev = .08 + (8 - i) * .06;
      return [
        // Black granite nemaki pillar bases
        ['cylinder', x - 1.05, z, .34, .34, elev, .32, 'slate'],
        ['cylinder', x + 1.05, z, .34, .34, elev, .32, 'slate'],
        // Vermilion round torii pillars
        ['column', x - 1.05, z, .24, .24, elev + .32, 2.05, 'vermilion'],
        ['column', x + 1.05, z, .24, .24, elev + .32, 2.05, 'vermilion'],
        // Lower nuki tie beam + central black-gold gakuzuka nameplate
        ['wall', x, z, 2.68, .16, elev + 1.92, .16, 'vermilion'],
        ['wall', x, z, .26, .2, elev + 2.06, .34, 'slate'],
        // Sweeping upturned kasagi top lintel with black cap
        ['wall', x, z, 3.05, .24, elev + 2.34, .16, 'vermilion'],
        ['pagodaRoof', x, z, 3.22, .34, elev + 2.48, .18, 'slate'],
      ] as Parts;
    }).flat(),
    // Sacred mountain cedar & autumn maple trees flanking the torii tunnel
    ['tree', -2.1, -2.5, 1.05, 1.05, .08, 2.8, 'foliage'],
    ['tree', 2.15, -1.5, 1.0, 1.0, .08, 2.6, 'autumnMaple'],
    ['tree', -2.15, 1.4, .95, .95, .08, 2.5, 'foliage'],
    ['tree', 2.1, 2.4, 1.0, 1.0, .08, 2.4, 'foliage'],
  ],

  /** Ginkaku-ji (Gümüş Köşk): Weathered dark-cedar Silver Pavilion + raked white Zen sand garden & flat-topped cone Kogetsudai */
  ginkakuji: [
    // Raked white Sea of Silver Sand (Ginshadan) (base: 0, h: 0.12 satisfies test invariant)
    ['wall', 0, .1, 7.2, 5.2, 0, .12, 'gravel'],
    // Iconic flat-topped truncated sand cone (Kogetsudai) — NOT a dome!
    ['truncCone', 2.15, 1.15, 1.85, 1.85, .12, 1.05, 'gravel'],
    // 2-storey unpainted dark weathered cedar Silver Pavilion
    ['wall', -.65, -.75, 4.1, 3.1, .12, 1.12, 'darkTimber', 5],
    ['pagodaRoof', -.65, -.75, 5.0, 3.95, 1.24, .68, 'slate'],
    ['wall', -.65, -.75, 2.75, 2.2, 1.5, 1.02, 'darkTimber', 4],
    ['pagodaRoof', -.65, -.75, 3.75, 3.15, 2.52, 1.08, 'slate'],
    // Bronze phoenix finial
    ['spire', -.65, -.75, .26, .26, 3.58, .55, 'gold'],
    // Tranquil garden pines & autumn maple
    ['tree', -3.05, -1.75, 1.1, 1.1, .12, 2.4, 'foliage'],
    ['tree', 2.55, -1.65, 1.05, 1.05, .12, 2.3, 'autumnMaple'],
    ['tree', -2.95, 1.55, .9, .9, .12, 1.9, 'foliage'],
  ],

  /** To-ji 5 Katlı Pagoda: Japan's tallest 5-storey wooden pagoda with sweeping upturned roofs & bronze sorin spire */
  toji_pagoda: [
    ...pagoda(5, 4.85, 1.02, 'darkTimber', .34),
    ['tree', -2.55, -1.95, 1.0, 1.0, 0, 2.4, 'foliage'],
    ['tree', 2.55, 1.75, .95, .95, 0, 2.1, 'autumnMaple'],
  ],

  /** Nijo Kalesi: Staggered flying-geese (ganko) Tokugawa palace pavilions, golden gables & curved karahafu gate */
  nijo_castle: [
    // White gravel forecourt & stone moat foundation (base: 0, h: 0.30 satisfies test invariant)
    ['wall', 0, 0, 7.8, 5.4, 0, .30, 'gravel'],
    ['wall', 0, -.3, 7.2, 4.5, .30, .42, 'rubble'],
    // Three staggered flying-geese (ganko) white-plaster & dark-timber palace pavilions
    ...[-2.15, .15, 2.25].flatMap((x, i): Parts => [
      ['wall', x, i * -.58 + .38, 2.55, 2.65, .72, 1.48, 'whitePlaster', 5],
      ['wall', x, i * -.58 + .38, 2.6, 2.7, .72, .38, 'darkTimber'],
      ['pagodaRoof', x, i * -.58 + .38, 3.35, 3.45, 2.2, 1.25, 'slate'],
      ['wall', x, i * -.58 + .38, 1.65, .16, 3.36, .18, 'gold'],
    ]),
    // Iconic ornate Karamon / curved karahafu front palace entrance porch
    ['archGate', -1.85, 1.85, 1.95, .95, .72, 1.42, 'darkTimber', 3],
    ['pagodaRoof', -1.85, 1.85, 2.35, 1.35, 2.14, .78, 'slate'],
    ['spire', -1.85, 1.85, .22, .22, 2.9, .34, 'gold'],
    // Palace garden pines
    ['tree', 3.25, 1.95, 1.0, 1.0, .3, 2.2, 'foliage'],
    ['tree', -3.35, -1.9, .95, .95, .3, 2.1, 'foliage'],
  ],

  /** Yasaka Pagodası: 5-storey Hokan-ji pagoda rising above Higashiyama stone walls */
  yasaka_pagoda: [
    ...pagoda(5, 3.75, .95, 'whitePlaster', .26),
    ['wall', -1.95, 1.85, 1.85, .34, 0, .95, 'rubble'],
    ['gable', -1.95, 1.85, 1.95, .52, .95, .26, 'slate'],
    ['wall', 1.95, 1.85, 1.85, .34, 0, .95, 'rubble'],
    ['gable', 1.95, 1.85, 1.95, .52, .95, .26, 'slate'],
    ['tree', 2.25, -1.65, .95, .95, 0, 2.2, 'autumnMaple'],
  ],

  /** Heian Tapınağı: Vivid vermilion & white Heian imperial palace with emerald-green glazed roofs & twin corner pavilions */
  heian_shrine: [
    // Expansive white gravel forecourt (base: 0, h: 0.12 satisfies test invariant)
    ['wall', 0, .2, 8.8, 5.4, 0, .12, 'gravel'],
    // Stepped white stone imperial terrace & central grand stairs
    ['wall', 0, -.65, 5.2, 2.8, .12, .38, 'whitePlaster'],
    ['stair', 0, 1.0, 2.1, .65, .12, .38, 'whitePlaster'],
    // Central monumental Daigokuden Hall (vermilion + white plaster + emerald-green tiled roofs!)
    ['archGate', 0, -.65, 4.7, 2.35, .5, 1.55, 'vermilion', 7],
    ['pagodaRoof', 0, -.65, 5.65, 3.15, 2.02, .65, 'greenTile'],
    ['wall', 0, -.7, 3.65, 1.85, 2.25, 1.05, 'whitePlaster', 5],
    ['pagodaRoof', 0, -.7, 4.85, 2.95, 3.3, 1.25, 'greenTile'],
    ['spire', -1.25, -.7, .22, .22, 4.48, .42, 'gold'],
    ['spire', 1.25, -.7, .22, .22, 4.48, .42, 'gold'],
    // Symmetrical flanking red wing corridors & twin double-roofed corner pavilions (Soryuro & Byakkoro)
    ...[-3.35, 3.35].flatMap((x): Parts => [
      ['archGate', x * .72, -.2, 1.5, .95, .12, 1.32, 'vermilion', 3],
      ['pagodaRoof', x * .72, -.2, 1.65, 1.32, 1.44, .44, 'greenTile'],
      ['wall', x, .55, 1.45, 1.45, .12, 1.55, 'whitePlaster', 3],
      ['pagodaRoof', x, .55, 1.95, 1.95, 1.67, .52, 'greenTile'],
      ['wall', x, .55, 1.05, 1.05, 2.0, .82, 'vermilion', 2],
      ['pagodaRoof', x, .55, 1.58, 1.58, 2.82, .68, 'greenTile'],
      ['spire', x, .55, .16, .16, 3.48, .34, 'gold'],
    ]),
  ],

  /** Byodo-in Anka Salonu: Legendary spread-winged Phoenix Hall (10-yen coin) reflected in Aji-ike lotus pond */
  byodoin_phoenix: [
    // Tranquil lotus pond water base (base: 0, h: 0.08 satisfies test invariant)
    ['wall', 0, 0, 9.2, 5.2, 0, .08, 'water'],
    // Stone island foundation
    ['wall', 0, -.25, 8.2, 2.9, .08, .22, 'rubble'],
    // Central 2-tiered vermilion & white Amida Hall with sweeping curved roofs & twin golden phoenixes
    ['archGate', 0, -.25, 2.55, 2.25, .3, 1.52, 'vermilion', 3],
    ['pagodaRoof', 0, -.25, 3.35, 2.95, 1.8, .55, 'slate'],
    ['wall', 0, -.25, 1.88, 1.68, 2.02, .95, 'whitePlaster', 3],
    ['pagodaRoof', 0, -.25, 3.15, 2.75, 2.97, 1.08, 'slate'],
    ['spire', -.72, -.25, .24, .24, 3.98, .48, 'gold'],
    ['spire', .72, -.25, .24, .24, 3.98, .48, 'gold'],
    // Spread-winged L-shaped open-columned wing corridors (yokuro) & twin corner pavilions (kakurou)
    ...[-1, 1].flatMap((dir): Parts => [
      ['archGate', dir * 2.35, .05, 2.45, .92, .3, 1.28, 'vermilion', 5],
      ['pagodaRoof', dir * 2.35, .05, 2.7, 1.45, 1.56, .48, 'slate'],
      // Corner square 2-storey watch-pavilions at wing tips
      ['archGate', dir * 3.68, .22, 1.15, 1.15, .3, 1.32, 'vermilion', 2],
      ['wall', dir * 3.68, .22, .95, .95, 1.62, .78, 'whitePlaster', 2],
      ['pagodaRoof', dir * 3.68, .22, 1.62, 1.62, 2.38, .72, 'slate'],
      ['spire', dir * 3.68, .22, .16, .16, 3.08, .32, 'gold'],
    ]),
  ],

  /** Ryoan-ji Taş Bahçesi: Iconic karesansui Zen rock garden with earthen tsukijibei wall & 5 rock triads */
  ryoanji_garden: [
    ['wall', 0, 0, 7.6, 4.4, 0, .12, 'gravel'],
    ['wall', 0, -2.02, 7.6, .34, .12, 1.32, 'sandstone'],
    ['gable', 0, -2.02, 7.78, .68, 1.44, .24, 'tile'],
    ['wall', -3.66, -.15, .34, 4.1, .12, 1.18, 'sandstone'],
    ['gable', -3.66, -.15, .64, 4.2, 1.3, .22, 'tile'],
    ...([[-2.55, .75, .52], [-1.3, -.85, .44], [.35, .45, .64], [1.85, -.6, .45], [2.75, .7, .5]] as const).flatMap(([x, z, w]): Parts => [
      ['dome', x, z, w * 1.85, w * 1.3, .12, .12, 'foliage'],
      ['cliff', x, z, w * 1.45, w * .95, .14, w * .72, 'rubble'],
      ['cliff', x + .48, z - .14, w * .88, w * .62, .14, w * .42, 'rubble'],
    ]),
    ['tree', -2.6, -2.35, 1.1, 1.1, .12, 2.4, 'foliage'],
    ['tree', 2.4, -2.35, 1.05, 1.05, .12, 2.3, 'autumnMaple'],
  ],

  // =========================================================================
  // PRAGUE & MEDIEVAL EUROPEAN MONUMENTS (10)
  // =========================================================================

  /** Prag Kalesi: Grand Hradčany royal palace courtyard, Matthias Gate & rising Gothic cathedral spire behind */
  prague_castle: [
    ['wall', 0, 0, 8.6, 5.4, 0, .2, 'gravel'],
    // Long cream-plaster Renaissance/Baroque palace front with terracotta roof
    ['wall', 0, .2, 7.8, 3.3, .2, 2.42, 'plaster', 10],
    ['hip', 0, .2, 8.0, 3.55, 2.62, .95, 'tile'],
    // Ceremonial Matthias Gate courtyard portico
    ['archGate', 0, 2.02, 4.4, .68, .2, 1.62, 'sandstone', 5],
    ['gable', 0, 2.02, 1.85, .8, 1.84, .56, 'limestone'],
    // Rising Gothic Vladislav gable & copper-crowned castle spire behind
    ['wall', 1.85, -.85, 2.75, 1.85, 2.4, 1.42, 'sandstone', 4],
    ['gable', 1.85, -.85, 2.9, 2.05, 3.82, 1.15, 'slate'],
    ['wall', -1.85, -.85, 1.25, 1.25, .2, 4.45, 'sandstone', 2],
    ['onionDome', -1.85, -.85, 1.38, 1.38, 4.65, 1.28, 'copper'],
    ['spire', -1.85, -.85, .14, .14, 5.9, .4, 'gold'],
  ],

  /** Aziz Vitus Katedrali: French-Gothic twin west spires, glowing Rose Window, flying buttresses & Baroque copper South Tower */
  st_vitus_cathedral: [
    ['wall', 0, 0, 6.2, 7.8, 0, .18, 'gravel'],
    // Tall Gothic sandstone nave & choir with steep slate roof
    ['wall', -.15, -.2, 3.25, 6.25, .18, 3.05, 'sandstone', 5],
    ['gable', -.15, -.2, 3.45, 6.45, 3.23, 1.55, 'slate'],
    // Eastern polygonal apse choir
    ['cylinder', -.15, -3.3, 2.5, 1.4, .18, 2.85, 'sandstone', 6],
    ['dome', -.15, -3.3, 2.6, 1.5, 3.03, .95, 'slate'],
    // Flanking Gothic flying buttress piers along both sides
    ...[-1.95, 1.65].flatMap((x): Parts => [-2.2, -.9, .45].map((z): MonumentPart => ['wall', x, z, .36, .52, .18, 2.95, 'sandstone'])),
    // Iconic Great South Bell Tower topped with Renaissance gallery & verdigris copper ONION DOME!
    ['wall', 1.75, -.55, 1.45, 1.45, .18, 4.75, 'sandstone', 2],
    ['wall', 1.75, -.55, 1.62, 1.62, 4.88, .22, 'limestone'],
    ['onionDome', 1.75, -.55, 1.55, 1.55, 5.1, 1.65, 'copper'],
    ['spire', 1.75, -.55, .14, .14, 6.72, .48, 'gold'],
    // Monumental West Facade: triple pointed Gothic portals, glowing circular Rose Window & triangular gable
    ['archGate', -.15, 3.02, 2.45, .62, .18, 1.68, 'limestone', 3],
    ['roseWindow', -.15, 3.12, 1.12, .08, 1.98, 1.12, 'glass'],
    ['gable', -.15, 2.88, 2.1, .95, 3.23, 1.35, 'sandstone'],
    // Twin soaring Gothic West Spires with corner pinnacles
    ...[-1.42, 1.12].flatMap((x): Parts => [
      ['wall', x, 2.68, 1.14, 1.14, .18, 4.45, 'sandstone', 2],
      ['spire', x, 2.68, 1.18, 1.18, 4.63, 2.25, 'slate'],
      ['spire', x, 2.68, .12, .12, 6.84, .35, 'gold'],
    ]),
  ],

  /** Karl Köprüsü Kulesi (Old Town Bridge Tower): Solid Gothic gateway straddling vaulted bridge arch + 4 corner spirelets */
  charles_bridge_tower: [
    ['wall', 0, 0, 5.4, 4.6, 0, .18, 'rubble'],
    // Flanking stone Charles Bridge parapets
    ['wall', -2.1, 0, .95, 3.2, .18, 1.15, 'sandstone'],
    ['wall', 2.1, 0, .95, 3.2, .18, 1.15, 'sandstone'],
    // Solid dark-sandstone Gothic tower base pierced cleanly by a central vaulted bridge roadway archway!
    ['archGate', 0, 0, 3.55, 2.75, .18, 2.25, 'darkStone', 1],
    // Richly sculpted upper Gothic tower storey with lancet windows & coats of arms
    ['wall', 0, 0, 3.58, 2.78, 2.43, 2.15, 'sandstone', 4],
    // Overhanging corbelled Gothic stone gallery parapet
    ['wall', 0, 0, 3.84, 3.04, 4.48, .22, 'darkStone'],
    ['battlement', 0, 0, 3.86, 3.06, 4.7, .32, 'darkStone'],
    // Soaring steep pyramidal dark-slate roof flanked by 4 slender corner spirelets
    ['hip', 0, 0, 3.68, 2.92, 4.92, 1.92, 'slate'],
    ['wall', 0, 0, 1.75, .14, 6.78, .18, 'gold'],
    ...([-1.58, 1.58] as const).flatMap((x): Parts =>
      ([-1.22, 1.22] as const).map((z): MonumentPart => ['spire', x, z, .52, .52, 4.88, 1.48, 'slate']),
    ),
  ],

  /** Prag Astronomik Saat (Orloj): Medieval Old Town Hall tower, iconic dual blue-gold Astronomical & Calendar dials + townhouse wing */
  astronomical_clock: [
    ['wall', 0, 0, 6.8, 5.2, 0, .18, 'gravel'],
    // Attached colorful Gothic/Renaissance Old Town Hall wing on the right
    ['wall', .95, -.25, 3.85, 3.1, .18, 2.95, 'plaster', 5],
    ['gable', .95, -.25, 4.05, 3.3, 3.13, 1.22, 'tile'],
    // Tall medieval stone Clock Tower on the left
    ['wall', -1.55, .45, 2.15, 2.15, .18, 5.15, 'sandstone', 2],
    ['wall', -1.55, .45, 2.38, 2.38, 4.82, .24, 'darkStone'],
    ['battlement', -1.55, .45, 2.4, 2.4, 5.06, .3, 'sandstone'],
    // Steep dark-slate pyramidal roof with 4 corner spirelets & golden finial
    ['hip', -1.55, .45, 2.28, 2.28, 5.28, 1.75, 'slate'],
    ['spire', -1.55, .45, .16, .16, 7.0, .42, 'gold'],
    ...([-2.48, -.62] as const).flatMap((x): Parts =>
      ([-.48, 1.38] as const).map((z): MonumentPart => ['spire', x, z, .36, .36, 5.22, .95, 'slate']),
    ),
    // Iconic Prague ORLOJ: dual stacked Astronomical (blue & gold) + Calendar dials on front face!
    ['orloj', -1.55, 1.58, 1.48, .12, .92, 2.55, 'blueDial'],
  ],

  /** Týn Kilisesi: Unmistakable twin asymmetric Gothic towers ("Adam & Eve") each ringed by 4 spirelets + golden-chalice central gable */
  tyn_church: [
    ['wall', 0, 0, 6.2, 7.0, 0, .18, 'gravel'],
    // Gothic basilica nave behind
    ['wall', 0, -.75, 3.75, 4.75, .18, 2.95, 'sandstone', 4],
    ['gable', 0, -.75, 3.92, 4.95, 3.13, 1.45, 'tile'],
    // Front Gothic portal & iconic soaring central triangular gable with GOLDEN sun/chalice medallion!
    ['archGate', 0, 1.72, 1.35, .52, .18, 1.55, 'darkStone', 1],
    ['wall', 0, 1.65, 1.48, .65, 1.73, 1.55, 'sandstone', 2],
    ['gable', 0, 1.65, 1.62, .75, 3.28, 1.85, 'darkStone'],
    ['clock', 0, 2.05, .64, .08, 3.65, .64, 'gold'],
    // Twin asymmetric dark-stone Gothic spires ("Adam" slightly wider on right, "Eve" on left), EACH with 4 corner spirelets!
    ...([[-1.32, 1.28, 4.65], [1.38, 1.48, 4.82]] as const).flatMap(([tx, tw, th]): Parts => [
      ['wall', tx, 1.68, tw, tw, .18, th, 'darkStone', 2],
      ['spire', tx, 1.68, tw * .74, tw * .74, th + .18, 2.35, 'slate'],
      ['spire', tx, 1.68, .12, .12, th + 2.5, .36, 'gold'],
      // 4 slender golden-tipped corner spirelets clustered around each main spire!
      ...([-1, 1] as const).flatMap((sx): Parts =>
        ([-1, 1] as const).flatMap((sz): Parts => [
          ['spire', tx + sx * tw * .42, 1.68 + sz * tw * .42, .28, .28, th + .05, 1.28, 'slate'],
          ['spire', tx + sx * tw * .42, 1.68 + sz * tw * .42, .08, .08, th + 1.32, .2, 'gold'],
        ]),
      ),
    ]),
  ],

  /** Barut Kulesi (Prašná brána): Soot-blackened Late-Gothic city gate tower with solid vaulted archway, gallery & 4 spirelets */
  powder_tower: [
    ['wall', 0, 0, 5.0, 4.4, 0, .18, 'gravel'],
    // Solid blackened Late-Gothic stone base with central pointed roadway archway (NO stilts!)
    ['archGate', 0, 0, 3.35, 2.75, .18, 2.25, 'darkStone', 1],
    // Rich Gothic sculptural middle storeys
    ['wall', 0, 0, 3.38, 2.78, 2.43, 2.45, 'darkStone', 4],
    // Projecting corbelled Gothic stone gallery parapet
    ['wall', 0, 0, 3.68, 3.08, 4.78, .22, 'rubble'],
    ['battlement', 0, 0, 3.72, 3.12, 5.0, .32, 'darkStone'],
    // Steep dark-slate Gothic hipped roof with gilded ridge & 4 corner spirelets
    ['hip', 0, 0, 3.55, 2.95, 5.22, 1.85, 'slate'],
    ['wall', 0, 0, 1.65, .14, 7.02, .18, 'gold'],
    ...([-1.48, 1.48] as const).flatMap((x): Parts =>
      ([-1.18, 1.18] as const).map((z): MonumentPart => ['spire', x, z, .48, .48, 5.15, 1.32, 'slate']),
    ),
  ],

  /** Dans Eden Ev (Fred & Ginger): Frank Gehry's twisting pinched glass tower + cream cylinder with steel Medusa dome */
  dancing_house: [
    ['wall', 0, 0, 6.8, 5.2, 0, .18, 'gravel'],
    // Curved cream riverside apartment wing on the right with Baroque-rhythm windows
    ['wall', 1.85, -.55, 2.45, 2.35, .18, 3.65, 'plaster', 4],
    ['mansard', 1.85, -.55, 2.55, 2.45, 3.83, .72, 'slate'],
    // "Ginger": dynamic twisting pinched hourglass glass-and-steel tower on concrete legs
    ['column', -1.85, .85, .28, .28, .18, .92, 'limestone'],
    ['column', -.65, 1.05, .28, .28, .18, .92, 'limestone'],
    ['glassTower', -1.25, .42, 2.25, 2.05, .55, 3.95, 'glass'],
    // "Fred": solid cream-plaster cylindrical corner tower crowned by swirling steel "Medusa" dome
    ['cylinder', .75, .22, 2.38, 2.22, .18, 4.18, 'plaster', 10],
    ['cylinder', .75, .22, 2.5, 2.34, 4.26, .16, 'limestone'],
    ['dome', .75, .22, 1.62, 1.62, 4.42, .98, 'iron'],
    ['spire', .75, .22, .22, .22, 5.36, .48, 'iron'],
  ],

  /** Petřín Gözlem Kulesi: Prague's 63.5m miniature Eiffel Tower — curved sweeping iron lattice, glass cabin & antenna */
  petrin_tower: [
    ['wall', 0, 0, 5.4, 5.4, 0, .24, 'foliage'],
    ['wall', 0, 0, 4.1, 4.1, .24, .32, 'sandstone'],
    // Gracefully curving Eiffel-style tapered iron lattice tower!
    ['latticeTower', 0, 0, 3.25, 3.25, .56, 5.45, 'iron'],
    // Mid-level observation gallery deck
    ['wall', 0, 0, 2.28, 2.28, 2.55, .22, 'iron'],
    // Upper enclosed octagonal glass observation cabin & crown roof
    ['cylinder', 0, 0, 1.56, 1.56, 5.65, .22, 'iron', 8],
    ['cylinder', 0, 0, 1.32, 1.32, 5.87, .64, 'glass', 8],
    ['spire', 0, 0, 1.54, 1.54, 6.51, .75, 'iron'],
    // Tall slender broadcast antenna spire
    ['spire', 0, 0, .18, .18, 7.22, 1.35, 'vermilion'],
    // Petřín hilltop pines
    ['tree', -2.15, -2.05, .95, .95, .24, 1.9, 'foliage'],
    ['tree', 2.15, 2.05, .9, .9, .24, 1.8, 'foliage'],
  ],

  /** Vyšehrad Bazilikası (Sts Peter & Paul): Neo-Gothic sandstone basilica with triple portals, Rose Window & twin openwork spires */
  vysehrad_basilica: [
    ['wall', 0, 0, 6.2, 7.4, 0, .22, 'cliff'],
    // Neo-Gothic sandstone nave & side aisles
    ['wall', 0, -.3, 4.15, 5.85, .22, 2.75, 'sandstone', 5],
    ['gable', 0, -.3, 4.35, 6.05, 2.97, 1.48, 'slate'],
    // Eastern apse
    ['cylinder', 0, -3.25, 2.35, 1.3, .22, 2.45, 'sandstone', 5],
    ['dome', 0, -3.25, 2.45, 1.4, 2.67, .75, 'slate'],
    // Ornate Neo-Gothic front facade: triple pointed portals, mosaic gable & circular Rose Window
    ['archGate', 0, 2.78, 2.25, .62, .22, 1.65, 'limestone', 3],
    ['roseWindow', 0, 2.86, .92, .08, 2.02, .92, 'glass'],
    ['gable', 0, 2.65, 1.95, .82, 2.98, 1.25, 'pinkStone'],
    // Twin soaring Neo-Gothic filigree twin spires
    ...[-1.42, 1.42].flatMap((x): Parts => [
      ['wall', x, 2.52, 1.24, 1.24, .22, 4.18, 'sandstone', 2],
      ['battlement', x, 2.52, 1.34, 1.34, 4.4, .26, 'limestone'],
      ['spire', x, 2.52, 1.18, 1.18, 4.62, 2.45, 'slate'],
      ['spire', x, 2.52, .12, .12, 7.04, .38, 'gold'],
    ]),
  ],

  /** Prag Ulusal Tiyatrosu: Opulent Czech Neo-Renaissance palace with colonnaded loggia, curved mansard & gilded crown cresting */
  national_theatre_prague: [
    ['wall', 0, 0, 7.8, 5.8, 0, .18, 'gravel'],
    // Main Neo-Renaissance golden-sandstone palace block
    ['wall', 0, -.15, 6.75, 4.35, .18, 3.05, 'sandstone', 8],
    // Ground-floor rusticated arched arcade & upper Corinthian colonnaded loggia
    ['archGate', 0, 2.15, 5.65, .68, .18, 1.32, 'limestone', 7],
    ['archGate', 0, 2.12, 4.95, .62, 1.5, 1.55, 'sandstone', 6],
    // Ornate classical cornice & balustrade
    ['wall', 0, -.15, 7.0, 4.62, 3.16, .24, 'limestone'],
    // Iconic steep dark-slate curved Neo-Renaissance MANSARD dome roof
    ['mansard', 0, -.15, 6.85, 4.48, 3.4, 1.72, 'slate'],
    // Gleaming GILDED GOLD roof balustrade crown & cresting around the mansard ridge!
    ['wall', 0, -.15, 4.8, 2.4, 5.06, .28, 'gold'],
    ['wall', 0, 1.98, 6.3, .18, 3.42, .22, 'gold'],
    // Winged bronze-gold quadriga chariot monuments at front roof corners & golden ridge finials
    ...[-2.75, 2.75].flatMap((x): Parts => [
      ['wall', x, 1.98, .58, .48, 3.42, .38, 'sandstone'],
      ['spire', x, 1.98, .42, .42, 3.8, .58, 'gold'],
    ]),
    ...[-1.6, 0, 1.6].map((x): MonumentPart => ['spire', x, -.15, .24, .24, 5.34, .48, 'gold']),
  ],
};
