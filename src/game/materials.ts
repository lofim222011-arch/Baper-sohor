import * as THREE from 'three';
import { ProceduralTextures } from './textures';

export interface MaterialLibrary {
  asphalt: THREE.MeshStandardMaterial;
  asphaltPrimary: THREE.MeshStandardMaterial;
  asphaltSecondary: THREE.MeshStandardMaterial;
  asphaltCollector: THREE.MeshStandardMaterial;
  asphaltAccess: THREE.MeshStandardMaterial;
  asphaltJunction: THREE.MeshStandardMaterial;
  concreteRoad: THREE.MeshStandardMaterial;
  brickRoad: THREE.MeshStandardMaterial;
  earthenRoad: THREE.MeshStandardMaterial;
  roadCurb: THREE.MeshStandardMaterial;
  wetAsphalt: THREE.MeshStandardMaterial;
  zebraCrossing: THREE.MeshStandardMaterial;
  drainChannel: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  terracottaBrick: THREE.MeshStandardMaterial;
  chrome: THREE.MeshPhysicalMaterial;
  steelDark: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  windowGlass: THREE.MeshPhysicalMaterial;
  windowFrame: THREE.MeshStandardMaterial;
  shopGlow: THREE.MeshStandardMaterial;
  tinRoof: THREE.MeshStandardMaterial;
  waterTankBlue: THREE.MeshPhysicalMaterial;
  water: THREE.MeshStandardMaterial;
  oxbowWater: THREE.MeshStandardMaterial;
  beelWater: THREE.MeshStandardMaterial;
  pondWater: THREE.MeshStandardMaterial;
  riverBank: THREE.MeshStandardMaterial;
  wetlandBank: THREE.MeshStandardMaterial;
  waterUniforms: {
    uTime: { value: number };
    uPlanarMap: { value: THREE.Texture | null };
    uPlanarMatrix: { value: THREE.Matrix4 };
    uPlanarEnabled: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uReflectStrength: { value: number };
  };
  headlightOff: THREE.MeshStandardMaterial;
  headlightOn: THREE.MeshStandardMaterial;
  brakelightOff: THREE.MeshStandardMaterial;
  brakelightOn: THREE.MeshStandardMaterial;
  lampBulbDay: THREE.MeshStandardMaterial;
  lampBulbNight: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  textures: ProceduralTextures;
  setWetness: (wetness: number) => void;
  dispose: () => void;
}

