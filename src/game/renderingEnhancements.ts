import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GraphicsPreset, SeasonType, WeatherType } from './types';

// Pre-allocated scratch helpers (zero GC inside frame loop)
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _v3C = new THREE.Vector3();
const _v4A = new THREE.Vector4();
const _mat4A = new THREE.Matrix4();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();
const _colorC = new THREE.Color();

export interface SkyLightingParams {
  timeOfDayHours: number;
  weather: WeatherType;
  season: SeasonType;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  horizonColor: THREE.Color;
  rainFactor: number;
  heatIntensity: number;
  lightningFlash: number;
  dt: number;
}

// ---------------------------------------------------------------------------
// 3. PROCEDURAL ATMOSPHERIC SKY DOME + DYNAMIC HDRI (PMREM) LIGHTING
// ---------------------------------------------------------------------------
const SKY_DOME_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = position;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SKY_DOME_FRAG = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunIntensity;
  uniform float uCloudCoverage;
  uniform float uCloudDarkness;
  uniform float uTime;
  uniform float uNightFactor;
  uniform float uLightningFlash;
  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.52;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += amp * vnoise(p);
      p = rot * p * 2.05 + vec2(1.7, 9.2);
      amp *= 0.48;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float elev = dir.y;

    // Smooth atmospheric vertical gradient (Rayleigh feel)
    float skyT = pow(clamp(elev, 0.0, 1.0), 0.55);
    vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.36, skyT));
    col = mix(col, uZenithColor, smoothstep(0.28, 0.92, skyT));

    // Below horizon: subtle floodplain bounce matching haze
    if (elev < 0.0) {
      col = mix(uHorizonColor, uGroundColor, smoothstep(0.0, -0.25, elev));
    }

    // Mie forward scattering halo around sun (or moon at night)
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float mieBroad = pow(sunDot, 5.0) * 0.28 * (1.0 - uCloudDarkness * 0.6);
    float mieCore = pow(sunDot, 48.0) * 0.55 * (1.0 - uCloudDarkness * 0.78);
    float disc = smoothstep(0.9983, 0.9994, sunDot) * (1.0 - uCloudDarkness * 0.9);
    col += uSunColor * (mieBroad + mieCore) * uSunIntensity;
    col += mix(uSunColor, vec3(1.0, 0.98, 0.92), 0.6) * disc * (uSunIntensity * 2.2 + 0.3);

    // Subtle soft horizon band glow (tropical humidity)
    float horizonGlow = exp(-abs(elev) * 11.5);
    col = mix(col, uHorizonColor * 1.04, horizonGlow * 0.38);

    // Procedural tropical cumulus / monsoon cloud deck
    if (elev > 0.015) {
      vec2 cloudUv = dir.xz / (elev + 0.17) * 1.15;
      vec2 drift = vec2(uTime * 0.012, uTime * 0.005);
      float c = fbm(cloudUv + drift);
      float cDetail = fbm(cloudUv * 2.3 - drift * 1.4);
      float shape = c * 0.76 + cDetail * 0.24;
      float threshold = mix(0.68, 0.26, uCloudCoverage);
      float mask = smoothstep(threshold, threshold + 0.24, shape);
      // Fade cleanly into horizon fog so clouds never clip sharply
      mask *= smoothstep(0.015, 0.22, elev);

      // Cloud self-shading (bright sun-facing rim vs cool slate belly)
      float sunRim = smoothstep(threshold - 0.05, threshold + 0.18, fbm(cloudUv + drift + uSunDir.xz * 0.16));
      vec3 cloudBright = mix(vec3(0.95, 0.96, 0.98), uSunColor * 1.15, 0.35 + mieBroad * 0.45);
      vec3 cloudDark = mix(uHorizonColor * 0.68, vec3(0.20, 0.25, 0.32), uCloudDarkness * 0.78 + uNightFactor * 0.55);
      vec3 cloudCol = mix(cloudDark, cloudBright, clamp(0.45 + (1.0 - sunRim) * 0.45 + pow(sunDot, 3.0) * 0.3 - uCloudDarkness * 0.38, 0.0, 1.0));
      cloudCol = mix(cloudCol, vec3(0.84, 0.91, 1.0), clamp(uLightningFlash * 0.58, 0.0, 0.75));
      col = mix(col, cloudCol, mask * mix(0.55, 0.92, uCloudCoverage));
    }

    // Subtle lightning sky-sheet glow
    if (uLightningFlash > 0.01) {
      col = mix(col, vec3(0.82, 0.90, 1.0), clamp(uLightningFlash * 0.32 * smoothstep(-0.05, 0.45, elev), 0.0, 0.55));
    }

    // Tiny micro-dither to prevent 8-bit sky gradient banding
    float dither = (hash21(gl_FragCoord.xy) - 0.5) * (1.0 / 255.0);
    col = max(col + dither, vec3(0.0));

    gl_FragColor = vec4(col, 1.0);
  }
