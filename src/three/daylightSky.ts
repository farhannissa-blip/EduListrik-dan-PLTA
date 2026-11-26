import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';

export interface DaylightSkyHandle {
  group: THREE.Group;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

interface CloudPuff {
  cloudIndex: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  sx: number;
  sy: number;
  sz: number;
}

interface CloudCluster {
  x: number;
  y: number;
  z: number;
  speed: number;
}

interface BirdAgent {
  group: THREE.Group;
  leftWing: THREE.Object3D;
  rightWing: THREE.Object3D;
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  baseY: number;
  speed: number;
  phase: number;
  flapSpeed: number;
}

// Pre-allocated scratch helpers (Zero GC in render loop)
const _dummy = new THREE.Object3D();

/**
 * Lightweight Bright Blue Sky Dome + Radiant Sun + Drifting 3D Clouds (1 InstancedMesh) + Flapping Flying Birds!
 */
export function createDaylightSky(textures: ProceduralTextureSet): DaylightSkyHandle {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // 1. Bright Blue Gradient Sky Dome (Unlit MeshBasicMaterial = ultra cheap on mobile)
  const skyDome = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(145, 20, 14)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: textures.skyGradientMap,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      })
    )
  );
  group.add(skyDome);

  // 2. Radiant Composite Sun + Warm Glow Halo Sprite
  const sunPos = new THREE.Vector3(46, 36, -54);
  const sunCore = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(3.4, 14, 12)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xfffce8, fog: false }))
  );
  sunCore.position.copy(sunPos);
  group.add(sunCore);

  const sunCorona = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(4.8, 14, 12)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
        fog: false,
      })
    )
  );
  sunCorona.position.copy(sunPos);
  group.add(sunCorona);

  const sunGlowSprite = new THREE.Sprite(
    trackMat(
      new THREE.SpriteMaterial({
        map: textures.sunGlowMap,
        color: 0xfff7c2,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      })
    )
  );
  sunGlowSprite.position.copy(sunPos);
  sunGlowSprite.scale.set(28, 28, 1);
  group.add(sunGlowSprite);

  // 3. Fluffy Drifting 3D Clouds — ALL clouds rendered in 1 single InstancedMesh draw call!
  const cloudClusters: CloudCluster[] = [
    { x: -48, y: 26, z: -38, speed: 0.55 },
    { x: -16, y: 29, z: -46, speed: 0.42 },
    { x: 18, y: 24, z: -42, speed: 0.62 },
    { x: 48, y: 28, z: -32, speed: 0.48 },
    { x: -38, y: 23, z: 28, speed: 0.52 },
    { x: 12, y: 27, z: 36, speed: 0.44 },
    { x: 46, y: 25, z: 24, speed: 0.58 },
    { x: -56, y: 24, z: -4, speed: 0.5 },
    { x: 58, y: 30, z: -6, speed: 0.46 },
    { x: -4, y: 32, z: -22, speed: 0.38 },
    { x: 32, y: 31, z: -18, speed: 0.45 },
    { x: -28, y: 30, z: 14, speed: 0.54 },
  ];

  const puffs: CloudPuff[] = [];
  cloudClusters.forEach((_, cIdx) => {
    // Each cloud is a 4-puff composite silhouette
    const scale = 0.85 + (cIdx % 4) * 0.22;
    puffs.push(
      { cloudIndex: cIdx, offsetX: 0, offsetY: 0.35 * scale, offsetZ: 0, sx: 3.1 * scale, sy: 1.55 * scale, sz: 2.1 * scale },
      { cloudIndex: cIdx, offsetX: -2.2 * scale, offsetY: -0.1 * scale, offsetZ: 0.3 * scale, sx: 2.1 * scale, sy: 1.15 * scale, sz: 1.7 * scale },
      { cloudIndex: cIdx, offsetX: 2.3 * scale, offsetY: -0.05 * scale, offsetZ: -0.25 * scale, sx: 2.2 * scale, sy: 1.2 * scale, sz: 1.75 * scale },
      { cloudIndex: cIdx, offsetX: 0.4 * scale, offsetY: 0.9 * scale, offsetZ: -0.35 * scale, sx: 1.9 * scale, sy: 1.1 * scale, sz: 1.5 * scale }
    );
  });

  const cloudInst = new THREE.InstancedMesh(
    trackGeo(new THREE.SphereGeometry(1, 9, 7)),
    trackMat(
      new THREE.MeshLambertMaterial({
        color: 0xffffff,
        emissive: 0xdbeafe,
        emissiveIntensity: 0.28,
        fog: false,
      })
    ),
    puffs.length
  );
  cloudInst.frustumCulled = false;
  group.add(cloudInst);

  // 4. Flock of 8 Animated Flying Birds (Flapping Wings gliding above valley)
  const birdBodyGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.58, 5));
  birdBodyGeo.rotateX(Math.PI / 2);
  const wingGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.035, 0.24));
  // Shift wing geometry so rotation pivot sits cleanly at bird shoulder!
  const leftWingGeo = wingGeo.clone();
  leftWingGeo.translate(-0.34, 0, 0);
  geos.push(leftWingGeo);
  const rightWingGeo = wingGeo.clone();
  rightWingGeo.translate(0.34, 0, 0);
  geos.push(rightWingGeo);

  const birdBodyMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
  const birdWingMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x334155 }));

  const birds: BirdAgent[] = [];
  const birdConfigs = [
    { cx: 0, cz: -6, rx: 18, rz: 12, y: 15.5, speed: 0.34, phase: 0.0, flap: 7.5 },
    { cx: -2, cz: -4, rx: 16, rz: 10, y: 16.4, speed: 0.34, phase: 0.35, flap: 7.9 },
    { cx: 2, cz: -8, rx: 20, rz: 13, y: 17.2, speed: 0.34, phase: 0.72, flap: 7.2 },
    { cx: 12, cz: 2, rx: 15, rz: 11, y: 14.2, speed: -0.28, phase: 1.8, flap: 8.2 },
    { cx: 14, cz: 0, rx: 14, rz: 9, y: 15.0, speed: -0.28, phase: 2.15, flap: 8.0 },
    { cx: -14, cz: 4, rx: 14, rz: 10, y: 16.8, speed: 0.3, phase: 3.6, flap: 7.4 },
    { cx: -12, cz: 6, rx: 16, rz: 12, y: 18.0, speed: 0.3, phase: 4.0, flap: 7.7 },
    { cx: 4, cz: 8, rx: 22, rz: 14, y: 19.5, speed: -0.24, phase: 5.1, flap: 6.9 },
  ];

  birdConfigs.forEach((cfg) => {
    const bGroup = new THREE.Group();
    const body = new THREE.Mesh(birdBodyGeo, birdBodyMat);
    const lWing = new THREE.Mesh(leftWingGeo, birdWingMat);
    const rWing = new THREE.Mesh(rightWingGeo, birdWingMat);
    bGroup.add(body, lWing, rWing);
    group.add(bGroup);

    birds.push({
      group: bGroup,
      leftWing: lWing,
      rightWing: rWing,
      centerX: cfg.cx,
      centerZ: cfg.cz,
      radiusX: cfg.rx,
      radiusZ: cfg.rz,
      baseY: cfg.y,
      speed: cfg.speed,
      phase: cfg.phase,
      flapSpeed: cfg.flap,
    });
  });

  // Update drifting clouds & soaring flapping birds
  const update = (dt: number, elapsed: number) => {
    const clampedDt = Math.min(dt, 0.08);

    // Move clouds lazily across sky
    for (let c = 0; c < cloudClusters.length; c++) {
      const cl = cloudClusters[c];
      cl.x += cl.speed * clampedDt;
      if (cl.x > 74) cl.x = -74;
    }

    for (let i = 0; i < puffs.length; i++) {
      const pf = puffs[i];
      const cl = cloudClusters[pf.cloudIndex];
      _dummy.position.set(cl.x + pf.offsetX, cl.y + pf.offsetY, cl.z + pf.offsetZ);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(pf.sx, pf.sy, pf.sz);
      _dummy.updateMatrix();
      cloudInst.setMatrixAt(i, _dummy.matrix);
    }
    cloudInst.instanceMatrix.needsUpdate = true;

    // Gentle sun shimmer
    const pulse = 27.5 + Math.sin(elapsed * 1.4) * 1.2;
    sunGlowSprite.scale.set(pulse, pulse, 1);

    // Soaring birds with realistic wing-flap + glide cycles
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      const t = elapsed * b.speed + b.phase;
      const x = b.centerX + Math.cos(t) * b.radiusX;
      const z = b.centerZ + Math.sin(t) * b.radiusZ;
      const y = b.baseY + Math.sin(t * 2.0 + i) * 0.9;

      // Tangent velocity vector so bird faces forward along flight path
      const vx = -Math.sin(t) * b.radiusX * b.speed;
      const vz = Math.cos(t) * b.radiusZ * b.speed;
      b.group.position.set(x, y, z);
      b.group.rotation.y = Math.atan2(vx, vz);
      // Slight banking tilt on turns
      b.group.rotation.z = b.speed > 0 ? 0.16 : -0.16;

      // Natural flap-then-glide envelope
      const glideFactor = 0.55 + 0.45 * Math.sin(elapsed * 1.1 + b.phase * 2);
      const flapAngle = Math.sin(elapsed * b.flapSpeed + b.phase * 3) * 0.62 * glideFactor;
      b.leftWing.rotation.z = -flapAngle;
      b.rightWing.rotation.z = flapAngle;
    }
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return { group, update, dispose };
}