export function createMaterialLibrary(
  textures: ProceduralTextures,
  isSoftwareGl: boolean
): MaterialLibrary {
  const asphaltPrimary = new THREE.MeshStandardMaterial({
    map: textures.asphaltPrimary,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: textures.asphaltRoughness,
    roughness: 1.0,
    metalness: 0.05,
    envMapIntensity: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const asphaltSecondary = new THREE.MeshStandardMaterial({
    map: textures.asphaltSecondary,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.36, 0.36),
    roughnessMap: textures.asphaltRoughness,
    roughness: 1.0,
    metalness: 0.04,
    envMapIntensity: 0.88,
  });

  const asphaltCollector = new THREE.MeshStandardMaterial({
    map: textures.asphaltCollector,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: textures.asphaltRoughness,
    roughness: 1.0,
    metalness: 0.03,
    envMapIntensity: 0.85,
  });

  const asphaltAccess = new THREE.MeshStandardMaterial({
    map: textures.asphaltAccess,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: textures.brickRoughness,
    roughness: 1.0,
    metalness: 0.02,
  });

  const asphaltJunction = new THREE.MeshStandardMaterial({
    map: textures.asphaltJunction,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: textures.asphaltRoughness,
    roughness: 1.0,
    metalness: 0.04,
    envMapIntensity: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const concreteRoad = new THREE.MeshStandardMaterial({
    map: textures.concreteRoad,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.34, 0.34),
    roughnessMap: textures.concreteRoughness,
    roughness: 1.0,
    metalness: 0.03,
  });

  const brickRoad = new THREE.MeshStandardMaterial({
    map: textures.brickRoad,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(0.46, 0.46),
    roughnessMap: textures.brickRoughness,
    roughness: 1.0,
    metalness: 0.02,
  });

  const earthenRoad = new THREE.MeshStandardMaterial({
    map: textures.earthenRoad,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.96,
    metalness: 0.0,
  });

  const roadCurb = new THREE.MeshStandardMaterial({
    map: textures.roadCurb,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughnessMap: textures.concreteRoughness,
    roughness: 1.0,
    metalness: 0.03,
  });

  const wetAsphalt = new THREE.MeshStandardMaterial({
    map: textures.asphaltSecondary,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.26,
    metalness: 0.18,
    envMapIntensity: 1.55,
  });

  const zebraCrossing = new THREE.MeshStandardMaterial({
    map: textures.zebraCrossing,
    transparent: true,
    roughness: 0.78,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const drainChannel = new THREE.MeshStandardMaterial({
    map: textures.drainChannel,
    roughnessMap: textures.drainRoughness,
    metalnessMap: textures.drainMetalness,
    roughness: 1.0,
    metalness: 1.0,
    envMapIntensity: 1.2,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const sidewalk = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughnessMap: textures.sidewalkRoughness,
    roughness: 1.0,
    metalness: 0.02,
  });

  const grass = new THREE.MeshStandardMaterial({
    map: textures.grass,
    normalMap: textures.grassNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: textures.grassRoughness,
    roughness: 1.0,
    metalness: 0.0,
  });

  const concrete = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: textures.concreteRoughness,
    roughness: 1.0,
    metalness: 0.02,
  });

  const terracottaBrick = new THREE.MeshStandardMaterial({
    map: textures.terracottaFacade,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(0.48, 0.48),
    roughnessMap: textures.brickRoughness,
    roughness: 1.0,
    metalness: 0.03,
  });

  const chrome = new THREE.MeshPhysicalMaterial({
    color: 0xe6ecf2,
    roughness: 0.14,
    metalness: 0.96,
    anisotropy: 0.6,
    clearcoat: 0.35,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.45,
  });

  const steelDark = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    normalMap: textures.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.38,
    metalness: 0.78,
    envMapIntensity: 1.2,
  });

  const rubber = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    normalMap: textures.rubberNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.88,
    metalness: 0.03,
  });

  const wood = new THREE.MeshStandardMaterial({
    map: textures.woodPlank,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: textures.woodRoughness,
    roughness: 1.0,
    metalness: 0.02,
  });

  // Physical automotive glass without offscreen transmission render-target pass
  // (avoids HalfFloat transmission FBO static corruption on mobile WebGL2 GPUs)
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x93c5fd,
    roughness: 0.06,
    metalness: 0.14,
    transmission: 0,
    transparent: true,
    opacity: isSoftwareGl ? 0.45 : 0.42,
    ior: 1.52,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.35,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const windowGlass = new THREE.MeshPhysicalMaterial({
    color: 0x102840,
    roughness: 0.1,
    metalness: 0.62,
    ior: 1.52,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.35,
  });

  const windowFrame = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.58,
    metalness: 0.16,
  });

  const shopGlow = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.42,
    roughness: 0.38,
  });

  const tinRoof = new THREE.MeshStandardMaterial({
    map: textures.tinRoof,
    normalMap: textures.tinNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.tinRoughness,
    metalnessMap: textures.tinMetalness,
    roughness: 1.0,
    metalness: 1.0,
    envMapIntensity: 1.25,
  });

  const waterTankBlue = new THREE.MeshPhysicalMaterial({
    color: 0x0284c7,
    roughness: 0.36,
    metalness: 0.05,
    clearcoat: 0.55,
    clearcoatRoughness: 0.24,
    envMapIntensity: 1.15,
  });

  const waterUniforms = {
    uTime: { value: 0 },
    uPlanarMap: { value: null as THREE.Texture | null },
    uPlanarMatrix: { value: new THREE.Matrix4() },
    uPlanarEnabled: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
    uSunColor: { value: new THREE.Color(0xfff4d6) },
    uReflectStrength: { value: 0.78 },
  };
  const water = new THREE.MeshStandardMaterial({
    color: 0x1a5662,
    roughness: 0.14,
    metalness: 0.28,
    normalMap: textures.riverNormal,
    normalScale: new THREE.Vector2(0.58, 0.58),
    envMapIntensity: 1.35,
    transparent: true,
    opacity: 0.94,
  });
  water.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.uniforms.uPlanarMap = waterUniforms.uPlanarMap;
    shader.uniforms.uPlanarMatrix = waterUniforms.uPlanarMatrix;
    shader.uniforms.uPlanarEnabled = waterUniforms.uPlanarEnabled;
    shader.uniforms.uSunDir = waterUniforms.uSunDir;
    shader.uniforms.uSunColor = waterUniforms.uSunColor;
    shader.uniforms.uReflectStrength = waterUniforms.uReflectStrength;

    shader.vertexShader =
      `uniform float uTime;\nuniform mat4 uPlanarMatrix;\nvarying vec4 vPlanarUv;\nvarying vec3 vWaterWorldPos;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         transformed.y += sin(transformed.x * 0.14 + uTime * 1.4) * 0.08
                        + cos(transformed.z * 0.18 + uTime * 1.1) * 0.06;
         vec4 _wPos = modelMatrix * vec4(transformed, 1.0);
         vWaterWorldPos = _wPos.xyz;
         vPlanarUv = uPlanarMatrix * _wPos;`
      );

    shader.fragmentShader =
      `uniform float uTime;\nuniform sampler2D uPlanarMap;\nuniform float uPlanarEnabled;\nuniform vec3 uSunDir;\nuniform vec3 uSunColor;\nuniform float uReflectStrength;\nvarying vec4 vPlanarUv;\nvarying vec3 vWaterWorldPos;\n` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `vec3 _viewDirW = normalize(cameraPosition - vWaterWorldPos);
         float _fresnel = 0.16 + 0.78 * pow(1.0 - max(_viewDirW.y, 0.0), 3.2);
         if (uPlanarEnabled > 0.5 && vPlanarUv.w > 0.001) {
           vec2 _pUv = vPlanarUv.xy / vPlanarUv.w;
           float _ripX = sin(vWaterWorldPos.x * 0.55 + uTime * 1.9) * 0.008 + cos(vWaterWorldPos.z * 0.42 - uTime * 1.4) * 0.006;
           float _ripY = cos(vWaterWorldPos.x * 0.48 - uTime * 1.5) * 0.008 + sin(vWaterWorldPos.z * 0.61 + uTime * 2.1) * 0.006;
           vec2 _sampleUv = clamp(_pUv + vec2(_ripX, _ripY), vec2(0.002), vec2(0.998));
           vec3 _reflCol = texture2D(uPlanarMap, _sampleUv).rgb;
           outgoingLight = mix(outgoingLight, _reflCol * 0.96, clamp(_fresnel * uReflectStrength, 0.0, 0.84));
         }
         // Crisp solar glitter along animated river ripples
         vec3 _ripN = normalize(vec3(
           sin(vWaterWorldPos.x * 0.9 + uTime * 2.2) * 0.08,
           1.0,
           cos(vWaterWorldPos.z * 0.95 - uTime * 1.9) * 0.08
         ));
         vec3 _halfV = normalize(normalize(uSunDir) + _viewDirW);
         float _glint = pow(max(dot(_ripN, _halfV), 0.0), 140.0);
         outgoingLight += uSunColor * _glint * 1.45 * _fresnel;
         #include <opaque_fragment>`
      );
  };

  const oxbowWater = new THREE.MeshStandardMaterial({
    color: 0x194a48,
    roughness: 0.16,
    metalness: 0.22,
    normalMap: textures.stillWaterNormal,
    normalScale: new THREE.Vector2(0.24, 0.24),
    envMapIntensity: 1.28,
    transparent: true,
    opacity: 0.94,
  });
  oxbowWater.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         transformed.y += sin(transformed.x * 0.11 + uTime * 0.7) * 0.012
                        + cos(transformed.z * 0.13 + uTime * 0.6) * 0.01;`
      );
  };

  const beelWater = new THREE.MeshStandardMaterial({
    color: 0x245242,
    roughness: 0.2,
    metalness: 0.18,
    normalMap: textures.stillWaterNormal,
    normalScale: new THREE.Vector2(0.2, 0.2),
    envMapIntensity: 1.2,
    transparent: true,
    opacity: 0.9,
  });

  const pondWater = new THREE.MeshStandardMaterial({
    color: 0x144e56,
    roughness: 0.12,
    metalness: 0.28,
    normalMap: textures.stillWaterNormal,
    normalScale: new THREE.Vector2(0.18, 0.18),
    envMapIntensity: 1.38,
    transparent: true,
    opacity: 0.93,
  });

  const riverBank = new THREE.MeshStandardMaterial({
    color: 0x7d6d5a,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.25, 0.25),
    roughness: 0.96,
    metalness: 0.0,
  });

  const wetlandBank = new THREE.MeshStandardMaterial({
    color: 0x4c5e3c,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.2, 0.2),
    roughness: 0.95,
    metalness: 0.0,
  });

  const headlightOff = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.2,
    metalness: 0.3,
  });
  const headlightOn = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });

  const brakelightOff = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    roughness: 0.35,
    metalness: 0.2,
  });
  const brakelightOn = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 2.4,
    roughness: 0.2,
  });

  const lampBulbDay = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.3,
  });
  const lampBulbNight = new THREE.MeshStandardMaterial({
    color: 0xffedd5,
    emissive: 0xfbbf24,
    emissiveIntensity: 2.5,
    roughness: 0.2,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.48,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const all: THREE.Material[] = [
    asphaltPrimary,
    asphaltSecondary,
    asphaltCollector,
    asphaltAccess,
    asphaltJunction,
    concreteRoad,
    brickRoad,
    earthenRoad,
    roadCurb,
    wetAsphalt,
    zebraCrossing,
    drainChannel,
    sidewalk,
    grass,
    concrete,
    terracottaBrick,
    chrome,
    steelDark,
    rubber,
    wood,
    glass,
    windowGlass,
    windowFrame,
    shopGlow,
    tinRoof,
    waterTankBlue,
    water,
    oxbowWater,
    beelWater,
    pondWater,
    riverBank,
    wetlandBank,
    headlightOff,
    headlightOn,
    brakelightOff,
    brakelightOn,
    lampBulbDay,
    lampBulbNight,
    contactShadow,
  ];

  // Smooth zero-GC dry-to-wet monsoon PBR response
  let lastWetness = -1;
  const setWetness = (raw: number): void => {
    const w = Math.max(0, Math.min(1, raw));
    if (Math.abs(w - lastWetness) < 0.004) return;
    lastWetness = w;

    // Asphalt roads darken slightly when damp and turn specular under rain
    const asphaltRough = 1.0 - 0.68 * w; // 1.0 * roughMap -> ~0.25 wet
    const asphaltEnv = 0.88 + 0.72 * w;
    const asphaltMetal = 0.04 + 0.11 * w;
    const asphaltShade = 1.0 - 0.24 * w;

    asphaltPrimary.roughness = asphaltRough;
    asphaltPrimary.envMapIntensity = asphaltEnv;
    asphaltPrimary.metalness = asphaltMetal;
    asphaltPrimary.color.setScalar(asphaltShade);

    asphaltSecondary.roughness = asphaltRough;
    asphaltSecondary.envMapIntensity = asphaltEnv;
    asphaltSecondary.metalness = asphaltMetal;
    asphaltSecondary.color.setScalar(asphaltShade);

    asphaltCollector.roughness = 1.0 - 0.62 * w;
    asphaltCollector.envMapIntensity = 0.85 + 0.65 * w;
    asphaltCollector.metalness = 0.03 + 0.09 * w;
    asphaltCollector.color.setScalar(1.0 - 0.2 * w);

    asphaltJunction.roughness = asphaltRough;
    asphaltJunction.envMapIntensity = asphaltEnv;
    asphaltJunction.metalness = asphaltMetal;
    asphaltJunction.color.setScalar(asphaltShade);

    asphaltAccess.roughness = 1.0 - 0.52 * w;
    asphaltAccess.color.setScalar(1.0 - 0.16 * w);

    concreteRoad.roughness = 1.0 - 0.56 * w;
    concreteRoad.envMapIntensity = 1.0 + 0.48 * w;
    concreteRoad.color.setScalar(1.0 - 0.18 * w);

    brickRoad.roughness = 1.0 - 0.48 * w;
    brickRoad.color.setScalar(1.0 - 0.18 * w);

    earthenRoad.roughness = 0.96 - 0.36 * w;
    earthenRoad.color.setScalar(1.0 - 0.22 * w);

    sidewalk.roughness = 1.0 - 0.52 * w;
    sidewalk.envMapIntensity = 1.0 + 0.42 * w;
    sidewalk.color.setScalar(1.0 - 0.14 * w);

    roadCurb.roughness = 1.0 - 0.44 * w;
    zebraCrossing.roughness = 0.78 - 0.4 * w;

    tinRoof.roughness = 1.0 - 0.42 * w;
    tinRoof.envMapIntensity = 1.25 + 0.45 * w;
    terracottaBrick.roughness = 1.0 - 0.34 * w;
    wood.roughness = 1.0 - 0.38 * w;
    rubber.roughness = 0.88 - 0.32 * w;
    steelDark.roughness = 0.38 - 0.14 * w;
    steelDark.envMapIntensity = 1.2 + 0.32 * w;
    chrome.envMapIntensity = 1.45 + 0.3 * w;
    contactShadow.opacity = 0.48 - 0.14 * w;
    waterUniforms.uReflectStrength.value = 0.78 - 0.22 * w;
  };
  setWetness(0);

  return {
    asphalt: asphaltSecondary,
    asphaltPrimary,
    asphaltSecondary,
    asphaltCollector,
    asphaltAccess,
    asphaltJunction,
    concreteRoad,
    brickRoad,
    earthenRoad,
    roadCurb,
    wetAsphalt,
    zebraCrossing,
    drainChannel,
    sidewalk,
    grass,
    concrete,
    terracottaBrick,
    chrome,
    steelDark,
    rubber,
    wood,
    glass,
    windowGlass,
    windowFrame,
    shopGlow,
    tinRoof,
    waterTankBlue,
    water,
    oxbowWater,
    beelWater,
    pondWater,
    riverBank,
    wetlandBank,
    waterUniforms,
    headlightOff,
    headlightOn,
    brakelightOff,
    brakelightOn,
    lampBulbDay,
    lampBulbNight,
    contactShadow,
    textures,
    setWetness,
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}
