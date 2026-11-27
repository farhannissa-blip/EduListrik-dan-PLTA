import * as THREE from 'three';

export interface ProceduralTextureSet {
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  terrainMap: THREE.CanvasTexture;
  waterBump: THREE.CanvasTexture;
  riverFlowMap: THREE.CanvasTexture;
  copperCoilMap: THREE.CanvasTexture;
  woodFloorMap: THREE.CanvasTexture;
  kitchenTileMap: THREE.CanvasTexture;
  rugMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  skyGradientMap: THREE.CanvasTexture;
  sunGlowMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number, isMobile = false): ProceduralTextureSet {
  const textures: THREE.CanvasTexture[] = [];
  const aniso = isMobile ? Math.min(maxAnisotropy, 2) : Math.min(maxAnisotropy, 6);

  const register = (
    canvas: HTMLCanvasElement,
    isColor: boolean,
    repeatX = 1,
    repeatY = 1,
    clamp = false
  ) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.anisotropy = aniso;
    tex.needsUpdate = true;
    textures.push(tex);
    return tex;
  };

  // 1. Concrete dam texture (lightweight 256x256 for fast mobile load)
  const [concC, concCtx] = makeCanvas(256, 256);
  concCtx.fillStyle = '#bcc5cf';
  concCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 165 + Math.floor(Math.random() * 40);
    concCtx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.22)`;
    concCtx.fillRect(x, y, 3, 3);
  }
  concCtx.strokeStyle = 'rgba(71,85,105,0.32)';
  concCtx.lineWidth = 1.5;
  for (let y = 0; y <= 256; y += 32) {
    concCtx.beginPath();
    concCtx.moveTo(0, y);
    concCtx.lineTo(256, y);
    concCtx.stroke();
  }
  for (let x = 0; x <= 256; x += 64) {
    concCtx.beginPath();
    concCtx.moveTo(x, 0);
    concCtx.lineTo(x, 256);
    concCtx.stroke();
  }
  const streakGrad = concCtx.createLinearGradient(0, 175, 0, 256);
  streakGrad.addColorStop(0, 'rgba(30,58,80,0)');
  streakGrad.addColorStop(1, 'rgba(30,58,80,0.32)');
  concCtx.fillStyle = streakGrad;
  concCtx.fillRect(0, 175, 256, 81);
  const concreteMap = register(concC, true, 3, 2);

  // 2. Concrete bump map (128x128 linear)
  const [concBumpC, concBumpCtx] = makeCanvas(128, 128);
  concBumpCtx.fillStyle = '#808080';
  concBumpCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 450; i++) {
    const g = 105 + Math.floor(Math.random() * 50);
    concBumpCtx.fillStyle = `rgb(${g},${g},${g})`;
    concBumpCtx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  concBumpCtx.strokeStyle = '#484848';
  concBumpCtx.lineWidth = 1.5;
  for (let y = 0; y <= 128; y += 16) {
    concBumpCtx.beginPath();
    concBumpCtx.moveTo(0, y);
    concBumpCtx.lineTo(128, y);
    concBumpCtx.stroke();
  }
  const concreteBump = register(concBumpC, false, 3, 2);

  // 3. Sunny Valley Grass texture (256x256)
  const [terrC, terrCtx] = makeCanvas(256, 256);
  terrCtx.fillStyle = '#5a8f49';
  terrCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 74 + Math.floor(Math.random() * 36);
    const g = 128 + Math.floor(Math.random() * 44);
    const b = 58 + Math.floor(Math.random() * 26);
    terrCtx.fillStyle = `rgba(${r},${g},${b},0.34)`;
    terrCtx.fillRect(x, y, 4, 4);
  }
  const terrainMap = register(terrC, true, 12, 12);

  // 4. Water ripple bump map (128x128)
  const [watC, watCtx] = makeCanvas(128, 128);
  watCtx.fillStyle = '#7f7f7f';
  watCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 6) {
    watCtx.strokeStyle = `rgba(225,225,225,${0.25 + Math.random() * 0.25})`;
    watCtx.lineWidth = 1.5;
    watCtx.beginPath();
    for (let x = 0; x <= 128; x += 12) {
      const yy = y + Math.sin((x / 128) * Math.PI * 4 + y * 0.25) * 2.2;
      if (x === 0) watCtx.moveTo(x, yy);
      else watCtx.lineTo(x, yy);
    }
    watCtx.stroke();
  }
  const waterBump = register(watC, false, 4, 4);

  // 4B. Seamless Rushing River Current & Whitewater Foam Texture (256x128, scrolls along U)
  const [rivC, rivCtx] = makeCanvas(256, 128);
  const rivBg = rivCtx.createLinearGradient(0, 0, 0, 128);
  rivBg.addColorStop(0.0, '#0369a1');
  rivBg.addColorStop(0.18, '#0ea5e9');
  rivBg.addColorStop(0.5, '#0284c7');
  rivBg.addColorStop(0.82, '#0ea5e9');
  rivBg.addColorStop(1.0, '#0369a1');
  rivCtx.fillStyle = rivBg;
  rivCtx.fillRect(0, 0, 256, 128);

  // Elongated turquoise & bright whitewater foam streaks (wrapped across x=0/256 for seamless scrolling)
  for (let i = 0; i < 48; i++) {
    const sx = (i * 37) % 256;
    const sy = 10 + ((i * 23) % 108);
    const len = 26 + ((i * 19) % 44);
    const isFoam = i % 3 === 0;
    rivCtx.strokeStyle = isFoam
      ? `rgba(240, 249, 255, ${0.45 + (i % 4) * 0.12})`
      : `rgba(125, 211, 252, ${0.35 + (i % 3) * 0.14})`;
    rivCtx.lineWidth = isFoam ? 2.4 : 3.2;
    rivCtx.lineCap = 'round';
    for (const shift of [0, -256, 256]) {
      rivCtx.beginPath();
      rivCtx.moveTo(sx + shift, sy);
      rivCtx.quadraticCurveTo(sx + shift + len * 0.5, sy + ((i % 2 === 0 ? 1 : -1) * 3.2), sx + shift + len, sy);
      rivCtx.stroke();
    }
  }
  // Subtle frothy white riverbank edges (top & bottom of ribbon V=0 and V=1)
  rivCtx.fillStyle = 'rgba(224, 242, 254, 0.42)';
  rivCtx.fillRect(0, 0, 256, 6);
  rivCtx.fillRect(0, 122, 256, 6);
  const riverFlowMap = register(rivC, true, 1, 1);

  // 5. Copper coil winding texture (128x128)
  const [copC, copCtx] = makeCanvas(128, 128);
  copCtx.fillStyle = '#b85d28';
  copCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 6) {
    const g = copCtx.createLinearGradient(0, y, 0, y + 6);
    g.addColorStop(0, '#6e2e0c');
    g.addColorStop(0.45, '#e8904f');
    g.addColorStop(0.65, '#f4b078');
    g.addColorStop(1, '#7a3410');
    copCtx.fillStyle = g;
    copCtx.fillRect(0, y, 128, 6);
  }
  const copperCoilMap = register(copC, true, 2, 2);

  // 6. Warm Oak Parquet Wood Floor (256x256)
  const [woodC, woodCtx] = makeCanvas(256, 256);
  woodCtx.fillStyle = '#b98b5b';
  woodCtx.fillRect(0, 0, 256, 256);
  const plankH = 24;
  const plankW = 64;
  for (let row = 0; row < Math.ceil(256 / plankH); row++) {
    const offset = (row % 2) * (plankW / 2);
    for (let col = -1; col < 6; col++) {
      const px = col * plankW + offset;
      const py = row * plankH;
      const shade = 162 + Math.floor(Math.random() * 24);
      woodCtx.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.74)}, ${Math.floor(shade * 0.48)})`;
      woodCtx.fillRect(px + 1, py + 1, plankW - 2, plankH - 2);
    }
  }
  const woodFloorMap = register(woodC, true, 2, 2);

  // 7. Kitchen Ceramic Tile (256x256)
  const [tileC, tileCtx] = makeCanvas(256, 256);
  tileCtx.fillStyle = '#cbd5e1';
  tileCtx.fillRect(0, 0, 256, 256);
  const tileSize = 32;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      tileCtx.fillStyle = (r + c) % 2 === 0 ? '#f1f5f9' : '#e2e8f0';
      tileCtx.fillRect(c * tileSize + 1, r * tileSize + 1, tileSize - 2, tileSize - 2);
    }
  }
  const kitchenTileMap = register(tileC, true, 2, 2);

  // 8. Woven Living Room Rug (128x128)
  const [rugC, rugCtx] = makeCanvas(128, 128);
  rugCtx.fillStyle = '#334155';
  rugCtx.fillRect(0, 0, 128, 128);
  rugCtx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
  rugCtx.lineWidth = 2;
  for (let i = 10; i < 120; i += 14) {
    rugCtx.beginPath();
    rugCtx.moveTo(10, i);
    rugCtx.lineTo(118, i);
    rugCtx.stroke();
  }
  rugCtx.strokeStyle = '#f59e0b';
  rugCtx.lineWidth = 4;
  rugCtx.strokeRect(8, 8, 112, 112);
  const rugMap = register(rugC, true, 1, 1);

  // 9. Soft radial contact shadow (128x128)
  const [shadC, shadCtx] = makeCanvas(128, 128);
  const rad = shadCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  rad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
  rad.addColorStop(0.55, 'rgba(15, 23, 42, 0.16)');
  rad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  shadCtx.fillStyle = rad;
  shadCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = register(shadC, true, 1, 1, true);

  // 10. Bright Daytime Blue Sky Gradient Dome (64x256 vertical gradient)
  const [skyC, skyCtx] = makeCanvas(64, 256);
  const skyGrad = skyCtx.createLinearGradient(0, 0, 0, 256);
  skyGrad.addColorStop(0.0, '#1677e6'); // Rich bright azure zenith
  skyGrad.addColorStop(0.28, '#3aa3f8'); // Clear mid-upper blue sky
  skyGrad.addColorStop(0.48, '#8ad2ff'); // Soft sunny sky
  skyGrad.addColorStop(0.56, '#d9f2ff'); // Bright airy horizon haze
  skyGrad.addColorStop(1.0, '#b8e3ff'); // Lower hemisphere bounce
  skyCtx.fillStyle = skyGrad;
  skyCtx.fillRect(0, 0, 64, 256);
  const skyGradientMap = register(skyC, true, 1, 1, true);

  // 11. Radiant Sun Halo Glow Sprite (128x128)
  const [sunC, sunCtx] = makeCanvas(128, 128);
  const sunGrad = sunCtx.createRadialGradient(64, 64, 6, 64, 64, 64);
  sunGrad.addColorStop(0.0, 'rgba(255, 253, 232, 1.0)');
  sunGrad.addColorStop(0.24, 'rgba(255, 236, 153, 0.85)');
  sunGrad.addColorStop(0.52, 'rgba(253, 210, 96, 0.32)');
  sunGrad.addColorStop(1.0, 'rgba(253, 210, 96, 0.0)');
  sunCtx.fillStyle = sunGrad;
  sunCtx.fillRect(0, 0, 128, 128);
  const sunGlowMap = register(sunC, true, 1, 1, true);

  return {
    concreteMap,
    concreteBump,
    terrainMap,
    waterBump,
    riverFlowMap,
    copperCoilMap,
    woodFloorMap,
    kitchenTileMap,
    rugMap,
    contactShadowMap,
    skyGradientMap,
    sunGlowMap,
    dispose: () => {
      textures.forEach((t) => t.dispose());
    },
  };
}
