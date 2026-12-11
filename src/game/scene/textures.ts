import * as THREE from 'three';

export interface ProceduralTextures {
  floorMap: THREE.Texture;
  floorBump: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  templeMarbleMap: THREE.Texture;
  marbleBump: THREE.CanvasTexture;
  basaltMap: THREE.Texture;
  basaltBump: THREE.CanvasTexture;
  armorBump: THREE.CanvasTexture;
  armorRoughness: THREE.CanvasTexture;
  clothBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  runeSeal: THREE.CanvasTexture;
  glowSoft: THREE.CanvasTexture;
  dispose: () => void;
}

const DARK_FLOOR_URL = '/src/assets/images/olympus_dark_marble_1796998504120.jpg';
const CARVED_MARBLE_URL = '/src/assets/images/olympus_carved_marble_1796998507249.jpg';
const BASALT_URL = '/src/assets/images/olympus_basalt_rock_1796996783152.jpg';

function createFlagstoneBumpTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#909090';
  ctx.fillRect(0, 0, size, size);

  // Subtle carved flagstone relief seams
  ctx.strokeStyle = '#242424';
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, size - 6, size - 6);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.5);
  ctx.lineTo(size, size * 0.5);
  ctx.moveTo(size * 0.5, 0);
  ctx.lineTo(size * 0.5, size);
  ctx.moveTo(size * 0.25, 0);
  ctx.lineTo(size * 0.25, size * 0.5);
  ctx.moveTo(size * 0.75, size * 0.5);
  ctx.lineTo(size * 0.75, size);
  ctx.stroke();

  // Chiseled mineral grain & subtle stone fractures
  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 1 + Math.random() * 5;
    const h = 1 + Math.random() * 5;
    const v = 95 + Math.floor(Math.random() * 90);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(x, y, w, h);
  }

  // Fine hairline cracks
  ctx.strokeStyle = 'rgba(35,35,35,0.45)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 16; i++) {
    let cx = Math.random() * size;
    let cy = Math.random() * size;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 48;
      cy += (Math.random() - 0.5) * 48;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

function createFloorRoughnessTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  // Mid-gloss weathered stone (0.48) with glossy wet/polished patches (0.2) and rough mortar (0.9)
  ctx.fillStyle = '#888888';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 70; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 12 + Math.random() * 38;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    const dark = i % 2 === 0;
    grad.addColorStop(0, dark ? 'rgba(42,42,42,0.55)' : 'rgba(185,185,185,0.45)');
    grad.addColorStop(1, 'rgba(136,136,136,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#ececec';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, size - 4, size - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  return tex;
}

function createMarbleBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#8a8a8a';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 100 + Math.floor(Math.random() * 80);
    ctx.fillStyle = `rgba(${v},${v},${v},0.4)`;
    ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createBasaltBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#707070';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 520; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 4 + Math.random() * 20;
    const h = 4 + Math.random() * 18;
    const v = 50 + Math.floor(Math.random() * 145);
    ctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
    ctx.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 4);
  return tex;
}

function createHammeredArmorBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Hammered bronze micro-dimples
  for (let i = 0; i < 360; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 4 + Math.random() * 9;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(92,92,92,0.55)');
    grad.addColorStop(0.75, 'rgba(155,155,155,0.45)');
    grad.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine brushed scratches & battle wear
  ctx.strokeStyle = 'rgba(205,205,205,0.28)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 120; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const a = (Math.random() - 0.5) * 0.5;
    const len = 10 + Math.random() * 28;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }

  // Engraved Greek ornamental bands
  ctx.strokeStyle = '#383838';
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 14, size, 2);
  ctx.strokeRect(0, size - 16, size, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createArmorRoughnessTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#525252';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 240; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 6 + Math.random() * 18;
    const v = 45 + Math.floor(Math.random() * 85);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${v},${v},${v},0.4)`);
    grad.addColorStop(1, 'rgba(82,82,82,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createClothBumpTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Woven heavy mythic linen/wool crosshatch
  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(155,155,155,0.45)' : 'rgba(95,95,95,0.45)';
    ctx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(145,145,145,0.35)' : 'rgba(105,105,105,0.35)';
    ctx.fillRect(x, 0, 2, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 8);
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.82)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.42)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRuneSealTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Subtle dark obsidian mandala base ring
  const baseGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 490);
  baseGrad.addColorStop(0, 'rgba(218, 174, 88, 0.16)');
  baseGrad.addColorStop(0.6, 'rgba(18, 22, 32, 0.28)');
  baseGrad.addColorStop(0.95, 'rgba(218, 174, 88, 0.22)');
  baseGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 490, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#e8bf6a';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy, 476, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 442, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 340, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 185, 0, Math.PI * 2);
  ctx.stroke();

  // Greek meander notches around outer band
  const segments = 48;
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(232,191,106,0.9)' : 'rgba(180,136,56,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 442, cy + Math.sin(a) * 442);
    ctx.lineTo(cx + Math.cos(a) * 474, cy + Math.sin(a) * 474);
    ctx.stroke();
  }

  // 12 Olympian Celestial Compass Star Rays + Diamond Arcana
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.strokeStyle = '#f2cb79';
    ctx.lineWidth = i % 3 === 0 ? 6 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 110, cy + Math.sin(a) * 110);
    ctx.lineTo(cx + Math.cos(a) * 440, cy + Math.sin(a) * 440);
    ctx.stroke();

    // Inner star triangles
    if (i % 2 === 0) {
      const nextA = ((i + 4) / 12) * Math.PI * 2;
      ctx.strokeStyle = 'rgba(242, 203, 121, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 338, cy + Math.sin(a) * 338);
      ctx.lineTo(cx + Math.cos(nextA) * 338, cy + Math.sin(nextA) * 338);
      ctx.stroke();
    }

    // Zodiac rune diamond
    const midA = a + Math.PI / 12;
    const gx = cx + Math.cos(midA) * 390;
    const gy = cy + Math.sin(midA) * 390;
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(midA + Math.PI / 4);
    ctx.strokeStyle = '#f5d285';
    ctx.lineWidth = 3;
    ctx.strokeRect(-14, -14, 28, 28);
    ctx.restore();
  }

  // Central radiant sun medallion
  ctx.strokeStyle = '#ffdf8c';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.32, 'rgba(255,255,255,0.52)');
  grad.addColorStop(0.7, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function loadArenaTextures(renderer: THREE.WebGLRenderer): ProceduralTextures {
  const loader = new THREE.TextureLoader();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const floorMap = loader.load(DARK_FLOOR_URL);
  floorMap.colorSpace = THREE.SRGBColorSpace;
  floorMap.wrapS = THREE.RepeatWrapping;
  floorMap.wrapT = THREE.RepeatWrapping;
  floorMap.repeat.set(16, 16);
  floorMap.anisotropy = maxAniso;

  const templeMarbleMap = loader.load(CARVED_MARBLE_URL);
  templeMarbleMap.colorSpace = THREE.SRGBColorSpace;
  templeMarbleMap.wrapS = THREE.RepeatWrapping;
  templeMarbleMap.wrapT = THREE.RepeatWrapping;
  templeMarbleMap.repeat.set(3, 3);
  templeMarbleMap.anisotropy = maxAniso;

  const basaltMap = loader.load(BASALT_URL);
  basaltMap.colorSpace = THREE.SRGBColorSpace;
  basaltMap.wrapS = THREE.RepeatWrapping;
  basaltMap.wrapT = THREE.RepeatWrapping;
  basaltMap.repeat.set(5, 4);
  basaltMap.anisotropy = maxAniso;

  const floorBump = createFlagstoneBumpTexture();
  floorBump.anisotropy = maxAniso;
  const floorRoughness = createFloorRoughnessTexture();
  floorRoughness.anisotropy = maxAniso;
  const marbleBump = createMarbleBumpTexture();
  marbleBump.anisotropy = maxAniso;
  const basaltBump = createBasaltBumpTexture();
  basaltBump.anisotropy = maxAniso;
  const armorBump = createHammeredArmorBumpTexture();
  armorBump.anisotropy = maxAniso;
  const armorRoughness = createArmorRoughnessTexture();
  armorRoughness.anisotropy = maxAniso;
  const clothBump = createClothBumpTexture();
  clothBump.anisotropy = maxAniso;

  const contactShadow = createContactShadowTexture();
  const runeSeal = createRuneSealTexture();
  runeSeal.anisotropy = maxAniso;
  const glowSoft = createSoftGlowTexture();

  return {
    floorMap,
    floorBump,
    floorRoughness,
    templeMarbleMap,
    marbleBump,
    basaltMap,
    basaltBump,
    armorBump,
    armorRoughness,
    clothBump,
    contactShadow,
    runeSeal,
    glowSoft,
    dispose: () => {
      floorMap.dispose();
      floorBump.dispose();
      floorRoughness.dispose();
      templeMarbleMap.dispose();
      marbleBump.dispose();
      basaltMap.dispose();
      basaltBump.dispose();
      armorBump.dispose();
      armorRoughness.dispose();
      clothBump.dispose();
      contactShadow.dispose();
      runeSeal.dispose();
      glowSoft.dispose();
    },
  };
}
