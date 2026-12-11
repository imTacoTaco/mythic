import * as THREE from 'three';
import { ARENA_PILLARS, ARENA_RADIUS, CENTRAL_DAIS_RADIUS } from '../combatMath';
import type { ProceduralTextures } from './textures';

export interface ArenaWorldHandle {
  group: THREE.Group;
  update: (time: number, dt: number) => void;
  dispose: () => void;
}

/**
 * Generates an authentic vertically fluted Greek Doric column shaft with subtle classical entasis taper.
 */
function buildFlutedColumnGeometry(
  topRadius: number,
  bottomRadius: number,
  height: number,
  flutes = 18
): THREE.BufferGeometry {
  const radialSegs = flutes * 3;
  const heightSegs = 6;
  const geo = new THREE.CylinderGeometry(topRadius, bottomRadius, height, radialSegs, heightSegs, false);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.05) continue; // cap center vertices

    const angle = Math.atan2(z, x);
    // Classical entasis slight swell around lower third
    const hNorm = (y + height * 0.5) / height;
    const entasis = 1.0 + Math.sin(hNorm * Math.PI) * 0.032;
    // Crisp concave vertical fluting channels fading slightly near top/bottom caps
    const capFade = Math.min(1, Math.min(hNorm * 10, (1 - hNorm) * 10));
    const fluteCarve = Math.pow(Math.abs(Math.sin(angle * flutes * 0.5)), 1.5) * 0.068 * capFade;
    const newR = r * entasis * (1.0 - fluteCarve);
    pos.setX(i, Math.cos(angle) * newR);
    pos.setZ(i, Math.sin(angle) * newR);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a curved molded Doric echinus capital using LatheGeometry.
 */
function buildDoricCapitalGeometry(shaftTopR: number): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(shaftTopR * 0.96, 0.0),
    new THREE.Vector2(shaftTopR * 1.05, 0.14),
    new THREE.Vector2(shaftTopR * 1.12, 0.24),
    new THREE.Vector2(shaftTopR * 1.38, 0.52),
    new THREE.Vector2(shaftTopR * 1.48, 0.68),
    new THREE.Vector2(0.01, 0.70),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a molded classical Attic column base (torus-scotia-torus) via LatheGeometry.
 */
function buildAtticBaseGeometry(baseR: number): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(baseR * 1.34, 0.0),
    new THREE.Vector2(baseR * 1.36, 0.18),
    new THREE.Vector2(baseR * 1.24, 0.34),
    new THREE.Vector2(baseR * 1.14, 0.48),
    new THREE.Vector2(baseR * 1.20, 0.62),
    new THREE.Vector2(baseR * 1.02, 0.76),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a jagged, multi-ridged craggy mountain silhouette peak (never a smooth cone!).
 */
