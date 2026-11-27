import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';
import { PltaFocusId } from '../data/curriculum';

export interface PltaSceneHandle {
  group: THREE.Group;
  clickTargets: THREE.Object3D[];
  update: (dt: number, elapsed: number, damOpen: number) => void;
  dispose: () => void;
}

// Pre-allocated scratch math helpers (Zero GC inside render loop)
const _dummy = new THREE.Object3D();
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _color = new THREE.Color();

// =========================================================================
// DOWNSTREAM RIVER PATH (Single Continuous Channel Flowing Around the Village)
// =========================================================================
const RIVER_CURVE = new THREE.CatmullRomCurve3([
  new THREE.Vector3(-7.4, 0.58, 0.2),
  new THREE.Vector3(-7.5, 0.58, 4.8),
  new THREE.Vector3(-3.2, 0.58, 6.2),
  new THREE.Vector3(4.5, 0.58, 5.5),
  new THREE.Vector3(8.8, 0.58, 5.8),
  new THREE.Vector3(12.2, 0.58, 9.8),
  new THREE.Vector3(18.6, 0.58, 11.4),
  new THREE.Vector3(25.4, 0.58, 8.8),
  new THREE.Vector3(28.0, 0.58, 2.0),
  new THREE.Vector3(26.8, 0.58, -5.2),
  new THREE.Vector3(33.2, 0.58, -6.8),
  new THREE.Vector3(46.0, 0.58, -4.4),
]);

// Pre-sampled 2D polyline segments for blazing-fast river channel distance lookup
const RIVER_SAMPLES: [number, number, number][] = (() => {
  const pts: [number, number, number][] = [];
  const count = 56;
  const halfWidth = 1.95;
  for (let i = 0; i <= count; i++) {
    const p = RIVER_CURVE.getPoint(i / count);
    pts.push([p.x, p.z, halfWidth]);
  }
  return pts;
})();

function riverChannelFactor(x: number, z: number): number {
  if (x < -8.5) return 0;
  let best = 0;
  for (let i = 0; i < RIVER_SAMPLES.length; i++) {
    const [rx, rz, hw] = RIVER_SAMPLES[i];
    const d = Math.hypot(x - rx, z - rz);
    const outer = hw + 1.5;
    if (d < outer) {
      const f = d <= hw ? 1 : 1 - (d - hw) / 1.5;
      if (f > best) best = f;
    }
  }
  return best;
}

function buildRiverRibbonGeometry(
  curve: THREE.CatmullRomCurve3,
  halfWidth: number,
  segments: number,
  uvRepeat: number,
  topY = 0.58
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pt = new THREE.Vector3();
  const tang = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPoint(t, pt);
    curve.getTangent(t, tang);
    const len = Math.hypot(tang.x, tang.z) || 1;
    const nx = -tang.z / len;
    const nz = tang.x / len;
    const u = t * uvRepeat;

    // 0: left-skirt-bottom, 1: left-top, 2: right-top, 3: right-skirt-bottom
    positions.push(
      pt.x - nx * (halfWidth + 0.12),
      topY - 0.65,
      pt.z - nz * (halfWidth + 0.12),
      pt.x - nx * halfWidth,
      topY,
      pt.z - nz * halfWidth,
      pt.x + nx * halfWidth,
      topY,
      pt.z + nz * halfWidth,
      pt.x + nx * (halfWidth + 0.12),
      topY - 0.65,
      pt.z + nz * (halfWidth + 0.12)
    );
    uvs.push(u, 0, u, 0.05, u, 0.95, u, 1);

    if (i < segments) {
      const row = i * 4;
      const next = (i + 1) * 4;
      // Left skirt
      indices.push(row + 0, row + 1, next + 0, row + 1, next + 1, next + 0);
      // Top flowing surface (+Y normal)
      indices.push(row + 1, row + 2, next + 1, row + 2, next + 2, next + 1);
      // Right skirt
      indices.push(row + 2, row + 3, next + 2, row + 3, next + 3, next + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function terrainHeightAt(x: number, z: number): number {
  const backRidge = Math.max(0, -z - 12.5) * 0.52 + Math.sin(x * 0.14) * Math.max(0, -z - 10) * 0.14;
  const frontHills = Math.max(0, z - 21) * 0.34 * (0.65 + 0.35 * Math.cos(x * 0.12));

  // Two towering mountain hills flanking the left (-Z) and right (+Z) concrete abutment walls of the dam!
  // 1) Bukit Kiri / Utara (-Z): tall layered mountain ridge rising behind the left concrete wall (peak ~22m)
  const northHillGate = THREE.MathUtils.smoothstep(-z, 9.0, 12.0);
  const northPeakMain =
    Math.exp(-((x + 12.0) * (x + 12.0)) / (11.5 * 11.5) - ((z + 20.5) * (z + 20.5)) / (9.2 * 9.2)) * 16.5;
  const northPeakWest =
    Math.exp(-((x + 26.5) * (x + 26.5)) / (12.5 * 12.5) - ((z + 21.5) * (z + 21.5)) / (9.0 * 9.0)) * 13.5;
  const northShoulder =
    Math.exp(-((x + 10.5) * (x + 10.5)) / (6.6 * 6.6) - ((z + 13.0) * (z + 13.0)) / (4.4 * 4.4)) * 10.2;
  const northDamHill = northHillGate * (northPeakMain + northPeakWest * 0.72 + northShoulder * 0.56);

  // 2) Bukit Kanan / Selatan (+Z): dramatic twin hill gripping the right concrete abutment wall (peak ~19.5m)
  // Tapers cleanly west of x = -16.5 so the 3D cutaway reservoir aquarium & 3 aquatic creatures stay 100% open!
  const southHillGate = THREE.MathUtils.smoothstep(z, 9.2, 12.2);
  const southCutawayClear = THREE.MathUtils.smoothstep(x, -17.5, -12.4);
  const southPeakMain =
    Math.exp(-((x + 10.4) * (x + 10.4)) / (5.8 * 5.8) - ((z - 19.6) * (z - 19.6)) / (6.6 * 6.6)) * 17.2;
  const southShoulder =
    Math.exp(-((x + 10.6) * (x + 10.6)) / (4.8 * 4.8) - ((z - 13.3) * (z - 13.3)) / (3.8 * 3.8)) * 10.0;
  const southDamHill = southHillGate * southCutawayClear * (southPeakMain + southShoulder * 0.54);

  // Upstream reservoir basin (x < -11.5): deep carved 3D underwater bed (y ~ 0.35)
  // framed by tall back mountains (z < -8.6) and an open front cutaway terrace (z > 8.6)
  // so the full 7.25m-deep 3D volume of water inside the dam is clearly visible!
  if (x < -11.5) {
    const farUpstreamSlope = Math.max(0, -45 - x) * 0.18;
    if (z < -8.6) {
      const backBank = (-8.6 - z) * 0.78;
      return 0.45 + backBank + backRidge * 0.75 + farUpstreamSlope * 0.6 + northDamHill;
    }
    if (z <= 8.65) {
      const bedUndulation = Math.sin(x * 0.18) * Math.cos(z * 0.24) * 0.18;
      return Math.max(0.2, 0.38 + bedUndulation + farUpstreamSlope);
    }
    // Open sunlit valley apron in front of the 3D reservoir cutaway glass wall + South Dam Hill shoulder
    return 0.38 + frontHills * 0.8 + farUpstreamSlope * 0.45 + southDamHill;
  }

  // Dam foundation transition zone (-11.5 <= x < -7.5)
  if (x >= -11.5 && x < -7.5) {
    const t = (x + 11.5) / 4.0;
    if (z < -8.6) {
      const backBank = (-8.6 - z) * 0.78;
      return 0.45 + backBank + backRidge * 0.8 + northDamHill;
    }
    if (z <= 8.65) {
      return THREE.MathUtils.lerp(0.35, 0.18, t);
    }
    return 0.42 + frontHills * 0.7 + southDamHill;
  }

  // Downstream valley with carved single river channel curving around the elevated village
  const riverFactor = riverChannelFactor(x, z);
  const villageDist = Math.hypot((x - 18.2) / 7.8, (z - 1.0) / 7.6);
  const villageIsland = villageDist < 1.0 ? 0.62 * (1 - villageDist * 0.35) : 0;
  const gentleRoll = Math.sin(x * 0.09) * Math.cos(z * 0.1) * 0.35;
  const outerRim = Math.max(0, Math.hypot(x - 6, z) - 30) * 0.26;
  const baseLand =
    1.05 + villageIsland + gentleRoll + backRidge * 0.85 + frontHills * 0.75 + outerRim + northDamHill + southDamHill;

  // Carve smooth riverbed cleanly below water surface y = 0.58 wherever riverFactor > 0
  return Math.max(0.06, THREE.MathUtils.lerp(baseLand, 0.08, riverFactor));
}

/**
 * High-performance InstancedMesh SUTET tower (renders all steel legs & cross-braces in 1 draw call!)
 */
function buildSutetTowerOptimized(
  steelMat: THREE.Material,
  insulatorMat: THREE.Material,
  footMat: THREE.Material,
  height: number,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): THREE.Group {
  const tower = new THREE.Group();
  const baseW = 1.9;
  const topW = 0.5;
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];

  // Collect all cylindrical strut transforms into 1 InstancedMesh
  const strutTransforms: { pos: THREE.Vector3; quat: THREE.Quaternion; scale: THREE.Vector3 }[] = [];
  const pushStrut = (start: THREE.Vector3, end: THREE.Vector3, radiusScale: number) => {
    const dist = start.distanceTo(end);
    const pos = start.clone().add(end).multiplyScalar(0.5);
    const dir = end.clone().sub(start).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(_up, dir);
    strutTransforms.push({ pos, quat: q, scale: new THREE.Vector3(radiusScale, dist, radiusScale) });
  };

  for (const [cx, cz] of corners) {
    pushStrut(
      new THREE.Vector3((cx * baseW) / 2, 0, (cz * baseW) / 2),
      new THREE.Vector3((cx * topW) / 2, height, (cz * topW) / 2),
      2.1
    );
  }

  const tiers = 5;
  for (let i = 1; i <= tiers; i++) {
    const t = i / (tiers + 0.3);
    const y = t * height;
    const w = THREE.MathUtils.lerp(baseW, topW, t);
    const prevT = (i - 1) / (tiers + 0.3);
    const prevY = prevT * height;
    const prevW = THREE.MathUtils.lerp(baseW, topW, prevT);

    for (let side = 0; side < 4; side++) {
      const [c1x, c1z] = corners[side];
      const [c2x, c2z] = corners[(side + 1) % 4];
      const p1 = new THREE.Vector3((c1x * w) / 2, y, (c1z * w) / 2);
      const p2 = new THREE.Vector3((c2x * w) / 2, y, (c2z * w) / 2);
      const pPrev = new THREE.Vector3((c1x * prevW) / 2, prevY, (c1z * prevW) / 2);
      pushStrut(p1, p2, 1.0);
      pushStrut(pPrev, p2, 0.9);
    }
  }

  const strutGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 1, 5));
  const strutInst = new THREE.InstancedMesh(strutGeo, steelMat, strutTransforms.length);
  strutTransforms.forEach((tr, idx) => {
    _dummy.position.copy(tr.pos);
    _dummy.quaternion.copy(tr.quat);
    _dummy.scale.copy(tr.scale);
    _dummy.updateMatrix();
    strutInst.setMatrixAt(idx, _dummy.matrix);
  });
  strutInst.instanceMatrix.needsUpdate = true;
  strutInst.computeBoundingSphere();
  tower.add(strutInst);

  // 4 Footings in 1 InstancedMesh
  const footInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(0.45, 0.5, 0.45)), footMat, 4);
  corners.forEach(([cx, cz], idx) => {
    _dummy.position.set((cx * baseW) / 2, 0.15, (cz * baseW) / 2);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    footInst.setMatrixAt(idx, _dummy.matrix);
  });
  footInst.instanceMatrix.needsUpdate = true;
  footInst.computeBoundingSphere();
  tower.add(footInst);

  // 2 Cross-arms + 4 Insulators + Spire
  const armHeights = [height * 0.72, height * 0.9];
  const armSpans = [4.4, 3.2];
  const insInst = new THREE.InstancedMesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.11, 0.65, 7)), insulatorMat, 4);
  let insIdx = 0;

  armHeights.forEach((ay, idx) => {
    const span = armSpans[idx];
    const arm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.22, span)), steelMat);
    arm.position.set(0, ay, 0);
    tower.add(arm);

    for (const s of [-1, 1]) {
      _dummy.position.set(0, ay - 0.35, s * (span / 2 - 0.2));
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      insInst.setMatrixAt(insIdx++, _dummy.matrix);
    }
  });
  insInst.instanceMatrix.needsUpdate = true;
  insInst.computeBoundingSphere();
  tower.add(insInst);

  const spire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.32, 1.35, 4)), steelMat);
  spire.position.set(0, height + 0.67, 0);
  spire.rotation.y = Math.PI / 4;
  tower.add(spire);

  return tower;
}

