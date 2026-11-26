import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';
import { ApplianceId } from '../data/curriculum';
import { BoyCharacterHandle, createBoyCharacter } from './boyCharacter';

export interface SmartHomeSceneHandle {
  group: THREE.Group;
  clickTargets: THREE.Object3D[];
  boy: BoyCharacterHandle;
  setHovered: (id: ApplianceId | null) => void;
  setDragHighlight: (id: ApplianceId | null) => void;
  update: (
    dt: number,
    elapsed: number,
    selectedAppliance: ApplianceId | null,
    xrayEnabled: boolean,
    appliancePowerOn: Record<ApplianceId, boolean>
  ) => void;
  dispose: () => void;
}

interface ApplianceRig {
  id: ApplianceId;
  root: THREE.Group;
  shellMaterials: { mat: THREE.MeshStandardMaterial; baseColor: THREE.Color; baseOpacity: number }[];
  wireframes: THREE.LineSegments[];
  internalGroup: THREE.Group;
  highlightRing: THREE.Mesh;
  xrayAmount: number;
  animateInternal: (dt: number, elapsed: number, powerOn: boolean, xrayVal: number) => void;
}

// Pre-allocated scratch helpers (Zero GC in render loop)
const _dummy = new THREE.Object3D();
const _vec = new THREE.Vector3();
const _xrayColor = new THREE.Color(0x38bdf8);
const _hotColor = new THREE.Color(0xfb923c);
const _coldColor = new THREE.Color(0x38bdf8);

