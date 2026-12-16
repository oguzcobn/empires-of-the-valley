import { Container, Graphics } from 'pixi.js';
import type { Season } from '../core/time';
import type { Province, Tile } from '../core/types';
import { HEIGHT_PX } from '../data/balance';
import { tileAt } from '../systems/grid';
import { isoX, isoY, shade } from './iso';
import { COLORS } from './palette';
import { getPavedLinks, junctionKind } from './roadGeometry';
import { markPerson } from './people';

/**
 * Rich living-city sidewalk details along paved avenues:
 *  - Seasonal street trees (cherry blossoms in spring, deep canopy in summer, golden leaves in autumn, frosted in winter)
 *  - Glass bus shelters with waiting passengers & route timetable
 *  - Cast-iron street lamps with warm night light pools
 *  - Kerbside wooden park benches with seated citizens, curled-up street cats & pecking pigeons
 *  - Outdoor sidewalk café tables with striped parasols, tea/coffee & chatting diners
 *  - Traditional street vendor carts (Turkish simitçi cart / Scottish flower & coffee stall)
 *  - Ornamental flower planters with classic postboxes & urban cats/pigeons
 * Purely deterministic and visual; never placed on buildings, water or road intersections.
 */

export type FurnitureKind = 'tree' | 'shelter' | 'lamp' | 'bench' | 'cafe' | 'vendor' | 'planter';

export interface FurnitureSpot {
  x: number;
  y: number;
  /** Outward side direction (unit tile step towards the open kerb). */
  nx: number;
  ny: number;
  kind: FurnitureKind;
  variant: number;
}

const isPavedStreet = (t: Tile | undefined): boolean => !!t?.road && !!t.paved && t.roadType === 'dirt';

/** Deterministic sidewalk placements along straight paved streets. */
export function furnitureSpots(p: Province): FurnitureSpot[] {
  const out: FurnitureSpot[] = [];
  const free = (x: number, y: number): boolean => {
    const t = tileAt(p, x, y);
    return !!t && !t.road && !t.buildingId && t.terrain !== 'water' && t.terrain !== 'lake' && t.terrain !== 'mountain';
  };
  for (let y = 0; y < p.height; y++) {
    for (let x = 0; x < p.width; x++) {
      if (!isPavedStreet(tileAt(p, x, y))) continue;
      const links = getPavedLinks(p, x, y);
      if (junctionKind(links) !== 'straight') continue;
      const alongX = links.negX && links.posX;
      const sides: [number, number][] = alongX ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
      const pos = alongX ? x : y;
      const hash = (x * 31 + y * 17) & 0xff;
      // Street lamps stay cleanly spaced every 3rd tile along the avenue
      if (pos % 3 === 0) {
        const pick = sides[(x + y) & 1]!;
        const side = free(x + pick[0], y + pick[1]) ? pick : sides[1 - ((x + y) & 1)]!;
        if (free(x + side[0], y + side[1])) {
          out.push({ x, y, nx: side[0], ny: side[1], kind: 'lamp', variant: hash % 4 });
        }
        continue;
      }
      // On intermediate tiles, check open sidewalks and place rich living-city props
      const openSides = sides.filter(([nx, ny]) => free(x + nx, y + ny));
      if (!openSides.length) continue;
      const primary = openSides[0]!;
      let kind: FurnitureKind | null = null;
      if (pos % 10 === 2) kind = 'shelter';
      else if (pos % 7 === 4) kind = 'cafe';
      else if (pos % 11 === 5) kind = 'vendor';
      else if (pos % 5 === 1) kind = 'bench';
      else if (pos % 4 === 1 || pos % 4 === 2) kind = 'tree';
      else if (pos % 3 === 2) kind = 'planter';

      if (kind) {
        out.push({ x, y, nx: primary[0], ny: primary[1], kind, variant: hash % 6 });
      }
      // If the opposite sidewalk is also open, add subtle complementary life (trees, planters, benches)
      if (openSides.length > 1 && pos % 4 === 3) {
        const opp = openSides[1]!;
        const oppKind: FurnitureKind = (hash % 3 === 0) ? 'bench' : (hash % 3 === 1) ? 'planter' : 'tree';
        out.push({ x, y, nx: opp[0], ny: opp[1], kind: oppKind, variant: (hash + 3) % 6 });
      }
    }
  }
  return out;
}

