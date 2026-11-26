import * as THREE from 'three';
import { ApplianceId } from '../data/curriculum';

export interface BoyCharacterHandle {
  group: THREE.Group;
  hitbox: THREE.Mesh;
  startDrag: () => void;
  moveDrag: (worldX: number, worldZ: number) => ApplianceId | null;
  endDrag: () => ApplianceId | null;
  isDragging: () => boolean;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

const APPLIANCE_ANCHORS: { id: ApplianceId; x: number; z: number; standX: number; standZ: number; radius: number }[] = [
  { id: 'kulkas', x: -4.15, z: -2.55, standX: -3.65, standZ: -1.15, radius: 2.1 },
  { id: 'blender', x: -1.45, z: -2.92, standX: -1.45, standZ: -1.65, radius: 1.95 },
  { id: 'kipas', x: 4.15, z: -1.65, standX: 3.45, standZ: -0.75, radius: 2.0 },
  { id: 'speaker', x: 3.45, z: 2.05, standX: 2.35, standZ: 1.75, radius: 1.95 },
];

// Safe open walkable waypoints connecting Dapur & Ruang Tamu cleanly
const HOUSE_WAYPOINTS: { x: number; z: number; lookAtX: number; lookAtZ: number }[] = [
  { x: -3.2, z: 1.2, lookAtX: -4.15, lookAtZ: -2.55 }, // Kitchen open floor
  { x: -3.5, z: -0.9, lookAtX: -4.15, lookAtZ: -2.55 }, // Checking Kulkas
  { x: -1.45, z: -1.45, lookAtX: -1.45, lookAtZ: -2.92 }, // Checking Blender
  { x: -0.7, z: 1.4, lookAtX: 1.85, lookAtZ: -0.4 }, // Walking toward Living Room
  { x: 1.5, z: 1.95, lookAtX: 3.45, lookAtZ: 2.05 }, // Living Room Rug
  { x: 2.35, z: 1.65, lookAtX: 3.45, lookAtZ: 2.05 }, // Listening to Speaker
  { x: 3.4, z: -0.3, lookAtX: 4.15, lookAtZ: -1.65 }, // Enjoying Kipas Angin
  { x: 0.4, z: 0.85, lookAtX: -1.45, lookAtZ: -2.92 }, // Center corridor
];

const FLOOR_Y = 0.08;

export function createBoyCharacter(contactShadowMap: THREE.Texture): BoyCharacterHandle {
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

  // Materials (varied roughness & cheerful kid-detective palette)
  const skinMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4c29f, roughness: 0.68, metalness: 0.02 }));
  const hairMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c1e16, roughness: 0.85, metalness: 0.04 }));
  const shirtMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.72, metalness: 0.05 }));
  const accentYellowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.15 }));
  const shortsMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.82, metalness: 0.04 }));
  const shoeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.52, metalness: 0.08 }));
  const soleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 }));
  const capMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.68 }));
  const eyeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.2 }));

  // Soft contact shadow + interactive grab ring at feet
  const shadowPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.15, 1.15)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: contactShadowMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.48,
      })
    )
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.015;
  group.add(shadowPlane);

  const grabRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );
  const grabRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.42, 0.54, 24)), grabRingMat);
  grabRing.rotation.x = -Math.PI / 2;
  grabRing.position.y = 0.025;
  group.add(grabRing);

  // Articulated Character Body Rig (moves vertically when picked up / walking bob)
  const rigRoot = new THREE.Group();
  group.add(rigRoot);

  // Legs (pivoted at hip y = 0.56)
  const legUpperGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.075, 0.24, 10));
  const legLowerGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.06, 0.24, 10));
  const shoeUpperGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.1, 0.24));
  const shoeSoleGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.035, 0.26));

  const buildLeg = (side: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.125, 0.56, 0);

    const shortsLeg = new THREE.Mesh(legUpperGeo, shortsMat);
    shortsLeg.position.y = -0.11;
    const calf = new THREE.Mesh(legLowerGeo, skinMat);
    calf.position.y = -0.34;
    const shoe = new THREE.Mesh(shoeUpperGeo, shoeMat);
    shoe.position.set(0, -0.49, 0.04);
    const sole = new THREE.Mesh(shoeSoleGeo, soleMat);
    sole.position.set(0, -0.545, 0.04);

    legPivot.add(shortsLeg, calf, shoe, sole);
    return legPivot;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  rigRoot.add(leftLeg, rightLeg);

  // Torso (waist + t-shirt + energy emblem + backpack)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.58, 0);
  rigRoot.add(torsoGroup);

  const pelvis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.14, 0.24)), shortsMat);
  pelvis.position.y = 0.04;
  const chest = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.19, 0.21, 0.44, 12)), shirtMat);
  chest.scale.set(1.08, 1, 0.72);
  chest.position.y = 0.3;
  // Energy badge emblem on front chest
  const emblem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.065, 0)), accentYellowMat);
  emblem.scale.set(0.85, 1.35, 0.25);
  emblem.position.set(0, 0.34, 0.155);
  // Small kid-detective backpack on back
  const backpack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.3, 0.34, 0.14)), accentYellowMat);
  backpack.position.set(0, 0.3, -0.18);
  torsoGroup.add(pelvis, chest, emblem, backpack);

  // Arms (pivoted at shoulders)
  const sleeveGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.066, 0.16, 8));
  const forearmGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.05, 0.24, 8));
  const handGeo = trackGeo(new THREE.SphereGeometry(0.062, 10, 8));

  const buildArm = (side: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.25, 0.48, 0);

    const sleeve = new THREE.Mesh(sleeveGeo, shirtMat);
    sleeve.position.y = -0.07;
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.position.y = -0.25;
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.39;

    armPivot.add(sleeve, forearm, hand);
    return armPivot;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  torsoGroup.add(leftArm, rightArm);

  // Head + Face + Hair + Kid Detective Cap
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.62, 0);
  torsoGroup.add(headGroup);

  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 8)), skinMat);
  neck.position.y = -0.04;
  const headSphere = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.22, 14, 12)), skinMat);
  headSphere.position.y = 0.16;

  // Ears
  const earGeo = trackGeo(new THREE.SphereGeometry(0.045, 8, 6));
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.position.set(-0.21, 0.15, 0);
  const earR = new THREE.Mesh(earGeo, skinMat);
  earR.position.set(0.21, 0.15, 0);

  // Expressive Eyes + White Specular Dots + Happy Smile
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.032, 8, 8));
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.078, 0.18, 0.195);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.078, 0.18, 0.195);

  const glintGeo = trackGeo(new THREE.SphereGeometry(0.011, 6, 6));
  const glintL = new THREE.Mesh(glintGeo, soleMat);
  glintL.position.set(-0.068, 0.192, 0.22);
  const glintR = new THREE.Mesh(glintGeo, soleMat);
  glintR.position.set(0.088, 0.192, 0.22);

  const smile = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.055, 0.012, 6, 12, Math.PI)),
    eyeMat
  );
  smile.position.set(0, 0.1, 0.205);
  smile.rotation.z = Math.PI;

  // Hair & Cap (Detective Blue Cap with Visor)
  const hairBack = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.228, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58)),
    hairMat
  );
  hairBack.position.set(0, 0.18, -0.015);
  hairBack.rotation.x = -0.22;

  const capDome = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.236, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48)),
    capMat
  );
  capDome.position.set(0, 0.21, 0);

  const capVisor = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 0.03, 12, 1, false, -0.9, 1.8)), capMat);
  capVisor.position.set(0, 0.23, 0.14);
  capVisor.rotation.x = 0.18;

  const capButton = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.028, 8, 6)), accentYellowMat);
  capButton.position.set(0, 0.445, 0);

  headGroup.add(neck, headSphere, earL, earR, eyeL, eyeR, glintL, glintR, smile, hairBack, capDome, capVisor, capButton);

  // Generous invisible Raycast Hitbox on Layer 1 for effortless mouse & mobile touch dragging
  const hitbox = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.62, 0.62, 1.85, 10)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  hitbox.position.y = 0.9;
  hitbox.layers.set(1);
  hitbox.userData.isBoy = true;
  group.add(hitbox);

  // =========================================================================
  // MOVEMENT, AUTONOMOUS ACTIVITY & DRAG STATE
  // =========================================================================
  let dragging = false;
  let posX = 0.2;
  let posZ = 1.35;
  let facingYaw = 0;
  let liftY = 0;

  // Autonomous exploration state
  let waypointIdx = 4;
  let waitTimer = 1.2;
  let walkCycle = 0;
  let actionTimer = 0; // > 0 plays cheerful "Press Switch / Wave" pose
  let nearAppliance: ApplianceId | null = null;

  group.position.set(posX, FLOOR_Y, posZ);

  function clampInsideHouse(x: number, z: number): [number, number] {
    let cx = THREE.MathUtils.clamp(x, -4.75, 4.75);
    let cz = THREE.MathUtils.clamp(z, -2.2, 3.15);

    // Keep boy smoothly outside the solid kitchen counter & sofa bases
    if (cx > -2.95 && cx < -0.15 && cz < -2.1) {
      cz = -2.1;
    }
    if (cx > 0.35 && cx < 3.25 && cz < -1.95) {
      cz = -1.95;
    }
    // Keep clear of central coffee table footprint
    if (cx > 0.8 && cx < 2.9 && cz > -1.05 && cz < 0.25) {
      const distTop = Math.abs(cz - 0.25);
      const distBot = Math.abs(cz + 1.05);
      const distLeft = Math.abs(cx - 0.8);
      const distRight = Math.abs(cx - 2.9);
      const minD = Math.min(distTop, distBot, distLeft, distRight);
      if (minD === distTop) cz = 0.25;
      else if (minD === distBot) cz = -1.05;
      else if (minD === distLeft) cx = 0.8;
      else cx = 2.9;
    }
    return [cx, cz];
  }

  function findClosestAppliance(x: number, z: number): ApplianceId | null {
    let bestId: ApplianceId | null = null;
    let bestDist = Infinity;
    for (const a of APPLIANCE_ANCHORS) {
      const d = Math.hypot(x - a.x, z - a.z);
      if (d <= a.radius && d < bestDist) {
        bestDist = d;
        bestId = a.id;
      }
    }
    return bestId;
  }

  const startDrag = () => {
    dragging = true;
    actionTimer = 0;
    nearAppliance = findClosestAppliance(posX, posZ);
  };

  const moveDrag = (worldX: number, worldZ: number): ApplianceId | null => {
    const [cx, cz] = clampInsideHouse(worldX, worldZ);
    const dx = cx - posX;
    const dz = cz - posZ;
    if (Math.hypot(dx, dz) > 0.02) {
      facingYaw = Math.atan2(dx, dz);
    }
    posX = cx;
    posZ = cz;
    nearAppliance = findClosestAppliance(posX, posZ);
    return nearAppliance;
  };

  const endDrag = (): ApplianceId | null => {
    dragging = false;
    const targetId = findClosestAppliance(posX, posZ);
    nearAppliance = null;
    if (targetId) {
      const anchor = APPLIANCE_ANCHORS.find((a) => a.id === targetId);
      if (anchor) {
        posX = anchor.standX;
        posZ = anchor.standZ;
        facingYaw = Math.atan2(anchor.x - posX, anchor.z - posZ);
      }
      actionTimer = 1.65; // Play "Press Switch!" interaction animation
      waitTimer = 4.2; // Pause admiring the appliance before wandering again
    } else {
      waitTimer = 2.0;
    }
    return targetId;
  };

  const update = (dt: number, elapsed: number) => {
    const clampedDt = Math.min(dt, 0.08);
    let movingSpeed = 0;

    if (dragging) {
      // Lifted playfully in the air while being dragged
      liftY = THREE.MathUtils.damp(liftY, 0.28, 12, clampedDt);
      leftLeg.rotation.x = Math.sin(elapsed * 14) * 0.42;
      rightLeg.rotation.x = -Math.sin(elapsed * 14) * 0.42;
      leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, -0.85, 10, clampedDt);
      rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, 0.85, 10, clampedDt);
      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, -0.4, 10, clampedDt);
      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, -0.4, 10, clampedDt);
      headGroup.rotation.y = Math.sin(elapsed * 5) * 0.18;

      grabRingMat.color.setHex(nearAppliance ? 0x10b981 : 0xfbbf24);
      grabRingMat.opacity = 0.9;
    } else {
      liftY = THREE.MathUtils.damp(liftY, 0, 11, clampedDt);
      grabRingMat.color.setHex(0x38bdf8);
      grabRingMat.opacity = 0.36;

      if (actionTimer > 0) {
        // Cheerful "Press Switch / Reach Out" pose after toggling an appliance!
        actionTimer -= clampedDt;
        const reach = Math.sin(Math.min(1, actionTimer / 1.65) * Math.PI);
        rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, -1.65 * reach - 0.35, 12, clampedDt);
        rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, 0.18, 10, clampedDt);
        leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, 0.15, 10, clampedDt);
        leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, -0.15, 10, clampedDt);
        leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 0, 10, clampedDt);
        rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, 0, 10, clampedDt);
        headGroup.rotation.x = Math.sin(elapsed * 8) * 0.08;
        headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, 0, 8, clampedDt);
      } else if (waitTimer > 0) {
        // Curious idle breathing & looking around inside the house
        waitTimer -= clampedDt;
        const wp = HOUSE_WAYPOINTS[waypointIdx];
        const targetYaw = Math.atan2(wp.lookAtX - posX, wp.lookAtZ - posZ);
        let diff = targetYaw - facingYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        facingYaw += diff * Math.min(1, clampedDt * 4.5);

        leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 0, 8, clampedDt);
        rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, 0, 8, clampedDt);
        leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, Math.sin(elapsed * 2.2) * 0.08, 8, clampedDt);
        rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, -Math.sin(elapsed * 2.2) * 0.08, 8, clampedDt);
        leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, -0.08, 8, clampedDt);
        rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, 0.08, 8, clampedDt);
        headGroup.rotation.y = Math.sin(elapsed * 1.4) * 0.25;
        headGroup.rotation.x = Math.sin(elapsed * 2.0) * 0.04;

        if (waitTimer <= 0) {
          waypointIdx = (waypointIdx + 1 + Math.floor(Math.random() * 2)) % HOUSE_WAYPOINTS.length;
        }
      } else {
        // Autonomous strolling from waypoint to waypoint inside the house
        const wp = HOUSE_WAYPOINTS[waypointIdx];
        const dx = wp.x - posX;
        const dz = wp.z - posZ;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.18) {
          waitTimer = 2.6 + Math.random() * 2.2;
        } else {
          const speed = 1.25;
          movingSpeed = speed;
          const step = Math.min(dist, speed * clampedDt);
          const nextX = posX + (dx / dist) * step;
          const nextZ = posZ + (dz / dist) * step;
          const [cx, cz] = clampInsideHouse(nextX, nextZ);
          posX = cx;
          posZ = cz;

          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - facingYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          facingYaw += diff * Math.min(1, clampedDt * 8);
        }
      }
    }

    // Walking stride animation
    if (!dragging && movingSpeed > 0.05) {
      walkCycle += clampedDt * 9.5;
      const swing = Math.sin(walkCycle) * 0.55;
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.75;
      rightArm.rotation.x = swing * 0.75;
      leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, -0.1, 8, clampedDt);
      rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, 0.1, 8, clampedDt);
      rigRoot.position.y = liftY + Math.abs(Math.sin(walkCycle)) * 0.055;
      headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, 0, 8, clampedDt);
    } else {
      rigRoot.position.y = liftY + Math.sin(elapsed * 3.0) * 0.012;
    }

    group.position.set(posX, FLOOR_Y, posZ);
    rigRoot.rotation.y = facingYaw;
    shadowPlane.scale.setScalar(dragging ? 0.75 : 1.0);
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return {
    group,
    hitbox,
    startDrag,
    moveDrag,
    endDrag,
    isDragging: () => dragging,
    update,
    dispose,
  };
}
