import * as THREE from 'three';
import { GODS, type GodId } from '../gods';
import type { EnemyArchetype } from '../combatMath';
import type { ProceduralTextures } from './textures';

export interface ArticulatedGodRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  capePivot: THREE.Group;
  capeGeo: THREE.BufferGeometry;
  capeBasePositions: Float32Array;
  weaponPivot: THREE.Group;
  relicHalo: THREE.Group;
  auraRing: THREE.Mesh;
  emissiveMaterials: THREE.MeshStandardMaterial[];
  armorMaterials: THREE.MeshStandardMaterial[];
  godId: GodId;
  stridePhase: number;
  animTime: number;
}

export interface ArticulatedEnemyRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg?: THREE.Group;
  rightLeg?: THREE.Group;
  leftWing?: THREE.Group;
  rightWing?: THREE.Group;
  orbitRing?: THREE.Group;
  coreMesh: THREE.Mesh;
  materials: THREE.MeshStandardMaterial[];
  archetype: EnemyArchetype;
  stridePhase: number;
}

// --- SCULPTED ANATOMICAL GEOMETRY BUILDERS (ZERO ROBLOX BLOCKS!) ---

function makeContactShadow(shadowTex: THREE.Texture, radius: number): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 28), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  return mesh;
}

/**
 * Builds an anatomically sculpted heroic Greek bronze cuirass using LatheGeometry
 * with vertex-sculpted pectoral plates, tapered obliques, ribcage arch, and dorsal contour.
 */
function buildSculptedCuirassGeometry(): THREE.BufferGeometry {
  const profile = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.24, 0.04),
    new THREE.Vector2(0.27, 0.14), // narrow athletic waist
    new THREE.Vector2(0.30, 0.28), // oblique taper
    new THREE.Vector2(0.35, 0.44), // lower ribcage
    new THREE.Vector2(0.41, 0.62), // broad sculpted chest
    new THREE.Vector2(0.43, 0.78), // upper pecs / clavicles
    new THREE.Vector2(0.36, 0.90), // trapezius slope
    new THREE.Vector2(0.18, 0.96), // collar opening
    new THREE.Vector2(0.01, 0.97),
  ];
  const geo = new THREE.LatheGeometry(profile, 28);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);

    // Flatten torso front-to-back into heroic athletic V-silhouette
    const widthScale = 1.18 + Math.max(0, (y - 0.35) * 0.25);
    const depthScale = 0.64;
    x *= widthScale;
    z *= depthScale;

    // Sculpt defined pectoral chest contour on front (+z)
    if (z > 0.02 && y > 0.46 && y < 0.82) {
      const pecH = Math.sin(((y - 0.46) / 0.36) * Math.PI);
      const pecSide = Math.sin(Math.min(1, Math.abs(x) / 0.36) * Math.PI);
      z += pecH * pecSide * 0.075;
    }

    // Subtle sculpted abdominal muscle definition
    if (z > 0.02 && y > 0.16 && y <= 0.46) {
      const abWave = Math.abs(Math.sin((y - 0.16) * 24)) * 0.018;
      const centerMask = Math.max(0, 1 - Math.abs(x) / 0.22);
      z += abWave * centerMask;
    }

    // Dorsal shoulder blade fullness on back (-z)
    if (z < -0.02 && y > 0.45 && y < 0.84) {
      const backH = Math.sin(((y - 0.45) / 0.39) * Math.PI);
      z -= backH * 0.055;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a tapered anatomical limb segment (thigh, calf/greave, bicep, bracer) via LatheGeometry.
 */
function buildSculptedLimbGeometry(
  profilePairs: Array<[number, number]>,
  segments = 18
): THREE.BufferGeometry {
  const pts = profilePairs.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an ergonomic curved Greek armored sabaton (foot/boot) via beveled ExtrudeGeometry
 * instead of a flat Roblox rectangle.
 */
function buildSculptedSabatonGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.085, -0.10);
  shape.lineTo(0.085, -0.10);
  shape.quadraticCurveTo(0.11, 0.08, 0.06, 0.24);
  shape.quadraticCurveTo(0, 0.29, -0.06, 0.24);
  shape.quadraticCurveTo(-0.11, 0.08, -0.085, -0.10);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.028,
    bevelSegments: 3,
  });
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sculpted curved helmet dome & cheek-guard silhouette (Corinthian / Olympian).
 */
