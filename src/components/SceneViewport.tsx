import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ApplianceId,
  CameraPreset,
  PltaFocusId,
  SceneMode,
} from '../data/curriculum';
import { createProceduralTextures } from '../three/textures';
import { createPltaScene, PltaSceneHandle } from '../three/pltaScene';
import { createSmartHomeScene, SmartHomeSceneHandle } from '../three/smartHomeScene';
import { createDaylightSky } from '../three/daylightSky';

interface SceneViewportProps {
  sceneMode: SceneMode;
  damOpen: number;
  selectedAppliance: ApplianceId | null;
  xrayEnabled: boolean;
  appliancePowerOn: Record<ApplianceId, boolean>;
  cameraPreset: CameraPreset;
  cameraTransitionId: number;
  onSelectAppliance: (id: ApplianceId) => void;
  onSelectPltaFocus: (focus: PltaFocusId) => void;
  onBoyDragStart: () => void;
  onBoyToggleAppliance: (id: ApplianceId) => void;
}

// Pre-allocated scratch vectors & floor plane (Zero GC in render loop)
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _pointer = new THREE.Vector2();
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.08);
const _dragHit = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function detectMobileDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return (
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && window.innerWidth < 1024)
  );
}

export function SceneViewport({
  sceneMode,
  damOpen,
  selectedAppliance,
  xrayEnabled,
  appliancePowerOn,
  cameraPreset,
  cameraTransitionId,
  onSelectAppliance,
  onSelectPltaFocus,
  onBoyDragStart,
  onBoyToggleAppliance,
}: SceneViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  const stateRef = useRef({
    sceneMode,
    damOpen,
    selectedAppliance,
    xrayEnabled,
    appliancePowerOn,
    onSelectAppliance,
    onSelectPltaFocus,
    onBoyDragStart,
    onBoyToggleAppliance,
  });
  stateRef.current = {
    sceneMode,
    damOpen,
    selectedAppliance,
    xrayEnabled,
    appliancePowerOn,
    onSelectAppliance,
    onSelectPltaFocus,
    onBoyDragStart,
    onBoyToggleAppliance,
  };

  const cameraFlightRef = useRef<{
    active: boolean;
    pos: [number, number, number];
    target: [number, number, number];
  }>({
    active: true,
    pos: cameraPreset.position,
    target: cameraPreset.target,
  });

  useEffect(() => {
    cameraFlightRef.current = {
      active: true,
      pos: cameraPreset.position,
      target: cameraPreset.target,
    };
  }, [cameraPreset, cameraTransitionId]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const isMobile = detectMobileDevice();
    // Lightweight rendering cost on phones (same 3D world, far less GPU fillrate & shadow overhead)
    const enableShadows = !isSoftwareGl && !isMobile;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && !isMobile,
        powerPreference: isMobile ? 'default' : 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(
      isSoftwareGl
        ? 1
        : isMobile
          ? Math.min(window.devicePixelRatio, 1.15)
          : Math.min(window.devicePixelRatio, 1.75)
    );
    renderer.shadowMap.enabled = enableShadows;
    if (enableShadows) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    canvas.addEventListener('webglcontextlost', handleContextLost, false);

    // Bright Daylight Sky Atmosphere & Horizon-Matched Fog
    const scene = new THREE.Scene();
    const daylightBg = new THREE.Color(0x9bd7ff);
    const pltaFog = new THREE.FogExp2(0xc7e9ff, 0.0068);
    const smartHomeFog = new THREE.FogExp2(0xc7e9ff, 0.0085);

    scene.background = daylightBg;
    scene.fog = pltaFog;

    // Studio Environment Reflection (RoomEnvironment on every device)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Camera & OrbitControls (Touch + Drag + Pinch-Zoom + 360° Rotate)
    const camera = new THREE.PerspectiveCamera(
      45,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      260
    );
    camera.position.set(...cameraFlightRef.current.pos);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.minDistance = 3.2;
    controls.maxDistance = 62;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.target.set(...cameraFlightRef.current.target);
    controls.update();

    const onControlStart = () => {
      cameraFlightRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // Bright Sunny 3-Point Daylight Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xbbe6ff, 0x5c7c48, 1.15);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7e2, 2.35);
    keyLight.position.set(24, 30, -18);
    keyLight.castShadow = enableShadows;
    if (enableShadows) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 4;
      keyLight.shadow.camera.far = 95;
      keyLight.shadow.camera.left = -28;
      keyLight.shadow.camera.right = 28;
      keyLight.shadow.camera.top = 24;
      keyLight.shadow.camera.bottom = -24;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.8);
    fillLight.position.set(-18, 16, 22);
    scene.add(fillLight);

    // Procedural Textures + Bright Daylight Sky (Clouds, Sun, Flying Birds) + Both 3D Scenes
    const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy(), isMobile);
    const daylightSky = createDaylightSky(textures);
    const pltaScene: PltaSceneHandle = createPltaScene(textures, enableShadows);
    const smartHomeScene: SmartHomeSceneHandle = createSmartHomeScene(textures);

    scene.add(daylightSky.group);
    scene.add(pltaScene.group);
    scene.add(smartHomeScene.group);

    pltaScene.group.visible = stateRef.current.sceneMode === 'plta';
    smartHomeScene.group.visible = stateRef.current.sceneMode === 'smarthome';

    if (!isSoftwareGl && !isMobile) {
      renderer.compile(scene, camera);
    }

    // Raycasting on Layer 1 Proxy Hitboxes
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);

    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastHoverTime = 0;
    let isDraggingBoy = false;
    let activeDragPointerId: number | null = null;

    const updatePointerCoords = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;

      // Check if user grabbed the 3D boy character in Rumah Pintar scene
      if (stateRef.current.sceneMode === 'smarthome') {
        updatePointerCoords(e.clientX, e.clientY);
        raycaster.setFromCamera(_pointer, camera);
        const boyHits = raycaster.intersectObject(smartHomeScene.boy.hitbox, false);
        if (boyHits.length > 0) {
          isDraggingBoy = true;
          activeDragPointerId = e.pointerId;
          controls.enabled = false;
          cameraFlightRef.current.active = false;
          smartHomeScene.boy.startDrag();
          stateRef.current.onBoyDragStart();
          canvas.style.cursor = 'grabbing';
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors
          }
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      // Handle active drag of the 3D boy character (works smoothly on both mobile touch & desktop!)
      if (isDraggingBoy && e.pointerId === activeDragPointerId) {
        updatePointerCoords(e.clientX, e.clientY);
        raycaster.setFromCamera(_pointer, camera);
        if (raycaster.ray.intersectPlane(_dragPlane, _dragHit)) {
          const nearId = smartHomeScene.boy.moveDrag(_dragHit.x, _dragHit.z);
          smartHomeScene.setDragHighlight(nearId);
        }
        return;
      }

      if (isMobile) return; // Skip hover raycasts on touch phones for extra smoothness
      const now = performance.now();
      if (now - lastHoverTime < 55) return;
      lastHoverTime = now;

      if (stateRef.current.sceneMode !== 'smarthome') {
        canvas.style.cursor = 'grab';
        return;
      }

      updatePointerCoords(e.clientX, e.clientY);
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(smartHomeScene.clickTargets, false);
      if (hits.length > 0) {
        if (hits[0].object.userData.isBoy) {
          smartHomeScene.setHovered(null);
          canvas.style.cursor = 'grab';
        } else if (hits[0].object.userData.applianceId) {
          smartHomeScene.setHovered(hits[0].object.userData.applianceId as ApplianceId);
          canvas.style.cursor = 'pointer';
        }
      } else {
        smartHomeScene.setHovered(null);
        canvas.style.cursor = 'grab';
      }
    };

    const finishBoyDrag = (pointerId: number) => {
      if (!isDraggingBoy || pointerId !== activeDragPointerId) return;
      isDraggingBoy = false;
      activeDragPointerId = null;
      controls.enabled = true;
      canvas.style.cursor = 'grab';
      try {
        canvas.releasePointerCapture(pointerId);
      } catch {
        // Ignore
      }
      smartHomeScene.setDragHighlight(null);
      const toggledAppliance = smartHomeScene.boy.endDrag();
      if (toggledAppliance) {
        stateRef.current.onBoyToggleAppliance(toggledAppliance);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (isDraggingBoy) {
        finishBoyDrag(e.pointerId);
        return;
      }

      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (dist > 8) return;

      updatePointerCoords(e.clientX, e.clientY);
      raycaster.setFromCamera(_pointer, camera);

      if (stateRef.current.sceneMode === 'smarthome') {
        const hits = raycaster.intersectObjects(smartHomeScene.clickTargets, false);
        const appHit = hits.find((h) => Boolean(h.object.userData.applianceId));
        if (appHit) {
          stateRef.current.onSelectAppliance(appHit.object.userData.applianceId as ApplianceId);
        }
      } else {
        const hits = raycaster.intersectObjects(pltaScene.clickTargets, false);
        if (hits.length > 0 && hits[0].object.userData.pltaFocus) {
          stateRef.current.onSelectPltaFocus(hits[0].object.userData.pltaFocus as PltaFocusId);
        }
      }
    };

    const onPointerCancel = (e: PointerEvent) => {
      finishBoyDrag(e.pointerId);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Pause rendering automatically when browser tab is hidden (saves phone battery!)
    let isPageHidden = document.hidden;
    const handleVisibilityChange = () => {
      isPageHidden = document.hidden;
      if (!isPageHidden) {
        lastTime = performance.now();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Render Loop
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let lastMode: SceneMode = stateRef.current.sceneMode;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function tick() {
      if (disposed) return;

      if (isPageHidden) {
        frameId = window.setTimeout(tick, 200);
        return;
      }

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      elapsed += dt;

      const s = stateRef.current;

      if (s.sceneMode !== lastMode) {
        lastMode = s.sceneMode;
        pltaScene.group.visible = s.sceneMode === 'plta';
        smartHomeScene.group.visible = s.sceneMode === 'smarthome';
        scene.fog = s.sceneMode === 'plta' ? pltaFog : smartHomeFog;
        controls.maxDistance = s.sceneMode === 'plta' ? 62 : 24;
        controls.minDistance = s.sceneMode === 'plta' ? 5.5 : 2.8;
      }

      if (cameraFlightRef.current.active) {
        _targetPos.set(...cameraFlightRef.current.pos);
        _targetLook.set(...cameraFlightRef.current.target);
        const factor = 1 - Math.exp(-4.2 * dt);
        camera.position.lerp(_targetPos, factor);
        controls.target.lerp(_targetLook, factor);
        if (
          camera.position.distanceTo(_targetPos) < 0.06 &&
          controls.target.distanceTo(_targetLook) < 0.06
        ) {
          cameraFlightRef.current.active = false;
        }
      }

      controls.update();

      // Animate bright sky (drifting clouds & flapping birds) + active 3D scene
      daylightSky.update(dt, elapsed);
      if (s.sceneMode === 'plta') {
        pltaScene.update(dt, elapsed, s.damOpen);
      } else {
        smartHomeScene.update(dt, elapsed, s.selectedAppliance, s.xrayEnabled, s.appliancePowerOn);
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      controls.removeEventListener('start', onControlStart);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      controls.dispose();
      daylightSky.dispose();
      pltaScene.dispose();
      smartHomeScene.dispose();
      textures.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  if (webglError) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#7cc4fa] text-slate-900 p-6 text-center">
        <div className="max-w-md border border-slate-300 bg-white rounded-xl p-6 shadow-lg">
          <h2 className="text-lg font-semibold mb-2">WebGL Tidak Tersedia</h2>
          <p className="text-sm text-slate-600">
            Perangkat atau peramban Anda saat ini menonaktifkan akselerasi 3D WebGL. Aktifkan WebGL untuk menjelajahi simulasi PLTA dan Rumah Pintar 3D.
          </p>
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className="fixed inset-0 w-screen h-screen overflow-hidden" />;
}