export class StreetFurniture {
  private readonly host: Container;
  private items: Container[] = [];
  private lamps: Graphics[] = [];
  private sig = '';
  private night = 0;
  private tint = 0xffffff;

  constructor(host: Container) {
    this.host = host;
  }

  setTint(tint: number): void {
    this.tint = tint;
    for (const c of this.items) c.tint = tint;
  }

  /** Turns lamp globes and warm street pools up as darkness falls. */
  setNight(night: number): void {
    this.night = night;
    const on = night > 0.2;
    const alpha = Math.min(1, Math.max(0, (night - 0.2) * 1.4));
    for (const g of this.lamps) {
      g.visible = on;
      g.alpha = alpha;
    }
  }

  /** Rebuilds sidewalk props when roads, buildings, season or culture change. */
  sync(p: Province, season: Season, culture = 'turkish'): void {
    const spots = furnitureSpots(p);
    const sig = `${season}|${culture}|${spots.map((s) => `${s.x},${s.y},${s.nx},${s.ny},${s.kind}`).join(';')}`;
    if (sig === this.sig) return;
    this.sig = sig;
    this.clear();
    for (let idx = 0; idx < spots.length; idx++) {
      const sp = spots[idx]!;
      const c = new Container();
      const body = new Graphics();
      if (sp.kind === 'tree') drawStreetTree(body, season, sp.variant);
      else if (sp.kind === 'shelter') drawBusShelter(body, culture, sp.variant);
      else if (sp.kind === 'bench') {
        drawBenchScene(body, season, sp.variant);
        if (season !== 'winter' || sp.variant % 2 === 0) {
          markPerson(c, { kind: 'citizen', index: idx * 3 + 7 }, 'Kaldırım bankında dinleniyor ve etrafı izliyor', 22);
        }
      } else if (sp.kind === 'cafe') {
        drawSidewalkCafe(body, season, culture, sp.variant);
        if (season !== 'winter') {
          markPerson(c, { kind: 'citizen', index: idx * 5 + 2 }, culture === 'turkish' ? 'Kaldırım kafesinde çay içip sohbet ediyor' : 'Kaldırım kafesinde kahve içiyor', 24);
        }
      } else if (sp.kind === 'vendor') {
        drawStreetVendor(body, culture, sp.variant);
        markPerson(c, { kind: 'citizen', index: idx * 4 + 13 }, culture === 'turkish' ? 'Taze çıtır simit satıyor' : 'Taze çiçek ve kahve satıyor', 24);
      } else if (sp.kind === 'planter') {
        drawPlanterScene(body, season, culture, sp.variant);
      } else {
        drawLampPost(body, sp.nx, sp.ny);
        const glow = new Graphics();
        drawLampGlow(glow, sp.nx, sp.ny);
        glow.visible = this.night > 0.2;
        glow.alpha = Math.min(1, Math.max(0, (this.night - 0.2) * 1.4));
        c.addChild(glow);
        this.lamps.push(glow);
      }
      c.addChild(body);
      const lift = (tileAt(p, sp.x, sp.y)?.height ?? 0) * HEIGHT_PX;
      const ux = sp.x + 0.5 + sp.nx * 0.44;
      const uy = sp.y + 0.5 + sp.ny * 0.44;
      c.position.set(isoX(ux, uy), isoY(ux, uy) - lift);
      c.zIndex = ux + uy + 0.03;
      c.tint = this.tint;
      this.host.addChild(c);
      this.items.push(c);
    }
  }

  private clear(): void {
    for (const c of this.items) c.destroy({ children: true });
    this.items = [];
    this.lamps = [];
  }