function buildSculptedHeadGeometry(): THREE.BufferGeometry {
  const profile = [
    new THREE.Vector2(0.01, -0.04),
    new THREE.Vector2(0.10, 0.0), // sculpted chin
    new THREE.Vector2(0.16, 0.08), // jawline
    new THREE.Vector2(0.19, 0.19), // cheekbones
    new THREE.Vector2(0.205, 0.29), // brow
    new THREE.Vector2(0.195, 0.39), // cranium
    new THREE.Vector2(0.13, 0.45),
    new THREE.Vector2(0.01, 0.47),
  ];
  const geo = new THREE.LatheGeometry(profile, 22);
  geo.scale(0.88, 1.0, 1.02);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds curved swept horns / sea-scrolls / beard locks using smooth 3D CatmullRomCurve3 tubes
 * with custom vertex radius tapering from thick root to razor tip!
 */
function buildTaperedCurveGeometry(
  points: THREE.Vector3[],
  rootRadius: number,
  tipRadius: number,
  tubularSegments = 18,
  radialSegments = 10
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1.0, radialSegments, false);
  const pos = geo.attributes.position;
  const center = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, center);
    const radius = THREE.MathUtils.lerp(rootRadius, tipRadius, Math.pow(t, 0.85));
    for (let j = 0; j <= radialSegments; j++) {
      const idx = i * (radialSegments + 1) + j;
      vertex.fromBufferAttribute(pos, idx);
      vertex.sub(center).multiplyScalar(radius).add(center);
      pos.setXYZ(idx, vertex.x, vertex.y, vertex.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// --- MASTERWORK FORGED MYTHIC WEAPONS (EXTRUDE + LATHE + TUBE) ---

function buildPoseidonTrident(
  bronzeMat: THREE.Material,
  goldMat: THREE.Material,
  glowMat: THREE.Material
): THREE.Group {
  const weapon = new THREE.Group();

  // Turned fluted bronze & gold haft via LatheGeometry
  const haftGeo = buildSculptedLimbGeometry(
    [
      [0.01, -0.46],
      [0.085, -0.34], // ornate spear butt
      [0.045, -0.22],
      [0.042, 0.85],
      [0.058, 1.85],
      [0.095, 2.24], // flared trident neck
      [0.06, 2.38],
      [0.01, 2.42],
    ],
    14
  );
  const haft = new THREE.Mesh(haftGeo, bronzeMat);
  haft.castShadow = true;
  weapon.add(haft);

  // Decorative gilded grip collars
  for (const gy of [0.15, 0.95, 2.15]) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.022, 8, 16), goldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = gy;
    weapon.add(collar);
  }

  // Sculpted curling ocean-wave crossguard scrolls
  for (const side of [-1, 1]) {
    const scrollGeo = buildTaperedCurveGeometry(
      [
        new THREE.Vector3(0, 2.28, 0),
        new THREE.Vector3(side * 0.22, 2.32, 0),
        new THREE.Vector3(side * 0.36, 2.52, 0),
        new THREE.Vector3(side * 0.28, 2.72, 0),
      ],
      0.048,
      0.022,
      14,
      8
    );
    weapon.add(new THREE.Mesh(scrollGeo, goldMat));
  }

  // Luminous Abyssal Pearl Core cradled in the fork
  const pearl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 2), glowMat);
  pearl.position.y = 2.42;
  weapon.add(pearl);

  // Center Razor Barbed Sea-Blade Prong (beveled ExtrudeGeometry)
  const centerShape = new THREE.Shape();
  centerShape.moveTo(0, 0);
  centerShape.lineTo(0.11, 0.22);
  centerShape.lineTo(0.065, 0.26);
  centerShape.lineTo(0.095, 0.44);
  centerShape.lineTo(0, 1.02);
  centerShape.lineTo(-0.095, 0.44);
  centerShape.lineTo(-0.065, 0.26);
  centerShape.lineTo(-0.11, 0.22);
  centerShape.closePath();

  const centerBladeGeo = new THREE.ExtrudeGeometry(centerShape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  centerBladeGeo.center();
  const centerBlade = new THREE.Mesh(centerBladeGeo, glowMat);
  centerBlade.position.y = 2.94;
  weapon.add(centerBlade);

  // Outer Curved Barbed Trident Tines
  for (const side of [-1, 1]) {
    const tineShape = new THREE.Shape();
    tineShape.moveTo(0, 0);
    tineShape.quadraticCurveTo(side * 0.14, 0.28, side * 0.06, 0.78);
    tineShape.lineTo(side * -0.04, 0.48);
    tineShape.lineTo(side * -0.09, 0.34);
    tineShape.quadraticCurveTo(side * 0.02, 0.16, 0, 0);

    const tineGeo = new THREE.ExtrudeGeometry(tineShape, {
      depth: 0.03,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    const tine = new THREE.Mesh(tineGeo, goldMat);
    tine.position.set(side * 0.29, 2.48, -0.015);
    weapon.add(tine);

    // Glowing aqua edge filament on each outer tine
    const edgeGlow = new THREE.Mesh(
      buildTaperedCurveGeometry(
        [
          new THREE.Vector3(side * 0.31, 2.55, 0),
          new THREE.Vector3(side * 0.40, 2.84, 0),
          new THREE.Vector3(side * 0.35, 3.24, 0),
        ],
        0.024,
        0.008,
        10,
        6
      ),
      glowMat
    );
    weapon.add(edgeGlow);
  }

  return weapon;
}

function buildZeusThunderbolt(
  goldMat: THREE.Material,
  glowMat: THREE.Material
): THREE.Group {
  const weapon = new THREE.Group();

  // Turned Olympian gold lightning scepter core
  const gripGeo = buildSculptedLimbGeometry(
    [
      [0.01, -0.4],
      [0.08, -0.25],
      [0.045, 0.1],
      [0.045, 1.3],
      [0.09, 1.55],
      [0.05, 2.3],
      [0.01, 2.4],
    ],
    14
  );
  weapon.add(new THREE.Mesh(gripGeo, goldMat));

  // Beveled winged eagle crossguard
  for (const side of [-1, 1]) {
    const wing = new THREE.Shape();
    wing.moveTo(0, 0);
    wing.lineTo(side * 0.38, 0.24);
    wing.lineTo(side * 0.28, 0.05);
    wing.lineTo(side * 0.34, -0.06);
    wing.lineTo(0, -0.14);
    wing.closePath();
    const wingGeo = new THREE.ExtrudeGeometry(wing, {
      depth: 0.03,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    const wingMesh = new THREE.Mesh(wingGeo, goldMat);
    wingMesh.position.set(0, 1.52, -0.015);
    weapon.add(wingMesh);
  }

  // Twin spiraling crystalline plasma arcs coiling around the shaft
  for (let h = 0; h < 2; h++) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const a = t * Math.PI * 3.5 + h * Math.PI;
      const r = 0.09 + Math.sin(t * Math.PI) * 0.11;
      pts.push(new THREE.Vector3(Math.cos(a) * r, 0.25 + t * 2.45, Math.sin(a) * r));
    }
    weapon.add(new THREE.Mesh(buildTaperedCurveGeometry(pts, 0.022, 0.016, 20, 6), glowMat));
  }

  // Forged Jagged Lightning Spearhead (beveled ExtrudeGeometry)
  const boltShape = new THREE.Shape();
  boltShape.moveTo(0, 0);
  boltShape.lineTo(0.15, 0.28);
  boltShape.lineTo(0.05, 0.34);
  boltShape.lineTo(0.18, 0.62);
  boltShape.lineTo(0, 1.18);
  boltShape.lineTo(-0.18, 0.62);
  boltShape.lineTo(-0.05, 0.34);
  boltShape.lineTo(-0.15, 0.28);
  boltShape.closePath();

  const boltGeo = new THREE.ExtrudeGeometry(boltShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.016,
    bevelSegments: 2,
  });
  boltGeo.center();
  const spearhead = new THREE.Mesh(boltGeo, glowMat);
  spearhead.position.y = 2.86;
  weapon.add(spearhead);

  return weapon;
}

function buildHadesBident(
  obsidianMat: THREE.Material,
  goldMat: THREE.Material,
  glowMat: THREE.Material
): THREE.Group {
  const weapon = new THREE.Group();

  const shaftGeo = buildSculptedLimbGeometry(
    [
      [0.01, -0.45],
      [0.09, -0.28],
      [0.044, -0.05],
      [0.048, 1.8],
      [0.095, 2.22],
      [0.05, 2.38],
      [0.01, 2.42],
    ],
    14
  );
  weapon.add(new THREE.Mesh(shaftGeo, obsidianMat));

  // Sweeping gothic crescent twin scythe-blades
  for (const side of [-1, 1]) {
    const forkShape = new THREE.Shape();
    forkShape.moveTo(0, 0);
    forkShape.quadraticCurveTo(side * 0.34, 0.25, side * 0.36, 0.85);
    forkShape.quadraticCurveTo(side * 0.28, 1.15, side * 0.14, 1.34);
    forkShape.quadraticCurveTo(side * 0.22, 0.88, side * 0.15, 0.45);
    forkShape.lineTo(side * 0.04, 0.16);
    forkShape.closePath();

    const forkGeo = new THREE.ExtrudeGeometry(forkShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.014,
      bevelSegments: 2,
    });
    const forkMesh = new THREE.Mesh(forkGeo, obsidianMat);
    forkMesh.position.set(0, 2.15, -0.02);
    weapon.add(forkMesh);

    const glowEdge = new THREE.Mesh(
      buildTaperedCurveGeometry(
        [
          new THREE.Vector3(side * 0.14, 2.32, 0),
          new THREE.Vector3(side * 0.35, 2.75, 0),
          new THREE.Vector3(side * 0.24, 3.25, 0),
          new THREE.Vector3(side * 0.14, 3.48, 0),
        ],
        0.024,
        0.008,
        14,
        6
      ),
      glowMat
    );
    weapon.add(glowEdge);
  }

  // Caged Soul Furnace Core
  const cage = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.022, 8, 18), goldMat);
  cage.position.y = 2.52;
  weapon.add(cage);

  const soulCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 1), glowMat);
  soulCore.position.y = 2.52;
  weapon.add(soulCore);

  return weapon;
}

function buildAresChaosBlade(
  ironMat: THREE.Material,
  bronzeMat: THREE.Material,
  glowMat: THREE.Material
): THREE.Group {
  const sword = new THREE.Group();

  const gripGeo = buildSculptedLimbGeometry(
    [
      [0.01, -0.22],
      [0.075, -0.14],
      [0.036, -0.04],
      [0.042, 0.28],
      [0.07, 0.34],
    ],
    12
  );
  sword.add(new THREE.Mesh(gripGeo, bronzeMat));

  // Curved Spartan Chaos-Blade / Falcata profile (beveled ExtrudeGeometry!)
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.07, 0.32);
  bladeShape.lineTo(0.11, 0.32);
  bladeShape.quadraticCurveTo(0.24, 0.85, 0.27, 1.48); // flaring hooked heavy front
  bladeShape.lineTo(0.05, 1.98); // wicked curved tip
  bladeShape.quadraticCurveTo(-0.06, 1.42, -0.10, 0.92);
  bladeShape.lineTo(-0.04, 0.72);
  bladeShape.lineTo(-0.11, 0.56);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.038,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.018,
    bevelSegments: 3,
  });
  const bladeMesh = new THREE.Mesh(bladeGeo, ironMat);
  bladeMesh.position.z = -0.019;
  bladeMesh.castShadow = true;
  sword.add(bladeMesh);

  // Searing molten magma vein running down the curved fuller
  const magmaVein = new THREE.Mesh(
    buildTaperedCurveGeometry(
      [
        new THREE.Vector3(0.03, 0.42, 0),
        new THREE.Vector3(0.11, 0.92, 0),
        new THREE.Vector3(0.16, 1.42, 0),
        new THREE.Vector3(0.06, 1.88, 0),
      ],
      0.032,
      0.012,
      14,
      6
    ),
    glowMat
  );
  sword.add(magmaVein);

  // Ornate swept bronze crossguard
  const guard = new THREE.Mesh(
    buildTaperedCurveGeometry(
      [
        new THREE.Vector3(-0.24, 0.28, 0),
        new THREE.Vector3(0, 0.35, 0),
        new THREE.Vector3(0.26, 0.26, 0),
      ],
      0.042,
      0.03,
      10,
      8
    ),
    bronzeMat
  );
  sword.add(guard);

  return sword;
}

// --- SHARED SCULPTED ANATOMY CACHE (ZERO REDUNDANT ALLOCATIONS) ---
let cachedCuirassGeo: THREE.BufferGeometry | null = null;
let cachedThighGeo: THREE.BufferGeometry | null = null;
let cachedGreaveGeo: THREE.BufferGeometry | null = null;
let cachedSabatonGeo: THREE.BufferGeometry | null = null;
let cachedUpperArmGeo: THREE.BufferGeometry | null = null;
let cachedBracerGeo: THREE.BufferGeometry | null = null;
let cachedHeadGeo: THREE.BufferGeometry | null = null;