`;

export class ProceduralSkyAndHdri {
  public readonly skyMesh: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private envScene: THREE.Scene;
  private envDomeMat: THREE.ShaderMaterial;
  private envSunLobe: THREE.Mesh;
  private envSunLobeMat: THREE.MeshBasicMaterial;
  private envGroundDisc: THREE.Mesh;
  private envGroundMat: THREE.MeshBasicMaterial;
  private envLampLobes: THREE.Mesh[] = [];
  private pmrem: THREE.PMREMGenerator;
  private lastEnvKey = '';
  private currentEnvRT: THREE.WebGLRenderTarget | null = null;
  private elapsed = 0;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader?.();

    // Main visible sky dome (renders first, ignores scene fog)
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uZenithColor: { value: new THREE.Color(0x2d74b8) },
        uMidColor: { value: new THREE.Color(0x63a9d8) },
        uHorizonColor: { value: new THREE.Color(0x9bd0e8) },
        uGroundColor: { value: new THREE.Color(0x4b5c43) },
        uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() },
        uSunColor: { value: new THREE.Color(0xfff4d6) },
        uSunIntensity: { value: 1.0 },
        uCloudCoverage: { value: 0.38 },
        uCloudDarkness: { value: 0.12 },
        uTime: { value: 0 },
        uNightFactor: { value: 0 },
        uLightningFlash: { value: 0 },
      },
      vertexShader: SKY_DOME_VERT,
      fragmentShader: SKY_DOME_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(1080, 32, 20), this.skyMat);
    this.skyMesh.name = 'habiganj_sky_dome';
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -100;
    scene.add(this.skyMesh);

    // Dedicated HDRI environment baking scene (mirrors sky + floodplain + sun specular lobe)
    this.envScene = new THREE.Scene();
    this.envDomeMat = this.skyMat.clone();
    this.envDomeMat.uniforms.uCloudCoverage = { value: 0.35 };
    const envSphere = new THREE.Mesh(new THREE.SphereGeometry(28, 24, 16), this.envDomeMat);
    this.envScene.add(envSphere);

    // Bright HDR solar specular emitter for crisp metallic/clearcoat highlights
    this.envSunLobeMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(6.0, 5.4, 4.2),
      toneMapped: false,
    });
    this.envSunLobe = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 12), this.envSunLobeMat);
    this.envScene.add(this.envSunLobe);

    // Warm/cool sky fill bounce cards inside the HDRI probe for richer vehicle & chrome reflections
    const softboxTop = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.65, 2.0), side: THREE.DoubleSide })
    );
    softboxTop.position.set(0, 18, 0);
    softboxTop.rotation.x = Math.PI / 2;
    this.envScene.add(softboxTop);

    // Green-earth floodplain ground bounce hemisphere disc
    this.envGroundMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.28, 0.32, 0.22),
      side: THREE.DoubleSide,
    });
    this.envGroundDisc = new THREE.Mesh(new THREE.CircleGeometry(24, 20), this.envGroundMat);
    this.envGroundDisc.position.set(0, -4, 0);
    this.envGroundDisc.rotation.x = -Math.PI / 2;
    this.envScene.add(this.envGroundDisc);

    // Night streetlamp amber bounce globes (visible only at night/dusk)
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.4;
      const lobe = new THREE.Mesh(
        new THREE.SphereGeometry(1.1, 8, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 2.3, 0.9), toneMapped: false })
      );
      lobe.position.set(Math.cos(ang) * 14, -1.2, Math.sin(ang) * 14);
      lobe.visible = false;
      this.envScene.add(lobe);
      this.envLampLobes.push(lobe);
    }
  }

  public update(
    scene: THREE.Scene,
    cameraPos: THREE.Vector3,
    params: SkyLightingParams,
    forceRebuildEnv = false
  ): void {
    this.elapsed += params.dt;
    this.skyMesh.position.copy(cameraPos);

    const h = ((params.timeOfDayHours % 24) + 24) % 24;
    const isNight = h < 5.5 || h > 18.6;
    const isGolden = (h >= 5.5 && h < 7.6) || (h >= 16.4 && h <= 18.6);
    const isRain = params.weather === 'rain';
    const isCloudy = params.weather === 'cloudy';

    // Choose atmospheric sky palette
    let zenithHex = 0x2467ae;
    let midHex = 0x5ea6d8;
    let groundHex = 0x45563b;
    let cloudCov = 0.36;
    let cloudDark = 0.1;
    let sunInt = 1.05;
    let nightFactor = 0;

    if (isNight) {
      zenithHex = 0x040914;
      midHex = 0x0a162a;
      groundHex = 0x10141c;
      cloudCov = isRain ? 0.85 : 0.25;
      cloudDark = 0.92;
      sunInt = isRain ? 0.12 : 0.32; // soft moon glow
      nightFactor = 1.0;
    } else if (isRain) {
      zenithHex = 0x2c3a49;
      midHex = 0x3e4d5e;
      groundHex = 0x2c3534;
      cloudCov = params.season === 'monsoon' ? 0.94 : 0.82;
      cloudDark = 0.85;
      sunInt = 0.32;
    } else if (isGolden) {
      zenithHex = 0x27406b;
      midHex = 0xa8645c;
      groundHex = 0x4e4234;
      cloudCov = isCloudy ? 0.68 : 0.44;
      cloudDark = 0.22;
      sunInt = 1.35;
    } else if (isCloudy) {
      zenithHex = 0x536b82;
      midHex = 0x7b93a8;
      groundHex = 0x465242;
      cloudCov = 0.78;
      cloudDark = 0.48;
      sunInt = 0.62;
    } else if (params.season === 'winter') {
      zenithHex = 0x3a6fa1;
      midHex = 0x7eaac9;
      groundHex = 0x4a5544;
      cloudCov = 0.2;
      cloudDark = 0.08;
      sunInt = 0.92;
    } else if (params.season === 'summer') {
      zenithHex = 0x1e60a8;
      midHex = 0x5ba3d4;
      groundHex = 0x566041;
      cloudCov = 0.32;
      cloudDark = 0.06;
      sunInt = 1.25;
    }

    const u = this.skyMat.uniforms;
    (u.uZenithColor.value as THREE.Color).setHex(zenithHex);
    (u.uMidColor.value as THREE.Color).setHex(midHex);
    (u.uHorizonColor.value as THREE.Color).copy(params.horizonColor);
    (u.uGroundColor.value as THREE.Color).setHex(groundHex);
    (u.uSunDir.value as THREE.Vector3).copy(params.sunDir);
    (u.uSunColor.value as THREE.Color).copy(params.sunColor);
    u.uSunIntensity.value = sunInt;
    u.uCloudCoverage.value = cloudCov;
    u.uCloudDarkness.value = cloudDark;
    u.uTime.value = this.elapsed;
    u.uNightFactor.value = nightFactor;
    u.uLightningFlash.value = params.lightningFlash;

    // Quantize HDRI rebuild key so PMREM only bakes on genuine lighting regime changes
    const hourBucket = Math.floor(h * 2); // every 30 in-game minutes
    const key = `${hourBucket}|${params.weather}|${params.season}|${isNight ? 'n' : 'd'}`;
    if (forceRebuildEnv || key !== this.lastEnvKey) {
      this.lastEnvKey = key;
      this.bakeEnvironment(scene, params, zenithHex, midHex, groundHex, cloudCov, cloudDark, sunInt, nightFactor);
    }

    // Smoothly scale PBR environment intensity with weather & lightning flashes
    const baseEnvInt = isNight ? 0.42 : isRain ? 0.68 : isGolden ? 1.05 : isCloudy ? 0.78 : 0.96;
    scene.environmentIntensity = baseEnvInt + params.lightningFlash * 0.65;
  }

  private bakeEnvironment(
    scene: THREE.Scene,
    params: SkyLightingParams,
    zenithHex: number,
    midHex: number,
    groundHex: number,
    cloudCov: number,
    cloudDark: number,
    sunInt: number,
    nightFactor: number
  ): void {
    const eu = this.envDomeMat.uniforms;
    (eu.uZenithColor.value as THREE.Color).setHex(zenithHex);
    (eu.uMidColor.value as THREE.Color).setHex(midHex);
    (eu.uHorizonColor.value as THREE.Color).copy(params.horizonColor);
    (eu.uGroundColor.value as THREE.Color).setHex(groundHex);
    (eu.uSunDir.value as THREE.Vector3).copy(params.sunDir);
    (eu.uSunColor.value as THREE.Color).copy(params.sunColor);
    eu.uSunIntensity.value = sunInt;
    eu.uCloudCoverage.value = cloudCov;
    eu.uCloudDarkness.value = cloudDark;
    eu.uNightFactor.value = nightFactor;
    eu.uLightningFlash.value = 0;

    // Position the HDR solar emitter lobe along sunDir
    this.envSunLobe.position.copy(params.sunDir).multiplyScalar(20);
    const hdrMult = nightFactor > 0.5 ? 1.1 : params.weather === 'rain' ? 1.6 : 5.5;
    this.envSunLobeMat.color.copy(params.sunColor).multiplyScalar(hdrMult);
    this.envGroundMat.color.setHex(groundHex).multiplyScalar(nightFactor > 0.5 ? 0.65 : 0.95);
    this.envLampLobes.forEach((l) => {
      l.visible = nightFactor > 0.5 || params.weather === 'rain';
    });

    try {
      const nextRT = this.pmrem.fromScene(this.envScene, 0.035);
      scene.environment = nextRT.texture;
      if (this.currentEnvRT) {
        this.currentEnvRT.dispose();
      }
      this.currentEnvRT = nextRT;
    } catch {
      // Keep previous environment lighting if mobile WebGL driver rejects PMREM bake
    }
  }

  public dispose(renderer?: THREE.WebGLRenderer, scene?: THREE.Scene): void {
    if (scene) {
      scene.remove(this.skyMesh);
      if (this.currentEnvRT && scene.environment === this.currentEnvRT.texture) {
        scene.environment = null;
      }
    }
    this.skyMesh.geometry.dispose();
    this.skyMat.dispose();
    this.envScene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      m.geometry?.dispose();
      if (m.material instanceof THREE.Material) m.material.dispose();
    });
    this.currentEnvRT?.dispose();
    this.currentEnvRT = null;
    if (renderer) {
      // safe disposal guard
      this.pmrem.dispose();
    } else {
      this.pmrem.dispose();
    }
  }
}

// ---------------------------------------------------------------------------
// 4. MOBILE-SAFE PLANAR WATER REFLECTION (UnsignedByteType, zero MSAA!)
// ---------------------------------------------------------------------------
export interface PlanarReflectionUniforms {
  uPlanarMap: { value: THREE.Texture | null };
  uPlanarMatrix: { value: THREE.Matrix4 };
  uPlanarEnabled: { value: number };
}

export class PlanarWaterReflection {
  public readonly uniforms: PlanarReflectionUniforms;
  private renderTarget: THREE.WebGLRenderTarget;
  private virtualCamera = new THREE.PerspectiveCamera();
  private reflectorPlane = new THREE.Plane();
  private planeNormal = new THREE.Vector3(0, 1, 0);
  private planeOrigin = new THREE.Vector3(0, -0.42, 0);
  private clipPlane = new THREE.Vector4();
  private q = new THREE.Vector4();
  private textureMatrix = new THREE.Matrix4();
  private reflectionActive = false;
  private targetSize = 512;
  private frameSkip = 0;

  constructor(waterY = -0.42, initialSize = 512) {
    this.planeOrigin.set(0, waterY, 0);
    this.targetSize = initialSize;
    // Strictly UnsignedByteType with samples: 0 — immune to mobile WebGL2 HalfFloat/MSAA corruption
    this.renderTarget = new THREE.WebGLRenderTarget(initialSize, initialSize, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
      samples: 0,
    });
    this.uniforms = {
      uPlanarMap: { value: this.renderTarget.texture },
      uPlanarMatrix: { value: this.textureMatrix },
      uPlanarEnabled: { value: 0 },
    };
  }

  public setResolution(size: number): void {
    const clamped = Math.max(256, Math.min(768, size));
    if (clamped === this.targetSize) return;
    this.targetSize = clamped;
    this.renderTarget.setSize(clamped, clamped);
  }

  public renderReflection(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    hiddenMeshes: THREE.Object3D[],
    options: {
      enabled: boolean;
      maxDistToWater: number;
      nearestRiverDist: number;
    }
  ): void {
    if (
      !options.enabled ||
      this.reflectionActive ||
      options.nearestRiverDist > options.maxDistToWater ||
      camera.position.y <= this.planeOrigin.y + 0.15
    ) {
      this.uniforms.uPlanarEnabled.value = 0;
      return;
    }

    // Gentle update pacing when moderately far from the river (saves GPU on mobile)
    this.frameSkip++;
    if (options.nearestRiverDist > 180 && this.frameSkip % 2 !== 0) {
      this.uniforms.uPlanarEnabled.value = 1;
      return;
    }

    this.reflectionActive = true;
    const savedVis = hiddenMeshes.map((m) => m.visible);
    hiddenMeshes.forEach((m) => {
      m.visible = false;
    });

    const camPos = _v3A.setFromMatrixPosition(camera.matrixWorld);
    // Mirror camera position across horizontal water plane y = planeOrigin.y
    _v3B.copy(camPos);
    _v3B.y = 2 * this.planeOrigin.y - camPos.y;

    // Mirror camera look target across water plane
    _v3C.set(0, 0, -1).applyQuaternion(camera.quaternion).add(camPos);
    _v3C.y = 2 * this.planeOrigin.y - _v3C.y;

    // Reflected up vector
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    up.y = -up.y;

    this.virtualCamera.fov = camera.fov;
    this.virtualCamera.aspect = camera.aspect;
    this.virtualCamera.near = camera.near;
    this.virtualCamera.far = camera.far;
    this.virtualCamera.position.copy(_v3B);
    this.virtualCamera.up.copy(up);
    this.virtualCamera.lookAt(_v3C);
    this.virtualCamera.updateMatrixWorld();
    this.virtualCamera.matrixWorldInverse.copy(this.virtualCamera.matrixWorld).invert();
    this.virtualCamera.projectionMatrix.copy(camera.projectionMatrix);

    // Update projective texture matrix before oblique clip modifies projection
    this.textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    this.textureMatrix.multiply(this.virtualCamera.projectionMatrix);
    this.textureMatrix.multiply(this.virtualCamera.matrixWorldInverse);

    // Apply Lengyel oblique near-clipping plane at the water surface
    this.reflectorPlane.setFromNormalAndCoplanarPoint(this.planeNormal, this.planeOrigin);
    this.reflectorPlane.applyMatrix4(this.virtualCamera.matrixWorldInverse);
    this.clipPlane.set(
      this.reflectorPlane.normal.x,
      this.reflectorPlane.normal.y,
      this.reflectorPlane.normal.z,
      this.reflectorPlane.constant
    );

    const proj = this.virtualCamera.projectionMatrix;
    const e = proj.elements;
    this.q.x = (Math.sign(this.clipPlane.x) + e[8]) / e[0];
    this.q.y = (Math.sign(this.clipPlane.y) + e[9]) / e[5];
    this.q.z = -1.0;
    this.q.w = (1.0 + e[10]) / e[14];
    this.clipPlane.multiplyScalar(2.0 / this.clipPlane.dot(this.q));
    e[2] = this.clipPlane.x;
    e[6] = this.clipPlane.y;
    e[10] = this.clipPlane.z + 1.0 - 0.004;
    e[14] = this.clipPlane.w;

    // Render scene into reflection target (disable shadow map re-render for massive speedup)
    const prevTarget = renderer.getRenderTarget();
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevXr = renderer.xr.enabled;
    const prevTone = renderer.toneMapping;
    renderer.shadowMap.autoUpdate = false;
    renderer.xr.enabled = false;
    renderer.toneMapping = THREE.NoToneMapping;

    try {
      renderer.setRenderTarget(this.renderTarget);
      renderer.clear();
      renderer.render(scene, this.virtualCamera);
      this.uniforms.uPlanarEnabled.value = 1;
    } catch {
      this.uniforms.uPlanarEnabled.value = 0;
    } finally {
      renderer.setRenderTarget(prevTarget);
      renderer.shadowMap.autoUpdate = prevShadowAuto;
      renderer.xr.enabled = prevXr;
      renderer.toneMapping = prevTone;
      hiddenMeshes.forEach((m, idx) => {
        m.visible = savedVis[idx];
      });
      this.reflectionActive = false;
    }
  }

  public dispose(): void {
    this.renderTarget.dispose();
  }
}

// ---------------------------------------------------------------------------
// 5. VOLUMETRIC FOG LAYERS & CREPUSCULAR SUNBEAMS
// ---------------------------------------------------------------------------
export class VolumetricAtmosphere {
  private group = new THREE.Group();
  private mistLayers: THREE.Mesh[] = [];
  private mistMat: THREE.ShaderMaterial;
  private shaftGroup = new THREE.Group();
  private shaftMat: THREE.ShaderMaterial;
  private shaftMeshes: THREE.Mesh[] = [];
  private elapsed = 0;

  constructor(scene: THREE.Scene) {
    this.group.name = 'habiganj_volumetric_fog';
    scene.add(this.group);

    // Three stacked ground-hugging drifting FBM mist sheets for volumetric valley depth
    this.mistMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0xcbd5e1) },
        uSunColor: { value: new THREE.Color(0xffe4b5) },
        uSunDir: { value: new THREE.Vector3(0.5, 0.35, 0.5).normalize() },
        uOpacity: { value: 0.0 },
        uFlash: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uOpacity;
        uniform float uFlash;
        varying vec2 vUv;
        varying vec3 vWorldPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.12);
          return fract(p.x * p.y);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        void main() {
          vec2 centered = vUv - vec2(0.5);
          float dist = length(centered) * 2.0;
          // Soft ring: clear right around player, lush volumetric veil across midground/horizon
          float innerClear = smoothstep(0.14, 0.42, dist);
          float outerFade = 1.0 - smoothstep(0.68, 1.0, dist);
          vec2 p = vWorldPos.xz * 0.0085 + vec2(uTime * 0.018, -uTime * 0.011);
          float n = noise(p) * 0.65 + noise(p * 2.2 - vec2(uTime * 0.01, uTime * 0.015)) * 0.35;
          float alpha = innerClear * outerFade * smoothstep(0.28, 0.85, n) * uOpacity;
          if (alpha < 0.005) discard;

          vec3 viewDir = normalize(vWorldPos - cameraPosition);
          float scatter = pow(max(dot(viewDir, normalize(uSunDir)), 0.0), 4.0);
          vec3 col = mix(uColor, uSunColor, scatter * 0.55);
          col = mix(col, vec3(0.84, 0.91, 1.0), clamp(uFlash * 0.6, 0.0, 0.7));
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });

    const layerSpecs = [
      { y: 2.2, size: 520 },
      { y: 7.5, size: 640 },
      { y: 15.0, size: 780 },
    ];
    layerSpecs.forEach((spec, idx) => {
      const geo = new THREE.PlaneGeometry(spec.size, spec.size);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, this.mistMat);
      mesh.position.y = spec.y;
      mesh.frustumCulled = false;
      mesh.renderOrder = 1 + idx;
      this.group.add(mesh);
      this.mistLayers.push(mesh);
    });

    // Subtle crepuscular god-ray shafts radiating from solar azimuth
    this.shaftMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xffe0a3) },
        uOpacity: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float across = 1.0 - abs(vUv.x - 0.5) * 2.0;
          across = pow(max(across, 0.0), 2.1);
          float along = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
          float shimmer = 0.8 + 0.2 * sin(uTime * 0.7 + vUv.x * 12.0);
          float a = across * along * shimmer * uOpacity;
          if (a < 0.004) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });

    const shaftGeo = new THREE.PlaneGeometry(34, 145);
    for (let i = 0; i < 6; i++) {
      const shaft = new THREE.Mesh(shaftGeo, this.shaftMat);
      shaft.frustumCulled = false;
      shaft.renderOrder = 6;
      this.shaftGroup.add(shaft);
      this.shaftMeshes.push(shaft);
    }
    this.group.add(this.shaftGroup);
  }

  public update(
    focusX: number,
    focusZ: number,
    cameraPos: THREE.Vector3,
    params: {
      dt: number;
      timeOfDayHours: number;
      weather: WeatherType;
      season: SeasonType;
      graphics: GraphicsPreset;
      rainFactor: number;
      heatIntensity: number;
      lightningFlash: number;
      sunDir: THREE.Vector3;
      sunColor: THREE.Color;
      horizonColor: THREE.Color;
    }
  ): void {
    this.elapsed += params.dt;
    const h = ((params.timeOfDayHours % 24) + 24) % 24;
    const isNight = h < 5.5 || h > 18.6;
    const isDawn = h >= 5.2 && h <= 8.5;
    const isGolden = (h >= 5.5 && h <= 8.0) || (h >= 16.0 && h <= 18.7);

    // Volumetric ground mist density
    const winterMist = params.season === 'winter' ? (isDawn ? 0.28 : 0.14) : 0;
    const monsoonMist = params.rainFactor * 0.24;
    const dawnMist = isDawn ? 0.12 : 0;
    const heatMist = params.heatIntensity * 0.08;
    const nightMist = isNight ? 0.06 : 0;
    const targetOpacity =
      params.graphics === 'low'
        ? Math.min(0.14, (winterMist + monsoonMist) * 0.5)
        : Math.min(0.32, Math.max(winterMist, monsoonMist, dawnMist, heatMist, nightMist));

    this.mistMat.uniforms.uTime.value = this.elapsed;
    this.mistMat.uniforms.uOpacity.value = THREE.MathUtils.damp(
      this.mistMat.uniforms.uOpacity.value,
      targetOpacity,
      2.0,
      params.dt
    );
    (this.mistMat.uniforms.uColor.value as THREE.Color).copy(params.horizonColor);
    (this.mistMat.uniforms.uSunColor.value as THREE.Color).copy(params.sunColor);
    (this.mistMat.uniforms.uSunDir.value as THREE.Vector3).copy(params.sunDir);
    this.mistMat.uniforms.uFlash.value = params.lightningFlash;

    const showMist = this.mistMat.uniforms.uOpacity.value > 0.008;
    for (let i = 0; i < this.mistLayers.length; i++) {
      const m = this.mistLayers[i];
      m.visible = showMist && (params.graphics !== 'low' || i === 0);
      m.position.x = focusX;
      m.position.z = focusZ;
    }

    // Crepuscular sunbeams (golden hour, hazy dawn, or warm clear mornings)
    const showShafts =
      params.graphics !== 'low' &&
      !isNight &&
      params.rainFactor < 0.45 &&
      params.sunDir.y > 0.04;
    const targetShaftOpacity = showShafts
      ? (isGolden ? 0.11 : 0.035 + params.heatIntensity * 0.04) *
        (params.weather === 'cloudy' ? 0.65 : 1.0)
      : 0;

    this.shaftMat.uniforms.uOpacity.value = THREE.MathUtils.damp(
      this.shaftMat.uniforms.uOpacity.value,
      targetShaftOpacity,
      1.8,
      params.dt
    );
    this.shaftMat.uniforms.uTime.value = this.elapsed;
    (this.shaftMat.uniforms.uColor.value as THREE.Color).copy(params.sunColor);

    const activeShafts = this.shaftMat.uniforms.uOpacity.value > 0.005;
    this.shaftGroup.visible = activeShafts;
    if (activeShafts) {
      _v3A.copy(params.sunDir).normalize();
      for (let i = 0; i < this.shaftMeshes.length; i++) {
        const shaft = this.shaftMeshes[i];
        const spread = (i - 2.5) * 44 + Math.sin(this.elapsed * 0.12 + i * 1.4) * 8;
        // Perpendicular horizontal axis to sun direction
        const perpX = -_v3A.z;
        const perpZ = _v3A.x;
        const dist = 165 + (i % 2) * 32;
        shaft.position.set(
          cameraPos.x + _v3A.x * dist + perpX * spread,
          48 + (i % 3) * 8,
          cameraPos.z + _v3A.z * dist + perpZ * spread
        );
        shaft.lookAt(cameraPos.x, shaft.position.y, cameraPos.z);
        shaft.rotateZ((i - 2.5) * 0.08 + 0.18);
      }
    }
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    this.mistLayers.forEach((m) => m.geometry.dispose());
    this.mistMat.dispose();
    this.shaftMeshes[0]?.geometry.dispose();
    this.shaftMat.dispose();
  }
}

// ---------------------------------------------------------------------------
// 6. RICH AMBIENT & VEHICLE PARTICLE SYSTEM
//    (Tire dust/spray, drifting petals, fireflies, tea-stall steam, birds)
// ---------------------------------------------------------------------------
function makeRadialTex(inner: string, mid: string, outer: string, size = 48): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const r = size / 2;
    const g = ctx.createRadialGradient(r, r, r * 0.05, r, r, r);
    g.addColorStop(0.0, inner);
    g.addColorStop(0.45, mid);
    g.addColorStop(1.0, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const TEA_STALL_ANCHORS: [number, number][] = [
  [-22, 12],
  [36, -18],
  [-110, 42],
  [165, 22],
  [-195, -80],
  [85, -145],
  [18, 175],
];

export class HabiganjAmbientParticles {
  private group = new THREE.Group();
  private puffTex: THREE.CanvasTexture;
  private glowTex: THREE.CanvasTexture;

  // A) Tire dust / rain water spray ring buffer
  private readonly dustCount = 240;
  private dustPos: Float32Array;
  private dustVel: Float32Array;
  private dustLife: Float32Array;
  private dustSize: Float32Array;
  private dustCursor = 0;
  private dustPoints: THREE.Points;
  private dustMat: THREE.ShaderMaterial;

  // B) Drifting Krishnochura petals & leaves
  private readonly petalCount = 160;
  private petalPos: Float32Array;
  private petalPhase: Float32Array;
  private petalCol: Float32Array;
  private petalPoints: THREE.Points;
  private petalMat: THREE.ShaderMaterial;

  // C) Jonaki Poka (Night Fireflies)
  private readonly fireflyCount = 140;
  private ffPos: Float32Array;
  private ffPhase: Float32Array;
  private ffPoints: THREE.Points;
  private ffMat: THREE.ShaderMaterial;

  // D) Tea-stall & bazar steam / smoke wisps
  private readonly steamCount = 70;
  private steamPos: Float32Array;
  private steamAge: Float32Array;
  private steamHome: Float32Array;
  private steamPoints: THREE.Points;
  private steamMat: THREE.ShaderMaterial;

  // E) Soaring silhouette birds
  private readonly birdCount = 16;
  private birds: { mesh: THREE.Group; lw: THREE.Mesh; rw: THREE.Mesh; angle: number; radius: number; height: number; speed: number; flapPhase: number }[] = [];
  private birdMat: THREE.MeshBasicMaterial;
  private elapsed = 0;
  private emitAccum = 0;

  constructor(scene: THREE.Scene, private getGroundHeightAt: (x: number, z: number) => number) {
    this.group.name = 'habiganj_ambient_particles';
    scene.add(this.group);

    this.puffTex = makeRadialTex('rgba(255,255,255,0.75)', 'rgba(240,235,220,0.34)', 'rgba(220,220,220,0)');
    this.glowTex = makeRadialTex('rgba(255,255,210,1.0)', 'rgba(205,255,110,0.52)', 'rgba(140,220,60,0)');

    // A) Vehicle Tire Dust / Wet Spray
    this.dustPos = new Float32Array(this.dustCount * 3);
    this.dustVel = new Float32Array(this.dustCount * 3);
    this.dustLife = new Float32Array(this.dustCount);
    this.dustSize = new Float32Array(this.dustCount);
    for (let i = 0; i < this.dustCount; i++) {
      this.dustPos[i * 3 + 1] = -999;
      this.dustLife[i] = 0;
      this.dustSize[i] = 1;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3));
    dustGeo.setAttribute('aLife', new THREE.BufferAttribute(this.dustLife, 1));
    dustGeo.setAttribute('aSize', new THREE.BufferAttribute(this.dustSize, 1));
    this.dustMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.puffTex },
        uColor: { value: new THREE.Color(0xcab696) },
        uOpacity: { value: 0.42 },
      },
      vertexShader: /* glsl */ `
        attribute float aLife;
        attribute float aSize;
        varying float vLife;
        void main() {
          vLife = aLife;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(2.5, -mv.z);
          float grow = mix(1.8, 0.55, aLife) * aSize;
          gl_PointSize = clamp(grow * (240.0 / dist), 0.0, 96.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vLife;
        void main() {
          if (vLife <= 0.01) discard;
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float fade = smoothstep(0.0, 0.35, vLife) * smoothstep(1.0, 0.72, vLife);
          float a = tex.a * fade * uOpacity;
          if (a < 0.008) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `,
      transparent: true,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.dustPoints.renderOrder = 4;
    this.group.add(this.dustPoints);

    // B) Drifting Petals / Leaves
    this.petalPos = new Float32Array(this.petalCount * 3);
    this.petalPhase = new Float32Array(this.petalCount);
    this.petalCol = new Float32Array(this.petalCount * 3);
    const palette = [
      new THREE.Color(0xef4444), // krishnochura crimson
      new THREE.Color(0xf97316), // fiery orange
      new THREE.Color(0xfbbf24), // sonalu gold
      new THREE.Color(0x4d7c0f), // tender leaf green
    ];
    for (let i = 0; i < this.petalCount; i++) {
      this.petalPos[i * 3] = (Math.random() - 0.5) * 68;
      this.petalPos[i * 3 + 1] = 0.4 + Math.random() * 14;
      this.petalPos[i * 3 + 2] = (Math.random() - 0.5) * 68;
      this.petalPhase[i] = Math.random() * Math.PI * 2;
      const c = palette[i % palette.length];
      this.petalCol[i * 3] = c.r;
      this.petalCol[i * 3 + 1] = c.g;
      this.petalCol[i * 3 + 2] = c.b;
    }
    const petalGeo = new THREE.BufferGeometry();
    petalGeo.setAttribute('position', new THREE.BufferAttribute(this.petalPos, 3));
    petalGeo.setAttribute('aPhase', new THREE.BufferAttribute(this.petalPhase, 1));
    petalGeo.setAttribute('color', new THREE.BufferAttribute(this.petalCol, 3));
    this.petalMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.78 },
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        attribute vec3 color;
        uniform float uTime;
        varying vec3 vColor;
        varying float vAngle;
        varying float vAlpha;
        void main() {
          vColor = color;
          vAngle = uTime * 2.2 + aPhase * 3.0;
          vec3 p = position;
          p.x += sin(uTime * 0.9 + aPhase) * 0.9;
          p.z += cos(uTime * 0.8 + aPhase * 1.4) * 0.8;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = max(3.0, -mv.z);
          vAlpha = smoothstep(2.0, 6.0, dist) * (1.0 - smoothstep(26.0, 46.0, dist));
          gl_PointSize = clamp(2.8 * (135.0 / dist), 2.5, 9.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vAngle;
        varying float vAlpha;
        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float s = sin(vAngle), c = cos(vAngle);
          vec2 r = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y);
          float ellipse = length(vec2(r.x * 1.9, r.y * 1.05));
          if (ellipse > 0.45) discard;
          gl_FragColor = vec4(vColor, (1.0 - smoothstep(0.28, 0.45, ellipse)) * vAlpha * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
    });
    this.petalPoints = new THREE.Points(petalGeo, this.petalMat);
    this.petalPoints.frustumCulled = false;
    this.petalPoints.renderOrder = 5;
    this.group.add(this.petalPoints);

    // C) Jonaki Poka (Night Fireflies)
    this.ffPos = new Float32Array(this.fireflyCount * 3);
    this.ffPhase = new Float32Array(this.fireflyCount);
    for (let i = 0; i < this.fireflyCount; i++) {
      this.ffPos[i * 3] = (Math.random() - 0.5) * 76;
      this.ffPos[i * 3 + 1] = 0.7 + Math.random() * 6.2;
      this.ffPos[i * 3 + 2] = (Math.random() - 0.5) * 76;
      this.ffPhase[i] = Math.random() * Math.PI * 2;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(this.ffPos, 3));
    ffGeo.setAttribute('aPhase', new THREE.BufferAttribute(this.ffPhase, 1));
    this.ffMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.glowTex },
        uTime: { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute float aPhase;
        uniform float uTime;
        varying float vPulse;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.65 + aPhase * 2.1) * 1.6;
          p.y += sin(uTime * 0.95 + aPhase * 1.7) * 0.75;
          p.z += cos(uTime * 0.58 + aPhase * 2.4) * 1.4;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = max(3.0, -mv.z);
          float pulse = pow(max(0.0, sin(uTime * 2.6 + aPhase * 5.0)), 3.0);
          vPulse = (0.15 + pulse * 0.95) * (1.0 - smoothstep(26.0, 52.0, dist));
          gl_PointSize = clamp((1.6 + pulse * 1.8) * (190.0 / dist), 2.5, 13.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uOpacity;
        varying float vPulse;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float a = tex.a * vPulse * uOpacity;
          if (a < 0.01) discard;
          gl_FragColor = vec4(0.95, 1.0, 0.55, a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.ffPoints = new THREE.Points(ffGeo, this.ffMat);
    this.ffPoints.frustumCulled = false;
    this.ffPoints.visible = false;
    this.ffPoints.renderOrder = 6;
    this.group.add(this.ffPoints);

    // D) Roadside Tea-Stall Steam & Cooking Smoke
    this.steamPos = new Float32Array(this.steamCount * 3);
    this.steamAge = new Float32Array(this.steamCount);
    this.steamHome = new Float32Array(this.steamCount * 3);
    for (let i = 0; i < this.steamCount; i++) {
      const [ax, az] = TEA_STALL_ANCHORS[i % TEA_STALL_ANCHORS.length];
      const gy = this.getGroundHeightAt(ax, az);
      this.steamHome[i * 3] = ax + (Math.random() - 0.5) * 1.4;
      this.steamHome[i * 3 + 1] = gy + 1.4;
      this.steamHome[i * 3 + 2] = az + (Math.random() - 0.5) * 1.4;
      this.steamAge[i] = Math.random();
      this.steamPos[i * 3] = this.steamHome[i * 3];
      this.steamPos[i * 3 + 1] = this.steamHome[i * 3 + 1] + this.steamAge[i] * 5.2;
      this.steamPos[i * 3 + 2] = this.steamHome[i * 3 + 2];
    }
    const steamGeo = new THREE.BufferGeometry();
    steamGeo.setAttribute('position', new THREE.BufferAttribute(this.steamPos, 3));
    steamGeo.setAttribute('aAge', new THREE.BufferAttribute(this.steamAge, 1));
    this.steamMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.puffTex },
        uOpacity: { value: 0.24 },
      },
      vertexShader: /* glsl */ `
        attribute float aAge;
        varying float vAge;
        void main() {
          vAge = aAge;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(3.5, -mv.z);
          gl_PointSize = clamp(mix(1.2, 4.2, aAge) * (200.0 / dist), 4.0, 56.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uOpacity;
        varying float vAge;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float env = smoothstep(0.0, 0.22, vAge) * (1.0 - smoothstep(0.55, 1.0, vAge));
          float a = tex.a * env * uOpacity;
          if (a < 0.006) discard;
          gl_FragColor = vec4(0.92, 0.94, 0.96, a);
        }
      `,
      transparent: true,
      depthWrite: false,
    });
    this.steamPoints = new THREE.Points(steamGeo, this.steamMat);
    this.steamPoints.frustumCulled = false;
    this.steamPoints.renderOrder = 4;
    this.group.add(this.steamPoints);

    // E) Flapping Silhouette Birds gliding over Habiganj sky
    this.birdMat = new THREE.MeshBasicMaterial({ color: 0x1e242c, side: THREE.DoubleSide });
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([
          0, 0, -0.22,
          0.95, 0, 0.05,
          0, 0, 0.22,
        ]),
        3
      )
    );
    wingGeo.computeVertexNormals();

    for (let i = 0; i < this.birdCount; i++) {
      const bird = new THREE.Group();
      const lw = new THREE.Mesh(wingGeo, this.birdMat);
      lw.scale.x = -1;
      const rw = new THREE.Mesh(wingGeo, this.birdMat);
      bird.add(lw, rw);
      this.group.add(bird);
      this.birds.push({
        mesh: bird,
        lw,
        rw,
        angle: Math.random() * Math.PI * 2,
        radius: 36 + Math.random() * 88,
        height: 28 + Math.random() * 32,
        speed: 0.14 + Math.random() * 0.16,
        flapPhase: Math.random() * Math.PI * 2,
      });
    }
  }

  public emitTireBurst(x: number, y: number, z: number, vx: number, vz: number, size: number): void {
    const i = this.dustCursor;
    this.dustCursor = (this.dustCursor + 1) % this.dustCount;
    this.dustPos[i * 3] = x + (Math.random() - 0.5) * 0.35;
    this.dustPos[i * 3 + 1] = y + 0.16;
    this.dustPos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.35;
    this.dustVel[i * 3] = vx * 0.18 + (Math.random() - 0.5) * 1.1;
    this.dustVel[i * 3 + 1] = 0.8 + Math.random() * 1.1;
    this.dustVel[i * 3 + 2] = vz * 0.18 + (Math.random() - 0.5) * 1.1;
    this.dustLife[i] = 1.0;
    this.dustSize[i] = size;
  }

  public update(params: {
    dt: number;
    focusX: number;
    focusZ: number;
    timeOfDayHours: number;
    weather: WeatherType;
    season: SeasonType;
    graphics: GraphicsPreset;
    rainFactor: number;
    windGust: number;
    activeVehicle?: { x: number; y: number; z: number; yaw: number; speed: number; width: number } | null;
  }): void {
    const { dt, focusX, focusZ, rainFactor, windGust, graphics } = params;
    this.elapsed += dt;
    const h = ((params.timeOfDayHours % 24) + 24) % 24;
    const isNight = h < 5.7 || h > 18.2;
    const isRain = params.weather === 'rain';

    // A) Emit & advance tire dust / wet water spray
    const av = params.activeVehicle;
    if (av && Math.abs(av.speed) > 3.0) {
      const rate = Math.min(28, Math.abs(av.speed) * (rainFactor > 0.25 ? 2.2 : 1.15));
      this.emitAccum += dt * rate;
      const rearDist = 1.15;
      const sideOff = Math.max(0.45, av.width * 0.36);
      const fwdX = Math.sin(av.yaw);
      const fwdZ = Math.cos(av.yaw);
      const rightX = Math.cos(av.yaw);
      const rightZ = -Math.sin(av.yaw);
      while (this.emitAccum >= 1) {
        this.emitAccum -= 1;
        const side = Math.random() < 0.5 ? -1 : 1;
        const sx = av.x - fwdX * rearDist + rightX * side * sideOff;
        const sz = av.z - fwdZ * rearDist + rightZ * side * sideOff;
        this.emitTireBurst(
          sx,
          av.y,
          sz,
          -fwdX * Math.abs(av.speed) * 0.25,
          -fwdZ * Math.abs(av.speed) * 0.25,
          rainFactor > 0.25 ? 1.15 : 0.92 + Math.abs(av.speed) * 0.025
        );
      }
    }

    const wetTint = THREE.MathUtils.clamp(rainFactor, 0, 1);
    (this.dustMat.uniforms.uColor.value as THREE.Color).setRGB(
      THREE.MathUtils.lerp(0.79, 0.85, wetTint),
      THREE.MathUtils.lerp(0.71, 0.91, wetTint),
      THREE.MathUtils.lerp(0.58, 0.98, wetTint)
    );
    this.dustMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(0.32, 0.44, wetTint);

    let anyDust = false;
    for (let i = 0; i < this.dustCount; i++) {
      if (this.dustLife[i] <= 0.005) continue;
      anyDust = true;
      this.dustLife[i] = Math.max(0, this.dustLife[i] - dt * 1.15);
      this.dustPos[i * 3] += this.dustVel[i * 3] * dt;
      this.dustPos[i * 3 + 1] += this.dustVel[i * 3 + 1] * dt;
      this.dustPos[i * 3 + 2] += this.dustVel[i * 3 + 2] * dt;
      this.dustVel[i * 3] *= 1 - dt * 1.8;
      this.dustVel[i * 3 + 2] *= 1 - dt * 1.8;
    }
    this.dustPoints.visible = anyDust;
    if (anyDust) {
      this.dustPoints.geometry.attributes.position.needsUpdate = true;
      this.dustPoints.geometry.attributes.aLife.needsUpdate = true;
      this.dustPoints.geometry.attributes.aSize.needsUpdate = true;
    }

    // B) Drifting Petals / Leaves
    const showPetals = graphics !== 'low' && !isNight;
    this.petalPoints.visible = showPetals;
    if (showPetals) {
      this.petalPoints.position.set(focusX, this.getGroundHeightAt(focusX, focusZ), focusZ);
      this.petalMat.uniforms.uTime.value = this.elapsed;
      this.petalMat.uniforms.uOpacity.value = isRain ? 0.35 : 0.78;
      const windX = isRain ? -4.5 - windGust * 3.0 : -1.1 - windGust * 1.6;
      const windZ = isRain ? 1.8 : 0.6;
      const half = 34;
      for (let i = 0; i < this.petalCount; i++) {
        let px = this.petalPos[i * 3] + windX * dt;
        let py = this.petalPos[i * 3 + 1] - (0.7 + (i % 3) * 0.25) * dt;
        let pz = this.petalPos[i * 3 + 2] + windZ * dt;
        if (px < -half) px += half * 2;
        else if (px > half) px -= half * 2;
        if (pz < -half) pz += half * 2;
        else if (pz > half) pz -= half * 2;
        if (py < 0.2) {
          py = 12 + Math.random() * 4;
          px = (Math.random() - 0.5) * half * 2;
          pz = (Math.random() - 0.5) * half * 2;
        }
        this.petalPos[i * 3] = px;
        this.petalPos[i * 3 + 1] = py;
        this.petalPos[i * 3 + 2] = pz;
      }
      this.petalPoints.geometry.attributes.position.needsUpdate = true;
    }

    // C) Jonaki Poka (Fireflies at dusk & night)
    const ffTarget = (isNight || h > 17.5 || h < 6.3) && rainFactor < 0.55 ? 0.92 : 0;
    this.ffMat.uniforms.uOpacity.value = THREE.MathUtils.damp(
      this.ffMat.uniforms.uOpacity.value,
      ffTarget,
      1.6,
      dt
    );
    this.ffPoints.visible = this.ffMat.uniforms.uOpacity.value > 0.02;
    if (this.ffPoints.visible) {
      this.ffPoints.position.set(focusX, this.getGroundHeightAt(focusX, focusZ), focusZ);
      this.ffMat.uniforms.uTime.value = this.elapsed;
    }

    // D) Tea-Stall Steam Wisps
    this.steamPoints.visible = graphics !== 'low';
    if (this.steamPoints.visible) {
      this.steamMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(0.24, 0.08, rainFactor);
      for (let i = 0; i < this.steamCount; i++) {
        let age = this.steamAge[i] + dt * (0.28 + (i % 4) * 0.05);
        if (age >= 1.0) age -= 1.0;
        this.steamAge[i] = age;
        this.steamPos[i * 3] =
          this.steamHome[i * 3] + Math.sin(this.elapsed * 0.9 + i) * age * 1.1 - age * windGust * 2.2;
        this.steamPos[i * 3 + 1] = this.steamHome[i * 3 + 1] + age * 5.2;
        this.steamPos[i * 3 + 2] =
          this.steamHome[i * 3 + 2] + Math.cos(this.elapsed * 0.7 + i) * age * 0.9;
      }
      this.steamPoints.geometry.attributes.position.needsUpdate = true;
      this.steamPoints.geometry.attributes.aAge.needsUpdate = true;
    }

    // E) Soaring Silhouette Birds
    const showBirds = !isNight && rainFactor < 0.5 && graphics !== 'low';
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      b.mesh.visible = showBirds;
      if (!showBirds) continue;
      b.angle += b.speed * dt;
      const bx = focusX + Math.cos(b.angle) * b.radius;
      const bz = focusZ + Math.sin(b.angle) * b.radius;
      const by = b.height + Math.sin(this.elapsed * 0.8 + b.flapPhase) * 2.4;
      b.mesh.position.set(bx, by, bz);
      b.mesh.rotation.y = -b.angle + Math.PI;
      const flap = Math.sin(this.elapsed * 6.5 + b.flapPhase) * 0.48;
      b.lw.rotation.z = flap;
      b.rw.rotation.z = -flap;
    }
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    this.dustPoints.geometry.dispose();
    this.dustMat.dispose();
    this.petalPoints.geometry.dispose();
    this.petalMat.dispose();
    this.ffPoints.geometry.dispose();
    this.ffMat.dispose();
    this.steamPoints.geometry.dispose();
    this.steamMat.dispose();
    if (this.birds[0]) {
      this.birds[0].rw.geometry.dispose();
    }
    this.birdMat.dispose();
    this.puffTex.dispose();
    this.glowTex.dispose();
  }
}

// ---------------------------------------------------------------------------
// 7. MOBILE-SAFE CINEMATIC COLOUR GRADING PIPELINE
//    (ACES Filmic + 3-Way Lift/Gamma/Gain + Split-Toning + Vibrance + Vignette + Dither)
// ---------------------------------------------------------------------------
const COLOR_GRADING_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uExposure: { value: 1.05 },
    uContrast: { value: 1.06 },
    uSaturation: { value: 1.08 },
    uVibrance: { value: 0.14 },
    uShadowTint: { value: new THREE.Color(0.95, 0.98, 1.04) },
    uHighlightTint: { value: new THREE.Color(1.04, 1.01, 0.95) },
    uVignette: { value: 0.22 },
    uTempShift: { value: 0.02 },
    uBloomLift: { value: 0.08 },
    uEncodeSrgb: { value: 1.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uExposure;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVibrance;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uVignette;
    uniform float uTempShift;
    uniform float uBloomLift;
    uniform float uEncodeSrgb;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    vec3 acesFilm(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    vec3 linearToSrgb(vec3 c) {
      vec3 lo = c * 12.92;
      vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
      return mix(lo, hi, step(vec3(0.0031308), c));
    }

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      vec3 col = max(base.rgb, vec3(0.0)) * uExposure;

      // Subtle soft highlight lift (cheap bloom shoulder feel with zero extra FBO pass)
      float lumaPre = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float highlight = smoothstep(0.75, 1.65, lumaPre);
      col += col * highlight * uBloomLift;

      // ACES Filmic tone mapping
      if (uEncodeSrgb > 0.5) {
        col = acesFilm(col);
      }

      // Split-toning (shadows vs highlights color balance)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 balance = mix(uShadowTint, uHighlightTint, smoothstep(0.18, 0.85, luma));
      col *= balance;

      // Gentle warm/cool temperature bias
      col.r += uTempShift * 0.045;
      col.b -= uTempShift * 0.045;

      // Filmic S-curve contrast around mid-gray
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

      // Vibrance (protects already-saturated reds/greens/skins) + Saturation
      float maxC = max(col.r, max(col.g, col.b));
      float minC = min(col.r, min(col.g, col.b));
      float sat = maxC - minC;
      float vibAmt = uVibrance * (1.0 - sat);
      float newLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(newLuma), col, max(0.0, uSaturation + vibAmt));

      // Subtle cinema vignette
      vec2 vCentered = vUv - 0.5;
      float vig = 1.0 - smoothstep(0.42, 0.92, dot(vCentered, vCentered) * 2.1) * uVignette;
      col *= vig;

      // Encode to sRGB when composer renders in linear space
      if (uEncodeSrgb > 0.5) {
        col = linearToSrgb(clamp(col, 0.0, 1.0));
      }

      // Micro-dither eliminates 8-bit gradient banding
      col += (hash12(gl_FragCoord.xy) - 0.5) * (1.0 / 255.0);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export class ColorGradingPipeline {
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private gradePass: ShaderPass | null = null;
  private renderTarget: THREE.WebGLRenderTarget | null = null;
  private useHalfFloat = false;
  private active = false;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    isSoftwareGl: boolean
  ) {
    if (isSoftwareGl) return;
    this.initPipeline();
  }

  private initPipeline(): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    const isAndroidUa = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
    // Use HalfFloatType ONLY on desktop WebGL2 with explicit float-buffer support and ZERO MSAA.
    // On Android WebGL2 we strictly use UnsignedByteType (samples: 0) to prevent tile-memory static noise.
    this.useHalfFloat =
      isWebGL2 &&
      !isAndroidUa &&
      Boolean(gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float'));

    const size = new THREE.Vector2();
    this.renderer.getDrawingBufferSize(size);
    const w = Math.max(2, Math.floor(size.x));
    const h = Math.max(2, Math.floor(size.y));

    try {
      this.renderTarget = new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: this.useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
        depthBuffer: true,
        stencilBuffer: false,
        samples: 0, // zero MSAA on FBO to guarantee artifact-free rendering across all GPUs
      });

      this.composer = new EffectComposer(this.renderer, this.renderTarget);
      this.composer.setPixelRatio(1); // renderTarget already sized to drawingBuffer
      this.composer.setSize(w, h);

      this.renderPass = new RenderPass(this.scene, this.camera);
      this.gradePass = new ShaderPass(COLOR_GRADING_SHADER);
      this.gradePass.renderToScreen = true;

      this.composer.addPass(this.renderPass);
      this.composer.addPass(this.gradePass);
      this.active = true;
    } catch {
      this.dispose();
    }
  }

  public setSize(w: number, h: number, dpr: number): void {
    if (!this.composer) return;
    const bw = Math.max(2, Math.floor(w * dpr));
    const bh = Math.max(2, Math.floor(h * dpr));
    this.composer.setPixelRatio(1);
    this.composer.setSize(bw, bh);
  }

  public updateGrading(params: {
    dt: number;
    timeOfDayHours: number;
    weather: WeatherType;
    season: SeasonType;
    rainFactor: number;
    heatIntensity: number;
    lightningFlash: number;
    enabled: boolean;
  }): void {
    if (!this.gradePass) return;
    const u = this.gradePass.uniforms;
    const h = ((params.timeOfDayHours % 24) + 24) % 24;
    const isNight = h < 5.5 || h > 18.6;
    const isGolden = (h >= 5.5 && h <= 7.8) || (h >= 16.3 && h <= 18.7);
    const isRain = params.weather === 'rain';

    // Target grading parameters per atmospheric mood
    let targetExp = this.useHalfFloat ? 1.08 : 1.02;
    let targetCon = 1.08;
    let targetSat = 1.08;
    let targetVib = 0.14;
    let targetVig = 0.2;
    let targetTemp = 0.05;
    let targetBloom = 0.08;
    _colorA.setRGB(0.95, 0.99, 1.05); // shadow tint
    _colorB.setRGB(1.04, 1.01, 0.95); // highlight tint

    if (isNight) {
      targetExp = this.useHalfFloat ? 1.38 : 1.24;
      targetCon = 1.1;
      targetSat = 0.96;
      targetVib = 0.12;
      targetVig = 0.34;
      targetTemp = -0.18;
      targetBloom = 0.18;
      _colorA.setRGB(0.84, 0.92, 1.12);
      _colorB.setRGB(1.12, 1.0, 0.86);
    } else if (isRain) {
      targetExp = this.useHalfFloat ? 1.12 : 1.04;
      targetCon = 1.13;
      targetSat = 0.82;
      targetVib = 0.08;
      targetVig = 0.28;
      targetTemp = -0.22;
      targetBloom = 0.1;
      _colorA.setRGB(0.86, 0.94, 1.08);
      _colorB.setRGB(0.96, 1.0, 1.06);
    } else if (isGolden) {
      targetExp = this.useHalfFloat ? 1.1 : 1.02;
      targetCon = 1.12;
      targetSat = 1.12;
      targetVib = 0.2;
      targetVig = 0.25;
      targetTemp = 0.28;
      targetBloom = 0.14;
      _colorA.setRGB(0.92, 0.97, 1.08);
      _colorB.setRGB(1.12, 0.99, 0.86);
    } else if (params.season === 'winter') {
      targetExp = this.useHalfFloat ? 1.06 : 1.0;
      targetCon = 1.04;
      targetSat = 0.95;
      targetVib = 0.12;
      targetVig = 0.18;
      targetTemp = -0.09;
      _colorA.setRGB(0.92, 0.98, 1.08);
      _colorB.setRGB(1.01, 1.01, 1.0);
    } else if (params.heatIntensity > 0.25) {
      targetExp = this.useHalfFloat ? 1.04 : 0.98;
      targetCon = 1.09;
      targetSat = 1.12;
      targetVib = 0.18;
      targetTemp = 0.22;
      _colorA.setRGB(0.98, 0.97, 0.94);
      _colorB.setRGB(1.09, 1.02, 0.88);
    }

    // Smooth lightning cyan lift
    if (params.lightningFlash > 0.02) {
      targetExp += params.lightningFlash * 0.22;
      _colorC.setRGB(0.9, 0.96, 1.15);
      _colorB.lerp(_colorC, Math.min(0.8, params.lightningFlash * 0.6));
    }

    const k = 3.0;
    u.uExposure.value = THREE.MathUtils.damp(u.uExposure.value, targetExp, k, params.dt);
    u.uContrast.value = THREE.MathUtils.damp(u.uContrast.value, targetCon, k, params.dt);
    u.uSaturation.value = THREE.MathUtils.damp(u.uSaturation.value, targetSat, k, params.dt);
    u.uVibrance.value = THREE.MathUtils.damp(u.uVibrance.value, targetVib, k, params.dt);
    u.uVignette.value = THREE.MathUtils.damp(u.uVignette.value, targetVig, k, params.dt);
    u.uTempShift.value = THREE.MathUtils.damp(u.uTempShift.value, targetTemp, k, params.dt);
    u.uBloomLift.value = THREE.MathUtils.damp(u.uBloomLift.value, targetBloom, k, params.dt);
    (u.uShadowTint.value as THREE.Color).lerp(_colorA, 1 - Math.exp(-k * params.dt));
    (u.uHighlightTint.value as THREE.Color).lerp(_colorB, 1 - Math.exp(-k * params.dt));
    u.uEncodeSrgb.value = 1.0;

    this.active = params.enabled && Boolean(this.composer);
  }

  public render(): void {
    if (this.active && this.composer) {
      // Render composer with NoToneMapping so ACES Filmic executes once cleanly inside ColorGradingShader
      const prevTone = this.renderer.toneMapping;
      try {
        this.renderer.toneMapping = THREE.NoToneMapping;
        this.composer.render();
        return;
      } catch {
        this.dispose();
      } finally {
        this.renderer.toneMapping = prevTone;
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  public rebuildOnContextRestored(isSoftwareGl: boolean): void {
    this.dispose();
    if (!isSoftwareGl) {
      this.initPipeline();
    }
  }

  public dispose(): void {
    this.composer?.dispose();
    this.composer = null;
    this.renderPass = null;
    this.gradePass = null;
    this.renderTarget?.dispose();
    this.renderTarget = null;
    this.active = false;
  }
}

// Re-export helper for math cleanliness
export { _mat4A, _v4A };