  destroy(): void {
    this.clear();
  }
}

/** Lush ornamental avenue tree in a stone kerb pit, with spring blossoms, summer canopy, autumn gold or winter snow. */
function drawStreetTree(g: Graphics, season: Season, variant: number): void {
  g.ellipse(0, 1, 7.6, 3.2).fill({ color: COLORS.shadow, alpha: 0.22 });
  // Iron tree grate & kerbstone ring
  g.ellipse(0, 0.5, 4.4, 2.0).fill(0x525a62);
  g.ellipse(0, 0.4, 3.2, 1.4).fill(0x5f4e3d);
  // Tapered bark trunk with fork branches
  g.poly([-1.3, 0, 1.3, 0, 0.9, -10.5, -0.9, -10.5]).fill(0x634832);
  g.moveTo(0, -8.5).lineTo(-3.4, -12.5).stroke({ color: 0x5c422c, width: 1.0 });
  g.moveTo(0, -9.0).lineTo(3.2, -13.0).stroke({ color: 0x5c422c, width: 1.0 });
  if (season === 'winter') {
    g.moveTo(-3.4, -12.5).lineTo(-5.5, -16.5).stroke({ color: 0x5c422c, width: 0.85 });
    g.moveTo(3.2, -13.0).lineTo(5.2, -17.0).stroke({ color: 0x5c422c, width: 0.85 });
    g.moveTo(0, -10.5).lineTo(0, -18.0).stroke({ color: 0x5c422c, width: 0.85 });
    g.ellipse(-3.2, -15.2, 3.4, 1.4).fill(0xf4f8fc);
    g.ellipse(3.0, -16.0, 3.2, 1.3).fill(0xf4f8fc);
    return;
  }
  const palette =
    season === 'autumn' ? [0xc97b32, 0xb8562b, 0xd9a134]
      : season === 'spring' ? [0x6eb052, 0xe8a8bc, 0x7cb85e]
        : [0x4c8a47, 0x5a994f, 0x3f7b44];
  const base = palette[variant % palette.length]!;
  g.ellipse(0.6, -13.6, 7.6, 5.2).fill(shade(base, 0.72));
  g.ellipse(-3.6, -15.4, 5.2, 4.4).fill(shade(base, 0.9));
  g.ellipse(3.8, -15.0, 5.0, 4.2).fill(shade(base, 0.82));
  g.ellipse(-0.4, -18.2, 5.8, 4.8).fill(base);
  g.ellipse(-2.6, -19.8, 3.4, 2.2).fill(shade(base, 1.18));
  // Subtle blossoms in spring
  if (season === 'spring' && variant % 2 === 1) {
    g.circle(-2.4, -18.2, 0.9).fill(0xffe6ef);
    g.circle(2.6, -16.5, 0.85).fill(0xffd8e6);
    g.circle(0.2, -20.4, 0.8).fill(0xffffff);
  }
}

/** Realistic glass & steel bus shelter with cantilevered roof, bench, illuminated city map & waiting passenger. */
function drawBusShelter(g: Graphics, culture: string, variant: number): void {
  const accent = culture === 'scottish' ? 0x9b2c32 : 0x1d70b8;
  g.ellipse(0, 1.2, 11.2, 4.2).fill({ color: COLORS.shadow, alpha: 0.24 });
  // Steel back frame & glass panel
  g.moveTo(-7.2, 0).lineTo(-7.2, -14.2).stroke({ color: 0x3b444e, width: 1.4 });
  g.moveTo(7.2, 0).lineTo(7.2, -14.2).stroke({ color: 0x3b444e, width: 1.4 });
  g.rect(-6.6, -13.2, 13.2, 11.2).fill({ color: 0x8cc2dc, alpha: 0.36 }).stroke({ color: 0x586673, width: 0.6 });
  // Backlit route timetable ad board on left side
  g.rect(-6.2, -11.5, 3.8, 6.2).fill(0xf3efe4).stroke({ color: 0x3b444e, width: 0.6 });
  g.rect(-5.6, -10.8, 2.6, 1.6).fill(accent);
  // Bench slats inside shelter
  g.rect(-2.0, -4.4, 8.2, 1.4).fill(0x8a613b);
  // Waiting passenger standing beside shelter
  if (variant % 2 === 0) {
    drawTinySeatedOrStandingCitizen(g, 3.2, -1.2, false, variant + 2);
  }
  // Curved cantilevered roof + bus stop sign post
  g.poly([-9.2, -14.0, 9.2, -14.0, 7.8, -16.5, -7.8, -16.5]).fill(0x36404a);
  g.rect(-8.6, -14.6, 17.2, 1.2).fill(accent);
  g.moveTo(9.4, 0.4).lineTo(9.4, -18.5).stroke({ color: 0x454e58, width: 1.0 });
  g.roundRect(7.4, -20.5, 4.2, 3.8, 0.7).fill(accent);
  g.rect(8.1, -19.6, 2.8, 1.6).fill(0xffffff);
}