function getSharedAnatomy() {
  if (!cachedCuirassGeo) {
    cachedCuirassGeo = buildSculptedCuirassGeometry();
    cachedThighGeo = buildSculptedLimbGeometry([
      [0.01, 0.0],
      [0.145, -0.04],
      [0.155, -0.18], // quad fullness
      [0.132, -0.38],
      [0.105, -0.54], // knee taper
    ]);
    cachedGreaveGeo = buildSculptedLimbGeometry([
      [0.105, 0.0],
      [0.125, -0.14], // sculpted calf contour
      [0.112, -0.30],
      [0.082, -0.48], // slender ankle
      [0.095, -0.54],
    ]);
    cachedSabatonGeo = buildSculptedSabatonGeometry();
    cachedUpperArmGeo = buildSculptedLimbGeometry([
      [0.01, 0.0],
      [0.125, -0.05], // deltoid
      [0.118, -0.22], // bicep
      [0.092, -0.44], // elbow
    ]);
    cachedBracerGeo = buildSculptedLimbGeometry([
      [0.095, 0.0],
      [0.11, -0.12], // armored vambrace swell
      [0.085, -0.34],
      [0.072, -0.42], // wrist
    ]);
    cachedHeadGeo = buildSculptedHeadGeometry();
  }
  return {
    cuirass: cachedCuirassGeo,
    thigh: cachedThighGeo!,
    greave: cachedGreaveGeo!,
    sabaton: cachedSabatonGeo!,
    upperArm: cachedUpperArmGeo!,
    bracer: cachedBracerGeo!,
    head: cachedHeadGeo!,
  };
}

