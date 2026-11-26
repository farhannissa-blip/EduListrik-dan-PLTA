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

function terrainHeightAt(x: number, z: number): number {
  const riverDist = Math.abs(z - Math.sin(x * 0.08) * 1.6);
  const backRidge = Math.max(0, -z - 8) * 0.55 + Math.sin(x * 0.14) * Math.max(0, -z - 6) * 0.14;
  const frontHills = Math.max(0, z - 11) * 0.35 * (0.65 + 0.35 * Math.cos(x * 0.12));

  if (x < -11.5) {
    const bankElevation = Math.max(0, riverDist - 6.5) * 0.72;
    return 3.2 + bankElevation + backRidge * 0.75 + frontHills * 0.65;
  }

  if (x >= -11.5 && x < -7.5) {
    const t = (x + 11.5) / 4.0;
    const valleyFloor = THREE.MathUtils.lerp(3.2, 0.2, t);
    const bankSlope = Math.max(0, riverDist - 5.2) * (0.72 - t * 0.25);
    return valleyFloor + bankSlope + backRidge * 0.8 + frontHills * 0.5;
  }

  const riverCut = riverDist < 3.4 ? -0.55 * (1 - riverDist / 3.4) : 0;
  const villagePlateau = x > 10 && x < 24 && Math.abs(z) < 9.5 ? 1.05 : 0;
  const gentleRoll = Math.sin(x * 0.09) * Math.cos(z * 0.1) * 0.45;
  const outerRim = Math.max(0, Math.hypot(x - 4, z) - 26) * 0.28;

  return Math.max(
    0.05,
    0.75 + riverCut + villagePlateau * (riverDist > 3.6 ? 1 : 0.15) + gentleRoll + backRidge * 0.8 + frontHills * 0.75 + outerRim
  );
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
  // 1. SCULPTED SUNNY GREEN VALLEY & HILLS (Optimized 56x46 grid for fast mobile FPS)
  // =========================================================================
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(140, 120, 56, 46));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const h = terrainHeightAt(x, z);
    posAttr.setY(i, h);

    if (h < 0.7) {
      _color.setHex(0x8c8778); // sunlit river gravel
    } else if (h < 4.5) {
      _color.setHex(0x74b354); // bright sunlit valley meadow
    } else if (h < 8.5) {
      _color.setHex(0x589448); // lush green hills
    } else {
      _color.setHex(0x7a8a78); // sunlit highland ridges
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
  // 2. SUNLIT RESERVOIR LAKE + DOWNSTREAM RIVER (Fast MeshStandardMaterial)
  // =========================================================================
  const waterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.16,
      metalness: 0.15,
      bumpMap: textures.waterBump,
      bumpScale: 0.1,
      transparent: true,
      opacity: 0.9,
    })
  );

  const reservoirGeo = trackGeo(new THREE.PlaneGeometry(46, 28, 12, 8));
  reservoirGeo.rotateX(-Math.PI / 2);
  const reservoirMesh = new THREE.Mesh(reservoirGeo, waterMat);
  reservoirMesh.position.set(-34, 7.6, 0);
  reservoirMesh.receiveShadow = enableShadows;
  group.add(reservoirMesh);

  const riverGeo = trackGeo(new THREE.PlaneGeometry(54, 6.2, 18, 4));
  riverGeo.rotateX(-Math.PI / 2);
  const riverPos = riverGeo.attributes.position;
  for (let i = 0; i < riverPos.count; i++) {
    const rx = riverPos.getX(i) + 17;
    const rz = riverPos.getZ(i);
    riverPos.setZ(i, rz + Math.sin(rx * 0.08) * 1.6);
  }
  riverGeo.computeVertexNormals();
  const riverMesh = new THREE.Mesh(riverGeo, waterMat);
  riverMesh.position.set(17, 0.55, 0);
  riverMesh.receiveShadow = enableShadows;
  group.add(riverMesh);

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
  const spillwayFlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 0.32, 3.7)), spillwayFlowMat);
  spillwayFlow.position.set(-7.9, 4.0, 0);
  spillwayFlow.rotation.z = -0.92;
  damGroup.add(spillwayFlow);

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
  for (let i = 0; i < 52; i++) {
    const angle = i * 2.39996;
    const radius = 12 + (i % 16) * 1.5;
    const tx = Math.cos(angle) * radius + 2;
    const tz = Math.sin(angle) * radius * 0.85;
    const inReservoir = tx < -10.5 && Math.abs(tz) < 9.5;
    const inRiver = tx > -12 && Math.abs(tz - Math.sin(tx * 0.08) * 1.6) < 4.5;
    const inDamZone = tx > -13 && tx < 1 && Math.abs(tz) < 9.5;
    const inVillage = tx > 12.5 && tx < 25 && Math.abs(tz) < 8.2;
    const inSutet = Math.hypot(tx - 4.5, tz + 2.2) < 3.2 || Math.hypot(tx - 11.8, tz + 1.5) < 3.2;
    if (!inReservoir && !inRiver && !inDamZone && !inVillage && !inSutet) {
      treePositions.push({
        x: tx,
        y: terrainHeightAt(tx, tz),
        z: tz,
        s: 0.85 + ((i * 37) % 30) / 100,
      });
    }
  }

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
  addProxy('dam', [-10.2, 5.2, 0], [5.5, 9.5, 16]);
  addProxy('turbine', [-4.6, 2.4, 1.6], [6.5, 4.4, 4.8]);
  addProxy('sutet', [8.0, 6.2, -1.8], [10.5, 11.5, 5.5]);
  addProxy('village', [18.0, 2.8, 1.0], [10.5, 4.8, 12.5]);

  // Internal smoothed simulation state
  let smoothOpen = 0;
  let turbineAngle = 0;
  let pulsePhase = 0;
  let waterPhase = 0;
  let powerArrival = 0;

  const update = (dt: number, elapsed: number, damOpen: number) => {
    const clampedDt = Math.min(dt, 0.08);
    const normalizedTarget = THREE.MathUtils.clamp(damOpen / 100, 0, 1);
    smoothOpen = THREE.MathUtils.damp(smoothOpen, normalizedTarget, 4.5, clampedDt);

    sluiceGate.position.y = THREE.MathUtils.lerp(6.2, 8.65, smoothOpen);

    textures.waterBump.offset.x = (elapsed * (0.08 + smoothOpen * 0.35)) % 1;
    textures.waterBump.offset.y = (elapsed * 0.04) % 1;

    spillwayFlowMat.opacity = smoothOpen > 0.02 ? THREE.MathUtils.clamp(0.2 + smoothOpen * 0.72, 0, 0.92) : 0;
    spillwayFlow.scale.y = 0.4 + smoothOpen * 1.1;

    const angularSpeed = smoothOpen * 11.5;
    turbineAngle += angularSpeed * clampedDt;
    turbineAssembly.rotation.y = turbineAngle;
    genRotor.rotation.x = turbineAngle * 1.4;
    genGlowMat.opacity = smoothOpen * (0.45 + 0.25 * Math.sin(elapsed * 8));
    genGlowRing.scale.setScalar(0.95 + smoothOpen * 0.12);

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

    // Village Windows & Yard Lanterns light up warmly as power arrives
    villageWindowMat.emissiveIntensity = powerArrival * 2.8;
    villageWindowMat.color.setHex(powerArrival > 0.12 ? 0xfef08a : 0x475569);
    villageLanternMat.color.setHex(powerArrival > 0.12 ? 0xfde047 : 0x64748b);
    void _vecC;
    void _quat;
  };

  const dispose = () => {
    disposableGeos.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
  };

  return { group, clickTargets, update, dispose };
}