/** Cast-iron & timber park bench with a seated citizen, a curled-up street cat & pecking pigeons! */
function drawBenchScene(g: Graphics, season: Season, variant: number): void {
  g.ellipse(0, 1.0, 9.5, 3.4).fill({ color: COLORS.shadow, alpha: 0.22 });
  // Cast-iron bench legs & armrests
  g.moveTo(-6.2, 0.8).lineTo(-6.2, -5.2).stroke({ color: 0x2a3038, width: 1.25 });
  g.moveTo(6.2, 0.8).lineTo(6.2, -5.2).stroke({ color: 0x2a3038, width: 1.25 });
  // Timber backrest & seat slats
  g.roundRect(-7.2, -6.4, 14.4, 2.4, 0.5).fill(0x7c5330);
  g.roundRect(-7.2, -3.5, 14.4, 1.8, 0.5).fill(0x94663d);
  g.moveTo(-7.0, -5.2).lineTo(7.0, -5.2).stroke({ color: 0x5c3c20, width: 0.5 });

  // Seated citizen reading a newspaper or relaxing
  if (season !== 'winter' || variant % 2 === 0) {
    drawTinySeatedOrStandingCitizen(g, -1.6, -3.4, true, variant);
  }
  // Street cat curled or sitting peacefully beside/on the bench!
  drawStreetCat(g, 5.4, 0.6, variant % 3);
  // Two urban pigeons pecking breadcrumbs nearby
  if (season !== 'winter') {
    drawPigeon(g, -8.5, 2.2, 1);
    drawPigeon(g, -5.8, 3.1, -1);
  }
}

/** Charming sidewalk café bistro table with striped canvas parasol, tea/coffee glasses & seated diners. */
function drawSidewalkCafe(g: Graphics, season: Season, culture: string, variant: number): void {
  const parasolCol = [0xc43c35, 0x2b6a94, 0x3b7d54, 0xd48e2a][variant % 4]!;
  g.ellipse(0, 1.2, 10.5, 4.4).fill({ color: COLORS.shadow, alpha: 0.22 });

  // Left & right café chairs with seated diners
  if (season !== 'winter') {
    drawTinySeatedOrStandingCitizen(g, -5.4, -2.4, true, variant + 1);
    drawTinySeatedOrStandingCitizen(g, 5.4, -2.4, true, variant + 4);
  }
  // Round wrought-iron bistro table with crisp tablecloth & tiny tea/coffee cups
  g.moveTo(0, 0.8).lineTo(0, -5.4).stroke({ color: 0x2b3138, width: 1.2 });
  g.ellipse(0, 0.8, 2.8, 1.2).fill(0x2b3138);
  g.ellipse(0, -5.4, 4.8, 2.4).fill(0xf5f0e4).stroke({ color: 0xd8d0be, width: 0.5 });
  // Turkish tulip tea glasses (amber tea) or espresso cups
  g.circle(-1.6, -5.7, 0.75).fill(culture === 'turkish' ? 0xb8401e : 0xf4f6f8);
  g.circle(1.5, -5.4, 0.75).fill(culture === 'turkish' ? 0xb8401e : 0xf4f6f8);

  // Striped café parasol open in spring/summer/autumn
  if (season !== 'winter') {
    g.moveTo(0, -5.4).lineTo(0, -16.8).stroke({ color: 0x6b4b2e, width: 1.0 });
    g.ellipse(0, -16.2, 8.8, 4.4).fill(shade(parasolCol, 0.74));
    g.ellipse(0, -17.0, 9.0, 4.2).fill(parasolCol);
    g.poly([0, -19.2, -8.2, -17.0, -4.4, -13.6]).fill(0xfaf6ee);
    g.poly([0, -19.2, 8.2, -17.0, 4.4, -13.6]).fill(0xfaf6ee);
    g.circle(0, -19.2, 0.75).fill(0xd9c28a);
  }
}