export function createGodRig(
  godId: GodId,
  textures: ProceduralTextures
): ArticulatedGodRig {
  const def = GODS[godId];
  const anatomy = getSharedAnatomy();
  const root = new THREE.Group();

  // Soft dark radial contact shadow flush on floor
  root.add(makeContactShadow(textures.contactShadow, 1.38));

  // Refined delicate golden-elemental ground sigil ring
  const auraMat = new THREE.MeshBasicMaterial({
    color: def.glowHex,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const auraRing = new THREE.Mesh(new THREE.RingGeometry(1.02, 1.12, 48), auraMat);
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.032;
  root.add(auraRing);

  // High-Craft Physical PBR Materials with hammered bump, roughness maps & fabric sheen
  const armorMat = new THREE.MeshPhysicalMaterial({
    color: def.armorMetalHex,
    metalness: 0.82,
    roughness: 0.38,
    bumpMap: textures.armorBump,
    bumpScale: 0.036,
    roughnessMap: textures.armorRoughness,
    clearcoat: 0.14,
    clearcoatRoughness: 0.35,
    envMapIntensity: 1.28,
  });

  const trimMat = new THREE.MeshPhysicalMaterial({
    color: def.armorTrimHex,
    metalness: 0.90,
    roughness: 0.28,
    bumpMap: textures.armorBump,
    bumpScale: 0.024,
    clearcoat: 0.22,
    clearcoatRoughness: 0.25,
    envMapIntensity: 1.4,
  });

  const clothMat = new THREE.MeshPhysicalMaterial({
    color: def.capeHex,
    metalness: 0.04,
    roughness: 0.88,
    bumpMap: textures.clothBump,
    bumpScale: 0.028,
    sheen: 0.75,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(def.armorTrimHex),
    side: THREE.DoubleSide,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x221a15,
    metalness: 0.12,
    roughness: 0.78,
    bumpMap: textures.clothBump,
    bumpScale: 0.022,
  });

  const skinMat = new THREE.MeshStandardMaterial({
    color: godId === 'hades' ? 0x3b3e4a : 0x8e6750,
    metalness: 0.08,
    roughness: 0.66,
  });

  const faceShadowMat = new THREE.MeshStandardMaterial({
    color: godId === 'hades' ? 0x16141e : 0x3a2a22,
    metalness: 0.18,
    roughness: 0.62,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: def.glowHex,
    emissive: def.glowHex,
    emissiveIntensity: 2.3,
    metalness: 0.15,
    roughness: 0.14,
  });

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // --- SCULPTED ANATOMICAL LEGS (Pivoted at hip y = 1.12) ---
  const createLeg = (side: number) => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.21, 1.12, 0);

    const thigh = new THREE.Mesh(anatomy.thigh, leatherMat);
    thigh.castShadow = true;
    leg.add(thigh);

    // Sculpted bronze thigh cuisse plate
    const cuisse = new THREE.Mesh(
      new THREE.CylinderGeometry(0.152, 0.125, 0.34, 16, 1, true, -Math.PI * 0.45, Math.PI * 0.9),
      armorMat
    );
    cuisse.position.set(0, -0.26, 0.01);
    leg.add(cuisse);

    // Curved Greek greave (shin armor)
    const greave = new THREE.Mesh(anatomy.greave, armorMat);
    greave.position.y = -0.52;
    greave.castShadow = true;
    leg.add(greave);

    // Sculpted winged knee cop (poleyn)
    const kneeShape = new THREE.Shape();
    kneeShape.moveTo(0, 0.11);
    kneeShape.quadraticCurveTo(0.11, 0.04, 0.075, -0.09);
    kneeShape.lineTo(0, -0.12);
    kneeShape.lineTo(-0.075, -0.09);
    kneeShape.quadraticCurveTo(-0.11, 0.04, 0, 0.11);
    const kneeGeo = new THREE.ExtrudeGeometry(kneeShape, {
      depth: 0.035,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    const knee = new THREE.Mesh(kneeGeo, trimMat);
    knee.position.set(0, -0.53, 0.105);
    leg.add(knee);

    // Sleek dark-armored Greek sabaton boot with thin gilded ankle guard
    const boot = new THREE.Mesh(anatomy.sabaton, armorMat);
    boot.scale.set(0.92, 0.82, 0.95);
    boot.position.set(0, -1.0, 0.01);
    boot.castShadow = true;
    leg.add(boot);

    const ankleRing = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.016, 8, 16), trimMat);
    ankleRing.rotation.x = Math.PI / 2;
    ankleRing.position.set(0, -0.95, 0.0);
    leg.add(ankleRing);

    return leg;
  };

  const leftLeg = createLeg(-1);
  const rightLeg = createLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // --- SCULPTED HEROIC TORSO & LAYERED PTERUGES BATTLE SKIRT ---
  const torso = new THREE.Group();
  torso.position.y = 1.12;
  bodyPivot.add(torso);

  // Anatomical sculpted bronze breastplate
  const cuirass = new THREE.Mesh(anatomy.cuirass, armorMat);
  cuirass.castShadow = true;
  torso.add(cuirass);

  // Ornate heavy sculpted war-belt + gilded front medallion clasp
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.062, 10, 24), trimMat);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1.12, 0.78, 1);
  belt.position.y = 0.06;
  torso.add(belt);

  const beltBuckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 1), trimMat);
  beltBuckle.position.set(0, 0.06, 0.27);
  beltBuckle.scale.set(1.0, 1.15, 0.45);
  torso.add(beltBuckle);

  // 12 individual layered Greek Pteruges battle-skirt strips (replaces the Roblox cone skirt!)
  const stripShape = new THREE.Shape();
  stripShape.moveTo(-0.055, 0);
  stripShape.lineTo(0.055, 0);
  stripShape.lineTo(0.068, -0.42);
  stripShape.lineTo(0, -0.48);
  stripShape.lineTo(-0.068, -0.42);
  stripShape.closePath();
  const stripGeo = new THREE.ExtrudeGeometry(stripShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 1,
  });

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const strip = new THREE.Mesh(stripGeo, i % 2 === 0 ? leatherMat : clothMat);
    strip.position.set(Math.sin(a) * 0.34, 0.03, Math.cos(a) * 0.24);
    strip.rotation.y = a;
    strip.rotation.x = -0.14;
    strip.castShadow = true;
    torso.add(strip);

    // Gold stud tip on front & side pteruges
    const tipStud = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), trimMat);
    tipStud.position.set(0, -0.41, 0.02);
    strip.add(tipStud);
  }

  // Front draped royal tabard sash between legs
  const tabardGeo = new THREE.PlaneGeometry(0.24, 0.68, 2, 5);
  const tPos = tabardGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const ty = tPos.getY(i);
    const ratio = (0.34 - ty) / 0.68;
    tPos.setZ(i, Math.sin(ratio * Math.PI) * 0.04 + ratio * 0.05);
  }
  tabardGeo.computeVertexNormals();
  const tabard = new THREE.Mesh(tabardGeo, clothMat);
  tabard.position.set(0, -0.31, 0.27);
  torso.add(tabard);

  // Sculpted high Olympian gorget collar + chest sigil emblem
  const gorget = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.052, 10, 24), trimMat);
  gorget.rotation.x = Math.PI / 2;
  gorget.position.y = 0.94;
  torso.add(gorget);

  // Curved diagonal warrior baldric strap fitted tightly to the cuirass
  const baldricCurve = buildTaperedCurveGeometry(
    [
      new THREE.Vector3(-0.36, 0.88, 0.14),
      new THREE.Vector3(-0.08, 0.54, 0.31),
      new THREE.Vector3(0.26, 0.16, 0.24),
    ],
    0.042,
    0.038,
    12,
    8
  );
  torso.add(new THREE.Mesh(baldricCurve, trimMat));

  // Recessed glowing chest sigil crystal framed by beveled bronze wings
  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 1), glowMat);
  chestCore.position.set(0, 0.64, 0.325);
  chestCore.scale.set(0.85, 1.3, 0.42);
  torso.add(chestCore);

  // --- SCULPTED LAYERED CURVED PAULDRONS (LAMINATED BRONZE SHELLS) ---
  for (const side of [-1, 1]) {
    const pGroup = new THREE.Group();
    pGroup.position.set(side * 0.50, 0.84, 0);
    pGroup.rotation.z = side * -0.28;

    // Upper sculpted curved bronze dome shell (sleek angular Greek profile, not puffy ball!)
    const upperShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.46),
      trimMat
    );
    upperShell.scale.set(1.22, 0.58, 0.96);
    upperShell.castShadow = true;
    pGroup.add(upperShell);

    // Lower laminated overlapping plate
    const lowerShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.44),
      armorMat
    );
    lowerShell.position.set(side * 0.07, -0.12, 0);
    lowerShell.scale.set(1.14, 0.56, 0.90);
    pGroup.add(lowerShell);

    // Swept sculptural ornamental pauldron fin (curved ExtrudeGeometry, NOT a cone!)
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.quadraticCurveTo(side * 0.18, 0.18, side * 0.24, 0.34);
    finShape.quadraticCurveTo(side * 0.06, 0.24, side * -0.06, 0.08);
    finShape.closePath();
    const finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    const fin = new THREE.Mesh(finGeo, godId === 'zeus' || godId === 'poseidon' ? trimMat : glowMat);
    fin.position.set(side * 0.04, 0.08, -0.012);
    pGroup.add(fin);

    // Cloak shoulder clasp brooch
    const clasp = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 1), trimMat);
    clasp.position.set(side * -0.16, 0.08, 0.18);
    pGroup.add(clasp);

    torso.add(pGroup);
  }

  // --- FLOWING SCULPTED HERO CAPE WITH DYNAMIC CLOTH WAVE FOLDS ---
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 0.88, -0.25);
  torso.add(capePivot);

  const capeGeo = new THREE.PlaneGeometry(0.98, 1.72, 10, 14);
  const cPos = capeGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const y = cPos.getY(i);
    const t = (0.86 - y) / 1.72; // 0 at shoulders, 1 at hem
    const spread = 0.62 + t * 0.68;
    const pleat = Math.sin(x * 11.5) * 0.055 * t;
    const arch = -Math.sin(t * Math.PI) * 0.16 - t * 0.26;
    cPos.setXYZ(i, x * spread, y - Math.abs(x) * 0.12 * t, arch + pleat);
  }
  capeGeo.computeVertexNormals();
  const capeBasePositions = new Float32Array(cPos.array);

  const capeMesh = new THREE.Mesh(capeGeo, clothMat);
  capeMesh.position.y = -0.86;
  capeMesh.castShadow = true;
  capePivot.add(capeMesh);

  // --- FLOATING ELEMENTAL RELIC HALO BEHIND SHOULDERS ---
  const relicHalo = new THREE.Group();
  relicHalo.position.set(0, 0.92, -0.34);
  torso.add(relicHalo);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const shard = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.016, 6, 16, Math.PI * 0.42),
      i === 0 ? glowMat : trimMat
    );
    shard.rotation.z = a;
    relicHalo.add(shard);
  }

  // --- SCULPTED CLASSICAL HEAD, HELM & DIVINE BEARD ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.98, 0.02);
  torso.add(headGroup);

  const neck = new THREE.Mesh(
    buildSculptedLimbGeometry(
      [
        [0.145, -0.04],
        [0.115, 0.08],
        [0.11, 0.16],
      ],
      14
    ),
    skinMat
  );
  headGroup.add(neck);

  const headMesh = new THREE.Mesh(anatomy.head, faceShadowMat);
  headMesh.position.y = 0.08;
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Sculpted Fierce Glowing Mythic Eyes recessed beneath a war-helm brow visor
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.02, 0.03), glowMat);
    eye.position.set(side * 0.062, 0.305, 0.175);
    eye.rotation.z = side * -0.16;
    headGroup.add(eye);
  }

  const hairColor = godId === 'zeus' ? 0xcfd6e2 : 0x1b242e;
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairColor,
    roughness: 0.76,
    metalness: 0.16,
    bumpMap: textures.clothBump,
    bumpScale: 0.03,
  });

  if (godId === 'poseidon' || godId === 'zeus') {
    // Full sculpted classical armored helm dome + cheek guards framing shadowed mythic eyes!
    const helmDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.215, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      godId === 'poseidon' ? armorMat : trimMat
    );
    helmDome.position.y = 0.34;
    headGroup.add(helmDome);

    // Sculpted bronze brow guard & nasal ridge
    const browRidge = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.028, 8, 20, Math.PI), trimMat);
    browRidge.position.set(0, 0.34, 0.04);
    browRidge.rotation.x = 0.38;
    headGroup.add(browRidge);

    const noseBar = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.14, 0.045), trimMat);
    noseBar.position.set(0, 0.29, 0.185);
    headGroup.add(noseBar);

    for (const side of [-1, 1]) {
      const cheekGuard = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.18, 0.14), trimMat);
      cheekGuard.position.set(side * 0.165, 0.24, 0.08);
      cheekGuard.rotation.y = side * 0.32;
      headGroup.add(cheekGuard);
    }

    // Layered sculpted bronze-and-hair Sea/Sky-King beard cascade
    const beardCore = new THREE.Mesh(
      buildSculptedLimbGeometry([
        [0.01, -0.14],
        [0.08, -0.04],
        [0.14, 0.12],
        [0.16, 0.22],
      ], 14),
      hairMat
    );
    beardCore.scale.set(0.95, 1.0, 0.72);
    beardCore.position.set(0, 0.02, 0.09);
    headGroup.add(beardCore);

    // Sculpted flowing mane locks behind the helm
    for (let m = -2; m <= 2; m++) {
      const maneGeo = buildTaperedCurveGeometry(
        [
          new THREE.Vector3(m * 0.075, 0.38, -0.08),
          new THREE.Vector3(m * 0.10, 0.18, -0.21),
          new THREE.Vector3(m * 0.11, -0.02, -0.15),
        ],
        0.056,
        0.016,
        10,
        7
      );
      headGroup.add(new THREE.Mesh(maneGeo, hairMat));
    }
  }

  if (godId === 'poseidon') {
    // Sculpted Sea-King Circlet & Curved Beveled Ocean-Wave Crown Crest
    const helmBand = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.026, 10, 24), trimMat);
    helmBand.rotation.x = Math.PI / 2;
    helmBand.position.y = 0.41;
    headGroup.add(helmBand);

    const browArch = new THREE.Mesh(
      new THREE.TorusGeometry(0.185, 0.024, 8, 18, Math.PI),
      trimMat
    );
    browArch.position.set(0, 0.36, 0.04);
    browArch.rotation.x = 0.42;
    headGroup.add(browArch);

    // 5 sculpted curved wave-crest tines
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.42;
      const h = 0.24 - Math.abs(i) * 0.045;
      const tineGeo = buildTaperedCurveGeometry(
        [
          new THREE.Vector3(Math.sin(a) * 0.19, 0.41, Math.cos(a) * 0.19),
          new THREE.Vector3(Math.sin(a) * 0.23, 0.41 + h * 0.6, Math.cos(a) * 0.21),
          new THREE.Vector3(Math.sin(a) * 0.17, 0.41 + h, Math.cos(a) * 0.16),
        ],
        0.028,
        0.005,
        10,
        6
      );
      headGroup.add(new THREE.Mesh(tineGeo, i === 0 ? glowMat : trimMat));
    }
  } else if (godId === 'zeus') {
    // Beveled Golden Eagle-Wing Diadem Crown
    const diadem = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.024, 10, 24), trimMat);
    diadem.rotation.x = Math.PI / 2;
    diadem.position.y = 0.42;
    headGroup.add(diadem);

    for (const side of [-1, 1]) {
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0);
      wingShape.quadraticCurveTo(0.12, 0.12, 0.26, 0.18);
      wingShape.lineTo(0.18, 0.05);
      wingShape.lineTo(0.22, -0.02);
      wingShape.lineTo(0.02, -0.06);
      wingShape.closePath();
      const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.006,
        bevelSegments: 2,
      });
      const wMesh = new THREE.Mesh(wingGeo, trimMat);
      wMesh.position.set(side * 0.19, 0.42, 0.02);
      wMesh.rotation.y = side > 0 ? Math.PI * 0.55 : Math.PI * 0.45;
      if (side < 0) wMesh.scale.x = -1;
      headGroup.add(wMesh);
    }

    const stormGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 1), glowMat);
    stormGem.position.set(0, 0.46, 0.19);
    stormGem.scale.set(0.6, 1.4, 0.5);
    headGroup.add(stormGem);
  } else if (godId === 'hades') {
    // Sculpted Gothic Obsidian Underworld Crown-Helm + Curved Sweeping Demon-Lord Horns
    const helmDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.65),
      armorMat
    );
    helmDome.position.y = 0.34;
    headGroup.add(helmDome);

    // Sweeping curved dark-bronze horns via CatmullRomCurve3
    for (const side of [-1, 1]) {
      const hornGeo = buildTaperedCurveGeometry(
        [
          new THREE.Vector3(side * 0.17, 0.42, 0.04),
          new THREE.Vector3(side * 0.34, 0.56, -0.04),
          new THREE.Vector3(side * 0.30, 0.78, -0.18),
          new THREE.Vector3(side * 0.16, 0.92, -0.12),
        ],
        0.046,
        0.006,
        16,
        8
      );
      headGroup.add(new THREE.Mesh(hornGeo, trimMat));
    }

    // Shadow crown spikes
    const crownRim = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.022, 8, 20), trimMat);
    crownRim.rotation.x = Math.PI / 2;
    crownRim.position.y = 0.40;
    headGroup.add(crownRim);
  } else {
    // Ares Authentic Sculpted Corinthian Spartan War Helm + Curved Sweeping Horsehair Plume
    const helmDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.215, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      trimMat
    );
    helmDome.position.y = 0.35;
    headGroup.add(helmDome);

    // Sculpted cheek guards framing the T-visor
    for (const side of [-1, 1]) {
      const cheekShape = new THREE.Shape();
      cheekShape.moveTo(0, 0.14);
      cheekShape.lineTo(0.14, 0.12);
      cheekShape.quadraticCurveTo(0.12, -0.08, 0.04, -0.14);
      cheekShape.lineTo(0, -0.08);
      cheekShape.closePath();
      const cheekGeo = new THREE.ExtrudeGeometry(cheekShape, {
        depth: 0.022,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 2,
      });
      const cheek = new THREE.Mesh(cheekGeo, trimMat);
      cheek.position.set(side * 0.16, 0.24, 0.02);
      cheek.rotation.y = side * -1.15;
      headGroup.add(cheek);
    }

    // Nasal bar
    const nasal = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.18, 0.045), trimMat);
    nasal.position.set(0, 0.27, 0.195);
    headGroup.add(nasal);

    // Sweeping sculpted Corinthian Horsehair Crest Plume (beveled ExtrudeGeometry arch!)
    const crestShape = new THREE.Shape();
    crestShape.absarc(0, 0, 0.36, -0.45, Math.PI * 1.08, false);
    crestShape.absarc(0, 0, 0.22, Math.PI * 1.08, -0.45, true);
    crestShape.closePath();
    const crestGeo = new THREE.ExtrudeGeometry(crestShape, {
      depth: 0.048,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    const crest = new THREE.Mesh(crestGeo, glowMat);
    crest.rotation.y = Math.PI / 2;
    crest.position.set(-0.024, 0.38, -0.02);
    headGroup.add(crest);
  }

  // --- SCULPTED ARTICULATED ARMS & GAUNTLETS ---
  const createArm = (side: number) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.49, 0.80, 0);

    const upper = new THREE.Mesh(anatomy.upperArm, skinMat);
    upper.castShadow = true;
    arm.add(upper);

    // Sculpted bronze bicep armlet
    const armlet = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.022, 8, 16), trimMat);
    armlet.rotation.x = Math.PI / 2;
    armlet.position.y = -0.22;
    arm.add(armlet);

    const bracer = new THREE.Mesh(anatomy.bracer, armorMat);
    bracer.position.y = -0.42;
    bracer.castShadow = true;
    arm.add(bracer);

    // Sculpted curved gauntlet hand (not a square box!)
    const gauntlet = new THREE.Mesh(new THREE.IcosahedronGeometry(0.088, 1), trimMat);
    gauntlet.scale.set(0.9, 1.15, 1.1);
    gauntlet.position.y = -0.84;
    arm.add(gauntlet);

    return arm;
  };

  const leftArm = createArm(-1);
  const rightArm = createArm(1);
  torso.add(leftArm, rightArm);

  // Attach Masterwork Forged Weapon(s)
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.84, 0.1);
  weaponPivot.rotation.x = Math.PI * 0.42;
  rightArm.add(weaponPivot);

  if (godId === 'poseidon') {
    weaponPivot.add(buildPoseidonTrident(armorMat, trimMat, glowMat));
  } else if (godId === 'zeus') {
    weaponPivot.add(buildZeusThunderbolt(trimMat, glowMat));
  } else if (godId === 'hades') {
    weaponPivot.add(buildHadesBident(armorMat, trimMat, glowMat));
  } else {
    weaponPivot.add(buildAresChaosBlade(armorMat, trimMat, glowMat));
    const offhandPivot = new THREE.Group();
    offhandPivot.position.set(0, -0.84, 0.1);
    offhandPivot.rotation.x = Math.PI * 0.42;
    offhandPivot.add(buildAresChaosBlade(armorMat, trimMat, glowMat));
    leftArm.add(offhandPivot);
  }

  return {
    root,
    bodyPivot,
    torso,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    capePivot,
    capeGeo,
    capeBasePositions,
    weaponPivot,
    relicHalo,
    auraRing,
    emissiveMaterials: [glowMat],
    armorMaterials: [armorMat, trimMat],
    godId,
    stridePhase: 0,
    animTime: Math.random() * 10,
  };
}

