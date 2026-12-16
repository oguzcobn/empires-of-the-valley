import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MATERIALS, MONUMENT_MODELS } from '../../data/monumentModels';
import type { MonumentMaterial, MonumentPart } from '../../data/monumentModels';
import { addSurfaceDetail } from './materialDetail';
import type { LandmarkId } from '../../core/types';

export function createMonument(id: LandmarkId): THREE.Group {
  const group = new THREE.Group();
  const materials = new Map<MonumentMaterial, THREE.MeshStandardMaterial>();
  function material(matId: MonumentMaterial): THREE.MeshStandardMaterial {
    const cached = materials.get(matId);
    if (cached) return cached;
    const result = new THREE.MeshStandardMaterial(MATERIALS[matId]);
    if (
      matId === 'sandstone'
      || matId === 'limestone'
      || matId === 'rubble'
      || matId === 'darkStone'
      || matId === 'pinkStone'
      || matId === 'cliff'
    ) addSurfaceDetail(result, 'masonry');
    if (matId === 'timber' || matId === 'darkTimber') addSurfaceDetail(result, 'wood');
    if (matId === 'tile' || matId === 'slate' || matId === 'greenTile') addSurfaceDetail(result, 'shingle');
    if (matId === 'plaster' || matId === 'whitePlaster' || matId === 'gravel' || matId === 'foliage' || matId === 'autumnMaple') {
      addSurfaceDetail(result, 'granular');
    }
    materials.set(matId, result);
    return result;
  }

  function mesh(geometry: THREE.BufferGeometry, mat: MonumentMaterial, x: number, y: number, z: number): THREE.Mesh {
    const item = new THREE.Mesh(geometry, material(mat));
    item.position.set(x, y, z);
    item.castShadow = true;
    item.receiveShadow = true;
    group.add(item);
    return item;
  }

  function box(w: number, h: number, d: number, mat: MonumentMaterial, x: number, y: number, z: number): THREE.Mesh {
    return mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  }

  function beam(a: THREE.Vector3, b: THREE.Vector3, gauge: number, mat: MonumentMaterial): void {
    const dist = a.distanceTo(b);
    if (dist < 0.005) return;
    const mid = a.clone().lerp(b, .5);
    const item = box(gauge, dist, gauge, mat, mid.x, mid.y, mid.z);
    item.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  }

  function windows(part: MonumentPart, curved: boolean): void {
    const [, x, z, w, d, base, h, mat, bays] = part;
    if (!bays || h < .7) return;
    const floors = Math.max(1, Math.round(h / 1.1));
    const ww = Math.min(.34, w / bays * .46);
    const wh = Math.min(.61, h / floors * .62);
    const trim: MonumentMaterial = mat === 'gold'
      ? 'gold'
      : mat === 'timber' || mat === 'darkTimber'
        ? 'darkTimber'
        : mat === 'whitePlaster'
          ? 'whitePlaster'
          : 'limestone';
    for (let row = 0; row < floors; row++) {
      const count = curved ? Math.max(bays, 8) : bays;
      for (let i = 0; i < count; i++) {
        const y = base + (row + .5) * h / floors;
        if (curved) {
          const angle = i * Math.PI * 2 / count;
          const item = box(ww, wh, .034, 'glass', x + Math.sin(angle) * (w * .5 + .016), y, z + Math.cos(angle) * (d * .5 + .016));
          item.rotation.y = angle;
        } else {
          const offset = w * ((i + .5) / bays - .5);
          for (const side of [-1, 1]) {
            box(ww + .07, wh + .08, .041, trim, x + offset, y, z + side * (d / 2 + .014));
            box(ww, wh, .027, 'glass', x + offset, y, z + side * (d / 2 + .04));
          }
        }
      }
    }
  }

  function roof(
    x: number,
    z: number,
    w: number,
    d: number,
    base: number,
    h: number,
    mat: MonumentMaterial,
    form: 'hip' | 'gable' | 'eave' | 'pagodaRoof' | 'mansard',
  ): void {
    const ridge = form === 'gable' ? 1 : form === 'pagodaRoof' ? .52 : form === 'eave' ? .58 : form === 'mansard' ? .66 : .48;
    const rings: readonly (readonly [number, number, number])[] =
      form === 'pagodaRoof'
        ? [[1.06, 1.06, .08], [.94, .94, .02], [.78, .74, .26], [.62, .42, .62], [ridge, .05, 1]]
        : form === 'eave'
          ? [[1, 1, 0], [.83, .77, .18], [ridge, .06, 1]]
          : form === 'mansard'
            ? [[1, 1, 0], [.82, .76, .76], [ridge, .44, 1]]
            : [[1, 1, 0], [ridge, 0, 1]];
    const points = rings.flatMap(([a, b, y]) => [
      [-w * a / 2, h * y, -d * b / 2],
      [w * a / 2, h * y, -d * b / 2],
      [w * a / 2, h * y, d * b / 2],
      [-w * a / 2, h * y, d * b / 2],
    ]);
    const faces: number[] = [];
    for (let r = 0; r < rings.length - 1; r++) {
      for (let i = 0; i < 4; i++) {
        const a = r * 4 + i, b = r * 4 + ((i + 1) % 4);
        faces.push(a, a + 4, b, b, a + 4, b + 4);
      }
    }
    if (form === 'mansard') {
      const top = (rings.length - 1) * 4;
      faces.push(top, top + 1, top + 2, top, top + 2, top + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(faces.flatMap(i => points[i]!), 3));
    g.computeVertexNormals();
    const roofMesh = mesh(g, mat, x, base, z);
    if (w < d) {
      g.scale(d / w, 1, w / d);
      roofMesh.rotation.y = Math.PI / 2;
    }
    box(w * .98, .05, d * .98, mat, x, base - .02, z);
    if (form === 'pagodaRoof') {
      // Crisp Japanese ridge beam (mune) along roof crest
      const alongX = w >= d;
      box(alongX ? w * ridge : .11, .09, alongX ? .11 : d * ridge, mat, x, base + h + .03, z);
    }
  }

  function archWall(part: MonumentPart, solidGate: boolean): void {
    const [, x, z, w, d, base, h, mat, bays = 3] = part;
    const count = Math.max(1, bays);
    const alongX = w >= d;
    const length = alongX ? w : d;
    const thick = alongX ? d : w;
    const span = length / count;
    const half = span * (solidGate && count === 1 ? .26 : .34);
    const spring = h * (solidGate ? .48 : .46);
    const apex = h * (solidGate ? .82 : .84);
    const shape = new THREE.Shape();
    shape.moveTo(-span / 2, 0);
    shape.lineTo(-half, 0);
    shape.lineTo(-half, spring);
    shape.quadraticCurveTo(-half, h * .72, 0, apex);
    shape.quadraticCurveTo(half, h * .72, half, spring);
    shape.lineTo(half, 0);
    shape.lineTo(span / 2, 0);
    shape.lineTo(span / 2, h);
    shape.lineTo(-span / 2, h);
    shape.closePath();
    for (let i = 0; i < count; i++) {
      const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 8 });
      const offset = (i + .5) * span - length / 2;
      if (alongX) {
        mesh(geo, mat, x + offset, base, z - thick / 2);
      } else {
        const m = mesh(geo, mat, x - thick / 2, base, z + offset);
        m.rotation.y = Math.PI / 2;
      }
    }
  }

  for (const part of MONUMENT_MODELS[id] ?? []) {
    const [shape, x, z, w, d, base, h, mat, bays = 0] = part;
    const y = base + h / 2;
    switch (shape) {
      case 'wall':
        mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(.037, h / 5, d / 5, w / 5)), mat, x, y, z);
        windows(part, false);
        break;
      case 'hip':
      case 'gable':
      case 'eave':
      case 'pagodaRoof':
      case 'mansard':
        roof(x, z, w, d, base, h, mat, shape);
        break;
      case 'column':
      case 'cylinder':
      case 'spire':
      case 'truncCone': {
        const top = shape === 'spire' ? .02 : shape === 'truncCone' ? .26 : shape === 'column' ? .43 : .5;
        const segs = shape === 'spire' ? 8 : bays && bays >= 5 && bays <= 16 ? bays : 24;
        const item = mesh(new THREE.CylinderGeometry(top, .5, h, segs), mat, x, y, z);
        item.scale.set(w, 1, d);
        if (shape === 'column') {
          box(w * 1.26, .08, d * 1.26, mat, x, base + .04, z);
          box(w * 1.28, .09, d * 1.28, mat, x, base + h - .045, z);
        }
        if (shape !== 'truncCone') windows(part, true);
        break;
      }
      case 'dome': {
        const item = mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat, x, base, z);
        item.scale.set(w / 2, h, d / 2);
        break;
      }
      case 'onionDome': {
        const profile = [
          [.46, 0], [.54, .22], [.51, .45], [.36, .66], [.18, .82], [.06, .94], [0, 1],
        ].map(([r, t]) => new THREE.Vector2(r!, t! * h));
        const item = mesh(new THREE.LatheGeometry(profile, 24), mat, x, base, z);
        item.scale.set(w, 1, d);
        break;
      }
      case 'clock': {
        const face = mesh(new THREE.CylinderGeometry(w / 2, w / 2, d, 32), mat, x, y, z);
        face.rotation.x = Math.PI / 2;
        const rim = mesh(new THREE.TorusGeometry(w * .5, .035, 8, 28), 'slate', x, y, z + d / 2);
        void rim;
        const center = new THREE.Vector3(x, y, z + d / 2 + .015);
        if (mat !== 'glass') {
          for (let tick = 0; tick < 12; tick++) {
            const angle = tick * Math.PI / 6;
            const spoke = new THREE.Vector3(Math.sin(angle), Math.cos(angle), 0);
            beam(center.clone().addScaledVector(spoke, w * .34), center.clone().addScaledVector(spoke, w * .43), w * .016, 'slate');
          }
          beam(center, center.clone().add(new THREE.Vector3(w * -.21, w * .18, 0)), w * .034, 'slate');
          beam(center, center.clone().add(new THREE.Vector3(w * .29, w * .15, 0)), w * .024, 'slate');
        }
        break;
      }
      case 'orloj': {
        // Prague Astronomical Clock: upper blue-gold astronomical dial + lower calendar medallion
        box(w, h, d, 'sandstone', x, y, z);
        const topR = Math.min(w * .42, h * .24);
        const topY = base + h * .71;
        const astro = mesh(new THREE.CylinderGeometry(topR, topR, d + .04, 28), 'blueDial', x, topY, z + .02);
        astro.rotation.x = Math.PI / 2;
        mesh(new THREE.TorusGeometry(topR * .94, .038, 8, 28), 'gold', x, topY, z + d / 2 + .04);
        mesh(new THREE.TorusGeometry(topR * .58, .028, 6, 24), 'gold', x + topR * .1, topY + topR * .06, z + d / 2 + .05);
        const botR = topR * .84;
        const botY = base + h * .25;
        const cal = mesh(new THREE.CylinderGeometry(botR, botR, d + .04, 28), 'plaster', x, botY, z + .02);
        cal.rotation.x = Math.PI / 2;
        mesh(new THREE.TorusGeometry(botR * .92, .034, 8, 28), 'gold', x, botY, z + d / 2 + .04);
        break;
      }
      case 'roseWindow': {
        const r = Math.min(w, h) / 2;
        const disc = mesh(new THREE.CylinderGeometry(r, r, d, 24), mat, x, y, z);
        disc.rotation.x = Math.PI / 2;
        mesh(new THREE.TorusGeometry(r, .042, 8, 24), 'limestone', x, y, z + d / 2 + .01);
        for (let k = 0; k < 6; k++) {
          const ang = (k * Math.PI) / 6;
          const a = new THREE.Vector3(x - Math.cos(ang) * r, y - Math.sin(ang) * r, z + d / 2 + .02);
          const b = new THREE.Vector3(x + Math.cos(ang) * r, y + Math.sin(ang) * r, z + d / 2 + .02);
          beam(a, b, .026, 'limestone');
        }
        break;
      }
      case 'arcade':
        archWall(part, false);
        break;
      case 'archGate':
        archWall(part, true);
        break;
      case 'battlement': {
        const merlon = .26;
        const nx = Math.max(2, Math.round(w / (merlon * 1.9)));
        const nz = Math.max(2, Math.round(d / (merlon * 1.9)));
        for (let i = 0; i < nx; i++) {
          const px = x - w / 2 + (i + .5) * (w / nx);
          box(w / nx * .56, h, .18, mat, px, y, z + d / 2 - .09);
          box(w / nx * .56, h, .18, mat, px, y, z - d / 2 + .09);
        }
        for (let i = 0; i < nz; i++) {
          const pz = z - d / 2 + (i + .5) * (d / nz);
          box(.18, h, d / nz * .56, mat, x - w / 2 + .09, y, pz);
          box(.18, h, d / nz * .56, mat, x + w / 2 - .09, y, pz);
        }
        break;
      }
      case 'glassTower': {
        const profile = [[.48, 0], [.35, .3], [.37, .58], [.52, .85], [.48, 1]]
          .map(([r, t]) => new THREE.Vector2(r!, t! * h));
        const item = mesh(new THREE.LatheGeometry(profile, 24), mat, x, base, z);
        item.scale.set(w, 1, d);
        for (let i = 0; i < 6; i++) {
          const t = (i + .5) / 6;
          const ring = mesh(new THREE.TorusGeometry(w * (.36 + .14 * Math.abs(2 * t - 1)), .016, 6, 24), 'iron', x, base + t * h, z);
          ring.rotation.x = Math.PI / 2;
          ring.scale.y = d / w;
        }
        break;
      }
      case 'truss': {
        const segments = bays || 4, gauge = .072;
        for (const side of [-1, 1]) {
          const zEdge = z + side * d / 2;
          box(w, gauge, gauge, mat, x, base + h, zEdge);
          for (let i = 0; i <= segments; i++) {
            const px = x + (i / segments - .5) * w;
            beam(new THREE.Vector3(px, base, zEdge), new THREE.Vector3(px, base + h, zEdge), gauge, mat);
            if (i === segments) continue;
            const next = px + w / segments;
            beam(new THREE.Vector3(px, base, zEdge), new THREE.Vector3(next, base + h, zEdge), gauge * .85, mat);
            beam(new THREE.Vector3(px, base + h, zEdge), new THREE.Vector3(next, base, zEdge), gauge * .85, mat);
          }
        }
        break;
      }
      case 'cantilever': {
        // Iconic Forth Bridge diamond cantilever steel structure
        const gThick = .11;
        const deckY = base + h * .24;
        const topY = base + h;
        const towerHalf = w * .15;
        const tipHalf = w * .5;
        for (const side of [-1, 1]) {
          const zB = z + side * d * .48;
          const zT = z + side * d * .26;
          const pBL = new THREE.Vector3(x - towerHalf, base, zB);
          const pBR = new THREE.Vector3(x + towerHalf, base, zB);
          const pTL = new THREE.Vector3(x - towerHalf * .72, topY, zT);
          const pTR = new THREE.Vector3(x + towerHalf * .72, topY, zT);
          const tipL = new THREE.Vector3(x - tipHalf, deckY, zT);
          const tipR = new THREE.Vector3(x + tipHalf, deckY, zT);
          // Central vertical & X-braced steel tower
          beam(pBL, pTL, gThick * 1.15, mat);
          beam(pBR, pTR, gThick * 1.15, mat);
          beam(pTL, pTR, gThick, mat);
          beam(pBL, pTR, gThick * .8, mat);
          beam(pBR, pTL, gThick * .8, mat);
          // Sweeping upper & lower diamond cantilever arms
          beam(pTL, tipL, gThick * 1.1, mat);
          beam(pBL, tipL, gThick * 1.1, mat);
          beam(pTR, tipR, gThick * 1.1, mat);
          beam(pBR, tipR, gThick * 1.1, mat);
          // Internal diagonal struts
          const midTopL = pTL.clone().lerp(tipL, .5);
          const midBotL = pBL.clone().lerp(tipL, .5);
          const midTopR = pTR.clone().lerp(tipR, .5);
          const midBotR = pBR.clone().lerp(tipR, .5);
          beam(midTopL, midBotL, gThick * .75, mat);
          beam(midTopR, midBotR, gThick * .75, mat);
          beam(pBL, midTopL, gThick * .65, mat);
          beam(pBR, midTopR, gThick * .65, mat);
        }
        // Cross bracing connecting front & back cantilevers
        beam(new THREE.Vector3(x - towerHalf * .72, topY, z - d * .26), new THREE.Vector3(x - towerHalf * .72, topY, z + d * .26), gThick, mat);
        beam(new THREE.Vector3(x + towerHalf * .72, topY, z - d * .26), new THREE.Vector3(x + towerHalf * .72, topY, z + d * .26), gThick, mat);
        break;
      }
      case 'latticeTower': {
        // Gracefully curved Eiffel-style Petřín iron lattice tower
        const levels = 7;
        const rAt = (t: number) => .5 * (.22 + .78 * Math.pow(1 - t, 1.65));
        const corners = (t: number): THREE.Vector3[] => {
          const r = rAt(t);
          const elev = base + t * h;
          return [
            new THREE.Vector3(x - w * r, elev, z - d * r),
            new THREE.Vector3(x + w * r, elev, z - d * r),
            new THREE.Vector3(x + w * r, elev, z + d * r),
            new THREE.Vector3(x - w * r, elev, z + d * r),
          ];
        };
        for (let lv = 0; lv < levels; lv++) {
          const c0 = corners(lv / levels);
          const c1 = corners((lv + 1) / levels);
          const g = .085 - lv * .005;
          for (let i = 0; i < 4; i++) {
            const ni = (i + 1) % 4;
            beam(c0[i]!, c1[i]!, g * 1.15, mat);
            beam(c1[i]!, c1[ni]!, g * .85, mat);
            if (lv > 0) {
              beam(c0[i]!, c1[ni]!, g * .6, mat);
              beam(c0[ni]!, c1[i]!, g * .6, mat);
            }
          }
        }
        break;
      }
      case 'crownSteeple': {
        // St Giles Cathedral Scottish Crown Steeple: 8 arched flying buttresses converging to central crown pinnacle
        const halfW = w / 2, halfD = d / 2;
        const apexPt = new THREE.Vector3(x, base + h * .76, z);
        const anchors: [number, number][] = [
          [-halfW, -halfD], [halfW, -halfD], [halfW, halfD], [-halfW, halfD],
          [0, -halfD], [halfW, 0], [0, halfD], [-halfW, 0],
        ];
        for (let i = 0; i < anchors.length; i++) {
          const [ax, az] = anchors[i]!;
          const p0 = new THREE.Vector3(x + ax, base, z + az);
          const mid = new THREE.Vector3(x + ax * .62, base + h * .58, z + az * .62);
          beam(p0, mid, .09, mat);
          beam(mid, apexPt, .085, mat);
          if (i < 4) {
            box(.22, h * .45, .22, mat, x + ax, base + h * .22, z + az);
            mesh(new THREE.ConeGeometry(.15, h * .34, 6), mat, x + ax, base + h * .61, z + az);
          }
        }
        mesh(new THREE.CylinderGeometry(.22, .26, h * .32, 8), mat, x, base + h * .76, z);
        mesh(new THREE.ConeGeometry(.24, h * .36, 8), mat, x, base + h * 1.04, z);
        break;
      }
      case 'cliff': {
        // Craggy terraced rock cliff formation grounded at base
        const tierCount = 3;
        for (let t = 0; t < tierCount; t++) {
          const f = 1 - t * .22;
          const th = h * (t === 0 ? .48 : t === 1 ? .34 : .26);
          const ty = base + (t === 0 ? th / 2 : t === 1 ? h * .42 + th / 2 : h * .72 + th / 2);
          const rock = mesh(new THREE.CylinderGeometry(.42 * f, .52 * f, th, 7), mat, x + (t - 1) * w * .04, ty, z - t * d * .06);
          rock.scale.set(w, 1, d);
        }
        break;
      }
      case 'stair': {
        const steps = 4;
        for (let s = 0; s < steps; s++) {
          const sh = h * ((steps - s) / steps);
          const sd = d / steps;
          box(w, sh, sd, mat, x, base + sh / 2, z - d / 2 + (s + .5) * sd);
        }
        break;
      }
      case 'tree': {
        const trunkH = h * .28;
        mesh(new THREE.CylinderGeometry(w * .07, w * .11, trunkH, 8), 'timber', x, base + trunkH / 2, z);
        for (let tier = 0; tier < 3; tier++) {
          const r = w * (.44 - tier * .1);
          const ch = h * (.36 - tier * .04);
          const cy = base + trunkH + tier * h * .2 + ch * .42;
          mesh(new THREE.ConeGeometry(r, ch, 8), mat, x, cy, z);
        }
        break;
      }
    }
  }
  return group;
}