/** Authentic street vendor cart: Turkish red-and-white simitçi sesame-ring cart or Scottish flower & coffee kiosk. */
function drawStreetVendor(g: Graphics, culture: string, variant: number): void {
  const isTr = culture === 'turkish';
  g.ellipse(0, 1.2, 9.8, 3.8).fill({ color: COLORS.shadow, alpha: 0.24 });

  // Vendor standing behind the cart
  drawTinySeatedOrStandingCitizen(g, -4.6, -0.5, false, variant + 5);

  // Two spoked cart wheels
  for (const wx of [-1.2, 4.6]) {
    g.circle(wx, -1.6, 2.2).stroke({ color: 0x2a2f36, width: 1.0 });
    g.circle(wx, -1.6, 0.65).fill(0xd9b86c);
  }
  // Cart cabinet body & glass display case
  g.roundRect(-2.6, -7.8, 9.2, 5.2, 0.8).fill(isTr ? 0xc92c28 : 0x2c5c4b);
  g.rect(-2.0, -11.4, 8.0, 3.8).fill({ color: 0xcde7f5, alpha: 0.55 }).stroke({ color: isTr ? 0xe8b948 : 0xd0d6dc, width: 0.75 });

  if (isTr) {
    // Stacked golden sesame simits inside the glass display case!
    for (let sx = -0.6; sx <= 4.4; sx += 1.6) {
      g.circle(sx, -8.8, 0.85).stroke({ color: 0xd48e32, width: 0.9 });
      g.circle(sx, -10.1, 0.85).stroke({ color: 0xc77d24, width: 0.9 });
    }
  } else {
    // Colourful fresh flowers & coffee flasks
    g.circle(-0.2, -9.4, 1.2).fill(0xe6526c);
    g.circle(1.8, -9.8, 1.25).fill(0xf0c238);
    g.circle(3.8, -9.3, 1.15).fill(0x8858b8);
  }

  // Striped canopy awning on slender brass/wood corner posts
  g.moveTo(-2.2, -11.4).lineTo(-2.2, -15.4).stroke({ color: 0x4b3c2c, width: 0.8 });
  g.moveTo(6.0, -11.4).lineTo(6.0, -15.4).stroke({ color: 0x4b3c2c, width: 0.8 });
  g.poly([-3.8, -14.8, 7.6, -14.8, 6.4, -17.4, -2.6, -17.4]).fill(isTr ? 0xc92c28 : 0x2f6a52);
  g.poly([-1.0, -14.8, 1.4, -14.8, 1.0, -17.4, -0.8, -17.4]).fill(0xfbf9f4);
  g.poly([3.4, -14.8, 5.6, -14.8, 4.8, -17.4, 3.2, -17.4]).fill(0xfbf9f4);
}

