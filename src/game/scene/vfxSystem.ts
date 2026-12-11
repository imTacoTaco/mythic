import * as THREE from 'three';
import { GODS, type GodId } from '../gods';
import type { VfxBroadcast } from '../protocol';

interface ActiveVfx {
  mesh: THREE.Object3D;
  age: number;
  maxAge: number;
  update: (progress: number, dt: number) => void;
  dispose: () => void;
}

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  size: number;
  gravity: number;
  r: number;
  g: number;
  b: number;
}

const MAX_PARTICLES = 420;
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class VfxSystem {
  private scene: THREE.Scene;
  private activeEffects: ActiveVfx[] = [];
  private particles: PooledParticle[] = [];
  private particleCursor = 0;
  private particleMesh: THREE.InstancedMesh;
  private sharedPlaneGeo: THREE.PlaneGeometry;
  private sharedCylinderGeo: THREE.CylinderGeometry;
  private sharedSlashGeo: THREE.RingGeometry;

  // Dynamic pooled combat flash light illuminating armor & marble on big impacts
  private flashLight: THREE.PointLight;
  private flashIntensity = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.flashLight = new THREE.PointLight(0xffcf87, 0, 28, 1.6);
    this.flashLight.position.set(0, 3, 0);
    this.scene.add(this.flashLight);

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 1,
        size: 0.15,
        gravity: 9.8,
        r: 1,
        g: 1,
        b: 1,
      });
    }

    // Elongated spark/shard crystal particles instead of bulky blocks
    const pGeo = new THREE.OctahedronGeometry(0.14, 0);
    pGeo.scale(0.65, 1.9, 0.65);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    _dummy.position.set(0, -999, 0);
    _dummy.scale.setScalar(0.001);
    _dummy.updateMatrix();
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.scene.add(this.particleMesh);

    this.sharedPlaneGeo = new THREE.PlaneGeometry(2, 2);
    this.sharedCylinderGeo = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true);
    this.sharedSlashGeo = new THREE.RingGeometry(1.5, 3.8, 28, 1, -Math.PI * 0.44, Math.PI * 0.88);
  }

  private triggerFlash(x: number, y: number, z: number, colorHex: number, intensity = 12): void {
    this.flashLight.position.set(x, y, z);
    this.flashLight.color.setHex(colorHex);
    this.flashIntensity = Math.max(this.flashIntensity, intensity);
    this.flashLight.intensity = this.flashIntensity;
  }

  public emitBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed = 8,
    upward = 5,
    size = 0.2,
    gravity = 12
  ): void {
    _color.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.45;
      p.y = y + Math.random() * 0.35;
      p.z = z + (Math.random() - 0.5) * 0.45;
      p.vx = Math.cos(a) * spd;
      p.vy = upward * (0.4 + Math.random() * 0.9);
      p.vz = Math.sin(a) * spd;
      p.age = 0;
      p.maxAge = 0.32 + Math.random() * 0.42;
      p.size = size * (0.55 + Math.random() * 0.85);
      p.gravity = gravity;
      p.r = _color.r;
      p.g = _color.g;
      p.b = _color.b;
    }
  }

  private addEffect(
    mesh: THREE.Object3D,
    maxAge: number,
    update: (progress: number, dt: number) => void,
    disposables: Array<{ dispose: () => void }>
  ): void {
    this.scene.add(mesh);
    this.activeEffects.push({
      mesh,
      age: 0,
      maxAge,
      update,
      dispose: () => {
        this.scene.remove(mesh);
        for (const d of disposables) d.dispose();
      },
    });
  }

  /**
   * Sleek GLSL Shader Shockwave Ground Ripple (crisp thin expanding energy crest + subtle inner shimmer,
   * never flat opaque target rings!)
   */
  private spawnShockwaveRing(
    x: number,
    z: number,
    maxRadius: number,
    colorHex: number,
    duration = 0.52
  ): void {
    const uniforms = {
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uProgress;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          vec2 c = (vUv - 0.5) * 2.0;
          float r = length(c);
          if (r > 1.0) discard;
          float wave = 0.14 + uProgress * 0.84;
          float ring = smoothstep(wave - 0.08, wave, r) * smoothstep(wave + 0.03, wave, r);
          float angle = atan(c.y, c.x);
          float crackle = 0.72 + 0.28 * sin(angle * 12.0 + uProgress * 10.0);
          float fade = (1.0 - uProgress);
          float alpha = ring * crackle * fade * 0.88;
          if (alpha < 0.02) discard;
          vec3 col = mix(uColor, vec3(1.0, 0.96, 0.88), ring * 0.45);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const mesh = new THREE.Mesh(this.sharedPlaneGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.065, z);
    mesh.scale.setScalar(maxRadius);
    this.addEffect(
      mesh,
      duration,
      (p) => {
        uniforms.uProgress.value = 1 - Math.pow(1 - p, 2.0);
      },
      [mat]
    );
  }

  /**
   * Subtle, AAA-clean GLSL Enemy Attack Telegraph Rune Decal (crisp 1px-feel perimeter + gentle pulse,
   * eliminating the cluttered overlapping red target board!)
   */
  private spawnEnemyTelegraph(x: number, z: number, radius: number, duration: number): void {
    const uniforms = {
      uProgress: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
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
        uniform float uProgress;
        varying vec2 vUv;
        void main() {
          vec2 c = (vUv - 0.5) * 2.0;
          float r = length(c);
          if (r > 1.0) discard;
          float angle = atan(c.y, c.x);
          // Razor-thin dashed outer warning perimeter
          float outerLine = smoothstep(0.94, 0.975, r) * smoothstep(1.0, 0.985, r);
          float dash = step(-0.3, sin(angle * 24.0));
          // Subtle inner expanding charge ring
          float chargeEdge = smoothstep(uProgress - 0.04, uProgress, r) * smoothstep(uProgress + 0.015, uProgress, r);
          float softFill = step(r, uProgress) * (0.04 + uProgress * 0.08);
          float alpha = clamp(outerLine * (0.45 + dash * 0.35) + chargeEdge * 0.45 + softFill, 0.0, 0.72);
          alpha *= (1.0 - smoothstep(0.92, 1.0, uProgress));
          if (alpha < 0.02) discard;
          vec3 col = mix(vec3(0.92, 0.16, 0.24), vec3(1.0, 0.55, 0.28), chargeEdge + outerLine * 0.3);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const mesh = new THREE.Mesh(this.sharedPlaneGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.048, z);
    mesh.scale.setScalar(radius);
    this.addEffect(
      mesh,
      duration,
      (p) => {
        uniforms.uProgress.value = p;
      },
      [mat]
    );
  }

  /**
   * Procedural Forked 3D Lightning Bolt (white-hot core + outer electric plasma halo)
   */
  private spawnLightningBolt(
    start: THREE.Vector3,
    end: THREE.Vector3,
    colorHex: number,
    duration = 0.36,
    jitter = 0.75
  ): void {
    const segments = 10;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const v = new THREE.Vector3().lerpVectors(start, end, t);
      if (i > 0 && i < segments) {
        v.x += (Math.random() - 0.5) * jitter * 2;
        v.y += (Math.random() - 0.5) * jitter * 0.85;
        v.z += (Math.random() - 0.5) * jitter * 2;
      }
      pts.push(v);
    }

    const curve = new THREE.CatmullRomCurve3(pts);
    const coreGeo = new THREE.TubeGeometry(curve, 16, 0.055, 6, false);
    const haloGeo = new THREE.TubeGeometry(curve, 16, 0.14, 6, false);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
    });
    const haloMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const holder = new THREE.Group();
    holder.add(new THREE.Mesh(coreGeo, coreMat), new THREE.Mesh(haloGeo, haloMat));

    this.addEffect(
      holder,
      duration,
      (p) => {
        const flicker = p < 0.25 ? 1.0 : (1 - p) * 1.15;
        coreMat.opacity = flicker;
        haloMat.opacity = flicker * 0.65;
      },
      [coreGeo, haloGeo, coreMat, haloMat]
    );
  }

  /**
   * Custom GLSL Helical Elemental Vortex Column (layered translucent fluid/energy spirals)
   */
  private spawnEnergyPillar(
    x: number,
    z: number,
    radius: number,
    height: number,
    colorHex: number,
    duration = 0.68,
    spinSpeed = 5
  ): void {
    const baseColor = new THREE.Color(colorHex);
    const deepColor = baseColor.clone().multiplyScalar(0.32);
    const uniforms = {
      uTime: { value: 0 },
      uFade: { value: 1 },
      uColorA: { value: deepColor },
      uColorB: { value: baseColor },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          // Tapered swirling funnel profile
          float funnel = 0.68 + uv.y * 0.52 + sin(uv.y * 8.0 - uTime * 7.0) * 0.08;
          p.x *= funnel;
          p.z *= funnel;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uFade;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        void main() {
          float s1 = sin((vUv.x * 6.28318 * 3.0) + (vUv.y * 11.0) - uTime * 9.5) * 0.5 + 0.5;
          float s2 = sin((vUv.x * 6.28318 * 5.0) - (vUv.y * 15.0) - uTime * 13.0) * 0.5 + 0.5;
          float rib = smoothstep(0.34, 0.92, s1 * 0.62 + s2 * 0.38);
          float vFade = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
          vec3 col = mix(uColorA, mix(uColorB, vec3(0.95, 0.98, 1.0), 0.28), rib);
          float alpha = (0.14 + rib * 0.68) * vFade * uFade;
          if (alpha < 0.03) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const mesh = new THREE.Mesh(this.sharedCylinderGeo, mat);
    mesh.position.set(x, height * 0.5, z);
    this.addEffect(
      mesh,
      duration,
      (p, dt) => {
        uniforms.uTime.value += dt;
        const rise = p < 0.18 ? p / 0.18 : 1;
        const fade = p > 0.46 ? 1 - (p - 0.46) / 0.54 : 1;
        uniforms.uFade.value = fade;
        const rad = radius * (0.48 + rise * 0.52) * (0.74 + fade * 0.26);
        mesh.scale.set(rad, height * rise, rad);
        mesh.position.y = height * rise * 0.5;
        mesh.rotation.y += dt * spinSpeed * 0.65;
      },
      [mat]
    );
  }

  /**
   * GLSL Elemental Weapon Slash Trail Ribbon (hot white leading arc + smooth dissolving plasma/water wake)
   */
  private spawnWeaponSlashTrail(
    x: number,
    z: number,
    yaw: number,
    colorHex: number,
    comboStep: number
  ): void {
    const uniforms = {
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uProgress;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          // vUv.y radial, vUv.x along arc
          float edgeSoft = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          float leading = smoothstep(0.15, 0.96, vUv.x);
          float streak = 0.7 + 0.3 * sin(vUv.y * 28.0 + uProgress * 12.0);
          float fade = 1.0 - uProgress;
          float alpha = edgeSoft * leading * streak * fade * 0.85;
          if (alpha < 0.02) discard;
          vec3 col = mix(uColor, vec3(1.0, 0.98, 0.92), smoothstep(0.65, 1.0, vUv.x) * 0.75);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const slash = new THREE.Mesh(this.sharedSlashGeo, mat);
    slash.rotation.x = -Math.PI / 2 + (comboStep === 1 ? -0.18 : 0.16);
    slash.rotation.z = yaw - Math.PI / 2;
    slash.position.set(x, 1.45, z);
    const baseScale = comboStep === 2 ? 1.55 : 1.18;

    this.addEffect(
      slash,
      0.26,
      (p) => {
        uniforms.uProgress.value = p;
        const dir = comboStep === 1 ? -1 : 1;
        slash.rotation.z = yaw - Math.PI / 2 + dir * (-0.6 + p * 1.5);
        slash.scale.setScalar(baseScale * (0.85 + p * 0.32));
      },
      [mat]
    );
  }

  public spawnShowcaseBurst(x: number, z: number, godId: GodId): void {
    const colorHex = GODS[godId].glowHex;
    this.triggerFlash(x, 2.5, z, colorHex, 10);
    this.spawnShockwaveRing(x, z, 4.6, colorHex, 0.58);
    this.emitBurst(x, 1.2, z, colorHex, 26, 6.5, 6.2, 0.18, 8);
    if (godId === 'zeus') {
      this.spawnLightningBolt(
        new THREE.Vector3(x + 0.4, 24, z - 0.4),
        new THREE.Vector3(x, 0.4, z),
        0x74c0fc,
        0.4,
        1.0
      );
    } else if (godId === 'poseidon') {
      this.spawnEnergyPillar(x, z, 1.4, 4.8, 0x0ca6c4, 0.55, 7);
    }
  }

  public spawnFromEvent(ev: VfxBroadcast): void {
    const godId = ev.godId ?? 'poseidon';
    const glowHex = GODS[godId].glowHex;

    if (ev.kind === 'enemy_windup') {
      const duration = ev.archetype === 'colossus' ? 0.85 : 0.65;
      this.spawnEnemyTelegraph(ev.x, ev.z, ev.radius, duration);
      return;
    }

    if (ev.kind === 'enemy_slam') {
      const col = ev.archetype === 'colossus' ? 0xff4500 : 0xff7b29;
      this.triggerFlash(ev.x, 2.0, ev.z, col, ev.archetype === 'colossus' ? 14 : 6);
      this.spawnShockwaveRing(ev.x, ev.z, ev.radius * 1.15, col, 0.48);
      this.emitBurst(ev.x, 0.6, ev.z, col, ev.archetype === 'colossus' ? 38 : 16, 9, 6, 0.22, 13);
      if (ev.archetype === 'colossus') {
        this.spawnEnergyPillar(ev.x, ev.z, ev.radius * 0.36, 9.5, 0xff5500, 0.55, 6);
      }
      return;
    }

    if (ev.kind === 'level_up') {
      this.triggerFlash(ev.x, 3.0, ev.z, 0xffe066, 15);
      this.spawnEnergyPillar(ev.x, ev.z, 2.1, 16, 0xffe066, 0.95, 5);
      this.spawnShockwaveRing(ev.x, ev.z, 7.5, 0xffd43b, 0.75);
      this.emitBurst(ev.x, 1.5, ev.z, 0xffe066, 36, 7, 10, 0.2, 6);
      return;
    }

    if (ev.kind === 'dash') {
      this.spawnShockwaveRing(ev.x, ev.z, 2.2, glowHex, 0.3);
      this.spawnShockwaveRing(ev.targetX, ev.targetZ, 2.5, glowHex, 0.32);
      this.emitBurst(ev.x, 1.0, ev.z, glowHex, 14, 5, 3, 0.16, 6);
      return;
    }

    if (ev.kind === 'primary') {
      const comboStep = ev.comboStep ?? 0;
      this.spawnWeaponSlashTrail(ev.x, ev.z, ev.yaw, glowHex, comboStep);
      this.emitBurst(
        ev.x + Math.sin(ev.yaw) * 2.4,
        1.35,
        ev.z + Math.cos(ev.yaw) * 2.4,
        glowHex,
        comboStep === 2 ? 20 : 10,
        6.8,
        3.5,
        0.15,
        9
      );
      return;
    }

    // --- GOD-SPECIFIC SIGNATURE SKILLS (Q, E, R) ---
    this.triggerFlash(ev.targetX || ev.x, 2.8, ev.targetZ || ev.z, glowHex, ev.kind === 'r' ? 16 : 9);

    if (godId === 'poseidon') {
      if (ev.kind === 'q') {
        // Maelstrom Surge: Sculpted curling ocean-foam tidal wave with animated caustics
        const waveGeo = new THREE.CylinderGeometry(2.6, 2.6, 5.4, 24, 4, true, -0.78, 1.56);
        const uniforms = { uFade: { value: 1 }, uTime: { value: 0 } };
        const waveMat = new THREE.ShaderMaterial({
          uniforms,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          vertexShader: `
            uniform float uTime;
            varying vec2 vUv;
            void main() {
              vUv = uv;
              vec3 p = position;
              p.x += sin(uv.y * 10.0 + uTime * 14.0) * 0.16;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform float uFade;
            uniform float uTime;
            varying vec2 vUv;
            void main() {
              float caustic = sin(vUv.y * 22.0 + sin(vUv.x * 14.0 - uTime * 11.0)) * 0.5 + 0.5;
              float crest = smoothstep(0.62, 1.0, vUv.x + caustic * 0.12);
              vec3 deepSea = vec3(0.02, 0.28, 0.48);
              vec3 aqua = vec3(0.08, 0.74, 0.88);
              vec3 foam = vec3(0.88, 0.98, 1.0);
              vec3 col = mix(deepSea, aqua, vUv.x * 0.85 + caustic * 0.22);
              col = mix(col, foam, crest * 0.9);
              float edge = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
              gl_FragColor = vec4(col, edge * 0.88 * uFade);
            }
          `,
        });
        const wave = new THREE.Mesh(waveGeo, waveMat);
        wave.rotation.z = Math.PI / 2;
        wave.rotation.y = ev.yaw;
        wave.position.set(ev.x, 1.4, ev.z);
        const dx = Math.sin(ev.yaw) * 14.5;
        const dz = Math.cos(ev.yaw) * 14.5;
        this.addEffect(
          wave,
          0.56,
          (p, dt) => {
            uniforms.uTime.value += dt;
            uniforms.uFade.value = 1 - p;
            wave.position.set(ev.x + dx * p, 1.15 + Math.sin(p * Math.PI) * 1.15, ev.z + dz * p);
            wave.scale.setScalar(0.85 + p * 0.72);
          },
          [waveGeo, waveMat]
        );
        this.emitBurst(ev.x + dx * 0.35, 1.4, ev.z + dz * 0.35, 0x38bdf8, 30, 9, 7, 0.22, 12);
      } else if (ev.kind === 'e') {
        this.spawnEnergyPillar(ev.targetX, ev.targetZ, 2.2, 12.0, 0x0ca6c4, 0.72, 10);
        this.spawnEnergyPillar(ev.targetX, ev.targetZ, 0.95, 14.5, 0x7dd3fc, 0.65, -14);
        this.spawnShockwaveRing(ev.targetX, ev.targetZ, ev.radius * 1.15, 0x22b8cf, 0.65);
        this.emitBurst(ev.targetX, 1.2, ev.targetZ, 0x38bdf8, 42, 8.5, 15, 0.22, 16);
      } else if (ev.kind === 'r') {
        this.spawnShockwaveRing(ev.x, ev.z, ev.radius * 1.2, 0x0ca6c4, 1.0);
        this.spawnEnergyPillar(ev.x, ev.z, 3.0, 13.0, 0x0891b2, 1.05, 8);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + ev.yaw;
          const gx = ev.x + Math.cos(a) * 6.5;
          const gz = ev.z + Math.sin(a) * 6.5;
          this.spawnEnergyPillar(gx, gz, 1.5, 11.0, 0x38bdf8, 0.95, 11);
          this.spawnShockwaveRing(gx, gz, 4.2, 0x22b8cf, 0.75);
        }
        this.emitBurst(ev.x, 1.6, ev.z, 0x38bdf8, 65, 13, 14, 0.24, 13);
      }
      return;
    }

    if (godId === 'zeus') {
      if (ev.kind === 'q') {
        let prev = new THREE.Vector3(ev.x, 1.85, ev.z);
        const targets =
          ev.chainTargets && ev.chainTargets.length > 0
            ? ev.chainTargets
            : [{ x: ev.targetX, z: ev.targetZ }];
        for (const t of targets) {
          const next = new THREE.Vector3(t.x, 1.55, t.z);
          this.spawnLightningBolt(prev, next, 0x74c0fc, 0.42, 0.75);
          this.spawnShockwaveRing(t.x, t.z, 3.0, 0x74c0fc, 0.38);
          this.emitBurst(t.x, 1.5, t.z, 0xffe066, 18, 8.5, 6, 0.18, 9);
          prev = next;
        }
      } else if (ev.kind === 'e') {
        this.spawnLightningBolt(
          new THREE.Vector3(ev.x, 1.4, ev.z),
          new THREE.Vector3(ev.targetX, 1.4, ev.targetZ),
          0x74c0fc,
          0.38,
          0.7
        );
        this.spawnShockwaveRing(ev.x, ev.z, 3.8, 0xffd43b, 0.42);
        this.spawnShockwaveRing(ev.targetX, ev.targetZ, ev.radius * 1.15, 0x74c0fc, 0.5);
        this.emitBurst(ev.targetX, 1.4, ev.targetZ, 0xffe066, 32, 10, 7, 0.2, 10);
      } else if (ev.kind === 'r') {
        this.spawnShockwaveRing(ev.x, ev.z, ev.radius * 1.2, 0xffe066, 0.95);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          const dist = i === 0 ? 0.5 : 6.8;
          const lx = ev.x + Math.cos(a) * dist;
          const lz = ev.z + Math.sin(a) * dist;
          this.spawnLightningBolt(
            new THREE.Vector3(lx + (Math.random() - 0.5) * 3, 36, lz + (Math.random() - 0.5) * 3),
            new THREE.Vector3(lx, 0.2, lz),
            0x74c0fc,
            0.78,
            1.35
          );
          this.spawnEnergyPillar(lx, lz, 1.3, 24, 0x74c0fc, 0.65, 14);
          this.spawnShockwaveRing(lx, lz, 4.8, 0xffd43b, 0.65);
        }
        this.emitBurst(ev.x, 1.8, ev.z, 0xffe066, 65, 14, 12, 0.22, 11);
      }
      return;
    }

    if (godId === 'hades') {
      if (ev.kind === 'q') {
        const start = new THREE.Vector3(ev.x, 1.45, ev.z);
        const end = new THREE.Vector3(ev.targetX, 1.45, ev.targetZ);
        this.spawnLightningBolt(start, end, 0xff4569, 0.45, 0.45);
        this.spawnLightningBolt(start, end, 0xcc5de8, 0.42, 0.85);
        this.spawnShockwaveRing(ev.targetX, ev.targetZ, 3.6, 0xff4569, 0.48);
        this.emitBurst(ev.targetX, 1.2, ev.targetZ, 0xff4569, 28, 8, 6, 0.2, 8);
      } else if (ev.kind === 'e') {
        this.spawnShockwaveRing(ev.x, ev.z, 3.4, 0x9c36b5, 0.42);
        this.spawnShockwaveRing(ev.targetX, ev.targetZ, ev.radius * 1.15, 0xff4569, 0.58);
        this.spawnEnergyPillar(ev.targetX, ev.targetZ, 2.0, 8.5, 0xcc5de8, 0.55, -8);
        this.emitBurst(ev.targetX, 1.3, ev.targetZ, 0xff4569, 34, 9, 8, 0.22, 8);
      } else if (ev.kind === 'r') {
        this.spawnShockwaveRing(ev.x, ev.z, ev.radius * 1.15, 0xff2a55, 1.1);
        this.spawnShockwaveRing(ev.x, ev.z, ev.radius * 0.72, 0xcc5de8, 1.0);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const rx = ev.x + Math.cos(a) * 6.8;
          const rz = ev.z + Math.sin(a) * 6.8;
          this.spawnEnergyPillar(rx, rz, 1.25, 14, i % 2 === 0 ? 0xff3b5c : 0xae3ec9, 1.0, 7);
        }
        this.emitBurst(ev.x, 1.2, ev.z, 0xff4569, 65, 11, 13, 0.24, 6);
      }
      return;
    }

    // Ares (War & Magma)
    if (ev.kind === 'q') {
      this.spawnLightningBolt(
        new THREE.Vector3(ev.x, 1.15, ev.z),
        new THREE.Vector3(ev.targetX, 1.15, ev.targetZ),
        0xff6b2b,
        0.38,
        0.5
      );
      this.spawnShockwaveRing(ev.targetX, ev.targetZ, ev.radius * 1.15, 0xff5500, 0.5);
      this.emitBurst(ev.targetX, 1.2, ev.targetZ, 0xff7b29, 34, 11, 8, 0.22, 13);
    } else if (ev.kind === 'e') {
      this.spawnShockwaveRing(ev.targetX, ev.targetZ, ev.radius * 1.25, 0xff4500, 0.62);
      this.spawnShockwaveRing(ev.targetX, ev.targetZ, ev.radius * 0.7, 0xffb703, 0.5);
      this.spawnEnergyPillar(ev.targetX, ev.targetZ, 2.4, 10.5, 0xff5400, 0.58, 9);
      this.emitBurst(ev.targetX, 0.8, ev.targetZ, 0xff6b2b, 46, 12, 13, 0.24, 16);
    } else if (ev.kind === 'r') {
      this.spawnShockwaveRing(ev.x, ev.z, ev.radius * 1.2, 0xff3b00, 1.05);
      this.spawnEnergyPillar(ev.x, ev.z, 3.4, 12.5, 0xff6b1a, 1.0, 14);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + ev.yaw;
        const fx = ev.x + Math.cos(a) * 6.5;
        const fz = ev.z + Math.sin(a) * 6.5;
        this.spawnEnergyPillar(fx, fz, 1.65, 13.5, 0xff4500, 0.95, -10);
        this.spawnShockwaveRing(fx, fz, 4.2, 0xffa62b, 0.7);
      }
      this.emitBurst(ev.x, 1.5, ev.z, 0xff8829, 70, 14, 14, 0.25, 14);
    }
  }

  public update(dt: number): void {
    // Decay dynamic impact flash light
    if (this.flashIntensity > 0.05) {
      this.flashIntensity = THREE.MathUtils.damp(this.flashIntensity, 0, 7.5, dt);
      this.flashLight.intensity = this.flashIntensity;
    } else if (this.flashLight.intensity > 0) {
      this.flashLight.intensity = 0;
    }

    for (let i = this.activeEffects.length - 1; i >= 0; i--) {
      const fx = this.activeEffects[i];
      fx.age += dt;
      const p = Math.min(1, fx.age / fx.maxAge);
      fx.update(p, dt);
      if (fx.age >= fx.maxAge) {
        fx.dispose();
        this.activeEffects.splice(i, 1);
      }
    }

    let dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      p.vy -= p.gravity * dt;
      p.vx *= Math.max(0, 1 - dt * 1.4);
      p.vz *= Math.max(0, 1 - dt * 1.4);
      p.x += p.vx * dt;
      p.y = Math.max(0.08, p.y + p.vy * dt);
      p.z += p.vz * dt;

      const lifeT = 1 - p.age / p.maxAge;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.age * 7, p.age * 5, 0);
      _dummy.scale.setScalar(p.size * (0.25 + lifeT * 1.15));
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      _color.setRGB(p.r, p.g, p.b);
      this.particleMesh.setColorAt(i, _color);
    }

    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  public dispose(): void {
    this.scene.remove(this.flashLight);
    for (const fx of this.activeEffects) fx.dispose();
    this.activeEffects = [];
    this.scene.remove(this.particleMesh);
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.sharedPlaneGeo.dispose();
    this.sharedCylinderGeo.dispose();
    this.sharedSlashGeo.dispose();
  }
}
