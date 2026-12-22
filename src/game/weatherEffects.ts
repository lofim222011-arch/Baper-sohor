import * as THREE from 'three';
import { GraphicsPreset, SeasonType, WeatherType } from './types';

export interface WeatherUpdateInput {
  dt: number;
  weather: WeatherType;
  season: SeasonType;
  timeOfDayHours: number;
  focusX: number;
  focusZ: number;
  graphics: GraphicsPreset;
  isTitle: boolean;
}

export interface ThunderTriggerEvent {
  delaySec: number;
  intensity: number; // 0.35..1.0
}

export interface WeatherFrameOutput {
  rainFactor: number; // 0..1 smoothed downpour intensity
  windGust: number; // 0..1 current storm gust strength
  lightningFlash: number; // 0..1.5 sky & light flash multiplier
  lightningDirX: number;
  lightningDirZ: number;
  heatIntensity: number; // 0..1 peak summer midday heat haze intensity
  fogDensityBoost: number; // additive FogExp2 boost
  thunderEvent: ThunderTriggerEvent | null;
}

interface BoltSegment {
  x1: number;
  y1: number;
  z1: number;
  x2: number;
  y2: number;
  z2: number;
}

// Pre-allocated scratch helpers for zero-GC update loops
const _boltTemp: BoltSegment[] = [];