export function animateGodRig(
  rig: ArticulatedGodRig,
  dt: number,
  speed: number,
  actionAnim: string,
  actionTimer: number,
  comboStep: number,
  isShowcase = false
): void {
  rig.animTime += dt;
  const t = rig.animTime;

  rig.auraRing.rotation.z += dt * 0.65;
  rig.relicHalo.rotation.z += dt * 0.85;

  // Dynamic cloth wind billowing across cape vertices
  const posAttr = rig.capeGeo.attributes.position;
  const base = rig.capeBasePositions;
  const moveFactor = Math.min(1, speed / 7.5);
  const windAmp = 0.055 + moveFactor * 0.11;
  const windFreq = 4.2 + moveFactor * 4.5;
  for (let i = 0; i < posAttr.count; i++) {
    const bx = base[i * 3];
    const by = base[i * 3 + 1];
    const bz = base[i * 3 + 2];
    const factor = Math.max(0, (0.86 - by) / 1.72);
    const wave = Math.sin(t * windFreq + by * 3.8 + bx * 2.4) * windAmp * factor * factor;
    posAttr.setZ(i, bz + wave);
  }
  posAttr.needsUpdate = true;

  if (actionAnim === 'dead') {
    rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, -Math.PI * 0.48, 8, dt);
    rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, 0.22, 8, dt);
    return;
  }

  rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0, 10, dt);

  // Distance-synced athletic stride cycle
  rig.stridePhase += speed * dt * 1.15;
  const legSwing = Math.sin(rig.stridePhase) * 0.68 * moveFactor;
  const runBob = Math.abs(Math.cos(rig.stridePhase)) * 0.1 * moveFactor;
  const idleBreath = Math.sin(t * 2.2) * 0.03;

  rig.bodyPivot.position.y = THREE.MathUtils.damp(
    rig.bodyPivot.position.y,
    runBob + idleBreath,
    14,
    dt
  );

  rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, legSwing, 16, dt);
  rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -legSwing, 16, dt);

  const capeTarget = 0.16 + moveFactor * 0.56 + Math.sin(t * 4.5) * (0.04 + moveFactor * 0.1);
  rig.capePivot.rotation.x = THREE.MathUtils.damp(rig.capePivot.rotation.x, capeTarget, 10, dt);

  let targetTorsoY = 0;
  let targetTorsoX = moveFactor * 0.15;
  let targetRightArmX = -0.34 + -legSwing * 0.62;
  let targetRightArmZ = -0.16;
  let targetLeftArmX = -0.24 + legSwing * 0.62;
  let targetLeftArmZ = 0.16;

  if (isShowcase) {
    // Regal heroic Greek contrapposto battle stance with weapon held cleanly outward!
    targetTorsoY = -0.16 + Math.sin(t * 0.75) * 0.06;
    targetRightArmX = -0.34 + Math.sin(t * 1.6) * 0.05;
    targetRightArmZ = -0.44;
    targetLeftArmX = -0.22 - Math.sin(t * 1.6) * 0.04;
    targetLeftArmZ = 0.26;
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -0.12, 8, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0.12, 8, dt);
  } else if (actionAnim === 'primary' && actionTimer > 0) {
    const p = Math.min(1, Math.max(0, 1 - actionTimer / 0.36));
    const swing = Math.sin(p * Math.PI);
    if (comboStep === 0) {
      targetTorsoY = -0.78 + p * 1.7;
      targetRightArmX = -1.65;
      targetRightArmZ = -1.25 + p * 2.3;
      targetLeftArmX = -0.55;
    } else if (comboStep === 1) {
      targetTorsoY = 0.88 - p * 1.8;
      targetRightArmX = -1.45 - swing * 0.45;
      targetRightArmZ = 0.92 - p * 2.15;
      targetLeftArmX = -1.15 * swing;
    } else {
      targetTorsoY = p * Math.PI * 2;
      targetRightArmX = -1.55;
      targetRightArmZ = -1.38;
      targetLeftArmX = -1.55;
      targetLeftArmZ = 1.38;
    }
  } else if (actionAnim === 'q' && actionTimer > 0) {
    targetTorsoX = 0.34;
    targetRightArmX = -1.95;
    targetRightArmZ = -0.1;
    targetLeftArmX = -1.1;
  } else if (actionAnim === 'e' && actionTimer > 0) {
    const p = Math.min(1, Math.max(0, 1 - actionTimer / 0.55));
    targetTorsoX = p < 0.4 ? -0.25 : 0.42;
    targetRightArmX = p < 0.4 ? -2.75 : -0.75;
    targetLeftArmX = p < 0.4 ? -2.45 : -0.65;
    if (rig.godId === 'ares') {
      rig.bodyPivot.position.y += Math.sin(p * Math.PI) * 2.1;
    }
  } else if (actionAnim === 'r' && actionTimer > 0) {
    const p = Math.min(1, Math.max(0, 1 - actionTimer / 1.0));
    rig.bodyPivot.position.y += Math.sin(p * Math.PI) * 1.45;
    targetTorsoY = p * Math.PI * 2;
    targetRightArmX = -2.85;
    targetRightArmZ = -0.65;
    targetLeftArmX = -2.65;
    targetLeftArmZ = 0.65;
  } else if (actionAnim === 'dash' && actionTimer > 0) {
    targetTorsoX = 0.52;
    targetRightArmX = 0.65;
    targetLeftArmX = 0.65;
  }

  rig.torso.rotation.y = THREE.MathUtils.damp(rig.torso.rotation.y, targetTorsoY, 18, dt);
  rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, targetTorsoX, 16, dt);
  rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetRightArmX, 22, dt);
  rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, targetRightArmZ, 22, dt);
  rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, targetLeftArmX, 20, dt);
  rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, targetLeftArmZ, 20, dt);
}