/** Ornamental stone flowerbox planter + classic red postbox or waste bin + urban pigeon/cat. */
function drawPlanterScene(g: Graphics, season: Season, culture: string, variant: number): void {
  g.ellipse(0, 0.8, 7.5, 2.8).fill({ color: COLORS.shadow, alpha: 0.2 });
  // Stone planter trough
  g.roundRect(-5.2, -4.4, 8.2, 4.4, 0.7).fill(0xc4bfb2);
  g.rect(-5.2, -4.4, 8.2, 1.1).fill(0xdad5c8);
  g.rect(-4.6, -3.5, 7.0, 1.4).fill(0x523f2e);
  // Lush shrubs & seasonal flowers
  if (season !== 'winter') {
    g.ellipse(-1.1, -5.4, 4.2, 2.3).fill(0x4b8747);
    const bloom = season === 'autumn' ? 0xd9842b : [0xe85a72, 0xf2c94c, 0x9b6bc8][variant % 3]!;
    g.circle(-3.0, -5.8, 0.95).fill(bloom);
    g.circle(-0.8, -6.5, 1.0).fill(bloom);
    g.circle(1.4, -5.6, 0.9).fill(bloom);
  } else {
    g.ellipse(-1.1, -5.1, 3.8, 1.6).fill(0xeef4f8);
  }
  // Classic red cylindrical pillar postbox (UK) or blue/yellow recycling kiosk (TR)
  if (variant % 2 === 0) {
    const boxCol = culture === 'scottish' ? 0xb82420 : 0xd99b2a;
    g.roundRect(4.4, -7.2, 3.4, 7.2, 1.0).fill(boxCol);
    g.ellipse(6.1, -7.2, 2.1, 0.9).fill(shade(boxCol, 0.82));
    g.rect(5.1, -5.4, 2.0, 0.65).fill(0x22262b);
  } else {
    drawPigeon(g, 5.2, 0.6, -1);
  }
}

/** Realistic miniature seated or standing citizen for benches, cafés, bus stops and vendor carts. */
function drawTinySeatedOrStandingCitizen(g: Graphics, ox: number, oy: number, seated: boolean, seed: number): void {
  const coat = [0x365b82, 0x9e3f38, 0x3f6e52, 0x7a577d, 0xc79238, 0x455262][seed % 6]!;
  const skin = [0xf2cbb0, 0xe6b590, 0xd49c74, 0xbd825d][seed % 4]!;
  const hair = [0x261f1b, 0x5c3e26, 0x9c743c, 0x1e2228][(seed + 1) % 4]!;
  if (seated) {
    // Bent seated legs & shoes
    g.moveTo(ox - 0.9, oy).lineTo(ox - 1.2, oy + 2.8).stroke({ color: 0x2d3745, width: 1.35, cap: 'round' });
    g.moveTo(ox + 0.9, oy).lineTo(ox + 1.2, oy + 2.8).stroke({ color: 0x222a36, width: 1.35, cap: 'round' });
    g.ellipse(ox - 1.0, oy + 3.0, 1.0, 0.5).fill(0x231f1c);
    g.ellipse(ox + 1.2, oy + 3.0, 1.0, 0.5).fill(0x231f1c);
  } else {
    g.moveTo(ox - 0.9, oy - 4.2).lineTo(ox - 1.0, oy).stroke({ color: 0x2d3745, width: 1.4, cap: 'round' });
    g.moveTo(ox + 0.9, oy - 4.2).lineTo(ox + 1.0, oy).stroke({ color: 0x222a36, width: 1.4, cap: 'round' });
  }
  const baseY = seated ? oy : oy - 4.0;
  // Tailored torso
  g.poly([ox - 1.9, baseY, ox + 1.9, baseY, ox + 2.1, baseY - 5.2, ox - 2.1, baseY - 5.2]).fill(coat);
  g.poly([ox + 0.3, baseY, ox + 1.9, baseY, ox + 2.1, baseY - 5.2, ox + 0.4, baseY - 5.2]).fill({ color: 0x101820, alpha: 0.22 });
  // Head & hair
  g.ellipse(ox, baseY - 7.1, 1.4, 1.65).fill(skin);
  g.ellipse(ox - 0.2, baseY - 8.1, 1.45, 0.9).fill(hair);
}

