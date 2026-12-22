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
  chrome: THREE.MeshStandardMaterial;
  steelDark: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  windowGlass: THREE.MeshStandardMaterial;
  windowFrame: THREE.MeshStandardMaterial;
  shopGlow: THREE.MeshStandardMaterial;
  tinRoof: THREE.MeshStandardMaterial;
  waterTankBlue: THREE.MeshStandardMaterial;
  water: THREE.MeshStandardMaterial;
  oxbowWater: THREE.MeshStandardMaterial;
  beelWater: THREE.MeshStandardMaterial;
  pondWater: THREE.MeshStandardMaterial;
  riverBank: THREE.MeshStandardMaterial;
  wetlandBank: THREE.MeshStandardMaterial;
  waterUniforms: { uTime: { value: number } };
  headlightOff: THREE.MeshStandardMaterial;
  headlightOn: THREE.MeshStandardMaterial;
  brakelightOff: THREE.MeshStandardMaterial;
  brakelightOn: THREE.MeshStandardMaterial;
  lampBulbDay: THREE.MeshStandardMaterial;
  lampBulbNight: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  textures: ProceduralTextures;
  dispose: () => void;
}

export function createMaterialLibrary(
  textures: ProceduralTextures,
  isSoftwareGl: boolean
): MaterialLibrary {
  const asphaltPrimary = new THREE.MeshStandardMaterial({
    map: textures.asphaltPrimary,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.82,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const asphaltSecondary = new THREE.MeshStandardMaterial({
    map: textures.asphaltSecondary,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.85,
    metalness: 0.04,
  });

  const asphaltCollector = new THREE.MeshStandardMaterial({
    map: textures.asphaltCollector,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.88,
    metalness: 0.03,
  });

  const asphaltAccess = new THREE.MeshStandardMaterial({
    map: textures.asphaltAccess,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.92,
    metalness: 0.02,
  });

  const asphaltJunction = new THREE.MeshStandardMaterial({
    map: textures.asphaltJunction,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.84,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const concreteRoad = new THREE.MeshStandardMaterial({
    map: textures.concreteRoad,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.86,
    metalness: 0.03,
  });

  const brickRoad = new THREE.MeshStandardMaterial({
    map: textures.brickRoad,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.92,
    metalness: 0.02,
  });

  const earthenRoad = new THREE.MeshStandardMaterial({
    map: textures.earthenRoad,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.96,
    metalness: 0.0,
  });

  const roadCurb = new THREE.MeshStandardMaterial({
    map: textures.roadCurb,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: 0.86,
    metalness: 0.03,
  });

  const wetAsphalt = new THREE.MeshStandardMaterial({
    map: textures.asphaltSecondary,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.2, 0.2),
    roughness: 0.22,
    metalness: 0.16,
  });

  const zebraCrossing = new THREE.MeshStandardMaterial({
    map: textures.zebraCrossing,
    transparent: true,
    roughness: 0.8,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const drainChannel = new THREE.MeshStandardMaterial({
    map: textures.drainChannel,
    roughness: 0.72,
    metalness: 0.28,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const sidewalk = new THREE.MeshStandardMaterial({
    map: textures.sidewalk,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: 0.9,
    metalness: 0.02,
  });

  const grass = new THREE.MeshStandardMaterial({
    map: textures.grass,
    roughness: 0.95,
    metalness: 0.0,
  });

  const concrete = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughness: 0.88,
    metalness: 0.02,
  });

  const terracottaBrick = new THREE.MeshStandardMaterial({
    map: textures.terracottaFacade,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.86,
    metalness: 0.03,
  });

  const chrome = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.18,
    metalness: 0.92,
  });

  const steelDark = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.72,
  });

  const rubber = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.92,
    metalness: 0.04,
  });

  const wood = new THREE.MeshStandardMaterial({
    map: textures.woodPlank,
    roughness: 0.82,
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

  const windowGlass = new THREE.MeshStandardMaterial({
    color: 0x102840,
    roughness: 0.12,
    metalness: 0.58,
  });

  const windowFrame = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.62,
    metalness: 0.12,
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
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.38,
    metalness: 0.68,
  });

  const waterTankBlue = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.35,
    metalness: 0.08,
  });

  const waterUniforms = { uTime: { value: 0 } };
  const water = new THREE.MeshStandardMaterial({
    color: 0x1d616c,
    roughness: 0.16,
    metalness: 0.22,
    normalMap: textures.riverNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    transparent: true,
    opacity: 0.92,
  });
  water.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         transformed.y += sin(transformed.x * 0.14 + uTime * 1.4) * 0.08
                        + cos(transformed.z * 0.18 + uTime * 1.1) * 0.06;`
      );
  };

  const oxbowWater = new THREE.MeshStandardMaterial({
    color: 0x194a48,
    roughness: 0.19,
    metalness: 0.18,
    normalMap: textures.stillWaterNormal,
    normalScale: new THREE.Vector2(0.24, 0.24),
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
    roughness: 0.24,
    metalness: 0.14,
    normalMap: textures.stillWaterNormal,
    normalScale: new THREE.Vector2(0.2, 0.2),
    transparent: true,
    opacity: 0.9,
  });

  const pondWater = new THREE.MeshStandardMaterial({
    color: 0x144e56,
    roughness: 0.14,
    metalness: 0.24,
    normalMap: textures.stillWaterNormal,
    normalScale: new THREE.Vector2(0.18, 0.18),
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
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}