export function createSmartHomeScene(textures: ProceduralTextureSet): SmartHomeSceneHandle {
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

  let hoveredId: ApplianceId | null = null;
  let dragHighlightId: ApplianceId | null = null;
  const rigs: Record<ApplianceId, ApplianceRig> = {} as Record<ApplianceId, ApplianceRig>;

  // Interactive 3D Boy Character strolling inside the house & draggable to toggle appliances
  const boy = createBoyCharacter(textures.contactShadowMap);
  group.add(boy.group);
  clickTargets.push(boy.hitbox);

  // =========================================================================
  // 1. ARCHITECTURAL DIORAMA BASE (Kitchen on Left, Living Room on Right)
  // =========================================================================

  // Soft studio contact shadow underneath diorama plinth
  const baseShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(16, 13)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: textures.contactShadowMap,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      })
    )
  );
  baseShadow.rotation.x = -Math.PI / 2;
  baseShadow.position.y = -0.34;
  group.add(baseShadow);

  // Dark walnut plinth slab with chamfer trim
  const plinthMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.15 }));
  const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.4, 0.36, 8.2)), plinthMat);
  plinth.position.y = -0.18;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  group.add(plinth);

  // Kitchen Floor (Left half: x from -5.4 to -0.1)
  const kitchenFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.4, 0.08, 7.6)),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.kitchenTileMap, roughness: 0.42, metalness: 0.08 }))
  );
  kitchenFloor.position.set(-2.7, 0.04, 0);
  kitchenFloor.receiveShadow = true;
  group.add(kitchenFloor);

  // Living Room Oak Parquet Floor (Right half: x from 0 to 5.4)
  const livingFloor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(5.4, 0.08, 7.6)),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.woodFloorMap, roughness: 0.55, metalness: 0.06 }))
  );
  livingFloor.position.set(2.7, 0.04, 0);
  livingFloor.receiveShadow = true;
  group.add(livingFloor);

  // Cutaway L-Shape Walls (Back wall + Left wall so front & right stay open for 360° view)
  const wallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85, metalness: 0.02 }));
  const accentWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.85, metalness: 0.02 }));
  const trimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.2 }));

  const backWallLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.5, 4.4, 0.24)), accentWallMat);
  backWallLeft.position.set(-2.75, 2.2, -3.88);
  backWallLeft.receiveShadow = true;
  backWallLeft.castShadow = true;
  group.add(backWallLeft);

  const backWallRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.5, 4.4, 0.24)), wallMat);
  backWallRight.position.set(2.75, 2.2, -3.88);
  backWallRight.receiveShadow = true;
  backWallRight.castShadow = true;
  group.add(backWallRight);

  const leftWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 4.4, 7.8)), accentWallMat);
  leftWall.position.set(-5.48, 2.2, 0);
  leftWall.receiveShadow = true;
  leftWall.castShadow = true;
  group.add(leftWall);

  // Baseboard moldings
  const baseBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10.8, 0.16, 0.06)), trimMat);
  baseBack.position.set(0, 0.16, -3.74);
  const baseLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.16, 7.5)), trimMat);
  baseLeft.position.set(-5.34, 0.16, 0);
  group.add(baseBack, baseLeft);

  // Subtle room divider low half-wall between Kitchen & Living Room
  const divider = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 1.35, 3.2)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.7 }))
  );
  divider.position.set(0, 0.75, -2.2);
  divider.castShadow = true;
  divider.receiveShadow = true;
  const dividerCap = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.42, 0.1, 3.3)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x78553a, roughness: 0.48 }))
  );
  dividerCap.position.set(0, 1.46, -2.2);
  group.add(divider, dividerCap);

  // =========================================================================
  // 2. ROOM FURNISHINGS (Kitchen Counter, Cabinets, Living Room Sofa, Rug, Table)
  // =========================================================================

  // Kitchen Countertop & Cabinets along Back Left Wall
  const cabinetMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.12 }));
  const counterTopMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28, metalness: 0.08 }));

  const kCabinet = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.7, 1.25, 1.15)), cabinetMat);
  kCabinet.position.set(-1.55, 0.7, -3.05);
  kCabinet.castShadow = true;
  kCabinet.receiveShadow = true;
  const kCounter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 0.12, 1.26)), counterTopMat);
  kCounter.position.set(-1.55, 1.36, -3.02);
  kCounter.castShadow = true;
  kCounter.receiveShadow = true;
  // Upper wall shelf in kitchen
  const kShelf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 0.1, 0.45)), dividerCap.material);
  kShelf.position.set(-1.55, 2.95, -3.52);
  kShelf.castShadow = true;
  group.add(kCabinet, kCounter, kShelf);

  // Living Room Woven Rug
  const rug = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(3.8, 0.04, 3.1)),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.rugMap, roughness: 0.92 }))
  );
  rug.position.set(2.55, 0.1, 0.65);
  rug.receiveShadow = true;
  group.add(rug);

  // Multi-Part Living Room Sofa (Facing right/front)
  const sofaGroup = new THREE.Group();
  sofaGroup.position.set(1.8, 0.08, -2.75);
  const fabricMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.88, metalness: 0.02 }));
  const cushionMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.85 }));
  const sofaBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.7, 0.45, 1.1)), fabricMat);
  sofaBase.position.y = 0.35;
  sofaBase.castShadow = true;
  const sofaBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.7, 0.72, 0.25)), fabricMat);
  sofaBack.position.set(0, 0.82, -0.44);
  sofaBack.castShadow = true;
  const armL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.25, 0.62, 1.1)), fabricMat);
  armL.position.set(-1.25, 0.52, 0);
  const armR = armL.clone();
  armR.position.x = 1.25;
  const cush1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.05, 0.2, 0.85)), cushionMat);
  cush1.position.set(-0.56, 0.64, 0.06);
  const cush2 = cush1.clone();
  cush2.position.x = 0.56;
  sofaGroup.add(sofaBase, sofaBack, armL, armR, cush1, cush2);
  group.add(sofaGroup);

  // Coffee Table
  const tableGroup = new THREE.Group();
  tableGroup.position.set(1.85, 0.08, -0.4);
  const tableTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 0.1, 0.95)), dividerCap.material);
  tableTop.position.y = 0.58;
  tableTop.castShadow = true;
  tableGroup.add(tableTop);
  for (const lx of [-0.72, 0.72]) {
    for (const lz of [-0.34, 0.34]) {
      const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.035, 0.55, 8)), trimMat);
      leg.position.set(lx, 0.28, lz);
      tableGroup.add(leg);
    }
  }
  group.add(tableGroup);

  // Framed Wall Window in Living Room
  const winFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 1.5, 0.1)), trimMat);
  winFrame.position.set(2.3, 2.75, -3.75);
  const winGlass = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.88, 1.28)),
    trackMat(new THREE.MeshBasicMaterial({ map: textures.skyGradientMap }))
  );
  winGlass.position.set(2.3, 2.75, -3.69);
  group.add(winFrame, winGlass);

  // =========================================================================
  // SHARED INTERNAL X-RAY COMPONENT MATERIALS
  // =========================================================================
  const copperMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.copperCoilMap,
      roughness: 0.28,
      metalness: 0.9,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.25,
    })
  );
  const magnetNorthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0x991b1b,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.4,
    })
  );
  const magnetSouthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x1e3a8a,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.4,
    })
  );
  const chromeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.92 }));
  const xrayEdgeMat = trackMat(
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.0 })
  );

  // Helper to register an outer shell mesh for smooth X-Ray transparency + wireframe edges
  function attachShellMesh(
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    colorHex: number,
    roughness: number,
    metalness: number,
    shellList: ApplianceRig['shellMaterials'],
    wireList: THREE.LineSegments[],
    baseOpacity = 1.0
  ): THREE.Mesh {
    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness,
        metalness,
        transparent: baseOpacity < 1,
        opacity: baseOpacity,
      })
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);

    const edges = new THREE.LineSegments(trackGeo(new THREE.EdgesGeometry(geo, 22)), xrayEdgeMat.clone());
    disposableMats.push(edges.material as THREE.Material);
    mesh.add(edges);

    shellList.push({ mat, baseColor: new THREE.Color(colorHex), baseOpacity });
    wireList.push(edges);
    return mesh;
  }

  function createSelectionRing(radius: number, yPos: number): THREE.Mesh {
    const ring = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(radius * 0.82, radius, 32)),
      trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        })
      )
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = yPos;
    return ring;
  }

  function addHitbox(root: THREE.Group, id: ApplianceId, size: [number, number, number], center: [number, number, number]) {
    const hitbox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(size[0], size[1], size[2])),
      trackMat(new THREE.MeshBasicMaterial({ visible: false }))
    );
    hitbox.position.set(center[0], center[1], center[2]);
    hitbox.layers.set(1);
    hitbox.userData.applianceId = id;
    root.add(hitbox);
    clickTargets.push(hitbox);
  }

  // =========================================================================
  // 3. APPLIANCE 1: KULKAS (REFRIGERATOR) — Kitchen Left
  // =========================================================================
  {
    const root = new THREE.Group();
    root.position.set(-4.15, 0.08, -2.55);
    const shellList: ApplianceRig['shellMaterials'] = [];
    const wireList: THREE.LineSegments[] = [];

    // Outer composite body (Main cabinet, freezer door, fridge door, handles, dispenser)
    const body = attachShellMesh(root, trackGeo(new THREE.BoxGeometry(1.38, 2.85, 1.2)), 0xf1f5f9, 0.28, 0.35, shellList, wireList);
    body.position.set(0, 1.44, 0);

    const upperDoor = attachShellMesh(root, trackGeo(new THREE.BoxGeometry(1.32, 0.82, 0.12)), 0xe2e8f0, 0.22, 0.45, shellList, wireList);
    upperDoor.position.set(0, 2.4, 0.65);

    const lowerDoor = attachShellMesh(root, trackGeo(new THREE.BoxGeometry(1.32, 1.84, 0.12)), 0xe2e8f0, 0.22, 0.45, shellList, wireList);
    lowerDoor.position.set(0, 1.0, 0.65);

    const handleTop = attachShellMesh(root, trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.48, 8)), 0x64748b, 0.25, 0.85, shellList, wireList);
    handleTop.position.set(0.5, 2.38, 0.77);

    const handleBot = attachShellMesh(root, trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 8)), 0x64748b, 0.25, 0.85, shellList, wireList);
    handleBot.position.set(0.5, 1.38, 0.77);

    // Internal X-Ray Mechanism: Bottom Compressor Motor + Condenser (Red) & Evaporator (Blue) Coils + Refrigerant Flow Beads
    const internalGroup = new THREE.Group();
    root.add(internalGroup);

    // Compressor Motor Housing & Spinning Copper Rotor
    const compRotor = new THREE.Group();
    compRotor.position.set(0, 0.45, -0.08);
    const compCore = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.44, 16)), copperMat);
    compCore.rotation.z = Math.PI / 2;
    const compMagN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.18, 0.2)), magnetNorthMat);
    compMagN.position.y = 0.28;
    const compMagS = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.18, 0.2)), magnetSouthMat);
    compMagS.position.y = -0.28;
    compRotor.add(compCore, compMagN, compMagS);
    internalGroup.add(compRotor);

    // Serpentine Cooling Loop Curve (Hot Red Condenser at Back -> Cold Blue Evaporator at Top)
    const coolingCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-0.35, 0.55, -0.32),
        new THREE.Vector3(0.42, 0.9, -0.45),
        new THREE.Vector3(-0.42, 1.35, -0.45),
        new THREE.Vector3(0.42, 1.8, -0.45),
        new THREE.Vector3(-0.38, 2.35, -0.2),
        new THREE.Vector3(0.38, 2.48, 0.15),
        new THREE.Vector3(-0.38, 2.25, 0.22),
        new THREE.Vector3(-0.42, 1.35, 0.15),
        new THREE.Vector3(-0.35, 0.55, -0.32),
      ],
      true
    );

    // Hot half tube (Red/Orange) & Cold half tube (Cyan/Blue)
    const pipeGeo = trackGeo(new THREE.TubeGeometry(coolingCurve, 64, 0.045, 8, true));
    const pipePos = pipeGeo.attributes.position;
    const pipeColors = new Float32Array(pipePos.count * 3);
    for (let i = 0; i < pipePos.count; i++) {
      const pz = pipePos.getZ(i);
      // Back pipes = hot red/orange, Front/top pipes = cold cyan/blue
      const col = pz < -0.25 ? new THREE.Color(0xf97316) : new THREE.Color(0x38bdf8);
      pipeColors[i * 3] = col.r;
      pipeColors[i * 3 + 1] = col.g;
      pipeColors[i * 3 + 2] = col.b;
    }
    pipeGeo.setAttribute('color', new THREE.BufferAttribute(pipeColors, 3));
    const pipeMesh = new THREE.Mesh(
      pipeGeo,
      trackMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.55 }))
    );
    internalGroup.add(pipeMesh);

    // Animated Refrigerant Thermal Energy Beads (InstancedMesh)
    const beadCount = 18;
    const beads = new THREE.InstancedMesh(
      trackGeo(new THREE.SphereGeometry(0.085, 8, 8)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff })),
      beadCount
    );
    beads.frustumCulled = false;
    internalGroup.add(beads);

    const ring = createSelectionRing(1.05, 0.03);
    root.add(ring);
    addHitbox(root, 'kulkas', [1.6, 3.0, 1.5], [0, 1.5, 0]);
    group.add(root);

    let phase = 0;
    rigs.kulkas = {
      id: 'kulkas',
      root,
      shellMaterials: shellList,
      wireframes: wireList,
      internalGroup,
      highlightRing: ring,
      xrayAmount: 0,
      animateInternal: (dt, _elapsed, powerOn) => {
        if (powerOn) {
          compRotor.rotation.x += dt * 7.5;
          phase = (phase + dt * 0.28) % 1;
        }
        for (let i = 0; i < beadCount; i++) {
          const t = (phase + i / beadCount) % 1;
          coolingCurve.getPoint(t, _vec);
          _dummy.position.copy(_vec);
          _dummy.scale.setScalar(powerOn ? 1.0 : 0.45);
          _dummy.updateMatrix();
          beads.setMatrixAt(i, _dummy.matrix);
          // Red on back condenser, cyan on front evaporator (Zero GC)
          beads.setColorAt(i, _vec.z < -0.22 ? _hotColor : _coldColor);
        }
        beads.instanceMatrix.needsUpdate = true;
        if (beads.instanceColor) beads.instanceColor.needsUpdate = true;
      },
    };
  }

  // =========================================================================
  // 4. APPLIANCE 2: BLENDER — On Kitchen Countertop
  // =========================================================================
  {
    const root = new THREE.Group();
    root.position.set(-1.45, 1.42, -2.92);
    const shellList: ApplianceRig['shellMaterials'] = [];
    const wireList: THREE.LineSegments[] = [];

    // Sculpted Motor Base (LatheGeometry)
    const basePoints = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.36, 0.0),
      new THREE.Vector2(0.34, 0.15),
      new THREE.Vector2(0.28, 0.56),
      new THREE.Vector2(0.26, 0.62),
    ];
    attachShellMesh(root, trackGeo(new THREE.LatheGeometry(basePoints, 20)), 0xdc2626, 0.3, 0.35, shellList, wireList);

    // Control Dial
    const dial = attachShellMesh(root, trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 14)), 0x1e293b, 0.35, 0.6, shellList, wireList);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(0, 0.28, 0.33);

    // Glass Pitcher (LatheGeometry, translucent even in normal mode)
    const jarPoints = [
      new THREE.Vector2(0.22, 0.62),
      new THREE.Vector2(0.25, 0.95),
      new THREE.Vector2(0.33, 1.48),
      new THREE.Vector2(0.3, 1.48),
      new THREE.Vector2(0.22, 0.95),
    ];
    attachShellMesh(root, trackGeo(new THREE.LatheGeometry(jarPoints, 20)), 0xe0f2fe, 0.12, 0.1, shellList, wireList, 0.42);

    // Lid & Handle
    const lid = attachShellMesh(root, trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.09, 20)), 0x1e293b, 0.4, 0.2, shellList, wireList);
    lid.position.y = 1.52;

    // Internal X-Ray Mechanism: Universal Electric Motor (Stator N/S Magnets + Spinning Copper Rotor + Shaft + Blades + Swirling Fruit Vortex)
    const internalGroup = new THREE.Group();
    root.add(internalGroup);

    const statorN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.34, 0.24)), magnetNorthMat);
    statorN.position.set(-0.21, 0.3, 0);
    const statorS = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.34, 0.24)), magnetSouthMat);
    statorS.position.set(0.21, 0.3, 0);
    internalGroup.add(statorN, statorS);

    const rotorSpin = new THREE.Group();
    const armature = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 14)), copperMat);
    armature.position.y = 0.3;
    const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 0.56, 10)), chromeMat);
    shaft.position.y = 0.58;
    const blade1 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.03, 0.07)), chromeMat);
    blade1.position.y = 0.78;
    const blade2 = blade1.clone();
    blade2.rotation.y = Math.PI / 2;
    blade2.position.y = 0.82;
    rotorSpin.add(armature, shaft, blade1, blade2);
    internalGroup.add(rotorSpin);

    // Swirling Fruit / Kinetic Vortex Particles inside pitcher
    const vortexCount = 16;
    const vortexInst = new THREE.InstancedMesh(
      trackGeo(new THREE.SphereGeometry(0.055, 8, 8)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.3, roughness: 0.35 })),
      vortexCount
    );
    vortexInst.frustumCulled = false;
    internalGroup.add(vortexInst);

    const ring = createSelectionRing(0.55, 0.02);
    root.add(ring);
    addHitbox(root, 'blender', [0.95, 1.7, 0.95], [0, 0.82, 0]);
    group.add(root);

    let spinPhase = 0;
    rigs.blender = {
      id: 'blender',
      root,
      shellMaterials: shellList,
      wireframes: wireList,
      internalGroup,
      highlightRing: ring,
      xrayAmount: 0,
      animateInternal: (dt, elapsed, powerOn) => {
        if (powerOn) {
          rotorSpin.rotation.y += dt * 22;
          spinPhase += dt * 7.5;
        }
        for (let i = 0; i < vortexCount; i++) {
          const angle = spinPhase + (i / vortexCount) * Math.PI * 2;
          const hFrac = (i % 5) / 5;
          const rad = 0.08 + hFrac * 0.14;
          const y = powerOn ? 0.84 + hFrac * 0.48 + Math.sin(elapsed * 6 + i) * 0.04 : 0.76 + (i % 3) * 0.05;
          _dummy.position.set(Math.cos(angle) * rad, y, Math.sin(angle) * rad);
          _dummy.scale.setScalar(0.9);
          _dummy.updateMatrix();
          vortexInst.setMatrixAt(i, _dummy.matrix);
        }
        vortexInst.instanceMatrix.needsUpdate = true;
      },
    };
  }

  // =========================================================================
  // 5. APPLIANCE 3: KIPAS ANGIN (STANDING FAN) — Living Room Back Right
  // =========================================================================
  {
    const root = new THREE.Group();
    root.position.set(4.15, 0.08, -1.65);
    root.rotation.y = -0.65;
    const shellList: ApplianceRig['shellMaterials'] = [];
    const wireList: THREE.LineSegments[] = [];

    // Weighted circular base + telescopic chrome stand
    const base = attachShellMesh(root, trackGeo(new THREE.CylinderGeometry(0.42, 0.5, 0.14, 24)), 0x1e293b, 0.4, 0.45, shellList, wireList);
    base.position.y = 0.07;

    const stand = attachShellMesh(root, trackGeo(new THREE.CylinderGeometry(0.055, 0.07, 1.95, 14)), 0x94a3b8, 0.25, 0.85, shellList, wireList);
    stand.position.y = 1.08;

    // Fan Head Outer Motor Shell & Protective Wire Cage
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 2.2, 0);
    root.add(headGroup);

    const motorShell = attachShellMesh(
      headGroup,
      trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.56, 18)),
      0xf8fafc,
      0.32,
      0.22,
      shellList,
      wireList
    );
    motorShell.rotation.x = Math.PI / 2;
    motorShell.position.z = -0.18;

    const cageRing = attachShellMesh(
      headGroup,
      trackGeo(new THREE.TorusGeometry(0.74, 0.032, 10, 32)),
      0x475569,
      0.35,
      0.7,
      shellList,
      wireList
    );
    cageRing.position.z = 0.22;

    const frontGuard = attachShellMesh(
      headGroup,
      trackGeo(new THREE.TorusGeometry(0.42, 0.02, 8, 24)),
      0x64748b,
      0.35,
      0.7,
      shellList,
      wireList
    );
    frontGuard.position.z = 0.3;

    // Internal X-Ray Mechanism: Copper Stator Coils + Spinning Magnetic Rotor + 5-Blade Impeller + Airflow Stream Particles
    const internalGroup = new THREE.Group();
    internalGroup.position.set(0, 2.2, 0);
    root.add(internalGroup);

    const fanStator = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.18, 0.065, 10, 20)), copperMat);
    fanStator.position.z = -0.18;
    internalGroup.add(fanStator);

    const fanRotorAssembly = new THREE.Group();
    const rotorShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.52, 12)), chromeMat);
    rotorShaft.rotation.x = Math.PI / 2;
    rotorShaft.position.z = 0.02;
    const rotorMagN = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.14, 0.22)), magnetNorthMat);
    rotorMagN.position.set(0, 0.08, -0.18);
    const rotorMagS = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.14, 0.22)), magnetSouthMat);
    rotorMagS.position.set(0, -0.08, -0.18);
    const noseCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.12, 12, 12)), chromeMat);
    noseCap.position.z = 0.22;
    fanRotorAssembly.add(rotorShaft, rotorMagN, rotorMagS, noseCap);

    // 5 Sculpted Fan Blades
    const fanBladeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.28, metalness: 0.25 }));
    const fanBladeGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.54, 0.025));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const b = new THREE.Mesh(fanBladeGeo, fanBladeMat);
      b.position.set(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.2);
      b.rotation.z = a - Math.PI / 2;
      b.rotation.y = 0.34;
      fanRotorAssembly.add(b);
    }
    internalGroup.add(fanRotorAssembly);

    // Animated Wind Airflow Stream Capsules
    const windCount = 18;
    const windInst = new THREE.InstancedMesh(
      trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 6)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.72 })),
      windCount
    );
    windInst.frustumCulled = false;
    internalGroup.add(windInst);

    const ring = createSelectionRing(0.78, 0.03);
    root.add(ring);
    addHitbox(root, 'kipas', [1.65, 3.05, 1.2], [0, 1.52, 0]);
    group.add(root);

    let windPhase = 0;
    rigs.kipas = {
      id: 'kipas',
      root,
      shellMaterials: shellList,
      wireframes: wireList,
      internalGroup,
      highlightRing: ring,
      xrayAmount: 0,
      animateInternal: (dt, elapsed, powerOn) => {
        if (powerOn) {
          fanRotorAssembly.rotation.z -= dt * 15;
          windPhase += dt * 1.4;
        }
        for (let i = 0; i < windCount; i++) {
          if (!powerOn) {
            _dummy.scale.setScalar(0.0001);
            _dummy.updateMatrix();
            windInst.setMatrixAt(i, _dummy.matrix);
            continue;
          }
          const t = (windPhase + i / windCount) % 1;
          const angle = i * 2.1 + t * 2.2;
          const r = 0.18 + (i % 4) * 0.14 + t * 0.22;
          _dummy.position.set(Math.cos(angle) * r, Math.sin(angle) * r, 0.35 + t * 2.1);
          _dummy.rotation.set(Math.PI / 2, 0, Math.sin(elapsed + i) * 0.1);
          const s = Math.sin(t * Math.PI);
          _dummy.scale.set(1, 0.6 + s * 1.1, 1);
          _dummy.updateMatrix();
          windInst.setMatrixAt(i, _dummy.matrix);
        }
        windInst.instanceMatrix.needsUpdate = true;
      },
    };
  }

  // =========================================================================
  // 6. APPLIANCE 4: SPEAKER AUDIO — Living Room Front Right
  // =========================================================================
  {
    const root = new THREE.Group();
    root.position.set(3.45, 0.08, 2.05);
    root.rotation.y = -2.35;
    const shellList: ApplianceRig['shellMaterials'] = [];
    const wireList: THREE.LineSegments[] = [];

    // Tower Cabinet, Top Cap, Acoustic Driver Trim Rings
    const cabinet = attachShellMesh(root, trackGeo(new THREE.BoxGeometry(0.95, 2.1, 0.85)), 0x1e293b, 0.48, 0.25, shellList, wireList);
    cabinet.position.y = 1.08;

    const frontTrim = attachShellMesh(root, trackGeo(new THREE.TorusGeometry(0.32, 0.035, 10, 28)), 0xf59e0b, 0.3, 0.8, shellList, wireList);
    frontTrim.position.set(0, 1.38, 0.44);

    const lowTrim = attachShellMesh(root, trackGeo(new THREE.TorusGeometry(0.24, 0.03, 10, 24)), 0x94a3b8, 0.3, 0.8, shellList, wireList);
    lowTrim.position.set(0, 0.66, 0.44);

    // Internal X-Ray Mechanism: Permanent Neodymium Magnet (N-S) + Oscillating Copper Voice Coil + Cone Diaphragm + 3D Acoustic Sound Waves
    const internalGroup = new THREE.Group();
    root.add(internalGroup);

    // Heavy Permanent Magnet Assembly behind Woofer
    const magNorth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 20)), magnetNorthMat);
    magNorth.rotation.x = Math.PI / 2;
    magNorth.position.set(0, 1.38, -0.18);
    const magSouth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 20)), magnetSouthMat);
    magSouth.rotation.x = Math.PI / 2;
    magSouth.position.set(0, 1.38, -0.02);
    internalGroup.add(magNorth, magSouth);

    // Oscillating Voice Coil + Cone Diaphragm
    const vibratingGroup = new THREE.Group();
    vibratingGroup.position.set(0, 1.38, 0.12);
    const voiceCoil = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.24, 18)), copperMat);
    voiceCoil.rotation.x = Math.PI / 2;
    const cone = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.31, 0.22, 24, 1, true)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, side: THREE.DoubleSide }))
    );
    cone.rotation.x = -Math.PI / 2;
    cone.position.z = 0.2;
    const dustCap = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.1, 14, 10)), chromeMat);
    dustCap.position.z = 0.15;
    vibratingGroup.add(voiceCoil, cone, dustCap);
    internalGroup.add(vibratingGroup);

    // Secondary Tweeter Magnet & Coil
    const subMag = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.16, 16)), magnetNorthMat);
    subMag.rotation.x = Math.PI / 2;
    subMag.position.set(0, 0.66, -0.04);
    const subCoil = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.18, 16)), copperMat);
    subCoil.rotation.x = Math.PI / 2;
    subCoil.position.set(0, 0.66, 0.14);
    internalGroup.add(subMag, subCoil);

    // Expanding 3D Concentric Sound Wave Rings radiating forward
    const waveRings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }[] = [];
    for (let i = 0; i < 4; i++) {
      const wMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          transparent: true,
          opacity: 0.0,
        })
      );
      const wMesh = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.35, 0.024, 8, 28)), wMat);
      wMesh.position.set(0, 1.38, 0.55);
      internalGroup.add(wMesh);
      waveRings.push({ mesh: wMesh, mat: wMat });
    }

    const ring = createSelectionRing(0.82, 0.03);
    root.add(ring);
    addHitbox(root, 'speaker', [1.25, 2.3, 1.2], [0, 1.15, 0]);
    group.add(root);

    let wavePhase = 0;
    rigs.speaker = {
      id: 'speaker',
      root,
      shellMaterials: shellList,
      wireframes: wireList,
      internalGroup,
      highlightRing: ring,
      xrayAmount: 0,
      animateInternal: (dt, elapsed, powerOn) => {
        if (powerOn) {
          const vib = Math.sin(elapsed * 32) * 0.055 + Math.sin(elapsed * 14) * 0.025;
          vibratingGroup.position.z = 0.12 + vib;
          subCoil.position.z = 0.14 + vib * 0.8;
          wavePhase = (wavePhase + dt * 0.95) % 1;
        } else {
          vibratingGroup.position.z = THREE.MathUtils.damp(vibratingGroup.position.z, 0.12, 8, dt);
        }

        waveRings.forEach((wr, idx) => {
          if (!powerOn) {
            wr.mat.opacity = 0;
            return;
          }
          const t = (wavePhase + idx / waveRings.length) % 1;
          wr.mesh.position.z = 0.48 + t * 1.9;
          wr.mesh.scale.setScalar(0.75 + t * 1.75);
          wr.mat.opacity = Math.sin(t * Math.PI) * 0.85;
        });
      },
    };
  }

  // =========================================================================
  // 7. PER-FRAME UPDATE (Smooth X-Ray Morphing + Internal Physics)
  // =========================================================================
  const update = (
    dt: number,
    elapsed: number,
    selectedAppliance: ApplianceId | null,
    xrayEnabled: boolean,
    appliancePowerOn: Record<ApplianceId, boolean>
  ) => {
    const clampedDt = Math.min(dt, 0.08);

    (Object.keys(rigs) as ApplianceId[]).forEach((id) => {
      const rig = rigs[id];
      const isSelected = selectedAppliance === id;
      const isHovered = hoveredId === id;
      const targetXray = isSelected && xrayEnabled ? 1 : 0;
      rig.xrayAmount = THREE.MathUtils.damp(rig.xrayAmount, targetXray, 6.5, clampedDt);

      // Morph outer shell materials into translucent cyan X-Ray shell
      rig.shellMaterials.forEach((entry) => {
        const targetOp = THREE.MathUtils.lerp(entry.baseOpacity, 0.14, rig.xrayAmount);
        entry.mat.opacity = targetOp;
        entry.mat.transparent = targetOp < 0.98;
        entry.mat.depthWrite = targetOp > 0.7;
        entry.mat.color.copy(entry.baseColor).lerp(_xrayColor, rig.xrayAmount * 0.72);
        entry.mat.emissive.setHex(rig.xrayAmount > 0.05 ? 0x0369a1 : isHovered ? 0x0c4a6e : 0x000000);
        entry.mat.emissiveIntensity = rig.xrayAmount > 0.05 ? rig.xrayAmount * 0.45 : isHovered ? 0.22 : 0;
      });

      // Glowing X-Ray wireframe edge outline
      rig.wireframes.forEach((wf) => {
        const mat = wf.material as THREE.LineBasicMaterial;
        mat.opacity = rig.xrayAmount * 0.72;
        wf.visible = rig.xrayAmount > 0.03;
      });

      // Floor highlight ring feedback (emerald pulse when dragging boy near appliance!)
      const isDragTarget = dragHighlightId === id;
      const ringMat = rig.highlightRing.material as THREE.MeshBasicMaterial;
      ringMat.opacity = isDragTarget ? 0.95 : isSelected ? 0.85 : isHovered ? 0.6 : 0.2;
      ringMat.color.setHex(isDragTarget ? 0x10b981 : isSelected ? 0xfbbf24 : 0x38bdf8);
      rig.highlightRing.scale.setScalar(isDragTarget ? 1.18 : 1.0);

      // Animate internal motor, magnet, fluid, wind, or soundwaves
      rig.animateInternal(clampedDt, elapsed, appliancePowerOn[id], rig.xrayAmount);
    });

    boy.update(clampedDt, elapsed);
  };

  const dispose = () => {
    boy.dispose();
    disposableGeos.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
  };

  return {
    group,
    clickTargets,
    boy,
    setHovered: (id) => {
      hoveredId = id;
    },
    setDragHighlight: (id) => {
      dragHighlightId = id;
    },
    update,
    dispose,
  };
}