function createSoftPuffTexture(size = 64): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const r = size / 2;
    const g = ctx.createRadialGradient(r, r, r * 0.04, r, r, r);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 0.72)');
    g.addColorStop(0.35, 'rgba(235, 245, 255, 0.38)');
    g.addColorStop(0.7, 'rgba(210, 226, 242, 0.12)');
    g.addColorStop(1.0, 'rgba(200, 220, 240, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createHeatShimmerTexture(size = 64): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0.0, 'rgba(255, 242, 204, 0.65)');
    g.addColorStop(0.45, 'rgba(255, 224, 158, 0.25)');
    g.addColorStop(1.0, 'rgba(255, 210, 128, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createDustMoteTexture(size = 32): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const r = size / 2;
    const g = ctx.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0.0, 'rgba(255, 252, 232, 1.0)');
    g.addColorStop(0.4, 'rgba(255, 232, 175, 0.55)');
    g.addColorStop(1.0, 'rgba(255, 220, 140, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class HabiganjWeatherSystem {
  private scene: THREE.Scene;
  private getGroundHeightAt: (x: number, z: number) => number;
  private root = new THREE.Group();

  // Textures
  private puffTex: THREE.CanvasTexture;
  private heatTex: THREE.CanvasTexture;
  private dustTex: THREE.CanvasTexture;

  // 1. Slanted Monsoon Rain Streaks (LineSegments with per-vertex alpha/tint)
  private readonly rainCount = 2200;
  private readonly rainArea = 94;
  private readonly rainHeight = 36;
  private rainLines: THREE.LineSegments;
  private rainLinePos: Float32Array;
  private rainLineColors: Float32Array;
  private rainDropsX: Float32Array;
  private rainDropsY: Float32Array;
  private rainDropsZ: Float32Array;
  private rainDropSpeed: Float32Array;
  private rainDropLen: Float32Array;
  private rainDropDrift: Float32Array;

  // 2. Ground Splash Ripples (InstancedBufferGeometry + ShaderMaterial)
  private readonly rippleCount = 220;
  private rippleMesh: THREE.Mesh;
  private rippleOffsets: Float32Array;
  private rippleLives: Float32Array;
  private rippleSpeeds: Float32Array;
  private rippleScales: Float32Array;
  private rippleMat: THREE.ShaderMaterial;

  // 3. Low Monsoon Mist / Rain Spray Billows + Winter Dawn Haze
  private readonly mistCount = 92;
  private mistPoints: THREE.Points;
  private mistPos: Float32Array;
  private mistPhases: Float32Array;
  private mistSpeeds: Float32Array;
  private mistMat: THREE.ShaderMaterial;

  // 4. Distant Rain Curtain Cylinder (subtle sweeping storm veil)
  private rainVeil: THREE.Mesh;
  private rainVeilMat: THREE.ShaderMaterial;

  // 5. Procedural Branching 3D Lightning Bolts (main + halo)
  private readonly maxBoltVerts = 220;
  private boltLines: THREE.LineSegments;
  private boltHalo: THREE.LineSegments;
  private boltPositions: Float32Array;
  private boltMat: THREE.LineBasicMaterial;
  private boltHaloMat: THREE.LineBasicMaterial;
  private lightningCooldown = 4.5;
  private lightningTimer = 0;
  private lightningDuration = 0.52;
  private lightningPeakStrength = 1.0;
  private lightningRestrikeAt = 0.14;
  private lightningDirX = 0.7;
  private lightningDirZ = -0.7;
  private boltAnchorX = 0;
  private boltAnchorZ = 0;

  // 6. Heat Haze Convection Ring (distant wavering horizon mirage)
  private heatBand: THREE.Mesh;
  private heatBandMat: THREE.ShaderMaterial;

  // 7. Rising Thermal Mirage Wisps (convective warm air plumes over roads)
  private readonly wispCount = 96;
  private heatWisps: THREE.Points;
  private wispPos: Float32Array;
  private wispPhases: Float32Array;
  private wispSpeeds: Float32Array;
  private wispMat: THREE.ShaderMaterial;

  // 8. Sun-Drenched Dust / Pollen Motes
  private readonly dustCount = 240;
  private dustPoints: THREE.Points;
  private dustPos: Float32Array;
  private dustPhases: Float32Array;
  private dustMat: THREE.ShaderMaterial;

  // Smooth runtime state
  private elapsed = 0;
  private rainFactor = 0;
  private windGust = 0.35;
  private heatIntensity = 0;

  constructor(scene: THREE.Scene, getGroundHeightAt: (x: number, z: number) => number) {
    this.scene = scene;
    this.getGroundHeightAt = getGroundHeightAt;
    this.root.name = 'habiganj_weather_effects';
    this.scene.add(this.root);

    this.puffTex = createSoftPuffTexture(64);
    this.heatTex = createHeatShimmerTexture(64);
    this.dustTex = createDustMoteTexture(32);

    // -----------------------------------------------------------------
    // 1. Slanted Monsoon Rain Streaks (LineSegments)
    // -----------------------------------------------------------------
    this.rainLinePos = new Float32Array(this.rainCount * 6);
    this.rainLineColors = new Float32Array(this.rainCount * 6);
    this.rainDropsX = new Float32Array(this.rainCount);
    this.rainDropsY = new Float32Array(this.rainCount);
    this.rainDropsZ = new Float32Array(this.rainCount);
    this.rainDropSpeed = new Float32Array(this.rainCount);
    this.rainDropLen = new Float32Array(this.rainCount);
    this.rainDropDrift = new Float32Array(this.rainCount);

    for (let i = 0; i < this.rainCount; i++) {
      this.rainDropsX[i] = (Math.random() - 0.5) * this.rainArea;
      this.rainDropsY[i] = Math.random() * this.rainHeight;
      this.rainDropsZ[i] = (Math.random() - 0.5) * this.rainArea;
      this.rainDropSpeed[i] = 27 + Math.random() * 14;
      this.rainDropLen[i] = 1.15 + Math.random() * 1.45;
      this.rainDropDrift[i] = 0.65 + Math.random() * 0.7;

      const cIdx = i * 6;
      // Top of streak: dimmer cool slate-blue; bottom tip: brighter silver-cyan highlight
      const tint = 0.75 + Math.random() * 0.25;
      this.rainLineColors[cIdx] = 0.55 * tint;
      this.rainLineColors[cIdx + 1] = 0.67 * tint;
      this.rainLineColors[cIdx + 2] = 0.80 * tint;
      this.rainLineColors[cIdx + 3] = 0.90 * tint;
      this.rainLineColors[cIdx + 4] = 0.96 * tint;
      this.rainLineColors[cIdx + 5] = 1.0 * tint;
    }

    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainLinePos, 3));
    rainGeo.setAttribute('color', new THREE.BufferAttribute(this.rainLineColors, 3));
    const rainMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.rainLines.renderOrder = 6;
    this.root.add(this.rainLines);

    // -----------------------------------------------------------------
    // 2. Ground Splash Ripples (InstancedBufferGeometry + ShaderMaterial)
    // -----------------------------------------------------------------
    const baseQuad = new THREE.PlaneGeometry(1, 1);
    baseQuad.rotateX(-Math.PI / 2);
    const rippleGeo = new THREE.InstancedBufferGeometry();
    rippleGeo.index = baseQuad.index;
    rippleGeo.attributes.position = baseQuad.attributes.position;
    rippleGeo.attributes.uv = baseQuad.attributes.uv;
    baseQuad.dispose();

    this.rippleOffsets = new Float32Array(this.rippleCount * 3);
    this.rippleLives = new Float32Array(this.rippleCount);
    this.rippleSpeeds = new Float32Array(this.rippleCount);
    this.rippleScales = new Float32Array(this.rippleCount);

    for (let i = 0; i < this.rippleCount; i++) {
      this.rippleOffsets[i * 3] = (Math.random() - 0.5) * 62;
      this.rippleOffsets[i * 3 + 1] = 0.06;
      this.rippleOffsets[i * 3 + 2] = (Math.random() - 0.5) * 62;
      this.rippleLives[i] = Math.random();
      this.rippleSpeeds[i] = 1.4 + Math.random() * 1.1;
      this.rippleScales[i] = 0.65 + Math.random() * 0.95;
    }

    rippleGeo.setAttribute(
      'aOffset',
      new THREE.InstancedBufferAttribute(this.rippleOffsets, 3)
    );
    rippleGeo.setAttribute(
      'aLife',
      new THREE.InstancedBufferAttribute(this.rippleLives, 1)
    );
    rippleGeo.setAttribute(
      'aScale',
      new THREE.InstancedBufferAttribute(this.rippleScales, 1)
    );
    rippleGeo.instanceCount = this.rippleCount;

    this.rippleMat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0.0 },
        uColor: { value: new THREE.Color(0xdbeafe) },
      },
      vertexShader: `
        attribute vec3 aOffset;
        attribute float aLife;
        attribute float aScale;
        varying vec2 vUv;
        varying float vLife;
        void main() {
          vUv = uv;
          vLife = aLife;
          float expand = (0.18 + aLife * 1.35) * aScale;
          vec3 worldPos = vec3(
            position.x * expand + aOffset.x,
            position.y + aOffset.y,
            position.z * expand + aOffset.z
          );
          gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vLife;
        void main() {
          float dist = length(vUv - vec2(0.5)) * 2.0;
          float outerR = 0.55 + vLife * 0.42;
          float ring = smoothstep(outerR - 0.14, outerR - 0.04, dist) * (1.0 - smoothstep(outerR - 0.01, outerR + 0.08, dist));
          float innerSplash = (1.0 - smoothstep(0.0, 0.28, dist)) * max(0.0, 1.0 - vLife * 3.8) * 0.8;
          float fade = (1.0 - vLife) * (1.0 - vLife);
          float alpha = (ring + innerSplash) * fade * uOpacity;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.rippleMesh = new THREE.Mesh(rippleGeo, this.rippleMat);
    this.rippleMesh.frustumCulled = false;
    this.rippleMesh.visible = false;
    this.rippleMesh.renderOrder = 3;
    this.root.add(this.rippleMesh);

    // -----------------------------------------------------------------
    // 3. Low Monsoon Mist / Rain Spray Billows
    // -----------------------------------------------------------------
    this.mistPos = new Float32Array(this.mistCount * 3);
    this.mistPhases = new Float32Array(this.mistCount);
    this.mistSpeeds = new Float32Array(this.mistCount);
    for (let i = 0; i < this.mistCount; i++) {
      this.mistPos[i * 3] = (Math.random() - 0.5) * 115;
      this.mistPos[i * 3 + 1] = 1.2 + Math.random() * 8.5;
      this.mistPos[i * 3 + 2] = (Math.random() - 0.5) * 115;
      this.mistPhases[i] = Math.random() * Math.PI * 2;
      this.mistSpeeds[i] = 3.5 + Math.random() * 4.5;
    }
    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(this.mistPos, 3));
    mistGeo.setAttribute('aPhase', new THREE.BufferAttribute(this.mistPhases, 1));
    this.mistMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.puffTex },
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color(0x9fb4c9) },
        uFlash: { value: 0 },
      },
      vertexShader: `
        attribute float aPhase;
        uniform float uTime;
        varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = max(8.0, -mv.z);
          float baseSize = 18.0 + 9.0 * sin(aPhase + uTime * 0.4);
          gl_PointSize = clamp(baseSize * (340.0 / dist), 16.0, 210.0);
          float nearFade = smoothstep(5.0, 18.0, dist);
          float farFade = 1.0 - smoothstep(42.0, 88.0, dist);
          vAlpha = nearFade * farFade * (0.72 + 0.28 * sin(aPhase * 1.7 + uTime * 0.6));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uOpacity;
        uniform vec3 uColor;
        uniform float uFlash;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float alpha = tex.a * vAlpha * uOpacity;
          if (alpha < 0.006) discard;
          vec3 col = mix(uColor, vec3(0.86, 0.93, 1.0), clamp(uFlash * 0.65, 0.0, 0.75));
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
    });
    this.mistPoints = new THREE.Points(mistGeo, this.mistMat);
    this.mistPoints.frustumCulled = false;
    this.mistPoints.visible = false;
    this.mistPoints.renderOrder = 4;
    this.root.add(this.mistPoints);

    // -----------------------------------------------------------------
    // 4. Distant Rain Curtain Cylinder (sweeping monsoon downpour veil)
    // -----------------------------------------------------------------
    const veilGeo = new THREE.CylinderGeometry(72, 72, 54, 40, 1, true);
    this.rainVeilMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uFlash: { value: 0 },
        uColor: { value: new THREE.Color(0x889fb5) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uFlash;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float slantX = vUv.x * 28.0 + vUv.y * 2.2 - uTime * 0.55;
          float col1 = sin(slantX * 6.28318) * 0.5 + 0.5;
          float col2 = sin((vUv.x * 54.0 + vUv.y * 4.4 - uTime * 1.1) * 6.28318) * 0.5 + 0.5;
          float streak = pow(col1, 4.0) * 0.55 + pow(col2, 6.0) * 0.45;
          float vScroll = fract(vUv.y * 3.0 + uTime * 2.2);
          float pulse = 0.6 + 0.4 * sin(vScroll * 6.28318 + floor(slantX) * 1.7);
          float vertFade = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
          float alpha = streak * pulse * vertFade * uOpacity;
          if (alpha < 0.004) discard;
          vec3 col = mix(uColor, vec3(0.88, 0.94, 1.0), clamp(uFlash * 0.7, 0.0, 0.8));
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
    });
    this.rainVeil = new THREE.Mesh(veilGeo, this.rainVeilMat);
    this.rainVeil.frustumCulled = false;
    this.rainVeil.visible = false;
    this.rainVeil.renderOrder = 2;
    this.root.add(this.rainVeil);

    // -----------------------------------------------------------------
    // 5. Procedural Branching 3D Lightning Bolts
    // -----------------------------------------------------------------
    this.boltPositions = new Float32Array(this.maxBoltVerts * 3);
    const boltGeo = new THREE.BufferGeometry();
    boltGeo.setAttribute('position', new THREE.BufferAttribute(this.boltPositions, 3));
    boltGeo.setDrawRange(0, 0);

    this.boltMat = new THREE.LineBasicMaterial({
      color: 0xf8fbff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.boltLines = new THREE.LineSegments(boltGeo, this.boltMat);
    this.boltLines.frustumCulled = false;
    this.boltLines.visible = false;
    this.boltLines.renderOrder = 8;
    this.root.add(this.boltLines);

    // Subtle wider blue-electric halo sharing the exact geometry
    this.boltHaloMat = new THREE.LineBasicMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    this.boltHalo = new THREE.LineSegments(boltGeo, this.boltHaloMat);
    this.boltHalo.frustumCulled = false;
    this.boltHalo.visible = false;
    this.boltHalo.renderOrder = 7;
    this.root.add(this.boltHalo);

    // -----------------------------------------------------------------
    // 6. Distant Summer Heat Haze Convection Band
    // -----------------------------------------------------------------
    const heatGeo = new THREE.CylinderGeometry(58, 58, 7.2, 48, 1, true);
    this.heatBandMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color(0xffeec2) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          float wave1 = sin(vUv.x * 46.0 + uTime * 1.9 + sin(vUv.y * 9.0 - uTime * 2.8) * 1.8) * 0.5 + 0.5;
          float wave2 = sin(vUv.x * 84.0 - uTime * 1.3 + vUv.y * 14.0 - uTime * 3.4) * 0.5 + 0.5;
          float shimmer = wave1 * 0.6 + wave2 * 0.4;
          float rise = sin((vUv.y * 3.2 - uTime * 0.65) * 6.28318) * 0.25 + 0.75;
          float vertFade = smoothstep(0.0, 0.2, vUv.y) * (1.0 - smoothstep(0.28, 1.0, vUv.y));
          float alpha = shimmer * rise * vertFade * uOpacity;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
    });
    this.heatBand = new THREE.Mesh(heatGeo, this.heatBandMat);
    this.heatBand.frustumCulled = false;
    this.heatBand.visible = false;
    this.heatBand.renderOrder = 3;
    this.root.add(this.heatBand);

    // -----------------------------------------------------------------
    // 7. Rising Thermal Mirage Wisps over Sun-Baked Roads
    // -----------------------------------------------------------------
    this.wispPos = new Float32Array(this.wispCount * 3);
    this.wispPhases = new Float32Array(this.wispCount);
    this.wispSpeeds = new Float32Array(this.wispCount);
    for (let i = 0; i < this.wispCount; i++) {
      this.wispPos[i * 3] = (Math.random() - 0.5) * 78;
      this.wispPos[i * 3 + 1] = 0.25 + Math.random() * 5.8;
      this.wispPos[i * 3 + 2] = (Math.random() - 0.5) * 78;
      this.wispPhases[i] = Math.random() * Math.PI * 2;
      this.wispSpeeds[i] = 0.65 + Math.random() * 0.75;
    }
    const wispGeo = new THREE.BufferGeometry();
    wispGeo.setAttribute('position', new THREE.BufferAttribute(this.wispPos, 3));
    wispGeo.setAttribute('aPhase', new THREE.BufferAttribute(this.wispPhases, 1));
    this.wispMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.heatTex },
        uTime: { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: `
        attribute float aPhase;
        uniform float uTime;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 1.3 + aPhase + p.y * 0.7) * 0.65;
          p.z += cos(uTime * 1.1 + aPhase * 1.3 + p.y * 0.5) * 0.45;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = max(6.0, -mv.z);
          gl_PointSize = clamp((9.0 + 3.5 * sin(uTime * 1.8 + aPhase)) * (260.0 / dist), 10.0, 110.0);
          float hFade = smoothstep(0.1, 1.0, p.y) * (1.0 - smoothstep(3.8, 6.2, p.y));
          float dFade = smoothstep(8.0, 18.0, dist) * (1.0 - smoothstep(38.0, 70.0, dist));
          vAlpha = hFade * dFade;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float alpha = tex.a * vAlpha * uOpacity;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(1.0, 0.94, 0.76, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.heatWisps = new THREE.Points(wispGeo, this.wispMat);
    this.heatWisps.frustumCulled = false;
    this.heatWisps.visible = false;
    this.heatWisps.renderOrder = 3;
    this.root.add(this.heatWisps);

    // -----------------------------------------------------------------
    // 8. Sun-Drenched Floating Dust / Pollen Motes
    // -----------------------------------------------------------------
    this.dustPos = new Float32Array(this.dustCount * 3);
    this.dustPhases = new Float32Array(this.dustCount);
    for (let i = 0; i < this.dustCount; i++) {
      this.dustPos[i * 3] = (Math.random() - 0.5) * 56;
      this.dustPos[i * 3 + 1] = 0.7 + Math.random() * 11.5;
      this.dustPos[i * 3 + 2] = (Math.random() - 0.5) * 56;
      this.dustPhases[i] = Math.random() * Math.PI * 2;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPos, 3));
    dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(this.dustPhases, 1));
    this.dustMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.dustTex },
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color(0xfff0c2) },
      },
      vertexShader: `
        attribute float aPhase;
        uniform float uTime;
        varying float vTwinkle;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.45 + aPhase) * 1.1;
          p.y += sin(uTime * 0.35 + aPhase * 1.9) * 0.45;
          p.z += cos(uTime * 0.4 + aPhase * 0.7) * 0.9;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float dist = max(3.0, -mv.z);
          float twinkle = 0.5 + 0.5 * sin(uTime * 2.2 + aPhase * 3.1);
          vTwinkle = twinkle * (1.0 - smoothstep(22.0, 44.0, dist));
          gl_PointSize = clamp((0.55 + 0.4 * twinkle) * (200.0 / dist), 1.5, 6.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uOpacity;
        uniform vec3 uColor;
        varying float vTwinkle;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          float alpha = tex.a * vTwinkle * uOpacity;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.dustPoints.visible = false;
    this.dustPoints.renderOrder = 5;
    this.root.add(this.dustPoints);
  }

  private spawnLightningBolt(focusX: number, focusZ: number, season: SeasonType): ThunderTriggerEvent {
    const angle = Math.random() * Math.PI * 2;
    const dist = 135 + Math.random() * 125;
    this.lightningDirX = Math.cos(angle);
    this.lightningDirZ = Math.sin(angle);

    const startX = focusX + this.lightningDirX * dist;
    const startZ = focusZ + this.lightningDirZ * dist;
    this.boltAnchorX = startX;
    this.boltAnchorZ = startZ;
    const startY = 128 + Math.random() * 34;
    const endX = (Math.random() - 0.5) * 34;
    const endZ = (Math.random() - 0.5) * 34;
    const endY = Math.max(4, this.getGroundHeightAt(startX + endX, startZ + endZ));

    _boltTemp.length = 0;

    // Build main jagged trunk (14 segments) in anchor-local coordinates
    const steps = 14;
    let px = 0;
    let py = startY;
    let pz = 0;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const jitter = (1 - t * 0.45) * 14.5;
      const nx =
        i === steps
          ? endX
          : endX * t + (Math.random() - 0.5) * jitter;
      const ny = startY + (endY - startY) * t;
      const nz =
        i === steps
          ? endZ
          : endZ * t + (Math.random() - 0.5) * jitter;
      _boltTemp.push({ x1: px, y1: py, z1: pz, x2: nx, y2: ny, z2: nz });

      // Fork 2–4 crisp secondary branches along upper-mid trunk
      if (i >= 2 && i <= 10 && Math.random() < 0.42) {
        let bx = nx;
        let by = ny;
        let bz = nz;
        const forkSteps = 3 + Math.floor(Math.random() * 4);
        const dirSignX = Math.random() < 0.5 ? -1 : 1;
        const dirSignZ = Math.random() < 0.5 ? -1 : 1;
        for (let f = 1; f <= forkSteps; f++) {
          const nbx = bx + dirSignX * (4 + Math.random() * 9);
          const nby = by - (7 + Math.random() * 10);
          const nbz = bz + dirSignZ * (4 + Math.random() * 9);
          _boltTemp.push({ x1: bx, y1: by, z1: bz, x2: nbx, y2: nby, z2: nbz });
          bx = nbx;
          by = nby;
          bz = nbz;
        }
      }

      px = nx;
      py = ny;
      pz = nz;
    }

    const segCount = Math.min(_boltTemp.length, Math.floor(this.maxBoltVerts / 2));
    for (let i = 0; i < segCount; i++) {
      const s = _boltTemp[i];
      const vIdx = i * 6;
      this.boltPositions[vIdx] = s.x1;
      this.boltPositions[vIdx + 1] = s.y1;
      this.boltPositions[vIdx + 2] = s.z1;
      this.boltPositions[vIdx + 3] = s.x2;
      this.boltPositions[vIdx + 4] = s.y2;
      this.boltPositions[vIdx + 5] = s.z2;
    }

    this.boltLines.position.set(this.boltAnchorX, 0, this.boltAnchorZ);
    // Offset halo slightly perpendicular to bolt direction so the electric corona hugs the core
    this.boltHalo.position.set(
      this.boltAnchorX - this.lightningDirZ * 0.75,
      0,
      this.boltAnchorZ + this.lightningDirX * 0.75
    );
    this.boltLines.geometry.setDrawRange(0, segCount * 2);
    this.boltLines.geometry.attributes.position.needsUpdate = true;

    this.lightningDuration = 0.42 + Math.random() * 0.28;
    this.lightningTimer = this.lightningDuration;
    this.lightningRestrikeAt = this.lightningDuration * (0.35 + Math.random() * 0.22);
    this.lightningPeakStrength = 0.85 + Math.random() * 0.55;

    const minDelay = season === 'monsoon' ? 5.2 : 10.5;
    const maxDelay = season === 'monsoon' ? 12.5 : 21.0;
    this.lightningCooldown = minDelay + Math.random() * (maxDelay - minDelay);

    // Distance-based thunder delay (compressed cleanly for gameplay impact)
    const delaySec = Math.min(2.1, Math.max(0.28, (dist - 105) / 145));
    const intensity = Math.max(0.42, Math.min(1.0, 1.18 - (dist - 120) / 260));
    return { delaySec, intensity };
  }

  public update(input: WeatherUpdateInput): WeatherFrameOutput {
    const { dt, weather, season, timeOfDayHours, focusX, focusZ, graphics, isTitle } = input;
    this.elapsed += dt;

    const isRain = weather === 'rain';
    const isMonsoon = season === 'monsoon';
    const isSummer = season === 'summer';
    const isWinter = season === 'winter';
    const h = ((timeOfDayHours % 24) + 24) % 24;

    // Smooth downpour intensity transition
    const targetRain = isRain ? (isMonsoon ? 1.0 : 0.72) : 0;
    this.rainFactor = THREE.MathUtils.damp(this.rainFactor, targetRain, 2.2, dt);

    // Dynamic monsoon wind gust envelope (slow swelling squalls + crisp ripples)
    const rawGust =
      0.5 +
      0.32 * Math.sin(this.elapsed * 0.42) +
      0.18 * Math.sin(this.elapsed * 1.15 + 1.3);
    const targetGust = isRain ? (isMonsoon ? 0.45 + rawGust * 0.55 : 0.25 + rawGust * 0.4) : 0.14;
    this.windGust = THREE.MathUtils.damp(this.windGust, targetGust, 1.8, dt);

    const windX = isRain ? -(4.5 + this.windGust * 10.5) : 0.6;
    const windZ = isRain ? 2.2 + this.windGust * 4.8 : 0.35;

    // Summer midday heat haze factor (peaks 11:30–15:30 in clear/partly cloudy summer)
    let targetHeat = 0;
    if (!isRain && h >= 9.5 && h <= 17.5) {
      const noonBell = Math.sin(((h - 9.5) / 8.0) * Math.PI);
      const seasonMult = isSummer ? 1.0 : isMonsoon ? 0.42 : 0.12;
      const cloudMult = weather === 'cloudy' ? 0.38 : 1.0;
      targetHeat = noonBell * seasonMult * cloudMult;
    }
    this.heatIntensity = THREE.MathUtils.damp(this.heatIntensity, targetHeat, 1.6, dt);

    // -----------------------------------------------------------------
    // A. Slanted Monsoon Rain Streaks
    // -----------------------------------------------------------------
    const rainActive = this.rainFactor > 0.02;
    this.rainLines.visible = rainActive;
    if (rainActive) {
      const activeCount =
        graphics === 'low' ? Math.floor(this.rainCount * 0.45) :
        graphics === 'medium' ? Math.floor(this.rainCount * 0.78) :
        this.rainCount;
      this.rainLines.geometry.setDrawRange(0, activeCount * 2);
      (this.rainLines.material as THREE.LineBasicMaterial).opacity =
        (0.32 + 0.3 * this.rainFactor) * this.rainFactor;

      const half = this.rainArea * 0.5;
      const groundAtFocus = this.getGroundHeightAt(focusX, focusZ);
      this.rainLines.position.set(focusX, groundAtFocus, focusZ);

      for (let i = 0; i < activeCount; i++) {
        const speed = this.rainDropSpeed[i] * (0.85 + 0.38 * this.rainFactor);
        const drift = this.rainDropDrift[i];
        let x = this.rainDropsX[i] + windX * drift * dt;
        let y = this.rainDropsY[i] - speed * dt;
        let z = this.rainDropsZ[i] + windZ * drift * dt;

        // Toroidal wrap around focus point
        if (x < -half) x += this.rainArea;
        else if (x > half) x -= this.rainArea;
        if (z < -half) z += this.rainArea;
        else if (z > half) z -= this.rainArea;
        if (y < -1.0) {
          y = this.rainHeight + Math.random() * 4;
          x = (Math.random() - 0.5) * this.rainArea;
          z = (Math.random() - 0.5) * this.rainArea;
        }

        this.rainDropsX[i] = x;
        this.rainDropsY[i] = y;
        this.rainDropsZ[i] = z;

        const lenScale = this.rainDropLen[i] * (0.75 + 0.5 * this.rainFactor);
        const invSpd = lenScale / speed;
        const vIdx = i * 6;
        // Tail (upper, windward)
        this.rainLinePos[vIdx] = x - windX * drift * invSpd;
        this.rainLinePos[vIdx + 1] = y + speed * invSpd;
        this.rainLinePos[vIdx + 2] = z - windZ * drift * invSpd;
        // Tip (lower, leeward)
        this.rainLinePos[vIdx + 3] = x;
        this.rainLinePos[vIdx + 4] = y;
        this.rainLinePos[vIdx + 5] = z;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    // -----------------------------------------------------------------
    // B. Ground Splash Ripples
    // -----------------------------------------------------------------
    this.rippleMesh.visible = rainActive;
    if (rainActive) {
      const geo = this.rippleMesh.geometry as THREE.InstancedBufferGeometry;
      geo.instanceCount =
        graphics === 'low' ? Math.floor(this.rippleCount * 0.45) : this.rippleCount;
      this.rippleMat.uniforms.uOpacity.value = 0.5 * this.rainFactor;

      const count = geo.instanceCount;
      for (let i = 0; i < count; i++) {
        let life = this.rippleLives[i] + dt * this.rippleSpeeds[i] * (0.7 + 0.4 * this.rainFactor);
        if (life >= 1.0) {
          life -= 1.0;
          const rx = focusX + (Math.random() - 0.5) * 62;
          const rz = focusZ + (Math.random() - 0.5) * 62;
          this.rippleOffsets[i * 3] = rx;
          this.rippleOffsets[i * 3 + 1] = this.getGroundHeightAt(rx, rz) + 0.05;
          this.rippleOffsets[i * 3 + 2] = rz;
        }
        this.rippleLives[i] = life;
      }
      geo.attributes.aOffset.needsUpdate = true;
      geo.attributes.aLife.needsUpdate = true;
    }

    // -----------------------------------------------------------------
    // C. Lightning Storms & Thunder Events
    // -----------------------------------------------------------------
    let lightningFlash = 0;
    let thunderEvent: ThunderTriggerEvent | null = null;

    if (isRain && !isTitle) {
      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0 && this.lightningTimer <= 0) {
        thunderEvent = this.spawnLightningBolt(focusX, focusZ, season);
      }
    } else if (isRain && isTitle) {
      // Occasional dramatic distant bolt on title showcase when rain is selected
      this.lightningCooldown -= dt * 0.7;
      if (this.lightningCooldown <= 0 && this.lightningTimer <= 0) {
        this.spawnLightningBolt(focusX, focusZ, season);
      }
    }

    if (this.lightningTimer > 0) {
      this.lightningTimer = Math.max(0, this.lightningTimer - dt);
      const tNorm = this.lightningTimer / this.lightningDuration; // 1 -> 0
      // Sharp primary strike + secondary restrike pulse
      const primary = Math.pow(tNorm, 2.1);
      const distRestrike = Math.abs(this.lightningTimer - this.lightningRestrikeAt);
      const restrike = distRestrike < 0.075 ? (1 - distRestrike / 0.075) * 0.95 : 0;
      const pulse = Math.min(1.4, Math.max(primary, restrike)) * this.lightningPeakStrength;

      lightningFlash = pulse;
      this.boltLines.visible = true;
      this.boltHalo.visible = true;
      this.boltMat.opacity = Math.min(1, pulse * 1.15);
      this.boltHaloMat.opacity = Math.min(0.68, pulse * 0.65);
    } else {
      this.boltLines.visible = false;
      this.boltHalo.visible = false;
    }

    // -----------------------------------------------------------------
    // D. Low Monsoon Mist / Winter Dawn Haze Billows
    // -----------------------------------------------------------------
    const isWinterMorning = isWinter && !isRain && h >= 4.5 && h <= 9.2;
    const winterMistAmt = isWinterMorning
      ? Math.sin(((h - 4.5) / 4.7) * Math.PI) * 0.55
      : 0;
    const mistStrength = Math.max(this.rainFactor * 0.145, winterMistAmt * 0.11);
    this.mistPoints.visible = mistStrength > 0.008;
    if (this.mistPoints.visible) {
      const groundAtFocus = this.getGroundHeightAt(focusX, focusZ);
      this.mistPoints.position.set(focusX, groundAtFocus, focusZ);
      this.mistMat.uniforms.uTime.value = this.elapsed;
      this.mistMat.uniforms.uOpacity.value = mistStrength;
      this.mistMat.uniforms.uFlash.value = lightningFlash;
      (this.mistMat.uniforms.uColor.value as THREE.Color).setHex(
        isRain ? 0x8ea3b8 : 0xdde7ef
      );

      const mHalf = 58;
      const driftMult = isRain ? 1.0 : 0.25;
      for (let i = 0; i < this.mistCount; i++) {
        let mx = this.mistPos[i * 3] + windX * 0.35 * driftMult * dt;
        let mz = this.mistPos[i * 3 + 2] + windZ * 0.35 * driftMult * dt;
        if (mx < -mHalf) mx += mHalf * 2;
        else if (mx > mHalf) mx -= mHalf * 2;
        if (mz < -mHalf) mz += mHalf * 2;
        else if (mz > mHalf) mz -= mHalf * 2;
        this.mistPos[i * 3] = mx;
        this.mistPos[i * 3 + 2] = mz;
      }
      this.mistPoints.geometry.attributes.position.needsUpdate = true;
    }

    // -----------------------------------------------------------------
    // E. Distant Rain Curtain Veil
    // -----------------------------------------------------------------
    this.rainVeil.visible = rainActive;
    if (rainActive) {
      const groundAtFocus = this.getGroundHeightAt(focusX, focusZ);
      this.rainVeil.position.set(focusX, groundAtFocus + 21, focusZ);
      this.rainVeilMat.uniforms.uTime.value = this.elapsed;
      this.rainVeilMat.uniforms.uOpacity.value = 0.24 * this.rainFactor;
      this.rainVeilMat.uniforms.uFlash.value = lightningFlash;
    }

    // -----------------------------------------------------------------
    // F. Summer Heat Haze Band & Rising Thermal Mirage Wisps
    // -----------------------------------------------------------------
    const heatVisible = this.heatIntensity > 0.03;
    this.heatBand.visible = heatVisible;
    this.heatWisps.visible = heatVisible;
    if (heatVisible) {
      const groundAtFocus = this.getGroundHeightAt(focusX, focusZ);
      this.heatBand.position.set(focusX, groundAtFocus + 3.4, focusZ);
      this.heatBandMat.uniforms.uTime.value = this.elapsed;
      this.heatBandMat.uniforms.uOpacity.value = 0.095 * this.heatIntensity;

      this.heatWisps.position.set(focusX, groundAtFocus, focusZ);
      this.wispMat.uniforms.uTime.value = this.elapsed;
      this.wispMat.uniforms.uOpacity.value = 0.11 * this.heatIntensity;

      for (let i = 0; i < this.wispCount; i++) {
        let wy = this.wispPos[i * 3 + 1] + this.wispSpeeds[i] * (0.7 + 0.6 * this.heatIntensity) * dt;
        if (wy > 6.2) {
          wy = 0.15;
          this.wispPos[i * 3] = (Math.random() - 0.5) * 78;
          this.wispPos[i * 3 + 2] = (Math.random() - 0.5) * 78;
        }
        this.wispPos[i * 3 + 1] = wy;
      }
      this.heatWisps.geometry.attributes.position.needsUpdate = true;
    }

    // -----------------------------------------------------------------
    // G. Sun-Drenched Floating Dust / Pollen Motes
    // -----------------------------------------------------------------
    const isDaylight = h >= 6.0 && h <= 18.4;
    const dustStrength = !isRain && isDaylight ? (isSummer ? 0.42 : 0.25) : 0;
    this.dustPoints.visible = dustStrength > 0.02;
    if (this.dustPoints.visible) {
      const groundAtFocus = this.getGroundHeightAt(focusX, focusZ);
      this.dustPoints.position.set(focusX, groundAtFocus, focusZ);
      this.dustMat.uniforms.uTime.value = this.elapsed;
      this.dustMat.uniforms.uOpacity.value = dustStrength * (weather === 'cloudy' ? 0.5 : 1.0);
    }

    // Additive fog modulation (monsoon squall thickening & subtle summer thermal haze)
    const fogDensityBoost =
      this.rainFactor * (0.00055 + this.windGust * 0.00085) +
      this.heatIntensity * 0.00055;

    return {
      rainFactor: this.rainFactor,
      windGust: this.windGust,
      lightningFlash,
      lightningDirX: this.lightningDirX,
      lightningDirZ: this.lightningDirZ,
      heatIntensity: this.heatIntensity,
      fogDensityBoost,
      thunderEvent,
    };
  }

  public dispose(): void {
    this.scene.remove(this.root);
    this.rainLines.geometry.dispose();
    (this.rainLines.material as THREE.Material).dispose();
    this.rippleMesh.geometry.dispose();
    this.rippleMat.dispose();
    this.mistPoints.geometry.dispose();
    this.mistMat.dispose();
    this.rainVeil.geometry.dispose();
    this.rainVeilMat.dispose();
    this.boltLines.geometry.dispose();
    this.boltMat.dispose();
    this.boltHaloMat.dispose();
    this.heatBand.geometry.dispose();
    this.heatBandMat.dispose();
    this.heatWisps.geometry.dispose();
    this.wispMat.dispose();
    this.dustPoints.geometry.dispose();
    this.dustMat.dispose();
    this.puffTex.dispose();
    this.heatTex.dispose();
    this.dustTex.dispose();
  }
}