// --- SCULPTED MYTHIC ENEMIES & COLOSSUS OF KRONOS (ZERO ROBLOX BLOCKS!) ---

export function createEnemyRig(
  archetype: EnemyArchetype,
  textures: ProceduralTextures
): ArticulatedEnemyRig {
  const anatomy = getSharedAnatomy();
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const materials: THREE.MeshStandardMaterial[] = [];
  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  let leftLeg: THREE.Group | undefined;
  let rightLeg: THREE.Group | undefined;
  let leftWing: THREE.Group | undefined;
  let rightWing: THREE.Group | undefined;
  let orbitRing: THREE.Group | undefined;
  let coreMesh: THREE.Mesh;

  if (archetype === 'colossus') {
    // --- TOWERING 7.2M SCULPTED BRONZE & VOLCANIC TITAN: COLOSSUS OF KRONOS ---
    root.add(makeContactShadow(textures.contactShadow, 4.1));

    const titanBronze = new THREE.MeshPhysicalMaterial({
      color: 0x4c382a,
      metalness: 0.88,
      roughness: 0.34,
      bumpMap: textures.armorBump,
      bumpScale: 0.045,
      roughnessMap: textures.armorRoughness,
      envMapIntensity: 1.5,
    });
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x1b1920,
      map: textures.basaltMap,
      bumpMap: textures.basaltBump,
      bumpScale: 0.14,
      metalness: 0.3,
      roughness: 0.72,
    });
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9a24b,
      metalness: 0.94,
      roughness: 0.22,
      bumpMap: textures.armorBump,
      bumpScale: 0.02,
      envMapIntensity: 1.6,
    });
    const magmaMat = new THREE.MeshStandardMaterial({
      color: 0xff621a,
      emissive: 0xff4500,
      emissiveIntensity: 2.8,
      roughness: 0.2,
    });
    materials.push(titanBronze, obsidianMat, goldMat, magmaMat);

    // Sculpted titanic legs using scaled anatomical meshes
    const buildTitanLeg = (s: number) => {
      const leg = new THREE.Group();
      leg.position.set(s * 0.92, 2.55, 0);
      const t = new THREE.Mesh(anatomy.thigh, obsidianMat);
      t.scale.set(2.4, 2.35, 2.4);
      t.castShadow = true;
      leg.add(t);
      const g = new THREE.Mesh(anatomy.greave, titanBronze);
      g.position.y = -1.25;
      g.scale.set(2.55, 2.45, 2.55);
      g.castShadow = true;
      leg.add(g);
      const knee = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 1), goldMat);
      knee.position.set(0, -1.25, 0.38);
      knee.scale.set(1, 1.35, 0.65);
      leg.add(knee);
      const boot = new THREE.Mesh(anatomy.sabaton, titanBronze);
      boot.position.set(0, -2.35, 0.06);
      boot.scale.set(2.6, 2.1, 2.5);
      leg.add(boot);
      return leg;
    };
    leftLeg = buildTitanLeg(-1);
    rightLeg = buildTitanLeg(1);
    bodyPivot.add(leftLeg, rightLeg);

    // Sculpted Colossal Cuirass & Molten Ribcage Furnace
    const torsoMesh = new THREE.Mesh(anatomy.cuirass, obsidianMat);
    torsoMesh.position.y = 2.52;
    torsoMesh.scale.set(3.2, 2.85, 3.0);
    torsoMesh.castShadow = true;
    bodyPivot.add(torsoMesh);

    // Sculpted bronze furnace ribs cradling the pulsing magma heart
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(1.18 - r * 0.14, 0.11, 8, 22, Math.PI * 1.15),
        goldMat
      );
      rib.position.set(0, 4.35 - r * 0.42, 0.25);
      rib.rotation.x = Math.PI / 2 + 0.12;
      rib.rotation.z = -Math.PI * 0.075;
      bodyPivot.add(rib);
    }

    coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.66, 2), magmaMat);
    coreMesh.position.set(0, 4.15, 0.92);
    bodyPivot.add(coreMesh);

    // Layered battle pteruges plates around Kronos's waist
    const beltRing = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.16, 10, 24), goldMat);
    beltRing.rotation.x = Math.PI / 2;
    beltRing.position.y = 2.68;
    bodyPivot.add(beltRing);

    // Sculpted Monumental Bearded Greek Titan Head + Curved Bull/Kronos Horns
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 5.28, 0.12);
    bodyPivot.add(headPivot);

    const titanHead = new THREE.Mesh(anatomy.head, titanBronze);
    titanHead.scale.set(2.35, 2.35, 2.35);
    titanHead.castShadow = true;
    headPivot.add(titanHead);

    // Blazing molten crown eyes & brow
    const brow = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.08, 8, 18, Math.PI), goldMat);
    brow.position.set(0, 0.72, 0.12);
    brow.rotation.x = 0.35;
    headPivot.add(brow);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), magmaMat);
      eye.scale.set(1.6, 0.5, 0.8);
      eye.position.set(s * 0.18, 0.66, 0.44);
      headPivot.add(eye);

      // Sweeping massive curved Titan horns (TubeGeometry!)
      const horn = new THREE.Mesh(
        buildTaperedCurveGeometry(
          [
            new THREE.Vector3(s * 0.42, 0.88, 0),
            new THREE.Vector3(s * 1.15, 1.25, 0.18),
            new THREE.Vector3(s * 1.38, 2.05, 0.42),
            new THREE.Vector3(s * 0.96, 2.55, 0.56),
          ],
          0.18,
          0.025,
          18,
          10
        ),
        goldMat
      );
      headPivot.add(horn);
    }

    // Layered Curved Titanic Pauldrons
    for (const s of [-1, 1]) {
      const pShell = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
        titanBronze
      );
      pShell.position.set(s * 1.88, 4.92, 0);
      pShell.rotation.z = s * -0.38;
      pShell.scale.set(1.15, 0.82, 1.05);
      pShell.castShadow = true;
      bodyPivot.add(pShell);

      const pTrim = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.08, 8, 22), goldMat);
      pTrim.position.set(s * 1.92, 4.82, 0);
      pTrim.rotation.x = Math.PI / 2;
      pTrim.rotation.y = s * 0.38;
      bodyPivot.add(pTrim);
    }

    // Floating Orbiting Celestial Kronos Rune Wheel behind Titan's back!
    orbitRing = new THREE.Group();
    orbitRing.position.set(0, 4.85, -1.15);
    const kronosWheel = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.085, 8, 36), goldMat);
    orbitRing.add(kronosWheel);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), magmaMat);
      spoke.position.set(Math.cos(a) * 2.15, Math.sin(a) * 2.15, 0);
      orbitRing.add(spoke);
    }
    bodyPivot.add(orbitRing);

    // Sculpted Titanic Arms + Forged Obsidian & Magma Greatsword of Kronos
    leftArm.position.set(-1.95, 4.78, 0);
    rightArm.position.set(1.95, 4.78, 0);

    for (const arm of [leftArm, rightArm]) {
      const up = new THREE.Mesh(anatomy.upperArm, obsidianMat);
      up.scale.set(2.5, 2.55, 2.5);
      up.castShadow = true;
      arm.add(up);
      const br = new THREE.Mesh(anatomy.bracer, titanBronze);
      br.position.y = -1.12;
      br.scale.set(2.7, 2.7, 2.7);
      br.castShadow = true;
      arm.add(br);
      const fist = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), goldMat);
      fist.position.y = -2.35;
      arm.add(fist);
    }

    // Colossal Beveled Greatsword of Kronos (ExtrudeGeometry)
    const gsShape = new THREE.Shape();
    gsShape.moveTo(-0.22, 0);
    gsShape.lineTo(0.22, 0);
    gsShape.lineTo(0.38, 2.85);
    gsShape.lineTo(0, 4.35);
    gsShape.lineTo(-0.38, 2.85);
    gsShape.closePath();
    const gsGeo = new THREE.ExtrudeGeometry(gsShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    const gsHolder = new THREE.Group();
    gsHolder.position.set(0, -2.35, 0.25);
    gsHolder.rotation.x = Math.PI * 0.42;

    const gsBlade = new THREE.Mesh(gsGeo, obsidianMat);
    gsBlade.position.z = -0.07;
    gsHolder.add(gsBlade);

    const gsMagma = new THREE.Mesh(
      buildTaperedCurveGeometry(
        [
          new THREE.Vector3(0, 0.2, 0),
          new THREE.Vector3(0, 2.5, 0),
          new THREE.Vector3(0, 4.05, 0),
        ],
        0.10,
        0.02,
        10,
        6
      ),
      magmaMat
    );
    gsHolder.add(gsMagma);

    const gsGuard = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 8, 16, Math.PI), goldMat);
    gsGuard.rotation.z = Math.PI;
    gsGuard.position.y = 0.2;
    gsHolder.add(gsGuard);

    rightArm.add(gsHolder);
    bodyPivot.add(leftArm, rightArm);
  } else if (archetype === 'harpy') {
    // --- SCULPTED FEATHERED TEMPEST SIREN HARPY (LAYERED SWEPT WINGS) ---
    root.add(makeContactShadow(textures.contactShadow, 1.25));
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: 0xd4a957,
      metalness: 0.9,
      roughness: 0.24,
      bumpMap: textures.armorBump,
      bumpScale: 0.02,
      envMapIntensity: 1.5,
    });
    const featherMat = new THREE.MeshPhysicalMaterial({
      color: 0x2a1f42,
      metalness: 0.22,
      roughness: 0.62,
      sheen: 0.9,
      sheenColor: new THREE.Color(0x9d4edd),
    });
    const arcMat = new THREE.MeshStandardMaterial({
      color: 0xd09cff,
      emissive: 0x9d4edd,
      emissiveIntensity: 2.5,
      roughness: 0.16,
    });
    materials.push(goldMat, featherMat, arcMat);

    // Sinuous hourglass sculpted torso via LatheGeometry
    const sirenBody = new THREE.Mesh(
      buildSculptedLimbGeometry([
        [0.01, 0.0],
        [0.18, 0.35],
        [0.14, 0.72],
        [0.34, 1.15],
        [0.24, 1.48],
        [0.01, 1.56],
      ]),
      featherMat
    );
    sirenBody.position.y = 1.15;
    sirenBody.castShadow = true;
    bodyPivot.add(sirenBody);

    coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), arcMat);
    coreMesh.position.set(0, 2.24, 0.26);
    bodyPivot.add(coreMesh);

    // Sculpted Gilded Owl-Valkyrie Battle Mask
    const mask = new THREE.Mesh(anatomy.head, goldMat);
    mask.position.set(0, 2.66, 0.04);
    mask.scale.set(0.92, 0.95, 1.05);
    bodyPivot.add(mask);

    // Floating arcane halo behind siren
    orbitRing = new THREE.Group();
    orbitRing.position.set(0, 2.5, -0.22);
    orbitRing.add(new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 8, 24), arcMat));
    bodyPivot.add(orbitRing);

    // Multi-feather layered sculpted wings (5 beveled ExtrudeGeometry primaries per wing!)
    leftWing = new THREE.Group();
    leftWing.position.set(-0.28, 2.38, -0.1);
    rightWing = new THREE.Group();
    rightWing.position.set(0.28, 2.38, -0.1);

    const fShape = new THREE.Shape();
    fShape.moveTo(0, 0);
    fShape.quadraticCurveTo(0.45, 0.18, 1.05, 0.04);
    fShape.quadraticCurveTo(0.55, -0.14, 0, -0.06);
    fShape.closePath();
    const fGeo = new THREE.ExtrudeGeometry(fShape, {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 1,
    });

    for (const [wg, s] of [
      [leftWing, -1],
      [rightWing, 1],
    ] as const) {
      for (let i = 0; i < 5; i++) {
        const feather = new THREE.Mesh(fGeo, i === 0 ? goldMat : i === 4 ? arcMat : featherMat);
        feather.scale.set(s * (1.42 - i * 0.16), 1.05 - i * 0.08, 1);
        feather.position.set(0, 0.12 - i * 0.08, -i * 0.03);
        feather.rotation.z = s * (0.42 - i * 0.24);
        feather.rotation.y = s * -0.18;
        wg.add(feather);
      }
    }

    bodyPivot.add(leftWing, rightWing, leftArm, rightArm);
  } else if (archetype === 'stalker') {
    // --- SCULPTED SINUOUS STYGIAN CERBERUS SHADOW BEAST ---
    root.add(makeContactShadow(textures.contactShadow, 1.25));
    const shadeMat = new THREE.MeshPhysicalMaterial({
      color: 0x1a1522,
      metalness: 0.35,
      roughness: 0.54,
      bumpMap: textures.armorBump,
      bumpScale: 0.03,
      clearcoat: 0.2,
    });
    const bronzeBoneMat = new THREE.MeshStandardMaterial({
      color: 0x5c4b42,
      metalness: 0.78,
      roughness: 0.34,
    });
    const spineMat = new THREE.MeshStandardMaterial({
      color: 0xff3b5c,
      emissive: 0xe6294b,
      emissiveIntensity: 2.5,
      roughness: 0.18,
    });
    materials.push(shadeMat, bronzeBoneMat, spineMat);

    // Sinuous arched predatory body along Z axis (Tapered curved TubeGeometry!)
    const beastBody = new THREE.Mesh(
      buildTaperedCurveGeometry(
        [
          new THREE.Vector3(0, 0.85, -0.78),
          new THREE.Vector3(0, 1.18, -0.15),
          new THREE.Vector3(0, 1.22, 0.45),
          new THREE.Vector3(0, 1.38, 0.88),
        ],
        0.24,
        0.38,
        16,
        12
      ),
      shadeMat
    );
    beastBody.castShadow = true;
    bodyPivot.add(beastBody);

    // Sculpted angular Cerberus wolf-helm skull + swept crimson-obsidian horns
    const snoutGeo = buildSculptedLimbGeometry([
      [0.01, 0.0],
      [0.14, 0.12],
      [0.24, 0.42],
      [0.32, 0.72],
      [0.01, 0.80],
    ]);
    const skull = new THREE.Mesh(snoutGeo, bronzeBoneMat);
    skull.rotation.x = -Math.PI * 0.46;
    skull.position.set(0, 1.44, 1.48);
    bodyPivot.add(skull);

    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(
        buildTaperedCurveGeometry(
          [
            new THREE.Vector3(s * 0.16, 1.54, 0.92),
            new THREE.Vector3(s * 0.34, 1.78, 0.56),
            new THREE.Vector3(s * 0.24, 1.94, 0.24),
          ],
          0.052,
          0.008,
          10,
          7
        ),
        spineMat
      );
      bodyPivot.add(horn);
    }

    // Whipping curved shadow tail
    const tail = new THREE.Mesh(
      buildTaperedCurveGeometry(
        [
          new THREE.Vector3(0, 0.88, -0.75),
          new THREE.Vector3(0.18, 1.18, -1.25),
          new THREE.Vector3(-0.15, 1.56, -1.65),
        ],
        0.09,
        0.012,
        14,
        7
      ),
      shadeMat
    );
    bodyPivot.add(tail);

    coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 1), spineMat);
    coreMesh.position.set(0, 1.52, 0.28);
    bodyPivot.add(coreMesh);

    // Articulated predatory limbs with curved scythe-claws
    leftArm.position.set(-0.44, 1.12, 0.48);
    rightArm.position.set(0.44, 1.12, 0.48);
    for (const [arm, s] of [
      [leftArm, -1],
      [rightArm, 1],
    ] as const) {
      const limb = new THREE.Mesh(anatomy.upperArm, shadeMat);
      limb.scale.set(1.1, 1.65, 1.1);
      arm.add(limb);
      const claw = new THREE.Mesh(
        buildTaperedCurveGeometry(
          [
            new THREE.Vector3(0, -0.68, 0),
            new THREE.Vector3(s * 0.06, -0.94, 0.22),
            new THREE.Vector3(0, -1.06, 0.52),
          ],
          0.068,
          0.008,
          10,
          6
        ),
        spineMat
      );
      arm.add(claw);
    }

    // Rear haunch legs
    for (const s of [-1, 1]) {
      const rear = new THREE.Mesh(anatomy.greave, shadeMat);
      rear.position.set(s * 0.34, 0.92, -0.58);
      rear.scale.set(1.2, 1.6, 1.2);
      bodyPivot.add(rear);
    }

    bodyPivot.add(leftArm, rightArm);
  } else {
    // --- SCULPTED GREEK BRONZE TALOS HOPLITE AUTOMATON (WITH ASPIS SHIELD & CORINTHIAN HELM) ---
    root.add(makeContactShadow(textures.contactShadow, 1.55));
    const bronzeMat = new THREE.MeshPhysicalMaterial({
      color: 0x6f573d,
      metalness: 0.82,
      roughness: 0.42,
      bumpMap: textures.armorBump,
      bumpScale: 0.04,
      roughnessMap: textures.armorRoughness,
      envMapIntensity: 1.3,
      side: THREE.DoubleSide,
    });
    const darkStoneMat = new THREE.MeshStandardMaterial({
      color: 0x24242b,
      map: textures.basaltMap,
      roughness: 0.78,
      metalness: 0.22,
    });
    const amberMat = new THREE.MeshStandardMaterial({
      color: 0xffae42,
      emissive: 0xff7b00,
      emissiveIntensity: 2.3,
      roughness: 0.18,
    });
    materials.push(bronzeMat, darkStoneMat, amberMat);

    // Sculpted anatomical hoplite legs
    const buildAutoLeg = (s: number) => {
      const leg = new THREE.Group();
      leg.position.set(s * 0.30, 1.26, 0);
      const t = new THREE.Mesh(anatomy.thigh, darkStoneMat);
      t.scale.set(1.25, 1.15, 1.25);
      leg.add(t);
      const g = new THREE.Mesh(anatomy.greave, bronzeMat);
      g.position.y = -0.6;
      g.scale.set(1.3, 1.2, 1.3);
      g.castShadow = true;
      leg.add(g);
      const boot = new THREE.Mesh(anatomy.sabaton, bronzeMat);
      boot.position.set(0, -1.16, 0.02);
      boot.scale.set(1.25, 1.1, 1.2);
      leg.add(boot);
      return leg;
    };
    leftLeg = buildAutoLeg(-1);
    rightLeg = buildAutoLeg(1);
    bodyPivot.add(leftLeg, rightLeg);

    // Muscular Bronze Hoplite Cuirass
    const chest = new THREE.Mesh(anatomy.cuirass, bronzeMat);
    chest.position.y = 1.26;
    chest.scale.set(1.42, 1.32, 1.42);
    chest.castShadow = true;
    bodyPivot.add(chest);

    coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 1), amberMat);
    coreMesh.position.set(0, 2.08, 0.48);
    bodyPivot.add(coreMesh);

    // Sculpted Corinthian Hoplite Helmet with Bronze Crest
    const helm = new THREE.Mesh(anatomy.head, bronzeMat);
    helm.position.set(0, 2.52, 0.02);
    helm.scale.set(1.2, 1.2, 1.2);
    bodyPivot.add(helm);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.08), amberMat);
    visor.position.set(0, 2.86, 0.24);
    bodyPivot.add(visor);

    const crestShape = new THREE.Shape();
    crestShape.absarc(0, 0, 0.32, -0.25, Math.PI * 1.05, false);
    crestShape.absarc(0, 0, 0.21, Math.PI * 1.05, -0.25, true);
    crestShape.closePath();
    const crest = new THREE.Mesh(
      new THREE.ExtrudeGeometry(crestShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 }),
      amberMat
    );
    crest.rotation.y = Math.PI / 2;
    crest.position.set(-0.02, 2.94, 0);
    bodyPivot.add(crest);

    // Curved Flattened Bronze Pauldrons (sleek Greek armor, zero billiard balls!)
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(
        new THREE.SphereGeometry(0.35, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
        bronzeMat
      );
      p.scale.set(1.15, 0.56, 0.96);
      p.position.set(s * 0.74, 2.38, 0);
      p.rotation.z = s * -0.32;
      p.castShadow = true;
      bodyPivot.add(p);
    }

    leftArm.position.set(-0.76, 2.28, 0);
    rightArm.position.set(0.76, 2.28, 0);

    for (const arm of [leftArm, rightArm]) {
      const up = new THREE.Mesh(anatomy.upperArm, darkStoneMat);
      up.scale.set(1.3, 1.3, 1.3);
      arm.add(up);
      const br = new THREE.Mesh(anatomy.bracer, bronzeMat);
      br.position.y = -0.56;
      br.scale.set(1.32, 1.32, 1.32);
      arm.add(br);
    }

    // Outward-Facing Convex Sculpted Greek Aspis Hoplite Shield on Left Arm
    const shieldGeo = buildSculptedLimbGeometry([
      [0.01, 0.14],
      [0.24, 0.12],
      [0.52, 0.06],
      [0.68, 0.0],
      [0.72, -0.04],
      [0.64, -0.05],
    ], 24);
    const shield = new THREE.Mesh(shieldGeo, bronzeMat);
    shield.rotation.z = -Math.PI / 2;
    shield.position.set(-0.26, -0.82, 0.25);
    leftArm.add(shield);

    const shieldBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 1), amberMat);
    shieldBoss.position.set(-0.40, -0.82, 0.25);
    leftArm.add(shieldBoss);

    // Forged Flanged Bronze Halberd-Mace on Right Arm
    const maceHolder = new THREE.Group();
    maceHolder.position.set(0, -1.08, 0.15);
    maceHolder.rotation.x = Math.PI * 0.42;
    const shaft = new THREE.Mesh(
      buildSculptedLimbGeometry([[0.045, -0.3], [0.052, 1.75]], 10),
      bronzeMat
    );
    maceHolder.add(shaft);

    const headBlade = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), amberMat);
    headBlade.scale.set(0.75, 1.5, 0.75);
    headBlade.position.y = 1.78;
    maceHolder.add(headBlade);
    rightArm.add(maceHolder);

    bodyPivot.add(leftArm, rightArm);
  }

  return {
    root,
    bodyPivot,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    leftWing,
    rightWing,
    orbitRing,
    coreMesh,
    materials,
    archetype,
    stridePhase: Math.random() * Math.PI * 2,
  };
}