/** Realistic neighbourhood street cat (ginger tabby, tuxedo black-white, or grey striped) sitting or curled up. */
function drawStreetCat(g: Graphics, ox: number, oy: number, breed: number): void {
  const coat = [0xd4853b, 0x2c3038, 0x8b929a][breed % 3]!;
  const accent = [0xf2d9b4, 0xf3f5f8, 0x5c626a][breed % 3]!;
  g.ellipse(ox, oy + 0.3, 2.4, 0.9).fill({ color: COLORS.shadow, alpha: 0.2 });
  // Curled tail
  g.moveTo(ox + 1.4, oy - 0.4).quadraticCurveTo(ox + 3.2, oy - 1.4, ox + 2.6, oy - 3.2)
    .stroke({ color: coat, width: 0.75, cap: 'round' });
  // Sitting cat body & bright chest fur
  g.ellipse(ox, oy - 1.3, 1.65, 1.55).fill(coat);
  g.ellipse(ox - 0.4, oy - 1.0, 0.75, 1.05).fill(accent);
  // Head & pointed cat ears
  g.circle(ox - 0.5, oy - 3.1, 1.05).fill(coat);
  g.poly([ox - 1.3, oy - 3.7, ox - 1.5, oy - 4.9, ox - 0.6, oy - 4.0]).fill(coat);
  g.poly([ox - 0.2, oy - 4.0, ox + 0.4, oy - 4.9, ox + 0.4, oy - 3.7]).fill(coat);
}

/** Realistic urban grey pigeon pecking along the sidewalk. */
function drawPigeon(g: Graphics, ox: number, oy: number, dir: 1 | -1): void {
  g.ellipse(ox, oy + 0.2, 1.6, 0.6).fill({ color: COLORS.shadow, alpha: 0.18 });
  g.ellipse(ox, oy - 0.9, 1.55, 0.95).fill(0x8a949e);
  g.ellipse(ox - dir * 0.4, oy - 1.0, 0.95, 0.55).fill(0x5c656e);
  g.circle(ox + dir * 1.3, oy - 1.7, 0.68).fill(0x6e7c85);
  g.circle(ox + dir * 1.9, oy - 1.6, 0.25).fill(0xd9b86c);
}

function drawLampPost(g: Graphics, nx: number, ny: number): void {
  const leanX = (nx - ny) * -4;
  const leanY = (nx + ny) * -2;
  g.ellipse(0, 0.8, 3.0, 1.3).fill({ color: COLORS.shadow, alpha: 0.24 });
  g.ellipse(0, 0, 1.8, 0.9).fill(0x2f353d);
  g.moveTo(0, 0).lineTo(0, -19.5).stroke({ color: 0x3b424a, width: 1.55 });
  g.moveTo(0, -19.5).quadraticCurveTo(leanX * 0.5, -21.2, leanX, -19.5 + leanY)
    .stroke({ color: 0x3b424a, width: 1.15 });
  g.ellipse(leanX, -19.0 + leanY, 2.3, 1.05).fill(0x2b3138);
  g.ellipse(leanX, -18.5 + leanY, 1.65, 0.8).fill(0xfff3c8);
}

function drawLampGlow(g: Graphics, nx: number, ny: number): void {
  const leanX = (nx - ny) * -4;
  const leanY = (nx + ny) * -2;
  const roadX = (nx - ny) * -14;
  const roadY = (nx + ny) * -7;
  g.ellipse(roadX, roadY, 15, 7.5).fill({ color: 0xffd780, alpha: 0.14 });
  g.ellipse(roadX, roadY, 8.5, 4.2).fill({ color: 0xffe8a6, alpha: 0.16 });
  g.circle(leanX, -18.5 + leanY, 6.2).fill({ color: 0xffe49c, alpha: 0.24 });
  g.circle(leanX, -18.5 + leanY, 2.5).fill({ color: 0xfff8de, alpha: 0.82 });
}