function buildVillageHouse(
  wallColor: number,
  roofColor: number,
  windowMat: THREE.MeshStandardMaterial,
  lanternMat: THREE.MeshBasicMaterial,
  shadowMap: THREE.Texture,
  sharedGeos: {
    shadow: THREE.PlaneGeometry;
    plinth: THREE.BoxGeometry;
    walls: THREE.BoxGeometry;
    roof: THREE.ExtrudeGeometry;
    chimney: THREE.BoxGeometry;
    door: THREE.BoxGeometry;
    pane: THREE.PlaneGeometry;
    lantern: THREE.SphereGeometry;
    pole: THREE.CylinderGeometry;
  },
  sharedMats: {
    plinth: THREE.Material;
    chimney: THREE.Material;
    door: THREE.Material;
    pole: THREE.Material;
  },
  trackMat: <T extends THREE.Material>(m: T) => T,
  enableShadows: boolean
): THREE.Group {
  const house = new THREE.Group();

  const shadow = new THREE.Mesh(
    sharedGeos.shadow,
    trackMat(new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, opacity: 0.34 }))
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  house.add(shadow);

  const plinth = new THREE.Mesh(sharedGeos.plinth, sharedMats.plinth);
  plinth.position.y = 0.175;
  plinth.receiveShadow = enableShadows;
  house.add(plinth);

  const walls = new THREE.Mesh(
    sharedGeos.walls,
    trackMat(new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.82, metalness: 0.04 }))
  );
  walls.position.y = 1.15;
  walls.castShadow = enableShadows;
  walls.receiveShadow = enableShadows;
  house.add(walls);

  const roof = new THREE.Mesh(
    sharedGeos.roof,
    trackMat(new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.7, metalness: 0.12 }))
  );
  roof.position.y = 1.92;
  roof.castShadow = enableShadows;
  house.add(roof);

  const chimney = new THREE.Mesh(sharedGeos.chimney, sharedMats.chimney);
  chimney.position.set(0.75, 2.55, -0.45);
  house.add(chimney);

  const door = new THREE.Mesh(sharedGeos.door, sharedMats.door);
  door.position.set(0, 0.86, 1.09);
  house.add(door);

  const winPositions: [number, number, number, number][] = [
    [-0.78, 1.15, 1.095, 0],
    [0.78, 1.15, 1.095, 0],
    [1.295, 1.15, 0, Math.PI / 2],
    [-1.295, 1.15, 0, -Math.PI / 2],
  ];

  winPositions.forEach(([wx, wy, wz, rotY]) => {
    const pane = new THREE.Mesh(sharedGeos.pane, windowMat);
    pane.position.set(wx, wy, wz);
    pane.rotation.y = rotY;
    house.add(pane);
  });

  // Yard lamp post with bright glowing bulb (clearly visible even in bright daylight!)
  const lampPost = new THREE.Mesh(sharedGeos.pole, sharedMats.pole);
  lampPost.position.set(1.55, 1.0, 1.35);
  const lantern = new THREE.Mesh(sharedGeos.lantern, lanternMat);
  lantern.position.set(1.55, 2.02, 1.35);
  house.add(lampPost, lantern);

  return house;
}