export function animateEnemyRig(
  rig: ArticulatedEnemyRig,
  dt: number,
  speed: number,
  aiState: string,
  hitFlashTimer: number,
  koTimer: number
): void {
  rig.stridePhase += dt * (2.4 + speed * 0.58);

  if (rig.orbitRing) {
    rig.orbitRing.rotation.z += dt * (rig.archetype === 'colossus' ? 0.45 : 1.3);
  }

  const isFlashing = hitFlashTimer > 0;
  for (const mat of rig.materials) {
    if (mat === rig.coreMesh.material) continue;
    mat.emissive.setHex(isFlashing ? 0xffffff : 0x000000);
    mat.emissiveIntensity = isFlashing ? 0.85 : 0;
  }

  if (koTimer > 0) {
    const progress = 1 - Math.min(1, koTimer / 0.45);
    rig.bodyPivot.rotation.x = -progress * Math.PI * 0.52;
    const s = Math.max(0.05, 1 - progress * 0.65);
    rig.bodyPivot.scale.setScalar(s);
    return;
  }

  rig.bodyPivot.scale.setScalar(1);
  rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, 0, 12, dt);

  if (rig.archetype === 'harpy' && rig.leftWing && rig.rightWing) {
    rig.bodyPivot.position.y = Math.sin(rig.stridePhase * 1.4) * 0.38;
    const flap = Math.sin(rig.stridePhase * 2.4) * 0.45;
    rig.leftWing.rotation.z = flap;
    rig.rightWing.rotation.z = -flap;
    rig.coreMesh.rotation.y += dt * 3.2;
  } else {
    const moving = speed > 0.45;
    rig.bodyPivot.position.y = Math.abs(Math.sin(rig.stridePhase)) * (moving ? 0.12 : 0.025);
    const legSwing = moving ? Math.sin(rig.stridePhase) * 0.48 : 0;
    if (rig.leftLeg && rig.rightLeg) {
      rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, legSwing, 12, dt);
      rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -legSwing, 12, dt);
    }

    const armTarget =
      aiState === 'windup'
        ? -2.35
        : aiState === 'recover'
          ? 0.45
          : Math.sin(rig.stridePhase) * 0.42;
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, armTarget, 14, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(
      rig.leftArm.rotation.x,
      aiState === 'windup' ? -1.45 : -Math.sin(rig.stridePhase) * 0.42,
      14,
      dt
    );
  }
}