function buildCraggyMountainGeometry(radius: number, height: number): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(radius, height, 18, 9);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const hT = (y + height * 0.5) / height; // 0 bottom -> 1 peak
    const a = Math.atan2(z, x);
    // Multi-frequency geological crag ridges
    const ridge1 = Math.sin(a * 3.0 + hT * 2.4) * 0.28;
    const ridge2 = Math.cos(a * 7.0 - hT * 5.2) * 0.14;
    const strata = Math.sin(hT * 18.0) * 0.06;
    const scale = 1.0 + (ridge1 + ridge2 + strata) * (1.0 - hT * 0.55);
    // Subtle peak asymmetry so mountains feel organic
    x = x * scale + hT * radius * 0.14;
    z = z * scale - hT * radius * 0.08;
    y += Math.sin(a * 5.0) * (1.0 - hT) * 2.4;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildOlympusArena(
  scene: THREE.Scene,
  textures: ProceduralTextures
): ArenaWorldHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 1. CINEMATIC MULTI-LAYERED GOLDEN-TWILIGHT STORM SKY DOME (FBM Clouds + Sun Corona)
  const skyUniforms = {
    uTime: { value: 0 },
    uZenithColor: { value: new THREE.Color(0x090f1d) },
    uMidColor: { value: new THREE.Color(0x1f2b44) },
    uHorizonColor: { value: new THREE.Color(0xb66c3b) },
    uSunDir: { value: new THREE.Vector3(-0.42, 0.25, -0.87).normalize() },
  };
  const skyGeo = new THREE.SphereGeometry(310, 40, 24);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.52;
        for (int i = 0; i < 4; i++) {
          v += amp * noise(p);
          p = p * 2.04 + vec2(13.7, 7.3);
          amp *= 0.48;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.35, 1.0);

        // Rich twilight atmospheric gradient
        vec3 col = mix(vec3(0.11, 0.14, 0.22), uHorizonColor, smoothstep(-0.22, 0.02, h));
        col = mix(col, uMidColor, smoothstep(0.01, 0.34, h));
        col = mix(col, uZenithColor, smoothstep(0.28, 0.88, h));

        // Dramatic billowing Mount Olympus storm cloud strata
        vec2 uv = dir.xz / (abs(dir.y) + 0.34) * 1.15;
        float c1 = fbm(uv * 1.6 + vec2(uTime * 0.012, -uTime * 0.006));
        float c2 = fbm(uv * 3.2 - vec2(uTime * 0.018, uTime * 0.009));
        float cloud = smoothstep(0.38, 0.82, c1 * 0.65 + c2 * 0.35);
        float bandMask = smoothstep(-0.04, 0.18, h) * (1.0 - smoothstep(0.55, 0.94, h));

        float sunAmt = max(0.0, dot(dir, uSunDir));
        // Rim-lit gold cloud undersides near sun, deep storm-slate clouds away from sun
        vec3 darkCloud = vec3(0.14, 0.17, 0.26);
        vec3 litCloud = mix(vec3(0.88, 0.56, 0.34), vec3(1.0, 0.86, 0.58), pow(sunAmt, 2.5));
        vec3 cloudCol = mix(darkCloud, litCloud, smoothstep(0.25, 0.85, c2 + sunAmt * 0.55));
        col = mix(col, cloudCol, cloud * bandMask * 0.68);

        // Golden hour sun halo & glowing horizon haze
        col += vec3(1.0, 0.64, 0.28) * pow(sunAmt, 10.0) * 0.45;
        col += vec3(1.0, 0.86, 0.62) * pow(sunAmt, 64.0) * 0.55;
        col += vec3(1.0, 0.96, 0.85) * pow(sunAmt, 360.0) * 0.95;

        // Subtle horizon mist glow band
        float horizonGlow = exp(-abs(h - 0.01) * 11.0);
        col += vec3(0.92, 0.54, 0.30) * horizonGlow * 0.22;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  group.add(new THREE.Mesh(skyGeo, skyMat));
  disposables.push(skyGeo, skyMat);

  // 2. DARK SMOKED-SLATE & GOLD-INLAID MARBLE SANCTUM FLOOR (Realistic AAA Stone Ground!)
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.floorMap,
    bumpMap: textures.floorBump,
    bumpScale: 0.18,
    roughnessMap: textures.floorRoughness,
    roughness: 0.72,
    metalness: 0.16,
    envMapIntensity: 1.25,
  });

  const templeStoneMat = new THREE.MeshStandardMaterial({
    color: 0xc2b8a8,
    map: textures.templeMarbleMap,
    bumpMap: textures.marbleBump,
    bumpScale: 0.12,
    roughness: 0.66,
    metalness: 0.08,
  });

  const bronzeMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4a24c,
    metalness: 0.9,
    roughness: 0.24,
    bumpMap: textures.armorBump,
    bumpScale: 0.025,
    clearcoat: 0.25,
    envMapIntensity: 1.5,
  });

  const darkBronzeMat = new THREE.MeshStandardMaterial({
    color: 0x352b23,
    metalness: 0.76,
    roughness: 0.42,
    bumpMap: textures.armorBump,
    bumpScale: 0.03,
  });

  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0x8e867f,
    map: textures.basaltMap,
    bumpMap: textures.basaltBump,
    bumpScale: 0.32,
    roughness: 0.92,
    metalness: 0.06,
  });

  disposables.push(floorMat, templeStoneMat, bronzeMat, darkBronzeMat, basaltMat);

  // Main circular arena deck
  const mainDeckGeo = new THREE.CylinderGeometry(ARENA_RADIUS, ARENA_RADIUS - 1.8, 2.8, 72);
  const mainDeck = new THREE.Mesh(mainDeckGeo, floorMat);
  mainDeck.position.y = -1.4;
  mainDeck.receiveShadow = true;
  group.add(mainDeck);
  disposables.push(mainDeckGeo);

  // Sculpted outer carved stone cornice & bronze trim collar
  const outerCorniceGeo = new THREE.TorusGeometry(ARENA_RADIUS - 0.2, 0.62, 12, 72);
  const outerCornice = new THREE.Mesh(outerCorniceGeo, templeStoneMat);
  outerCornice.rotation.x = Math.PI / 2;
  outerCornice.position.y = -0.15;
  group.add(outerCornice);

  const bronzeRimGeo = new THREE.TorusGeometry(ARENA_RADIUS - 0.55, 0.22, 10, 72);
  const bronzeRim = new THREE.Mesh(bronzeRimGeo, bronzeMat);
  bronzeRim.rotation.x = Math.PI / 2;
  bronzeRim.position.y = 0.05;
  group.add(bronzeRim);
  disposables.push(outerCorniceGeo, bronzeRimGeo);

  // Inlaid Bronze Arena Combat Rings (flush with polygonOffset)
  const ringRadii = [CENTRAL_DAIS_RADIUS, 23.5, 34.0];
  for (const r of ringRadii) {
    const rGeo = new THREE.RingGeometry(r - 0.22, r + 0.22, 72);
    const rMat = new THREE.MeshStandardMaterial({
      color: 0xd9aa52,
      metalness: 0.88,
      roughness: 0.26,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const rMesh = new THREE.Mesh(rGeo, rMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.y = 0.022;
    rMesh.receiveShadow = true;
    group.add(rMesh);
    disposables.push(rGeo, rMat);
  }

  // Central Illuminated Zodiac Olympian Rune Seal
  const sealGeo = new THREE.CircleGeometry(CENTRAL_DAIS_RADIUS - 0.35, 64);
  const sealMat = new THREE.MeshBasicMaterial({
    map: textures.runeSeal,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const sealMesh = new THREE.Mesh(sealGeo, sealMat);
  sealMesh.rotation.x = -Math.PI / 2;
  sealMesh.position.y = 0.028;
  group.add(sealMesh);
  disposables.push(sealGeo, sealMat);

  // 3. WEATHERED PERIMETER PARAPET RUIN WALLS & 4 SKY-ISLAND CASCADING WATERFALLS
  const parapetCount = 12;
  const parapetGeo = new THREE.BoxGeometry(8.5, 1.35, 1.25);
  const capStoneGeo = new THREE.BoxGeometry(9.0, 0.28, 1.55);
  disposables.push(parapetGeo, capStoneGeo);

  for (let i = 0; i < parapetCount; i++) {
    const a = (i / parapetCount) * Math.PI * 2;
    // Leave wide vista opening at North (Parthenon temple) and South (entry horizon)
    if (Math.abs(Math.sin(a + Math.PI / 2)) > 0.92) continue;

    const wallGroup = new THREE.Group();
    const rx = Math.cos(a) * (ARENA_RADIUS - 0.9);
    const rz = Math.sin(a) * (ARENA_RADIUS - 0.9);
    wallGroup.position.set(rx, 0, rz);
    wallGroup.rotation.y = -a + Math.PI / 2;

    // Slightly vary parapet intactness for authentic ancient battle-worn Greek ruin feel
    const wallH = i % 3 === 0 ? 0.82 : 1.0;
    const wall = new THREE.Mesh(parapetGeo, templeStoneMat);
    wall.scale.y = wallH;
    wall.position.y = 0.675 * wallH;
    wall.castShadow = true;
    wall.receiveShadow = true;
    wallGroup.add(wall);

    if (i % 3 !== 0) {
      const cap = new THREE.Mesh(capStoneGeo, darkBronzeMat);
      cap.position.y = 1.44;
      wallGroup.add(cap);
    }
    group.add(wallGroup);
  }

  // 4 Shimmering GLSL Waterfalls pouring off carved bronze aqueduct spouts into the cloud sea
  const waterfallUniforms = { uTime: { value: 0 } };
  const waterfallMat = new THREE.ShaderMaterial({
    uniforms: waterfallUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float stream1 = sin(vUv.x * 26.0 + sin(vUv.y * 12.0 - uTime * 5.0)) * 0.5 + 0.5;
        float stream2 = sin(vUv.x * 42.0 - vUv.y * 22.0 + uTime * 9.5) * 0.5 + 0.5;
        float foam = smoothstep(0.45, 0.95, stream1 * 0.55 + stream2 * 0.45);
        float edgeX = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
        float fadeY = smoothstep(0.0, 0.35, vUv.y);
        vec3 col = mix(vec3(0.32, 0.68, 0.82), vec3(0.92, 0.97, 1.0), foam * 0.85);
        gl_FragColor = vec4(col, edgeX * fadeY * (0.35 + foam * 0.42));
      }
    `,
  });
  const waterfallGeo = new THREE.PlaneGeometry(3.8, 30, 4, 8);
  const spoutGeo = new THREE.BoxGeometry(4.4, 0.9, 3.2);
  disposables.push(waterfallMat, waterfallGeo, spoutGeo);

  for (const wa of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
    const wfGroup = new THREE.Group();
    wfGroup.position.set(Math.cos(wa) * (ARENA_RADIUS + 0.4), -0.35, Math.sin(wa) * (ARENA_RADIUS + 0.4));
    wfGroup.rotation.y = -wa + Math.PI / 2;

    const spout = new THREE.Mesh(spoutGeo, darkBronzeMat);
    spout.position.set(0, 0.1, -0.8);
    wfGroup.add(spout);

    const fall = new THREE.Mesh(waterfallGeo, waterfallMat);
    fall.position.set(0, -15.0, 0.9);
    wfGroup.add(fall);
    group.add(wfGroup);
  }

  // Tapered Volcanic Basalt Floating-Island Cliff Underside
  const undersideGeo = buildCraggyMountainGeometry(ARENA_RADIUS + 1.8, 38);
  const underside = new THREE.Mesh(undersideGeo, basaltMat);
  underside.rotation.x = Math.PI;
  underside.position.y = -21.2;
  group.add(underside);
  disposables.push(undersideGeo);

  // 4. MONUMENTAL FLUTED DORIC ARENA PILLARS, FALLEN RUIN DRUMS & TRIPOD BRAZIERS
  const flameUniforms = { uTime: { value: 0 } };
  const flameMat = new THREE.ShaderMaterial({
    uniforms: flameUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float sway = sin(uTime * 7.8 + p.y * 4.5 + position.x * 3.0) * 0.18 * uv.y;
        p.x += sway;
        p.z += cos(uTime * 6.5 + p.y * 4.0) * 0.15 * uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float core = 1.0 - abs(vUv.x - 0.5) * 2.0;
        float vertical = pow(1.0 - vUv.y, 1.3);
        float flicker = 0.84 + 0.16 * sin(uTime * 17.0 + vUv.y * 10.0);
        float alpha = smoothstep(0.05, 0.8, core * vertical) * flicker;
        vec3 col = mix(vec3(0.95, 0.25, 0.02), vec3(1.0, 0.85, 0.35), pow(vertical, 1.5));
        gl_FragColor = vec4(col, alpha * 0.94);
      }
    `,
  });
  const flameGeo = new THREE.ConeGeometry(0.72, 2.75, 12, 8, true);
  const coalMat = new THREE.MeshStandardMaterial({
    color: 0xff5a1f,
    emissive: 0xff3b00,
    emissiveIntensity: 2.2,
    roughness: 0.7,
  });
  disposables.push(flameMat, flameGeo, coalMat);

  const plinthGeo = new THREE.BoxGeometry(3.7, 0.72, 3.7);
  const atticBaseGeo = buildAtticBaseGeometry(1.36);
  const flutedShaftGeo = buildFlutedColumnGeometry(1.16, 1.36, 12.6, 18);
  const doricCapGeo = buildDoricCapitalGeometry(1.16);
  const abacusGeo = new THREE.BoxGeometry(3.4, 0.52, 3.4);
  const fallenDrumGeo = buildFlutedColumnGeometry(1.18, 1.24, 2.6, 18);

  // Sculpted Greek Tripod Brazier Bowl via LatheGeometry
  const brazierBowlGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.45, 0.06),
      new THREE.Vector2(0.92, 0.28),
      new THREE.Vector2(1.24, 0.56),
      new THREE.Vector2(1.34, 0.68),
      new THREE.Vector2(1.12, 0.68),
      new THREE.Vector2(0.95, 0.36),
    ],
    22
  );
  const tripodLegGeo = new THREE.CylinderGeometry(0.09, 0.13, 1.35, 8);
  const coalGeo = new THREE.SphereGeometry(0.88, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
  disposables.push(
    plinthGeo,
    atticBaseGeo,
    flutedShaftGeo,
    doricCapGeo,
    abacusGeo,
    fallenDrumGeo,
    brazierBowlGeo,
    tripodLegGeo,
    coalGeo
  );

  ARENA_PILLARS.forEach((p, idx) => {
    const pillarGroup = new THREE.Group();
    pillarGroup.position.set(p.x, 0, p.z);
    pillarGroup.rotation.y = Math.atan2(-p.x, -p.z);

    // Stepped Plinth + Molded Attic Base
    const plinth = new THREE.Mesh(plinthGeo, darkBronzeMat);
    plinth.position.y = 0.36;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    pillarGroup.add(plinth);

    const atticBase = new THREE.Mesh(atticBaseGeo, templeStoneMat);
    atticBase.position.y = 0.72;
    atticBase.receiveShadow = true;
    pillarGroup.add(atticBase);

    const isBroken = idx === 2 || idx === 5;
    const shaftHeight = isBroken ? 6.4 : 12.6;
    const shaft = new THREE.Mesh(flutedShaftGeo, templeStoneMat);
    shaft.scale.y = shaftHeight / 12.6;
    shaft.position.y = 1.42 + shaftHeight * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    pillarGroup.add(shaft);

    if (!isBroken) {
      const echinus = new THREE.Mesh(doricCapGeo, templeStoneMat);
      echinus.position.y = 1.42 + shaftHeight;
      pillarGroup.add(echinus);

      const abacus = new THREE.Mesh(abacusGeo, bronzeMat);
      abacus.position.y = 1.42 + shaftHeight + 0.94;
      abacus.castShadow = true;
      pillarGroup.add(abacus);
    } else {
      // Grounded fallen fluted column drum resting next to the fractured ruin
      const drum = new THREE.Mesh(fallenDrumGeo, templeStoneMat);
      drum.position.set(2.4, 1.15, 1.5);
      drum.rotation.set(Math.PI / 2, 0.35, 0.55);
      drum.castShadow = true;
      drum.receiveShadow = true;
      pillarGroup.add(drum);
    }

    // Sculpted Greek Bronze Tripod Brazier with glowing coals & volumetric flame
    if (idx % 2 === 0) {
      const brazier = new THREE.Group();
      brazier.position.set(0, 0, 2.75);

      for (let l = 0; l < 3; l++) {
        const la = (l / 3) * Math.PI * 2;
        const leg = new THREE.Mesh(tripodLegGeo, darkBronzeMat);
        leg.position.set(Math.cos(la) * 0.65, 0.66, Math.sin(la) * 0.65);
        leg.rotation.z = Math.cos(la) * 0.22;
        leg.rotation.x = -Math.sin(la) * 0.22;
        brazier.add(leg);
      }

      const bowl = new THREE.Mesh(brazierBowlGeo, bronzeMat);
      bowl.position.y = 1.05;
      bowl.castShadow = true;
      brazier.add(bowl);

      const coals = new THREE.Mesh(coalGeo, coalMat);
      coals.scale.set(1, 0.42, 1);
      coals.position.y = 1.54;
      brazier.add(coals);

      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.y = 2.85;
      brazier.add(flame);

      pillarGroup.add(brazier);
    }

    group.add(pillarGroup);
  });

  // 5. MONUMENTAL SCULPTED OLYMPIAN PARTHENON TEMPLE (NORTH VISTA AT z = -45.5)
  const templeGroup = new THREE.Group();
  templeGroup.position.set(0, 0, -45.5);

  // 3-Tiered Grand Classical Stylobate Steps
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(
      new THREE.BoxGeometry(30.5 - s * 1.4, 0.68, 9.6 - s * 1.2),
      s === 0 ? darkBronzeMat : templeStoneMat
    );
    step.position.y = 0.34 + s * 0.68;
    step.receiveShadow = true;
    templeGroup.add(step);
  }

  // 6 Monumental Fluted Doric Temple Columns with full Attic Bases & Echinus Capitals
  const templeShaftGeo = buildFlutedColumnGeometry(0.96, 1.14, 16.4, 20);
  const templeBaseGeo = buildAtticBaseGeometry(1.14);
  const templeCapGeo = buildDoricCapitalGeometry(0.96);
  const templeAbacusGeo = new THREE.BoxGeometry(2.85, 0.5, 2.85);
  disposables.push(templeShaftGeo, templeBaseGeo, templeCapGeo, templeAbacusGeo);

  for (const xPos of [-11.8, -7.8, -3.9, 3.9, 7.8, 11.8]) {
    const base = new THREE.Mesh(templeBaseGeo, templeStoneMat);
    base.position.set(xPos, 2.04, 0);
    templeGroup.add(base);

    const col = new THREE.Mesh(templeShaftGeo, templeStoneMat);
    col.position.set(xPos, 2.74 + 8.2, 0);
    col.castShadow = true;
    col.receiveShadow = true;
    templeGroup.add(col);

    const ech = new THREE.Mesh(templeCapGeo, templeStoneMat);
    ech.position.set(xPos, 19.14, 0);
    templeGroup.add(ech);

    const ab = new THREE.Mesh(templeAbacusGeo, bronzeMat);
    ab.position.set(xPos, 20.04, 0);
    templeGroup.add(ab);
  }

  // Sculpted Architrave, 3D Triglyph Frieze & Projecting Cornice
  const architrave = new THREE.Mesh(new THREE.BoxGeometry(28.4, 1.45, 4.4), templeStoneMat);
  architrave.position.y = 21.02;
  templeGroup.add(architrave);

  const friezeBacking = new THREE.Mesh(new THREE.BoxGeometry(28.0, 1.45, 4.1), darkBronzeMat);
  friezeBacking.position.y = 22.45;
  templeGroup.add(friezeBacking);

  // 3D carved Triglyph blocks spaced across the temple frieze
  const triglyphGeo = new THREE.BoxGeometry(0.85, 1.38, 0.35);
  disposables.push(triglyphGeo);
  for (let tx = -12.6; tx <= 12.61; tx += 2.1) {
    const tg = new THREE.Mesh(triglyphGeo, bronzeMat);
    tg.position.set(tx, 22.45, 2.15);
    templeGroup.add(tg);
  }

  const cornice = new THREE.Mesh(new THREE.BoxGeometry(30.4, 0.65, 5.4), bronzeMat);
  cornice.position.y = 23.45;
  templeGroup.add(cornice);

  // Sculpted Recessed Triangular Parthenon Pediment (outer bronze gable frame + dark tympanum)
  const pedShape = new THREE.Shape();
  pedShape.moveTo(-14.6, 0);
  pedShape.lineTo(14.6, 0);
  pedShape.lineTo(0, 6.2);
  pedShape.closePath();
  const pedGeo = new THREE.ExtrudeGeometry(pedShape, {
    depth: 4.4,
    bevelEnabled: true,
    bevelThickness: 0.28,
    bevelSize: 0.28,
    bevelSegments: 2,
  });
  const pediment = new THREE.Mesh(pedGeo, templeStoneMat);
  pediment.position.set(0, 23.75, -2.2);
  templeGroup.add(pediment);

  // Recessed darker pediment tympanum inset + golden sun relief medallion
  const tympShape = new THREE.Shape();
  tympShape.moveTo(-11.8, 0.45);
  tympShape.lineTo(11.8, 0.45);
  tympShape.lineTo(0, 5.05);
  tympShape.closePath();
  const tympGeo = new THREE.ExtrudeGeometry(tympShape, { depth: 0.45, bevelEnabled: false });
  const tympanum = new THREE.Mesh(tympGeo, darkBronzeMat);
  tympanum.position.set(0, 23.75, 2.25);
  templeGroup.add(tympanum);

  const pedMedallion = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.16, 8, 24), bronzeMat);
  pedMedallion.position.set(0, 26.1, 2.75);
  templeGroup.add(pedMedallion);
  disposables.push(pedGeo, tympGeo);

  // Rotating Grand Celestial Astrolabe floating in the Parthenon Portal
  const astrolabeGroup = new THREE.Group();
  astrolabeGroup.position.set(0, 11.8, 0);
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.14, 12, 42), bronzeMat);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.11, 12, 36), bronzeMat);
  ring2.rotation.x = Math.PI / 3;
  const ring3 = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.08, 10, 32), bronzeMat);
  ring3.rotation.y = Math.PI / 4;
  const sunCoreMat = new THREE.MeshStandardMaterial({
    color: 0xffd970,
    emissive: 0xff9d1a,
    emissiveIntensity: 2.5,
    roughness: 0.16,
  });
  const sunCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.82, 2), sunCoreMat);
  astrolabeGroup.add(ring1, ring2, ring3, sunCore);
  templeGroup.add(astrolabeGroup);
  group.add(templeGroup);
  disposables.push(sunCoreMat);

  // 6. VOLUMETRIC GOLDEN SUNBEAM GOD-RAYS POURING DIAGONALLY FROM THE TWILIGHT SKY
  const godRayUniforms = { uTime: { value: 0 } };
  const godRayMat = new THREE.ShaderMaterial({
    uniforms: godRayUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(abs(dot(vNormal, vViewDir)), 1.65);
        float vertical = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.18, vUv.y);
        float shimmer = 0.78 + 0.22 * sin(uTime * 0.9 + vUv.x * 6.28318);
        float alpha = fresnel * vertical * shimmer * 0.11;
        gl_FragColor = vec4(vec3(1.0, 0.78, 0.45), alpha);
      }
    `,
  });
  const godRayGeo = new THREE.CylinderGeometry(2.2, 8.5, 52, 16, 1, true);
  disposables.push(godRayMat, godRayGeo);

  const rayPositions: Array<[number, number, number]> = [
    [-12, 20, -34],
    [2, 22, -38],
    [16, 19, -30],
    [-22, 18, -14],
  ];
  for (const [rx, ry, rz] of rayPositions) {
    const ray = new THREE.Mesh(godRayGeo, godRayMat);
    ray.position.set(rx, ry, rz);
    ray.rotation.z = -0.34;
    ray.rotation.x = 0.18;
    group.add(ray);
  }

  // 7. PANORAMIC LAYERED MOUNT OLYMPUS ALPINE MOUNTAIN RANGES (ATMOSPHERIC SUNSET MIST SHADER!)
  const buildMountainRangeRing = (
    radius: number,
    maxHeight: number,
    baseY: number,
    seedOffset: number,
    fogMix: number,
    ridgeColorHex: number
  ) => {
    const segs = 128;
    const geo = new THREE.CylinderGeometry(radius, radius * 1.12, maxHeight, segs, 6, true);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const hT = (y + maxHeight * 0.5) / maxHeight; // 0 base -> 1 ridge crest
      const a = Math.atan2(z, x);
      // Multi-octave organic alpine ridgeline (broad dramatic peaks, zero pyramid spikes!)
      const n1 = Math.sin(a * 5.0 + seedOffset) * 0.34;
      const n2 = Math.cos(a * 11.0 - seedOffset * 1.7) * 0.22;
      const n3 = Math.sin(a * 23.0 + seedOffset * 2.3) * 0.10;
      const n4 = Math.cos(a * 37.0 - seedOffset) * 0.04;
      const ridgeH = Math.max(0.12, 0.54 + n1 + n2 + n3 + n4);
      const sculptedY = -maxHeight * 0.5 + hT * maxHeight * ridgeH;
      const rockyJut = 1.0 + Math.sin(a * 17.0 + hT * 6.0) * 0.045 * (1 - hT * 0.4);
      pos.setXYZ(i, x * rockyJut, sculptedY, z * rockyJut);
    }
    geo.computeVertexNormals();

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uBaseColor: { value: new THREE.Color(ridgeColorHex) },
        uMistColor: { value: new THREE.Color(0x9b5d3b) },
        uSunDir: { value: skyUniforms.uSunDir.value },
        uFogMix: { value: fogMix },
      },
      side: THREE.BackSide,
      transparent: true,
      depthWrite: true,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        varying float vH;
        void main() {
          vH = uv.y;
          vNormal = normalize(mat3(modelMatrix) * normal);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uBaseColor;
        uniform vec3 uMistColor;
        uniform vec3 uSunDir;
        uniform float uFogMix;
        varying vec3 vNormal;
        varying vec3 vWorldPos;
        varying float vH;
        void main() {
          vec3 n = normalize(vNormal);
          // Warm sunset rim grazing rocky mountain ridges
          float sunLight = max(0.0, dot(-n, uSunDir));
          vec3 col = uBaseColor * (0.65 + sunLight * 0.75);
          // Golden ridge top rim highlight
          float crestRim = smoothstep(0.76, 1.0, vH) * (0.35 + sunLight * 0.65);
          col += vec3(1.0, 0.72, 0.42) * crestRim * 0.42;
          // Atmospheric mist rising from the cloud valley below
          float valleyMist = smoothstep(0.58, 0.02, vH);
          col = mix(col, uMistColor, clamp(valleyMist * 0.72 + uFogMix, 0.0, 0.88));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = baseY;
    group.add(mesh);
    disposables.push(geo, mat);
  };

  // Near sculpted misty Olympus cliff ridge + distant sunlit alpine peak range
  buildMountainRangeRing(138, 46, 2, 0.4, 0.24, 0x26293a);
  buildMountainRangeRing(215, 76, 10, 2.1, 0.52, 0x3b3546);

  // 8. LUMINOUS VOLUMETRIC SEA OF CLOUDS DRIFTING BELOW MOUNT OLYMPUS
  const cloudSeaUniforms = { uTime: { value: 0 } };
  const cloudSeaGeo = new THREE.PlaneGeometry(420, 420, 1, 1);
  const cloudSeaMat = new THREE.ShaderMaterial({
    uniforms: cloudSeaUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      void main() {
        vec2 centered = (vUv - 0.5) * 2.0;
        float dist = length(centered);
        vec2 p = vUv * 9.0 + vec2(uTime * 0.025, -uTime * 0.015);
        float c = noise(p) * 0.6 + noise(p * 2.3 + vec2(4.1, 1.9)) * 0.4;
        float rimFade = smoothstep(1.0, 0.32, dist) * smoothstep(0.16, 0.32, dist);
        vec3 col = mix(vec3(0.24, 0.27, 0.38), vec3(0.95, 0.64, 0.42), smoothstep(0.32, 0.85, c));
        gl_FragColor = vec4(col, smoothstep(0.25, 0.8, c) * rimFade * 0.72);
      }
    `,
  });
  const cloudSea = new THREE.Mesh(cloudSeaGeo, cloudSeaMat);
  cloudSea.rotation.x = -Math.PI / 2;
  cloudSea.position.y = -15.5;
  group.add(cloudSea);
  disposables.push(cloudSeaGeo, cloudSeaMat);

  // Ambient floating golden Olympus ember-motes
  const dummy = new THREE.Object3D();
  const moteGeo = new THREE.OctahedronGeometry(0.1, 0);
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xffdf99,
    transparent: true,
    opacity: 0.76,
  });
  const moteCount = 72;
  const motes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  const moteSeeds = Array.from({ length: moteCount }, () => ({
    angle: Math.random() * Math.PI * 2,
    radius: 5 + Math.random() * 41,
    y: 0.8 + Math.random() * 14,
    speed: 0.12 + Math.random() * 0.25,
    phase: Math.random() * Math.PI * 2,
  }));
  motes.frustumCulled = false;
  group.add(motes);
  disposables.push(moteGeo, moteMat);

  scene.add(group);

  return {
    group,
    update: (time: number, dt: number) => {
      skyUniforms.uTime.value = time;
      flameUniforms.uTime.value = time;
      waterfallUniforms.uTime.value = time;
      godRayUniforms.uTime.value = time;
      cloudSeaUniforms.uTime.value = time;

      sealMesh.rotation.z = time * 0.06;
      ring1.rotation.y += dt * 0.42;
      ring1.rotation.x += dt * 0.18;
      ring2.rotation.z -= dt * 0.58;
      ring3.rotation.x += dt * 0.75;
      sunCore.rotation.y += dt * 1.1;

      for (let i = 0; i < moteCount; i++) {
        const s = moteSeeds[i];
        const a = s.angle + time * s.speed * 0.2;
        const y = ((s.y + time * s.speed * 1.35) % 15) + 0.6;
        dummy.position.set(
          Math.cos(a) * s.radius,
          y + Math.sin(time * 1.5 + s.phase) * 0.32,
          Math.sin(a) * s.radius
        );
        dummy.rotation.set(time + s.phase, time * 0.7, 0);
        const sc = 0.55 + 0.48 * Math.sin(time * 2.4 + s.phase);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        motes.setMatrixAt(i, dummy.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;
    },
    dispose: () => {
      scene.remove(group);
      for (const d of disposables) d.dispose();
    },
  };
}