export function createPltaScene(
  textures: ProceduralTextureSet,
  enableShadows: boolean
): PltaSceneHandle {
  const group = new THREE.Group();
  const clickTargets: THREE.Object3D[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // =========================================================================
  // 1. SCULPTED SUNNY GREEN VALLEY & TWIN HIGH HILLS FLANKING THE DAM
  // =========================================================================
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(140, 120, 84, 72));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const h = terrainHeightAt(x, z);
    posAttr.setY(i, h);

    if (x < -11.4 && z > -8.9 && z < 8.9 && h < 3.2) {
      _color.setHex(0x1b4d5c); // deep submerged wet reservoir bed
    } else if (riverChannelFactor(x, z) > 0.35 || h < 0.72) {
      _color.setHex(0x9a917d); // sunlit riverbank pebbles & sand
    } else if (h < 4.5) {
      _color.setHex(0x74b354); // bright sunlit valley meadow
    } else if (h < 10.5) {
      _color.setHex(0x528d44); // lush green mountain slopes
    } else if (h < 15.5) {
      _color.setHex(0x467942); // rich highland forest slopes
    } else {
      _color.setHex(0x73846e); // rocky sunlit twin hill crests
    }
    colors[i * 3] = _color.r;
    colors[i * 3 + 1] = _color.g;
    colors[i * 3 + 2] = _color.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMesh = new THREE.Mesh(
    terrainGeo,
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.terrainMap,
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.02,
      })
    )
  );
  terrainMesh.receiveShadow = enableShadows;
  group.add(terrainMesh);

  // =========================================================================
  // 2. DEEP 3D VOLUMETRIC RESERVOIR WATER + CUTAWAY AQUARIUM + RIVER
  // =========================================================================
  const waterSurfaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.14,
      roughness: 0.14,
      metalness: 0.18,
      bumpMap: textures.waterBump,
      bumpScale: 0.11,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  // Vertex-colored 3D volumetric underwater material (bright aqua at surface -> deep sapphire at bottom)
  const reservoirDepthMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: 0x075985,
      emissiveIntensity: 0.28,
      roughness: 0.18,
      metalness: 0.08,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  // Deep translucent side-wall material for downstream plunge pool & river
  const waterVolumeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0369a1,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.25,
      roughness: 0.22,
      metalness: 0.08,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
    })
  );

  // 2A. Single Seamless 3D Volumetric Reservoir Body (x = -66 to sloped dam wall, y = 0.35 to 7.60, z = -8.65 to +8.65)
  // Sheared on +X to hug the exact concrete dam upstream face with zero gap, with smooth 6-tier vertical depth gradient!
  const resWidth = 54.0;
  const resHeight = 7.25;
  const resDepth = 17.3;
  const resCenterX = -39.0;
  const reservoirBodyGeo = trackGeo(new THREE.BoxGeometry(resWidth, resHeight, resDepth, 1, 6, 1));
  const resPos = reservoirBodyGeo.attributes.position;
  const resColors = new Float32Array(resPos.count * 3);
  const topWaterColor = new THREE.Color(0x7dd3fc);
  const midWaterColor = new THREE.Color(0x0284c7);
  const deepWaterColor = new THREE.Color(0x083344);

  for (let i = 0; i < resPos.count; i++) {
    const vx = resPos.getX(i);
    const vy = resPos.getY(i); // -resHeight/2 .. +resHeight/2
    const yNorm = THREE.MathUtils.clamp((vy + resHeight * 0.5) / resHeight, 0, 1);

    // Match the sloped upstream face of damBody (x = -13.02 at base to x = -11.98 at water top)
    if (vx > 0) {
      const worldDamFaceX = THREE.MathUtils.lerp(-13.02, -11.98, yNorm);
      resPos.setX(i, worldDamFaceX - resCenterX);
    } else {
      resPos.setX(i, -66.0 - resCenterX);
    }

    if (yNorm > 0.55) {
      _color.lerpColors(midWaterColor, topWaterColor, (yNorm - 0.55) / 0.45);
    } else {
      _color.lerpColors(deepWaterColor, midWaterColor, yNorm / 0.55);
    }
    resColors[i * 3] = _color.r;
    resColors[i * 3 + 1] = _color.g;
    resColors[i * 3 + 2] = _color.b;
  }
  reservoirBodyGeo.setAttribute('color', new THREE.BufferAttribute(resColors, 3));
  reservoirBodyGeo.computeVertexNormals();

  // Hide BoxGeometry's +Y face so the rippled sunlit reservoirTopSurface renders cleanly with no double-alpha cloudiness
  const skipTopMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
  const reservoirVolume = new THREE.Mesh(reservoirBodyGeo, [
    reservoirDepthMat, // +X (against sloped dam inner wall)
    reservoirDepthMat, // -X (far upstream)
    skipTopMat, // +Y (handled by rippled reservoirTopSurface below)
    reservoirDepthMat, // -Y (underwater basin floor tint)
    reservoirDepthMat, // +Z (front 3D cutaway depth cross-section)
    reservoirDepthMat, // -Z (back mountain bank)
  ]);
  reservoirVolume.position.set(resCenterX, 0.35 + resHeight * 0.5, 0);
  reservoirVolume.renderOrder = 1;
  group.add(reservoirVolume);

  // 2B. Shimmering Sunlit Top Water Surface (translucent so deep 3D water, rocks & currents remain visible beneath!)
  const reservoirTopSurface = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(54.02, resDepth, 18, 8)),
    waterSurfaceMat
  );
  reservoirTopSurface.rotation.x = -Math.PI / 2;
  reservoirTopSurface.position.set(-39.0, 7.6, 0);
  reservoirTopSurface.renderOrder = 2;
  group.add(reservoirTopSurface);

  // 2C. Architectural Cutaway Frame & Crystal Acrylic Pane on Front Side (z = +8.72)
  // Frames the 7.25m-deep 3D water cross-section like an engineering museum diorama
  const cutawayConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.82, metalness: 0.12 })
  );
  const cutawaySteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.32, metalness: 0.78 })
  );
  const cutawayCurb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(34.2, 0.55, 0.45)), cutawayConcreteMat);
  cutawayCurb.position.set(-29.1, 0.35, 8.78);
  group.add(cutawayCurb);

  const cutawayTopRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(34.0, 0.22, 0.26)), cutawaySteelMat);
  cutawayTopRail.position.set(-29.0, 7.82, 8.76);
  group.add(cutawayTopRail);

  const mullionInst = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(0.24, 7.55, 0.24)),
    cutawaySteelMat,
    4
  );
  [-45.9, -35.5, -24.5, -13.15].forEach((mx, idx) => {
    _dummy.position.set(mx, 4.1, 8.76);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    mullionInst.setMatrixAt(idx, _dummy.matrix);
  });
  mullionInst.instanceMatrix.needsUpdate = true;
  mullionInst.computeBoundingSphere();
  group.add(mullionInst);

  const cutawayGlass = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(33.2, 7.35)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        roughness: 0.08,
        metalness: 0.12,
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
      })
    )
  );
  cutawayGlass.position.set(-29.4, 4.05, 8.74);
  cutawayGlass.renderOrder = 3;
  group.add(cutawayGlass);

  // 2D. Submerged 3D Details Inside Reservoir (Depth Gauge, Penstock Intake Grille, Rocks, Sunlight Shafts)
  // Water-level depth gauge ticks on the submerged inner dam wall (visible right through the 3D water!)
  const gaugeTickInst = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(0.18, 0.14, 0.72)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a })),
    7
  );
  for (let m = 0; m < 7; m++) {
    const gy = 1.2 + m * 0.96;
    const yNorm = THREE.MathUtils.clamp((gy - 0.35) / resHeight, 0, 1);
    const gx = THREE.MathUtils.lerp(-13.06, -12.02, yNorm);
    _dummy.position.set(gx, gy, 7.6);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, 1, m % 2 === 0 ? 1.25 : 0.75);
    _dummy.updateMatrix();
    gaugeTickInst.setMatrixAt(m, _dummy.matrix);
  }
  gaugeTickInst.instanceMatrix.needsUpdate = true;
  gaugeTickInst.computeBoundingSphere();
  group.add(gaugeTickInst);

  // Submerged Penstock Intake Funnel & Steel Trash-Rack Grille on inner dam wall (connects to penstock pipe!)
  const intakeGroup = new THREE.Group();
  intakeGroup.position.set(-12.35, 5.15, 1.3);
  const intakeBell = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.15, 0.78, 1.35, 14)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.75 }))
  );
  intakeBell.rotation.z = Math.PI / 2;
  const intakeDarkCore = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.92, 0.68, 1.4, 12)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0x082f49 }))
  );
  intakeDarkCore.rotation.z = Math.PI / 2;
  intakeGroup.add(intakeBell, intakeDarkCore);

  const trashBarGeo = trackGeo(new THREE.BoxGeometry(0.08, 2.0, 0.08));
  for (let b = -3; b <= 3; b++) {
    const bar = new THREE.Mesh(trashBarGeo, cutawaySteelMat);
    bar.position.set(-0.68, 0, b * 0.28);
    intakeGroup.add(bar);
  }
  group.add(intakeGroup);

  // Submerged Riverbed Boulders on the deep reservoir bed (14 instanced rocks)
  const rockInst = new THREE.InstancedMesh(
    trackGeo(new THREE.DodecahedronGeometry(0.75, 0)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x335c67, roughness: 0.92, metalness: 0.05 })),
    14
  );
  const rockCoords: [number, number, number, number][] = [
    [-16.5, 0.55, 5.8, 1.1],
    [-19.2, 0.5, 2.2, 0.85],
    [-22.8, 0.62, 6.4, 1.35],
    [-26.0, 0.48, -1.5, 1.0],
    [-29.5, 0.58, 4.9, 1.2],
    [-33.4, 0.52, 6.9, 0.95],
    [-36.8, 0.6, 1.2, 1.4],
    [-40.5, 0.55, 5.2, 1.15],
    [-18.0, 0.5, -4.8, 1.05],
    [-24.2, 0.58, -5.5, 1.25],
    [-31.8, 0.52, -3.2, 0.9],
    [-38.5, 0.62, -5.8, 1.3],
    [-43.2, 0.56, 3.0, 1.0],
    [-14.8, 0.48, -1.2, 0.8],
  ];
  rockCoords.forEach(([rx, ry, rz, rs], idx) => {
    _dummy.position.set(rx, ry, rz);
    _dummy.rotation.set(idx * 0.7, idx * 1.3, idx * 0.4);
    _dummy.scale.set(rs * 1.2, rs * 0.55, rs);
    _dummy.updateMatrix();
    rockInst.setMatrixAt(idx, _dummy.matrix);
  });
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // 2D-2. 3 Animated 3D Aquatic Creatures Swimming Inside the Deep Dam Reservoir
  // Built facing +X in local space so Math.atan2(-vz, vx) aligns their heading naturally along curved swim paths.
  const eyeWhiteMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const eyePupilMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x0f172a }));
  const eyeWhiteGeo = trackGeo(new THREE.SphereGeometry(0.085, 8, 6));
  const eyePupilGeo = trackGeo(new THREE.SphereGeometry(0.052, 8, 6));

  // Creature 1: Ikan Mas / Koi Oranye-Putih (Upper-mid reservoir)
  const koiFish = new THREE.Group();
  const koiOrangeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0x9a3412,
      emissiveIntensity: 0.28,
      roughness: 0.32,
      metalness: 0.08,
    })
  );
  const koiCreamMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xfdba74,
      emissiveIntensity: 0.22,
      roughness: 0.35,
      metalness: 0.05,
    })
  );
  const koiBody = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.5, 12, 10)), koiOrangeMat);
  koiBody.scale.set(1.95, 0.72, 0.56);
  const koiPatch1 = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.32, 10, 8)), koiCreamMat);
  koiPatch1.scale.set(1.35, 0.62, 0.62);
  koiPatch1.position.set(0.12, 0.14, 0);
  const koiDorsal = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.24, 0.52, 5)), koiCreamMat);
  koiDorsal.scale.set(1.6, 1.0, 0.22);
  koiDorsal.position.set(-0.05, 0.44, 0);
  koiDorsal.rotation.z = 0.42;
  const koiFinGeo = trackGeo(new THREE.ConeGeometry(0.18, 0.44, 5));
  const koiFinL = new THREE.Mesh(koiFinGeo, koiCreamMat);
  koiFinL.scale.set(0.9, 1.0, 0.25);
  koiFinL.position.set(0.18, -0.14, -0.32);
  koiFinL.rotation.set(-0.95, 0, 0.55);
  const koiFinR = new THREE.Mesh(koiFinGeo, koiCreamMat);
  koiFinR.scale.set(0.9, 1.0, 0.25);
  koiFinR.position.set(0.18, -0.14, 0.32);
  koiFinR.rotation.set(0.95, 0, 0.55);

  const koiTailPivot = new THREE.Group();
  koiTailPivot.position.set(-0.88, 0, 0);
  const koiTailTop = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.24, 0.62, 5)), koiCreamMat);
  koiTailTop.scale.set(1.0, 1.0, 0.22);
  koiTailTop.position.set(-0.24, 0.14, 0);
  koiTailTop.rotation.z = Math.PI * 0.68;
  const koiTailBot = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.22, 0.56, 5)), koiOrangeMat);
  koiTailBot.scale.set(1.0, 1.0, 0.22);
  koiTailBot.position.set(-0.22, -0.14, 0);
  koiTailBot.rotation.z = Math.PI * 0.34;
  koiTailPivot.add(koiTailTop, koiTailBot);

  for (const side of [-1, 1]) {
    const ew = new THREE.Mesh(eyeWhiteGeo, eyeWhiteMat);
    ew.position.set(0.66, 0.08, side * 0.19);
    const ep = new THREE.Mesh(eyePupilGeo, eyePupilMat);
    ep.position.set(0.71, 0.08, side * 0.23);
    koiFish.add(ew, ep);
  }
  koiFish.add(koiBody, koiPatch1, koiDorsal, koiFinL, koiFinR, koiTailPivot);
  koiFish.scale.setScalar(1.12);
  group.add(koiFish);

  // Creature 2: Kura-Kura Air Tawar (Mid-depth reservoir cruiser)
  const waterTurtle = new THREE.Group();
  const turtleShellMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      emissive: 0x14532d,
      emissiveIntensity: 0.3,
      roughness: 0.45,
      metalness: 0.06,
    })
  );
  const turtleSkinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x84cc16,
      emissive: 0x3f6212,
      emissiveIntensity: 0.22,
      roughness: 0.52,
      metalness: 0.04,
    })
  );
  const turtleBellyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0x854d0e,
      emissiveIntensity: 0.2,
      roughness: 0.5,
      metalness: 0.04,
    })
  );
  const turtleDome = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.68, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54)),
    turtleShellMat
  );
  turtleDome.scale.set(1.25, 0.68, 0.98);
  turtleDome.position.y = -0.02;
  const turtleRim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.69, 0.64, 0.14, 12)), turtleBellyMat);
  turtleRim.scale.set(1.26, 1.0, 0.99);
  turtleRim.position.y = -0.08;
  const turtleNeck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.17, 0.42, 8)), turtleSkinMat);
  turtleNeck.rotation.z = -Math.PI / 2 + 0.18;
  turtleNeck.position.set(0.84, 0.02, 0);
  const turtleHead = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 10, 8)), turtleSkinMat);
  turtleHead.scale.set(1.22, 0.92, 0.95);
  turtleHead.position.set(1.08, 0.08, 0);
  for (const side of [-1, 1]) {
    const ew = new THREE.Mesh(eyeWhiteGeo, eyeWhiteMat);
    ew.scale.setScalar(0.82);
    ew.position.set(1.2, 0.14, side * 0.16);
    const ep = new THREE.Mesh(eyePupilGeo, eyePupilMat);
    ep.scale.setScalar(0.82);
    ep.position.set(1.25, 0.14, side * 0.19);
    waterTurtle.add(ew, ep);
  }
  const turtleTail = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.09, 0.34, 5)), turtleSkinMat);
  turtleTail.rotation.z = Math.PI / 2;
  turtleTail.position.set(-0.96, -0.05, 0);

  const flipperGeo = trackGeo(new THREE.SphereGeometry(0.28, 8, 6));
  const makeFlipper = (px: number, pz: number, sx: number, sz: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(px, -0.08, pz);
    const mesh = new THREE.Mesh(flipperGeo, turtleSkinMat);
    mesh.scale.set(sx, 0.24, sz);
    mesh.position.set(0.1, 0, Math.sign(pz) * 0.26);
    pivot.add(mesh);
    return pivot;
  };
  const turtleFlipFL = makeFlipper(0.45, -0.52, 0.85, 1.45);
  const turtleFlipFR = makeFlipper(0.45, 0.52, 0.85, 1.45);
  const turtleFlipBL = makeFlipper(-0.5, -0.46, 0.72, 1.1);
  const turtleFlipBR = makeFlipper(-0.5, 0.46, 0.72, 1.1);

  waterTurtle.add(
    turtleDome,
    turtleRim,
    turtleNeck,
    turtleHead,
    turtleTail,
    turtleFlipFL,
    turtleFlipFR,
    turtleFlipBL,
    turtleFlipBR
  );
  waterTurtle.scale.setScalar(1.06);
  group.add(waterTurtle);

  // Creature 3: Ikan Tropis Kuning-Merah (Deep bottom cruiser near submerged rocks)
  const tropicalFish = new THREE.Group();
  const tropYellowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xa16207,
      emissiveIntensity: 0.3,
      roughness: 0.3,
      metalness: 0.1,
    })
  );
  const tropCoralMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.26,
      roughness: 0.35,
      metalness: 0.08,
    })
  );
  const tropStripeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.4, metalness: 0.1 })
  );
  const tropBody = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.46, 12, 10)), tropYellowMat);
  tropBody.scale.set(1.62, 1.06, 0.42);
  const stripeGeo = trackGeo(new THREE.TorusGeometry(0.42, 0.055, 6, 14));
  const stripe1 = new THREE.Mesh(stripeGeo, tropStripeMat);
  stripe1.rotation.y = Math.PI / 2;
  stripe1.scale.set(0.44, 1.08, 1.0);
  stripe1.position.set(0.14, 0, 0);
  const stripe2 = new THREE.Mesh(stripeGeo, tropStripeMat);
  stripe2.rotation.y = Math.PI / 2;
  stripe2.scale.set(0.4, 0.96, 1.0);
  stripe2.position.set(-0.22, 0, 0);

  const tropDorsal = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.28, 0.62, 5)), tropCoralMat);
  tropDorsal.scale.set(1.5, 1.0, 0.2);
  tropDorsal.position.set(-0.1, 0.56, 0);
  tropDorsal.rotation.z = 0.48;
  const tropVentral = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.22, 0.46, 5)), tropCoralMat);
  tropVentral.scale.set(1.3, 1.0, 0.2);
  tropVentral.position.set(-0.12, -0.5, 0);
  tropVentral.rotation.z = Math.PI - 0.48;

  const tropTailPivot = new THREE.Group();
  tropTailPivot.position.set(-0.72, 0, 0);
  const tropTail = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.36, 0.62, 5)), tropCoralMat);
  tropTail.scale.set(1.0, 1.0, 0.2);
  tropTail.position.set(-0.24, 0, 0);
  tropTail.rotation.z = -Math.PI / 2;
  tropTailPivot.add(tropTail);

  for (const side of [-1, 1]) {
    const ew = new THREE.Mesh(eyeWhiteGeo, eyeWhiteMat);
    ew.scale.setScalar(0.9);
    ew.position.set(0.48, 0.11, side * 0.16);
    const ep = new THREE.Mesh(eyePupilGeo, eyePupilMat);
    ep.scale.setScalar(0.9);
    ep.position.set(0.53, 0.11, side * 0.2);
    tropicalFish.add(ew, ep);
  }
  tropicalFish.add(tropBody, stripe1, stripe2, tropDorsal, tropVentral, tropTailPivot);
  tropicalFish.scale.setScalar(1.08);
  group.add(tropicalFish);

  // Subtle Volumetric Underwater Sunlight Shafts suspended inside the 3D reservoir depth
  const lightShaftMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const lightShafts: THREE.Mesh[] = [];
  [-19, -29, -39].forEach((sx, idx) => {
    const shaft = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.2, 7.1)), lightShaftMat);
    shaft.position.set(sx, 4.0, 2.8 - idx * 2.1);
    shaft.rotation.z = -0.22;
    shaft.rotation.y = 0.12;
    shaft.renderOrder = 2;
    group.add(shaft);
    lightShafts.push(shaft);
  });

  // Animated 3D Underwater Current Streaks & Rising Bubbles inside the dam reservoir (1 InstancedMesh!)
  const underwaterParticleCount = 42;
  const underwaterParticles = new THREE.InstancedMesh(
    trackGeo(new THREE.SphereGeometry(0.16, 6, 6)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.72,
      })
    ),
    underwaterParticleCount
  );
  underwaterParticles.frustumCulled = false;
  underwaterParticles.renderOrder = 2;
  group.add(underwaterParticles);

  // 2E. 3D Plunge Pool Basin at the foot of the spillway (full depth water under waterfall)
  const plungePoolWater = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(7.2, 1.35, 6.8)),
    [waterVolumeMat, waterVolumeMat, waterSurfaceMat, waterVolumeMat, waterVolumeMat, waterVolumeMat]
  );
  plungePoolWater.position.set(-6.2, -0.1, 0);
  group.add(plungePoolWater);

  // Animated foamy splash ring in plunge pool (scales up when sluice gate opens)
  const splashFoamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    })
  );
  const splashFoam = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.7, 2.3, 20)), splashFoamMat);
  splashFoam.rotation.x = -Math.PI / 2;
  splashFoam.position.set(-5.8, 0.61, 0);
  group.add(splashFoam);

  // 2F. Single Continuous Rushing 3D River Sweeping Around the Village + Animated Whitewater!
  const riverFlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.riverFlowMap,
      bumpMap: textures.waterBump,
      bumpScale: 0.14,
      color: 0xe0f2fe,
      emissive: 0x0369a1,
      emissiveIntensity: 0.24,
      roughness: 0.16,
      metalness: 0.14,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    })
  );

  const riverMesh = new THREE.Mesh(
    trackGeo(buildRiverRibbonGeometry(RIVER_CURVE, 1.95, 72, 16, 0.58)),
    riverFlowMat
  );
  riverMesh.receiveShadow = enableShadows;
  group.add(riverMesh);

  // 64 Animated 3D Whitewater Foam Current Streaks racing briskly along the single river channel!
  const riverFoamCount = 64;
  const riverFoamInst = new THREE.InstancedMesh(
    trackGeo(new THREE.BoxGeometry(1.15, 0.06, 0.22)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf0f9ff,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    ),
    riverFoamCount
  );
  riverFoamInst.frustumCulled = false;
  riverFoamInst.renderOrder = 2;
  group.add(riverFoamInst);

  // Charming Wooden Village Footbridge crossing the rushing river channel into the village
  const bridgeGroup = new THREE.Group();
  const bridgePt = RIVER_CURVE.getPoint(0.47);
  const bridgeTan = RIVER_CURVE.getTangent(0.47);
  bridgeGroup.position.set(bridgePt.x, 0.78, bridgePt.z);
  bridgeGroup.rotation.y = Math.atan2(-bridgeTan.z, bridgeTan.x) + Math.PI / 2;
  const bridgeWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 }));
  const bridgeRailMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.88 }));
  const bridgeDeck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.7, 0.16, 1.45)), bridgeWoodMat);
  bridgeDeck.position.y = 0.24;
  bridgeGroup.add(bridgeDeck);
  for (const side of [-0.66, 0.66]) {
    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.7, 0.1, 0.09)), bridgeRailMat);
    rail.position.set(0, 0.88, side);
    bridgeGroup.add(rail);
    for (const px of [-2.05, -0.7, 0.7, 2.05]) {
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.95, 0.11)), bridgeRailMat);
      post.position.set(px, 0.48, side);
      bridgeGroup.add(post);
    }
  }
  group.add(bridgeGroup);

  // =========================================================================
  // 3. COMPOSITE CONCRETE HYDROELECTRIC DAM
  // =========================================================================
  const damGroup = new THREE.Group();
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.concreteMap,
      bumpMap: textures.concreteBump,
      bumpScale: 0.07,
      roughness: 0.82,
      metalness: 0.06,
    })
  );
  const darkConcreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x7a8594, roughness: 0.85, metalness: 0.08 }));
  const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.78 }));
  const gateSteelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.36, metalness: 0.6 }));

  const damProfile = new THREE.Shape();
  damProfile.moveTo(-2.6, 0);
  damProfile.lineTo(2.4, 0);
  damProfile.lineTo(0.95, 8.8);
  damProfile.lineTo(-1.3, 8.8);
  damProfile.closePath();

  const damBodyGeo = trackGeo(
    new THREE.ExtrudeGeometry(damProfile, {
      depth: 17.5,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.1,
      bevelSegments: 1,
    })
  );
  damBodyGeo.translate(0, 0, -8.75);
  const damBody = new THREE.Mesh(damBodyGeo, concreteMat);
  damBody.position.set(-10.5, 0.2, 0);
  damBody.castShadow = enableShadows;
  damBody.receiveShadow = enableShadows;
  damGroup.add(damBody);

  // 4 Buttress Piers in 1 InstancedMesh
  const pierInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(2.6, 8.6, 0.95)), darkConcreteMat, 4);
  [-6.8, -2.5, 2.5, 6.8].forEach((pz, idx) => {
    _dummy.position.set(-9.2, 4.5, pz);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    pierInst.setMatrixAt(idx, _dummy.matrix);
  });
  pierInst.instanceMatrix.needsUpdate = true;
  pierInst.computeBoundingSphere();
  damGroup.add(pierInst);

  const deck = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 0.35, 18.2)), darkConcreteMat);
  deck.position.set(-10.6, 9.15, 0);
  damGroup.add(deck);

  for (const rx of [-11.8, -9.4]) {
    const rail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.55, 18.0)), steelMat);
    rail.position.set(rx, 9.55, 0);
    damGroup.add(rail);
  }

  const chute = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.4, 4.2)), darkConcreteMat);
  chute.position.set(-8.1, 3.8, 0);
  chute.rotation.z = -0.92;
  damGroup.add(chute);

  const gateFrameL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.35, 5.2, 0.35)), steelMat);
  gateFrameL.position.set(-9.1, 7.6, -2.15);
  const gateFrameR = gateFrameL.clone();
  gateFrameR.position.z = 2.15;
  const gateTopBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 0.45, 4.8)), steelMat);
  gateTopBeam.position.set(-9.1, 10.2, 0);
  damGroup.add(gateFrameL, gateFrameR, gateTopBeam);

  // Animated Sluice Gate
  const sluiceGate = new THREE.Group();
  sluiceGate.add(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 3.0, 4.0)), gateSteelMat));
  const ribGeo = trackGeo(new THREE.BoxGeometry(0.4, 0.16, 4.05));
  for (const ry of [-0.9, 0, 0.9]) {
    const rib = new THREE.Mesh(ribGeo, steelMat);
    rib.position.y = ry;
    sluiceGate.add(rib);
  }
  const rodGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 7));
  for (const rz of [-1.2, 1.2]) {
    const rod = new THREE.Mesh(rodGeo, steelMat);
    rod.position.set(0, 2.2, rz);
    sluiceGate.add(rod);
  }
  sluiceGate.position.set(-9.1, 6.2, 0);
  damGroup.add(sluiceGate);

  const spillwayFlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      roughness: 0.2,
      bumpMap: textures.waterBump,
      bumpScale: 0.14,
      transparent: true,
      opacity: 0.0,
    })
  );
  // Thicker 3D cascading water volume sliding down the spillway chute into the plunge pool
  const spillwayFlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 0.65, 3.8)), spillwayFlowMat);
  spillwayFlow.position.set(-7.55, 3.65, 0);
  spillwayFlow.rotation.z = -0.92;
  damGroup.add(spillwayFlow);

  // 3B. MASSIVE REINFORCED CONCRETE LEFT (-Z) & RIGHT (+Z) DAM ABUTMENT & WING WALLS
  // Heavily buttressed monoliths locking both sides of the dam directly into the two tall flanking hills!
  const heavyConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.concreteMap,
      bumpMap: textures.concreteBump,
      bumpScale: 0.09,
      color: 0xd5dce4,
      roughness: 0.86,
      metalness: 0.08,
    })
  );
  const beaconAmberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.75,
      roughness: 0.25,
    })
  );

  const abutmentProfile = new THREE.Shape();
  abutmentProfile.moveTo(-3.7, 0);
  abutmentProfile.lineTo(2.9, 0);
  abutmentProfile.lineTo(1.5, 10.6);
  abutmentProfile.lineTo(-2.1, 10.6);
  abutmentProfile.closePath();

  const abutmentCoreGeo = trackGeo(
    new THREE.ExtrudeGeometry(abutmentProfile, {
      depth: 5.4,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.12,
      bevelSegments: 2,
    })
  );
  abutmentCoreGeo.translate(0, 0, -2.7);

  const buttressFinProfile = new THREE.Shape();
  buttressFinProfile.moveTo(0, 0);
  buttressFinProfile.lineTo(2.35, 0);
  buttressFinProfile.lineTo(0.45, 9.6);
  buttressFinProfile.lineTo(0, 9.6);
  buttressFinProfile.closePath();

  const buttressFinGeo = trackGeo(
    new THREE.ExtrudeGeometry(buttressFinProfile, {
      depth: 0.78,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 1,
    })
  );
  buttressFinGeo.translate(0, 0, -0.39);

  const buildDamAbutmentWing = (side: -1 | 1) => {
    const wing = new THREE.Group();
    const coreCenterZ = side * 11.15; // spans |z| = 8.45 .. 13.85 (interlocks dam + tall hill!)

    // 1) Primary Massive Concrete Abutment Monolith
    const core = new THREE.Mesh(abutmentCoreGeo, heavyConcreteMat);
    core.position.set(-10.5, 0.0, coreCenterZ);
    core.castShadow = enableShadows;
    core.receiveShadow = enableShadows;
    wing.add(core);

    // 2) Reinforced Dark-Concrete Crown Cap & Parapet Wall
    const crownCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.0, 0.48, 5.75)), darkConcreteMat);
    crownCap.position.set(-10.8, 10.82, coreCenterZ);
    crownCap.castShadow = enableShadows;
    wing.add(crownCap);

    // Horizontal Formwork Expansion Seam Ribs across downstream abutment face
    for (const ry of [3.2, 6.2, 9.0]) {
      const t = ry / 10.6;
      const faceX = -10.5 + THREE.MathUtils.lerp(2.9, 1.5, t);
      const seam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.24, 5.5)), darkConcreteMat);
      seam.position.set(faceX + 0.04, ry, coreCenterZ);
      wing.add(seam);
    }

    // 3) 3 Heavy Angled Concrete Structural Buttresses bracing the abutment downstream face
    for (const offsetZ of [-1.85, 0.0, 1.85]) {
      const fin = new THREE.Mesh(buttressFinGeo, darkConcreteMat);
      fin.position.set(-8.95, 0.0, coreCenterZ + offsetZ);
      fin.castShadow = enableShadows;
      fin.receiveShadow = enableShadows;
      wing.add(fin);
    }

    // 4) Stepped Concrete Downstream Training Wing Wall (channels water cleanly between strong side walls)
    const stepSpecs: [number, number, number][] = [
      [-7.45, 7.6, 1.8],
      [-6.15, 5.6, 1.5],
      [-5.1, 3.8, 1.3],
    ];
    stepSpecs.forEach(([sx, sh, sw]) => {
      const stepWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(sw, sh, 2.35)), heavyConcreteMat);
      stepWall.position.set(sx, sh * 0.5, side * 10.15);
      stepWall.castShadow = enableShadows;
      stepWall.receiveShadow = enableShadows;
      const stepCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(sw + 0.12, 0.26, 2.52)), darkConcreteMat);
      stepCap.position.set(sx, sh + 0.1, side * 10.15);
      wing.add(stepWall, stepCap);
    });

    // 5) Upstream Mountain-Anchor Retaining Wall
    if (side === -1) {
      // North/Left flank: Long heavy reinforced concrete embankment wall anchoring into Bukit Utara
      const northRetaining = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.6, 9.4, 2.4)), heavyConcreteMat);
      northRetaining.position.set(-18.8, 4.7, -9.95);
      northRetaining.castShadow = enableShadows;
      northRetaining.receiveShadow = enableShadows;
      const northCoping = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.8, 0.36, 2.65)), darkConcreteMat);
      northCoping.position.set(-18.8, 9.52, -9.95);
      wing.add(northRetaining, northCoping);

      // 4 Vertical Counterfort Pilasters on North Retaining Wall
      for (const px of [-14.8, -17.6, -20.4, -23.2]) {
        const pilaster = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 9.3, 0.58)), darkConcreteMat);
        pilaster.position.set(px, 4.65, -8.72);
        wing.add(pilaster);
      }
    } else {
      // South/Right flank: Compact heavy concrete anchor pier framing the start of the 3D reservoir cutaway!
      const southAnchorPier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 9.6, 3.4)), heavyConcreteMat);
      southAnchorPier.position.set(-13.35, 4.8, 10.45);
      southAnchorPier.castShadow = enableShadows;
      southAnchorPier.receiveShadow = enableShadows;
      const southPierCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.08, 0.35, 3.6)), darkConcreteMat);
      southPierCap.position.set(-13.35, 9.72, 10.45);
      wing.add(southAnchorPier, southPierCap);
    }

    // 6) Concrete Control Pier / Turret + Safety Guardrails + Amber Warning Beacon atop each abutment
    const turret = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 1.35, 1.75)), concreteMat);
    turret.position.set(-10.6, 11.65, side * 9.55);
    const turretRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.0, 0.24, 2.0)), darkConcreteMat);
    turretRoof.position.set(-10.6, 12.42, side * 9.55);
    const beaconPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 0.72, 6)), steelMat);
    beaconPole.position.set(-10.6, 12.88, side * 9.55);
    const beaconLamp = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.18, 8, 8)), beaconAmberMat);
    beaconLamp.position.set(-10.6, 13.3, side * 9.55);
    wing.add(turret, turretRoof, beaconPole, beaconLamp);

    // Steel Safety Railings along abutment crest
    for (const rx of [-12.55, -9.05]) {
      const crestRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.62, 5.4)), steelMat);
      crestRail.position.set(rx, 11.35, coreCenterZ);
      wing.add(crestRail);
    }

    damGroup.add(wing);
  };

  buildDamAbutmentWing(-1);
  buildDamAbutmentWing(1);

  // 3C. 20 Instanced Granite Cliff Rock Outcrops gripping the left & right concrete abutment walls into both tall hills!
  const cliffRockSpecs: [number, number, number, number, number, number][] = [
    // Left / North Hill (-Z) bedrock cliffs clamping the left concrete wall
    [-11.2, -13.8, 3.2, 2.4, 2.6, 0.3],
    [-14.6, -12.6, 2.9, 2.2, 2.4, 1.1],
    [-8.0, -12.4, 2.4, 1.9, 2.1, 2.2],
    [-18.8, -13.4, 3.6, 2.8, 2.8, 0.7],
    [-22.8, -12.8, 3.3, 2.5, 2.7, 1.8],
    [-12.5, -17.2, 4.4, 3.5, 3.4, 2.6],
    [-17.2, -18.5, 4.8, 3.8, 3.6, 0.4],
    [-7.4, -15.8, 3.2, 2.6, 2.8, 1.5],
    [-25.5, -16.6, 4.2, 3.3, 3.4, 2.1],
    [-10.4, -21.2, 4.6, 3.2, 3.8, 0.9],
    // Right / South Hill (+Z) bedrock cliffs clamping the right concrete wall
    [-11.0, 13.8, 3.1, 2.4, 2.5, 0.6],
    [-13.4, 13.2, 2.6, 2.1, 2.2, 1.7],
    [-7.8, 12.6, 2.3, 1.8, 2.0, 2.5],
    [-10.2, 16.8, 4.0, 3.2, 3.2, 1.2],
    [-13.0, 17.6, 3.4, 2.8, 2.8, 2.8],
    [-7.0, 16.2, 3.0, 2.4, 2.6, 0.2],
    [-10.6, 20.6, 4.3, 3.1, 3.6, 1.9],
    [-12.2, 22.8, 3.6, 2.6, 3.1, 0.8],
    [-6.6, 19.8, 3.1, 2.5, 2.7, 2.3],
    [-8.6, 14.4, 2.5, 2.0, 2.1, 1.4],
  ];
  const cliffRockInst = new THREE.InstancedMesh(
    trackGeo(new THREE.DodecahedronGeometry(1.0, 1)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.concreteMap,
        color: 0x6b7280,
        roughness: 0.94,
        metalness: 0.05,
      })
    ),
    cliffRockSpecs.length
  );
  cliffRockSpecs.forEach(([rx, rz, sx, sy, sz, rot], idx) => {
    const ry = terrainHeightAt(rx, rz);
    _dummy.position.set(rx, ry - sy * 0.22, rz);
    _dummy.rotation.set(rot * 0.3, rot, rot * 0.2);
    _dummy.scale.set(sx, sy, sz);
    _dummy.updateMatrix();
    cliffRockInst.setMatrixAt(idx, _dummy.matrix);
    _color.setHex(idx % 3 === 0 ? 0x64748b : idx % 3 === 1 ? 0x71717a : 0x57645c);
    cliffRockInst.setColorAt(idx, _color);
  });
  cliffRockInst.instanceMatrix.needsUpdate = true;
  if (cliffRockInst.instanceColor) cliffRockInst.instanceColor.needsUpdate = true;
  cliffRockInst.computeBoundingSphere();
  cliffRockInst.castShadow = enableShadows;
  cliffRockInst.receiveShadow = enableShadows;
  group.add(cliffRockInst);

  group.add(damGroup);

  // =========================================================================
  // 4. CUTAWAY PENSTOCK & POWERHOUSE (TURBINE + GENERATOR)
  // =========================================================================
  const powerhouseGroup = new THREE.Group();
  powerhouseGroup.position.set(-5.6, 0.4, 1.6);

  const penstockCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.2, 5.2, -0.3),
    new THREE.Vector3(-2.8, 4.3, -0.1),
    new THREE.Vector3(-1.5, 1.8, 0),
    new THREE.Vector3(-0.3, 1.35, 0),
  ]);
  const penstockOuter = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(penstockCurve, 20, 0.68, 12, false)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        roughness: 0.18,
        metalness: 0.1,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
      })
    )
  );
  penstockOuter.renderOrder = 2;
  powerhouseGroup.add(penstockOuter);

  const collarGeo = trackGeo(new THREE.TorusGeometry(0.72, 0.065, 6, 16));
  [0.15, 0.45, 0.78].forEach((t) => {
    const pt = penstockCurve.getPoint(t);
    const tang = penstockCurve.getTangent(t);
    const ring = new THREE.Mesh(collarGeo, steelMat);
    ring.position.copy(pt);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tang);
    powerhouseGroup.add(ring);
  });

  const phFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 0.35, 4.2)), darkConcreteMat);
  phFloor.position.set(1.2, 0.18, 0);
  const phBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 3.8, 0.28)), concreteMat);
  phBack.position.set(1.2, 2.05, -1.96);
  const phRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 3.8, 4.2)), concreteMat);
  phRight.position.set(3.86, 2.05, 0);
  const phRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.0, 0.28, 4.5)), darkConcreteMat);
  phRoof.position.set(1.2, 4.02, 0);
  powerhouseGroup.add(phFloor, phBack, phRight, phRoof);

  const glassFront = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(5.2, 3.4)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        roughness: 0.1,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      })
    )
  );
  glassFront.position.set(1.2, 2.05, 2.05);
  glassFront.renderOrder = 3;
  powerhouseGroup.add(glassFront);

  // Multi-blade Turbine (Instanced blades for low draw calls)
  const turbineAssembly = new THREE.Group();
  turbineAssembly.position.set(0.15, 1.35, 0);
  const hubMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.32, metalness: 0.8 }));
  const bladeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.24, metalness: 0.85 }));

  turbineAssembly.add(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 0.45, 14)), hubMat));
  const bladesInst = new THREE.InstancedMesh(trackGeo(new THREE.BoxGeometry(0.55, 0.34, 0.08)), bladeMat, 12);
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    _dummy.position.set(Math.cos(angle) * 0.72, 0, Math.sin(angle) * 0.72);
    _dummy.rotation.set(0.28, -angle + 0.35, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    bladesInst.setMatrixAt(i, _dummy.matrix);
  }
  bladesInst.instanceMatrix.needsUpdate = true;
  bladesInst.computeBoundingSphere();
  turbineAssembly.add(bladesInst);
  powerhouseGroup.add(turbineAssembly);

  const driveShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 2.4, 10)), bladeMat);
  driveShaft.position.set(0.15, 2.0, 0);
  powerhouseGroup.add(driveShaft);

  // Generator
  const genGroup = new THREE.Group();
  genGroup.position.set(2.15, 1.75, 0);

  const copperMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.copperCoilMap, roughness: 0.32, metalness: 0.85 })
  );
  const magRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35, metalness: 0.35 }));
  const magBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35, metalness: 0.35 }));

  const statorRing = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.02, 1.02, 1.5, 18, 1, true, Math.PI * 0.25, Math.PI * 1.5)),
    copperMat
  );
  statorRing.rotation.z = Math.PI / 2;
  const statorHousing = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.16, 1.16, 1.6, 18, 1, true, Math.PI * 0.25, Math.PI * 1.5)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.65, side: THREE.DoubleSide }))
  );
  statorHousing.rotation.z = Math.PI / 2;
  genGroup.add(statorRing, statorHousing);

  const genRotor = new THREE.Group();
  const rotorCore = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 1.75, 12)), bladeMat);
  rotorCore.rotation.z = Math.PI / 2;
  genRotor.add(rotorCore);

  const poleGeo = trackGeo(new THREE.BoxGeometry(1.25, 0.28, 0.32));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const pole = new THREE.Mesh(poleGeo, i % 2 === 0 ? magRedMat : magBlueMat);
    pole.position.set(0, Math.cos(a) * 0.54, Math.sin(a) * 0.54);
    pole.rotation.x = a;
    genRotor.add(pole);
  }
  genGroup.add(genRotor);

  const genGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.0 }));
  const genGlowRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.86, 0.07, 8, 22)), genGlowMat);
  genGlowRing.rotation.y = Math.PI / 2;
  genGroup.add(genGlowRing);

  const crossShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 2.0, 10)), bladeMat);
  crossShaft.rotation.z = Math.PI / 2;
  crossShaft.position.set(1.1, 1.75, 0);
  const genBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.65, 1.5)), darkConcreteMat);
  genBase.position.set(2.15, 0.65, 0);
  powerhouseGroup.add(crossShaft, genBase, genGroup);

  group.add(powerhouseGroup);

  // =========================================================================
  // 5. STEP-UP TRANSFORMER & 2 OPTIMIZED SUTET TOWERS
  // =========================================================================
  const insulatorMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9a4d2c, roughness: 0.35, metalness: 0.15 }));

  const trafoGroup = new THREE.Group();
  trafoGroup.position.set(-0.2, terrainHeightAt(-0.2, -2.5), -2.5);
  const trafoBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.8, 1.6, 1.4)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.65 }))
  );
  trafoBody.position.y = 0.85;
  trafoGroup.add(trafoBody);

  const bushGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.13, 0.85, 8));
  [-0.5, 0, 0.5].forEach((bx) => {
    const bush = new THREE.Mesh(bushGeo, insulatorMat);
    bush.position.set(bx, 2.0, 0);
    trafoGroup.add(bush);
  });
  group.add(trafoGroup);

  const sutet1Pos = new THREE.Vector3(4.5, terrainHeightAt(4.5, -2.2), -2.2);
  const sutet1 = buildSutetTowerOptimized(steelMat, insulatorMat, darkConcreteMat, 11.2, trackGeo);
  sutet1.position.copy(sutet1Pos);
  group.add(sutet1);

  const sutet2Pos = new THREE.Vector3(11.8, terrainHeightAt(11.8, -1.5), -1.5);
  const sutet2 = buildSutetTowerOptimized(steelMat, insulatorMat, darkConcreteMat, 10.4, trackGeo);
  sutet2.position.copy(sutet2Pos);
  group.add(sutet2);

  const distPolePos = new THREE.Vector3(16.2, terrainHeightAt(16.2, 2.4), 2.4);
  const distPole = new THREE.Group();
  distPole.position.copy(distPolePos);
  const poleShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.15, 5.2, 8)), darkConcreteMat);
  poleShaft.position.y = 2.6;
  const poleArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.14, 2.1)), steelMat);
  poleArm.position.y = 4.8;
  const poleTrafo = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.32, 0.8, 10)), steelMat);
  poleTrafo.position.set(0.28, 3.8, 0);
  distPole.add(poleShaft, poleArm, poleTrafo);
  group.add(distPole);

  // =========================================================================
  // 6. 5 MULTI-PART 3D VILLAGE HOUSES (Shared Geometries for Mobile Speed)
  // =========================================================================
  const villageWindowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: 0xffc107,
      emissiveIntensity: 0.0,
      roughness: 0.2,
      metalness: 0.1,
    })
  );
  const villageLanternMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x64748b }));

  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.55, 0);
  roofShape.lineTo(0, 1.15);
  roofShape.lineTo(1.55, 0);
  roofShape.closePath();
  const sharedRoofGeo = trackGeo(
    new THREE.ExtrudeGeometry(roofShape, {
      depth: 2.55,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 1,
    })
  );
  sharedRoofGeo.translate(0, 0, -1.275);

  const houseGeos = {
    shadow: trackGeo(new THREE.PlaneGeometry(4.4, 4.0)),
    plinth: trackGeo(new THREE.BoxGeometry(2.8, 0.35, 2.4)),
    walls: trackGeo(new THREE.BoxGeometry(2.55, 1.65, 2.15)),
    roof: sharedRoofGeo,
    chimney: trackGeo(new THREE.BoxGeometry(0.38, 0.85, 0.38)),
    door: trackGeo(new THREE.BoxGeometry(0.55, 1.05, 0.08)),
    pane: trackGeo(new THREE.PlaneGeometry(0.54, 0.54)),
    lantern: trackGeo(new THREE.SphereGeometry(0.18, 8, 8)),
    pole: trackGeo(new THREE.CylinderGeometry(0.05, 0.06, 2.0, 6)),
  };
  const houseMats = {
    plinth: darkConcreteMat,
    chimney: trackMat(new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.88 })),
    door: trackMat(new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.75 })),
    pole: trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.5 })),
  };

  const houseConfigs = [
    { x: 15.8, z: -4.2, rotY: 0.2, wall: 0xffffff, roof: 0xd97706 },
    { x: 19.6, z: -2.4, rotY: -0.35, wall: 0xfef9c3, roof: 0xb91c1c },
    { x: 18.8, z: 4.8, rotY: -2.7, wall: 0xf1f5f9, roof: 0x2563eb },
    { x: 14.5, z: 6.2, rotY: 2.9, wall: 0xffedd5, roof: 0xc2410c },
    { x: 22.4, z: 1.6, rotY: -1.45, wall: 0xf8fafc, roof: 0x0d9488 },
  ];

  const houseAnchors: THREE.Vector3[] = [];
  houseConfigs.forEach((cfg) => {
    const hy = terrainHeightAt(cfg.x, cfg.z);
    const house = buildVillageHouse(
      cfg.wall,
      cfg.roof,
      villageWindowMat,
      villageLanternMat,
      textures.contactShadowMap,
      houseGeos,
      houseMats,
      trackMat,
      enableShadows
    );
    house.position.set(cfg.x, hy - 0.05, cfg.z);
    house.rotation.y = cfg.rotY;
    group.add(house);
    houseAnchors.push(new THREE.Vector3(cfg.x, hy + 2.3, cfg.z));
  });

  // =========================================================================
  // 7. CATENARY POWER LINES & BRIGHT DAYLIGHT ELECTRICITY PULSES
  // =========================================================================
  const cableMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.6 }));
  const powerPaths: THREE.CatmullRomCurve3[] = [];

  const makeCable = (pStart: THREE.Vector3, pEnd: THREE.Vector3, sag: number): THREE.CatmullRomCurve3 => {
    const mid = pStart.clone().add(pEnd).multiplyScalar(0.5);
    mid.y -= sag;
    const curve = new THREE.CatmullRomCurve3([pStart, mid, pEnd]);
    group.add(new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 12, 0.042, 5, false)), cableMat));
    return curve;
  };

  const genOut = new THREE.Vector3(-3.3, 2.7, 1.4);
  const trafoTop = new THREE.Vector3(-0.2, trafoGroup.position.y + 2.35, -2.5);
  powerPaths.push(makeCable(genOut, trafoTop, 0.45));

  for (const side of [-1, 1]) {
    const s1Arm = new THREE.Vector3(sutet1Pos.x, sutet1Pos.y + 11.2 * 0.72 - 0.6, sutet1Pos.z + side * 2.0);
    const s2Arm = new THREE.Vector3(sutet2Pos.x, sutet2Pos.y + 10.4 * 0.72 - 0.6, sutet2Pos.z + side * 2.0);
    const s1Top = new THREE.Vector3(sutet1Pos.x, sutet1Pos.y + 11.2 * 0.9 - 0.6, sutet1Pos.z + side * 1.4);
    const s2Top = new THREE.Vector3(sutet2Pos.x, sutet2Pos.y + 10.4 * 0.9 - 0.6, sutet2Pos.z + side * 1.4);
    const distTop = new THREE.Vector3(distPolePos.x, distPolePos.y + 4.8, distPolePos.z + side * 0.85);

    powerPaths.push(makeCable(trafoTop, s1Arm, 0.8));
    powerPaths.push(makeCable(s1Arm, s2Arm, 1.05));
    powerPaths.push(makeCable(s1Top, s2Top, 0.95));
    powerPaths.push(makeCable(s2Arm, distTop, 0.75));
  }

  const distHub = new THREE.Vector3(distPolePos.x, distPolePos.y + 4.7, distPolePos.z);
  houseAnchors.forEach((anchor) => {
    powerPaths.push(makeCable(distHub, anchor, 0.42));
  });

  // High-contrast glowing golden-amber energy pulses (pop crisply against bright blue sky!)
  const pulseCountPerPath = 4;
  const totalPulses = powerPaths.length * pulseCountPerPath;
  const pulseInstanced = new THREE.InstancedMesh(
    trackGeo(new THREE.SphereGeometry(0.24, 8, 8)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xfacc15 })),
    totalPulses
  );
  pulseInstanced.frustumCulled = false;
  group.add(pulseInstanced);

  // Flowing water beads (penstock + spillway)
  const waterParticleCount = 38;
  const waterParticles = new THREE.InstancedMesh(
    trackGeo(new THREE.SphereGeometry(0.18, 7, 7)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf0f9ff, emissive: 0x38bdf8, emissiveIntensity: 0.3, roughness: 0.2 })),
    waterParticleCount
  );
  waterParticles.frustumCulled = false;
  group.add(waterParticles);

  // =========================================================================
  // 8. INSTANCED SUNLIT PINE TREES (3 Draw Calls Total for Whole Forest!)
  // =========================================================================
  const treePositions: { x: number; y: number; z: number; s: number }[] = [];
  for (let i = 0; i < 64; i++) {
    const angle = i * 2.39996;
    const radius = 12 + (i % 18) * 1.55;
    const tx = Math.cos(angle) * radius + 4;
    const tz = Math.sin(angle) * radius * 0.88;
    const inReservoir = tx < -10.5 && Math.abs(tz) < 9.5;
    const inCutawayFront = tx > -47 && tx < -15.5 && tz >= 8.0 && tz < 19.5;
    const inRiver = riverChannelFactor(tx, tz) > 0.08;
    const inDamZone = tx > -15.2 && tx < -4.0 && Math.abs(tz) < 14.5;
    const inNorthRetaining = tx > -25.0 && tx < -12.0 && tz < -8.2 && tz > -12.2;
    const inVillage = tx > 12.2 && tx < 25.0 && Math.abs(tz - 0.8) < 7.8;
    const inSutet = Math.hypot(tx - 4.5, tz + 2.2) < 3.2 || Math.hypot(tx - 11.8, tz + 1.5) < 3.2;
    if (
      !inReservoir &&
      !inCutawayFront &&
      !inRiver &&
      !inDamZone &&
      !inNorthRetaining &&
      !inVillage &&
      !inSutet
    ) {
      treePositions.push({
        x: tx,
        y: terrainHeightAt(tx, tz),
        z: tz,
        s: 0.85 + ((i * 37) % 30) / 100,
      });
    }
  }

  // Dedicated lush hillside pine groves crowning both towering left (-Z) and right (+Z) dam hills!
  const hillTreeCoords: [number, number, number][] = [
    // Left / North High Hill (Bukit Utara)
    [-9.5, -18.5, 1.15],
    [-13.5, -20.2, 1.25],
    [-17.5, -19.8, 1.18],
    [-21.5, -17.4, 1.12],
    [-26.0, -20.5, 1.22],
    [-15.2, -24.5, 1.28],
    [-21.0, -23.8, 1.16],
    [-7.5, -22.2, 1.1],
    [-5.8, -16.8, 1.05],
    [-29.5, -18.2, 1.14],
    [-11.8, -26.2, 1.2],
    [-24.2, -26.0, 1.15],
    // Right / South High Hill (Bukit Selatan)
    [-9.8, 18.2, 1.18],
    [-12.2, 19.6, 1.22],
    [-7.8, 19.4, 1.12],
    [-10.8, 22.4, 1.26],
    [-13.4, 21.8, 1.1],
    [-7.2, 22.8, 1.15],
    [-9.2, 25.0, 1.2],
    [-5.4, 17.5, 1.02],
    [-13.8, 16.4, 1.04],
    [-6.0, 21.0, 1.08],
  ];
  hillTreeCoords.forEach(([tx, tz, s]) => {
    treePositions.push({
      x: tx,
      y: terrainHeightAt(tx, tz),
      z: tz,
      s,
    });
  });

  const trunkInst = new THREE.InstancedMesh(
    trackGeo(new THREE.CylinderGeometry(0.11, 0.17, 1.0, 5)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 })),
    treePositions.length
  );
  const foliage1Inst = new THREE.InstancedMesh(
    trackGeo(new THREE.ConeGeometry(0.95, 1.8, 6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2f7d42, roughness: 0.84 })),
    treePositions.length
  );
  const foliage2Inst = new THREE.InstancedMesh(
    trackGeo(new THREE.ConeGeometry(0.68, 1.5, 6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x429b54, roughness: 0.82 })),
    treePositions.length
  );

  treePositions.forEach((tp, idx) => {
    _dummy.position.set(tp.x, tp.y + 0.45 * tp.s, tp.z);
    _dummy.rotation.set(0, idx * 1.1, 0);
    _dummy.scale.set(tp.s, tp.s, tp.s);
    _dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, _dummy.matrix);

    _dummy.position.set(tp.x, tp.y + 1.55 * tp.s, tp.z);
    _dummy.updateMatrix();
    foliage1Inst.setMatrixAt(idx, _dummy.matrix);

    _dummy.position.set(tp.x, tp.y + 2.45 * tp.s, tp.z);
    _dummy.updateMatrix();
    foliage2Inst.setMatrixAt(idx, _dummy.matrix);

    _color.setHSL(0.34 + ((idx % 7) - 3) * 0.012, 0.44, 0.34 + (idx % 5) * 0.025);
    foliage1Inst.setColorAt(idx, _color);
    _color.offsetHSL(0.01, 0.04, 0.06);
    foliage2Inst.setColorAt(idx, _color);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  foliage1Inst.instanceMatrix.needsUpdate = true;
  foliage2Inst.instanceMatrix.needsUpdate = true;
  if (foliage1Inst.instanceColor) foliage1Inst.instanceColor.needsUpdate = true;
  if (foliage2Inst.instanceColor) foliage2Inst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  foliage1Inst.computeBoundingSphere();
  foliage2Inst.computeBoundingSphere();
  group.add(trunkInst, foliage1Inst, foliage2Inst);

  // =========================================================================
  // 8B. ANIMATED 3D LAND ANIMALS (2 DEER / RUSA + 3 RABBITS / KELINCI AROUND TREES)
  // =========================================================================
  interface DeerRig {
    root: THREE.Group;
    neckPivot: THREE.Group;
    legFL: THREE.Group;
    legFR: THREE.Group;
    legBL: THREE.Group;
    legBR: THREE.Group;
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    speed: number;
    phaseOffset: number;
    walkAngle: number;
  }

  interface RabbitRig {
    root: THREE.Group;
    earL: THREE.Mesh;
    earR: THREE.Mesh;
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    speed: number;
    phaseOffset: number;
    walkAngle: number;
  }

  const deerCoatMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78 }));
  const deerDoeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.78 }));
  const deerBellyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.82 }));
  const deerHoofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.85 }));
  const deerAntlerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe7d3b0, roughness: 0.72 }));

  const deerBodyGeo = trackGeo(new THREE.BoxGeometry(1.15, 0.48, 0.42));
  const deerLegGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.04, 0.68, 6));
  const deerNeckGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.15, 0.56, 7));
  const deerHeadGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.22, 0.2));
  const deerEarGeo = trackGeo(new THREE.ConeGeometry(0.06, 0.18, 5));
  const deerAntlerGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.028, 0.36, 5));

  const buildDeer = (
    withAntlers: boolean,
    coatMat: THREE.Material,
    cx: number,
    cz: number,
    rx: number,
    rz: number,
    speed: number,
    phaseOffset: number
  ): DeerRig => {
    const root = new THREE.Group();
    const torso = new THREE.Mesh(deerBodyGeo, coatMat);
    torso.position.set(0, 0.78, 0);
    const belly = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.88, 0.16, 0.36)), deerBellyMat);
    belly.position.set(0, 0.54, 0);
    const tail = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 6, 6)), deerBellyMat);
    tail.position.set(-0.62, 0.86, 0);
    root.add(torso, belly, tail);

    const makeLeg = (lx: number, lz: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 0.62, lz);
      const leg = new THREE.Mesh(deerLegGeo, coatMat);
      leg.position.y = -0.28;
      const hoof = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.05, 0.12, 6)), deerHoofMat);
      hoof.position.y = -0.6;
      pivot.add(leg, hoof);
      root.add(pivot);
      return pivot;
    };
    const legFL = makeLeg(0.38, -0.15);
    const legFR = makeLeg(0.38, 0.15);
    const legBL = makeLeg(-0.38, -0.15);
    const legBR = makeLeg(-0.38, 0.15);

    const neckPivot = new THREE.Group();
    neckPivot.position.set(0.46, 0.92, 0);
    const neck = new THREE.Mesh(deerNeckGeo, coatMat);
    neck.position.set(0.12, 0.24, 0);
    neck.rotation.z = -0.35;
    const head = new THREE.Mesh(deerHeadGeo, coatMat);
    head.position.set(0.32, 0.5, 0);
    const snout = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.06, 6, 6)), deerHoofMat);
    snout.position.set(0.51, 0.47, 0);
    neckPivot.add(neck, head, snout);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(deerEarGeo, coatMat);
      ear.position.set(0.2, 0.64, s * 0.12);
      ear.rotation.set(s * 0.4, 0, 0.25);
      neckPivot.add(ear);
      if (withAntlers) {
        const mainAntler = new THREE.Mesh(deerAntlerGeo, deerAntlerMat);
        mainAntler.position.set(0.24, 0.76, s * 0.1);
        mainAntler.rotation.set(s * 0.32, 0, -0.18);
        const tine = new THREE.Mesh(deerAntlerGeo, deerAntlerMat);
        tine.scale.set(0.75, 0.55, 0.75);
        tine.position.set(0.31, 0.84, s * 0.17);
        tine.rotation.set(s * 0.55, 0, -0.6);
        neckPivot.add(mainAntler, tine);
      }
    }
    root.add(neckPivot);
    root.scale.setScalar(1.18);
    group.add(root);

    return { root, neckPivot, legFL, legFR, legBL, legBR, cx, cz, rx, rz, speed, phaseOffset, walkAngle: phaseOffset * 2.5 };
  };

  const deerRigs: DeerRig[] = [
    // Rusa 1 (Stag with antlers) strolling & grazing near front meadow pine trees
    buildDeer(true, deerCoatMat, 6.2, 14.2, 2.8, 1.35, 0.26, 0.3),
    // Rusa 2 (Doe) strolling & grazing near northern forest slope trees
    buildDeer(false, deerDoeMat, 1.8, -11.8, 2.9, 1.25, 0.22, 2.4),
  ];

  // 3 Animated Hopping Rabbits (Kelinci) around the sunlit pine meadows
  const rabbitWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.82 }));
  const rabbitBrownMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd6a77a, roughness: 0.82 }));
  const rabbitCreamMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.84 }));
  const rabbitPinkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.7 }));

  const rabBodyGeo = trackGeo(new THREE.SphereGeometry(0.26, 10, 8));
  const rabHeadGeo = trackGeo(new THREE.SphereGeometry(0.18, 9, 8));
  const rabTailGeo = trackGeo(new THREE.SphereGeometry(0.1, 7, 6));
  const rabEarGeo = trackGeo(new THREE.ConeGeometry(0.055, 0.34, 6));

  const buildRabbit = (
    furMat: THREE.Material,
    cx: number,
    cz: number,
    rx: number,
    rz: number,
    speed: number,
    phaseOffset: number
  ): RabbitRig => {
    const root = new THREE.Group();
    const body = new THREE.Mesh(rabBodyGeo, furMat);
    body.scale.set(1.25, 0.88, 0.9);
    body.position.set(0, 0.24, 0);
    const head = new THREE.Mesh(rabHeadGeo, furMat);
    head.position.set(0.28, 0.36, 0);
    const nose = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.036, 6, 6)), rabbitPinkMat);
    nose.position.set(0.45, 0.35, 0);
    const tail = new THREE.Mesh(rabTailGeo, rabbitWhiteMat);
    tail.position.set(-0.33, 0.24, 0);
    const earL = new THREE.Mesh(rabEarGeo, furMat);
    earL.position.set(0.24, 0.62, -0.07);
    earL.rotation.set(-0.18, 0, -0.15);
    const earR = new THREE.Mesh(rabEarGeo, furMat);
    earR.position.set(0.24, 0.62, 0.07);
    earR.rotation.set(0.18, 0, -0.15);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(eyePupilGeo, eyePupilMat);
      eye.scale.setScalar(0.58);
      eye.position.set(0.39, 0.4, s * 0.11);
      root.add(eye);
    }
    root.add(body, head, nose, tail, earL, earR);
    root.scale.setScalar(1.28);
    group.add(root);

    return { root, earL, earR, cx, cz, rx, rz, speed, phaseOffset, walkAngle: phaseOffset };
  };

  const rabbitRigs: RabbitRig[] = [
    // Kelinci 1 (Putih) near front village pine trees
    buildRabbit(rabbitWhiteMat, 18.8, 15.5, 2.2, 1.0, 0.55, 0.0),
    // Kelinci 2 (Cokelat Karamel) near sunlit meadow trees below the right dam hill
    buildRabbit(rabbitBrownMat, 0.8, 12.8, 2.1, 1.15, 0.62, 2.1),
    // Kelinci 3 (Abu-Krem) near back-right pine forest clearing
    buildRabbit(rabbitCreamMat, 25.4, -12.6, 2.1, 1.05, 0.5, 4.2),
  ];

  // =========================================================================
  // 9. CLICKABLE LANDMARK PROXIES (Layer 1)
  // =========================================================================
  const proxyMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
  const addProxy = (focus: PltaFocusId, pos: [number, number, number], size: [number, number, number]) => {
    const proxy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(size[0], size[1], size[2])), proxyMat);
    proxy.position.set(pos[0], pos[1], pos[2]);
    proxy.layers.set(1);
    proxy.userData.pltaFocus = focus;
    group.add(proxy);
    clickTargets.push(proxy);
  };
  addProxy('dam', [-10.2, 5.6, 0], [6.8, 11.2, 26.5]);
  addProxy('turbine', [-4.6, 2.4, 1.6], [6.5, 4.4, 4.8]);
  addProxy('sutet', [8.0, 6.2, -1.8], [10.5, 11.5, 5.5]);
  addProxy('village', [18.0, 2.8, 1.0], [10.5, 4.8, 12.5]);

  // Internal smoothed simulation state
  let smoothOpen = 0;
  let turbineAngle = 0;
  let pulsePhase = 0;
  let waterPhase = 0;
  let creaturePhase = 0;
  let underwaterFlowPhase = 0;
  let riverScrollPhase = 0;
  let riverFoamPhase = 0;
  let powerArrival = 0;

  const update = (dt: number, elapsed: number, damOpen: number) => {
    const clampedDt = Math.min(dt, 0.08);
    const normalizedTarget = THREE.MathUtils.clamp(damOpen / 100, 0, 1);
    smoothOpen = THREE.MathUtils.damp(smoothOpen, normalizedTarget, 4.5, clampedDt);

    sluiceGate.position.y = THREE.MathUtils.lerp(6.2, 8.65, smoothOpen);

    textures.waterBump.offset.x = (elapsed * (0.08 + smoothOpen * 0.35)) % 1;
    textures.waterBump.offset.y = (elapsed * 0.04) % 1;

    // Continuous brisk rushing river surface scroll (always lively, surges faster when dam opens!)
    riverScrollPhase += (0.55 + smoothOpen * 1.65) * clampedDt;
    textures.riverFlowMap.offset.x = -(riverScrollPhase % 1);
    textures.riverFlowMap.offset.y = Math.sin(elapsed * 2.2) * 0.03;

    // 64 3D Whitewater Foam Streaks rushing dynamically along the single river channel!
    riverFoamPhase += (0.088 + smoothOpen * 0.24) * clampedDt;
    for (let i = 0; i < riverFoamCount; i++) {
      const laneIdx = i % 5;
      const centerBoost = laneIdx === 2 ? 1.14 : laneIdx === 1 || laneIdx === 3 ? 1.04 : 0.92;
      const t = (riverFoamPhase * centerBoost + i / riverFoamCount) % 1;

      RIVER_CURVE.getPoint(t, _vecA);
      RIVER_CURVE.getTangent(t, _vecC);
      const tLen = Math.hypot(_vecC.x, _vecC.z) || 1;
      const rx = -_vecC.z / tLen;
      const rz = _vecC.x / tLen;
      const lateralOffset = (laneIdx - 2) * 0.62 + Math.sin(elapsed * 4.5 + i) * 0.11;

      _dummy.position.set(
        _vecA.x + rx * lateralOffset,
        0.61 + Math.sin(elapsed * 8 + i * 1.7) * 0.025,
        _vecA.z + rz * lateralOffset
      );
      _dummy.rotation.set(0, Math.atan2(-_vecC.z, _vecC.x), 0);
      const streakLen = (0.78 + (i % 3) * 0.34) * (0.85 + smoothOpen * 0.72);
      _dummy.scale.set(streakLen, 1, 0.82 + smoothOpen * 0.45);
      _dummy.updateMatrix();
      riverFoamInst.setMatrixAt(i, _dummy.matrix);
    }
    riverFoamInst.instanceMatrix.needsUpdate = true;

    spillwayFlowMat.opacity = smoothOpen > 0.02 ? THREE.MathUtils.clamp(0.24 + smoothOpen * 0.68, 0, 0.92) : 0;
    spillwayFlow.scale.y = 0.35 + smoothOpen * 0.95;

    splashFoamMat.opacity = smoothOpen > 0.04 ? smoothOpen * (0.45 + 0.18 * Math.sin(elapsed * 7)) : 0;
    splashFoam.scale.setScalar(0.65 + smoothOpen * 0.55 + Math.sin(elapsed * 5) * 0.08);

    const angularSpeed = smoothOpen * 11.5;
    turbineAngle += angularSpeed * clampedDt;
    turbineAssembly.rotation.y = turbineAngle;
    genRotor.rotation.x = turbineAngle * 1.4;
    genGlowMat.opacity = smoothOpen * (0.45 + 0.25 * Math.sin(elapsed * 8));
    genGlowRing.scale.setScalar(0.95 + smoothOpen * 0.12);

    // 3D Underwater Reservoir Currents & Rising Bubbles (always alive, accelerates into intake when gate opens!)
    lightShaftMat.opacity = 0.11 + 0.035 * Math.sin(elapsed * 1.3);
    for (let s = 0; s < lightShafts.length; s++) {
      lightShafts[s].rotation.z = -0.22 + Math.sin(elapsed * 0.7 + s * 1.4) * 0.04;
    }

    // Animate 3 Aquatic Creatures swimming naturally inside the 3D dam reservoir
    const swimBoost = 1 + smoothOpen * 0.35;
    creaturePhase += clampedDt * swimBoost;

    // 1) Ikan Koi Oranye — graceful elliptical loop in upper-mid water
    const t1 = creaturePhase * 0.42;
    const koiX = -23.8 + Math.cos(t1) * 7.2;
    const koiY = 5.3 + Math.sin(t1 * 2) * 0.42;
    const koiZ = 4.9 + Math.sin(t1) * 2.15;
    const koiVx = -Math.sin(t1) * 7.2;
    const koiVy = Math.cos(t1 * 2) * 0.84;
    const koiVz = Math.cos(t1) * 2.15;
    koiFish.position.set(koiX, koiY, koiZ);
    koiFish.rotation.set(0, Math.atan2(-koiVz, koiVx), Math.atan2(koiVy, Math.hypot(koiVx, koiVz)) * 0.55);
    koiTailPivot.rotation.y = Math.sin(creaturePhase * 7.5) * 0.42;

    // 2) Kura-Kura Air Tawar — serene mid-depth glide with paddling flippers
    const t2 = creaturePhase * 0.24 + 1.4;
    const turX = -32.2 + Math.cos(t2) * 8.0;
    const turY = 3.55 + Math.sin(t2 * 1.5) * 0.5;
    const turZ = 5.45 + Math.sin(t2) * 1.85;
    const turVx = -Math.sin(t2) * 8.0;
    const turVy = Math.cos(t2 * 1.5) * 0.75;
    const turVz = Math.cos(t2) * 1.85;
    waterTurtle.position.set(turX, turY, turZ);
    waterTurtle.rotation.set(0, Math.atan2(-turVz, turVx), Math.atan2(turVy, Math.hypot(turVx, turVz)) * 0.45);
    const paddle = Math.sin(creaturePhase * 3.8);
    turtleFlipFL.rotation.y = paddle * 0.45;
    turtleFlipFL.rotation.x = paddle * 0.28;
    turtleFlipFR.rotation.y = -paddle * 0.45;
    turtleFlipFR.rotation.x = -paddle * 0.28;
    turtleFlipBL.rotation.y = -paddle * 0.3;
    turtleFlipBR.rotation.y = paddle * 0.3;

    // 3) Ikan Tropis Kuning-Merah — playful figure-8 near the rocky reservoir bed
    const t3 = creaturePhase * 0.36 + 2.6;
    const trpX = -22.8 + Math.sin(t3) * 6.5;
    const trpY = 2.05 + Math.cos(t3 * 2) * 0.38;
    const trpZ = 4.65 + Math.sin(t3 * 2) * 2.15;
    const trpVx = Math.cos(t3) * 6.5;
    const trpVy = -Math.sin(t3 * 2) * 0.76;
    const trpVz = Math.cos(t3 * 2) * 4.3;
    tropicalFish.position.set(trpX, trpY, trpZ);
    tropicalFish.rotation.set(0, Math.atan2(-trpVz, trpVx), Math.atan2(trpVy, Math.hypot(trpVx, trpVz)) * 0.55);
    tropTailPivot.rotation.y = Math.sin(creaturePhase * 8.8 + 1.2) * 0.46;

    underwaterFlowPhase += (0.045 + smoothOpen * 0.24) * clampedDt;
    for (let i = 0; i < underwaterParticleCount; i++) {
      if (i < 28) {
        // Horizontal 3D underwater flow streams curving toward the submerged penstock intake
        const t = (underwaterFlowPhase + i / 28) % 1;
        const ux = THREE.MathUtils.lerp(-44.0, -12.6, t);
        const baseY = 1.25 + ((i * 1.93) % 5.6);
        const baseZ = ((i % 7) - 3) * 2.25;
        // As water nears the dam wall (t > 0.65), gently converge toward the submerged intake at y=5.15, z=1.3
        const pull = smoothOpen * Math.pow(Math.max(0, (t - 0.55) / 0.45), 1.6);
        const uy = THREE.MathUtils.lerp(baseY, 5.15, pull * 0.85) + Math.sin(elapsed * 1.6 + i) * 0.18;
        const uz = THREE.MathUtils.lerp(baseZ, 1.3, pull * 0.8) + Math.cos(elapsed * 1.2 + i) * 0.15;
        _dummy.position.set(ux, uy, uz);
        _dummy.rotation.set(0, 0, 0);
        // Stretch horizontally into sleek underwater current streaks as gate opens
        const streakX = 1.1 + smoothOpen * 2.2;
        _dummy.scale.set(streakX, 0.55, 0.55);
      } else {
        // Gently rising 3D underwater bubbles throughout the deep water column
        const bIdx = i - 28;
        const bt = (elapsed * 0.11 + bIdx / 14) % 1;
        const bx = -14.5 - ((bIdx * 5.7) % 29.0);
        const by = THREE.MathUtils.lerp(0.8, 7.2, bt);
        const bz = -6.2 + ((bIdx * 2.9) % 13.8) + Math.sin(elapsed * 2.2 + bIdx) * 0.22;
        const bs = (0.55 + Math.sin(bt * Math.PI) * 0.65) * (0.85 + (bIdx % 3) * 0.25);
        _dummy.position.set(bx, by, bz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(bs);
      }
      _dummy.updateMatrix();
      underwaterParticles.setMatrixAt(i, _dummy.matrix);
    }
    underwaterParticles.instanceMatrix.needsUpdate = true;

    // Water Beads inside Penstock & Spillway
    waterPhase += (0.35 + smoothOpen * 1.85) * clampedDt;
    for (let i = 0; i < waterParticleCount; i++) {
      if (smoothOpen < 0.02) {
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        waterParticles.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      if (i < 20) {
        const t = (waterPhase + i / 20) % 1;
        penstockCurve.getPoint(t, _vecA);
        _dummy.position.set(
          _vecA.x + powerhouseGroup.position.x + Math.sin(i * 3.1 + elapsed * 4) * 0.15,
          _vecA.y + powerhouseGroup.position.y + Math.cos(i * 2.7 + elapsed * 4) * 0.15,
          _vecA.z + powerhouseGroup.position.z + Math.sin(i * 1.9) * 0.15
        );
        _dummy.scale.setScalar(0.55 + smoothOpen * 0.65);
      } else {
        const idx = i - 20;
        const t = (waterPhase * 1.15 + idx / 18) % 1;
        const wx = THREE.MathUtils.lerp(-9.0, -5.2, t);
        const wy = THREE.MathUtils.lerp(6.4, 0.75, t * t) + Math.sin(t * Math.PI) * 0.35;
        const wz = ((idx % 6) - 2.5) * 0.55 + Math.sin(elapsed * 5 + idx) * 0.14;
        _dummy.position.set(wx, wy, wz);
        _dummy.scale.setScalar((0.65 + Math.sin(t * Math.PI) * 0.55) * smoothOpen);
      }
      _dummy.rotation.set(0, 0, 0);
      _dummy.updateMatrix();
      waterParticles.setMatrixAt(i, _dummy.matrix);
    }
    waterParticles.instanceMatrix.needsUpdate = true;

    // Electricity Pulses racing along SUTET cables
    const energyTarget = smoothOpen > 0.05 ? smoothOpen : 0;
    powerArrival = THREE.MathUtils.damp(powerArrival, energyTarget, 1.8, clampedDt);
    pulsePhase += (0.25 + smoothOpen * 0.85) * clampedDt;

    let instIdx = 0;
    for (let p = 0; p < powerPaths.length; p++) {
      const curve = powerPaths[p];
      for (let k = 0; k < pulseCountPerPath; k++) {
        if (smoothOpen < 0.05) {
          _dummy.scale.setScalar(0.0001);
          _dummy.updateMatrix();
          pulseInstanced.setMatrixAt(instIdx++, _dummy.matrix);
          continue;
        }
        const t = (pulsePhase + k / pulseCountPerPath + (p % 3) * 0.11) % 1;
        curve.getPoint(t, _vecB);
        _dummy.position.copy(_vecB);
        _dummy.rotation.set(0, 0, 0);
        const s = (0.65 + smoothOpen * 0.8) * (0.88 + 0.22 * Math.sin(elapsed * 10 + instIdx));
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        pulseInstanced.setMatrixAt(instIdx++, _dummy.matrix);
      }
    }
    pulseInstanced.instanceMatrix.needsUpdate = true;

    // Animate 3D Land Animals (2 Grazing/Walking Deer + 3 Hopping Rabbits around the pine trees)
    for (let d = 0; d < deerRigs.length; d++) {
      const deer = deerRigs[d];
      const cycle = (elapsed * 0.14 + deer.phaseOffset) % 1;
      const isGrazing = cycle > 0.68;
      if (!isGrazing) {
        deer.walkAngle += deer.speed * clampedDt;
      }
      const dx = deer.cx + Math.cos(deer.walkAngle) * deer.rx;
      const dz = deer.cz + Math.sin(deer.walkAngle) * deer.rz;
      const dy = terrainHeightAt(dx, dz);
      const vx = -Math.sin(deer.walkAngle) * deer.rx;
      const vz = Math.cos(deer.walkAngle) * deer.rz;
      deer.root.position.set(dx, dy, dz);
      deer.root.rotation.y = Math.atan2(-vz, vx);

      if (!isGrazing) {
        const stride = Math.sin(elapsed * 4.6 + d * 2.0) * 0.36;
        deer.legFL.rotation.z = stride;
        deer.legBR.rotation.z = stride;
        deer.legFR.rotation.z = -stride;
        deer.legBL.rotation.z = -stride;
        deer.neckPivot.rotation.z = THREE.MathUtils.lerp(
          deer.neckPivot.rotation.z,
          Math.sin(elapsed * 2.3 + d) * 0.08,
          Math.min(1, clampedDt * 5)
        );
      } else {
        // Gentle grazing pose: stands smoothly in place while dipping neck to nibble grass
        deer.legFL.rotation.z = THREE.MathUtils.lerp(deer.legFL.rotation.z, 0, Math.min(1, clampedDt * 6));
        deer.legFR.rotation.z = THREE.MathUtils.lerp(deer.legFR.rotation.z, 0, Math.min(1, clampedDt * 6));
        deer.legBL.rotation.z = THREE.MathUtils.lerp(deer.legBL.rotation.z, 0, Math.min(1, clampedDt * 6));
        deer.legBR.rotation.z = THREE.MathUtils.lerp(deer.legBR.rotation.z, 0, Math.min(1, clampedDt * 6));
        const nibble = -0.95 + Math.sin(elapsed * 5.2 + d) * 0.12;
        deer.neckPivot.rotation.z = THREE.MathUtils.lerp(deer.neckPivot.rotation.z, nibble, Math.min(1, clampedDt * 4));
      }
    }

    for (let r = 0; r < rabbitRigs.length; r++) {
      const rab = rabbitRigs[r];
      const hopPhase = (elapsed * 3.1 + rab.phaseOffset) % 1.5;
      const isHopping = hopPhase < 0.85;
      if (isHopping) {
        rab.walkAngle += rab.speed * 1.45 * clampedDt;
      }
      const rx = rab.cx + Math.cos(rab.walkAngle) * rab.rx;
      const rz = rab.cz + Math.sin(rab.walkAngle) * rab.rz;
      const vx = -Math.sin(rab.walkAngle) * rab.rx;
      const vz = Math.cos(rab.walkAngle) * rab.rz;
      const groundY = terrainHeightAt(rx, rz);
      const hopArc = isHopping ? Math.sin((hopPhase / 0.85) * Math.PI) : 0;

      rab.root.position.set(rx, groundY + hopArc * 0.44, rz);
      rab.root.rotation.set(0, Math.atan2(-vz, vx), hopArc * 0.25 - 0.05);
      const earTwitch = Math.sin(elapsed * 9.5 + r * 2.1) * 0.14;
      rab.earL.rotation.z = -0.15 + earTwitch;
      rab.earR.rotation.z = -0.15 - earTwitch;
    }

    // Village Windows & Yard Lanterns light up warmly as power arrives
    villageWindowMat.emissiveIntensity = powerArrival * 2.8;
    villageWindowMat.color.setHex(powerArrival > 0.12 ? 0xfef08a : 0x475569);
    villageLanternMat.color.setHex(powerArrival > 0.12 ? 0xfde047 : 0x64748b);
    void _quat;
  };

  const dispose = () => {
    disposableGeos.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
  };

  return { group, clickTargets, update, dispose };
}
