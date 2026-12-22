import * as THREE from 'three';
import { MaterialLibrary } from '../materials';
import { VehicleKind } from '../types';

export interface VehicleWheelMount {
  mount: THREE.Group;
  spinObj: THREE.Group;
  radius: number;
  localX: number;
  localZ: number;
  restY: number;
  isFront: boolean;
}

export interface VehicleVisual {
  group: THREE.Group;
  chassisGroup: THREE.Group;
  wheelMounts: VehicleWheelMount[];
  wheels: THREE.Object3D[];
  shadowMesh: THREE.Mesh;
  headlights: THREE.Mesh[];
  brakelights: THREE.Mesh[];
  seatOffset: THREE.Vector3;
  roofCameraHeight: number;
  length: number;
  width: number;
}

export interface VehicleSuspensionState {
  chassisPitch: number;
  chassisRoll: number;
  chassisHeave: number;
  prevSpeed: number;
  steerAngle: number;
  prevAvgGroundY: number | null;
}

export function createVehicleSuspensionState(): VehicleSuspensionState {
  return {
    chassisPitch: 0,
    chassisRoll: 0,
    chassisHeave: 0,
    prevSpeed: 0,
    steerAngle: 0,
    prevAvgGroundY: null,
  };
}

const _wheelGroundHeights = new Float64Array(8);

export function alignVehicleToTerrain(
  visual: VehicleVisual,
  worldX: number,
  worldZ: number,
  yaw: number,
  speed: number,
  dt: number,
  sampleGroundHeight: (x: number, z: number) => number,
  suspState?: VehicleSuspensionState,
  steerInput = 0,
  braking = false
): number {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const mounts = visual.wheelMounts;
  const count = Math.min(mounts.length, _wheelGroundHeights.length);

  let sumY = 0;
  let frontSumY = 0;
  let frontSumZ = 0;
  let frontCount = 0;
  let rearSumY = 0;
  let rearSumZ = 0;
  let rearCount = 0;
  let posXSumY = 0;
  let posXSum = 0;
  let posXCount = 0;
  let negXSumY = 0;
  let negXSum = 0;
  let negXCount = 0;

  for (let i = 0; i < count; i++) {
    const m = mounts[i];
    const wx = worldX + m.localX * cosY + m.localZ * sinY;
    const wz = worldZ - m.localX * sinY + m.localZ * cosY;
    const wGround = sampleGroundHeight(wx, wz);
    _wheelGroundHeights[i] = wGround;
    sumY += wGround;

    if (m.isFront) {
      frontSumY += wGround;
      frontSumZ += m.localZ;
      frontCount++;
    } else {
      rearSumY += wGround;
      rearSumZ += m.localZ;
      rearCount++;
    }

    if (m.localX > 0.05) {
      posXSumY += wGround;
      posXSum += m.localX;
      posXCount++;
    } else if (m.localX < -0.05) {
      negXSumY += wGround;
      negXSum += m.localX;
      negXCount++;
    }
  }

  const centerGroundY = sampleGroundHeight(worldX, worldZ);
  const avgGroundY = count > 0 ? sumY / count : centerGroundY;

  visual.group.position.set(worldX, avgGroundY, worldZ);
  visual.group.rotation.set(0, yaw, 0);

  const targetSteer = -THREE.MathUtils.clamp(steerInput, -1, 1) * 0.28;
  if (suspState) {
    suspState.steerAngle =
      dt > 0 ? THREE.MathUtils.damp(suspState.steerAngle, targetSteer, 12, dt) : targetSteer;
  }

  for (let i = 0; i < count; i++) {
    const m = mounts[i];
    const wGround = _wheelGroundHeights[i];
    const deltaY = THREE.MathUtils.clamp(wGround - avgGroundY, -0.3, 0.3);
    m.mount.position.y = m.restY + deltaY;

    if (dt > 0 && Math.abs(speed) > 1e-5) {
      m.spinObj.rotation.x += (speed * dt) / m.radius;
    }
    if (m.isFront) {
      m.mount.rotation.y = suspState ? suspState.steerAngle : targetSteer;
    }
  }

  let groundPitch = 0;
  if (frontCount > 0 && rearCount > 0) {
    const avgFrontY = frontSumY / frontCount;
    const avgRearY = rearSumY / rearCount;
    const wheelbase = Math.max(0.5, frontSumZ / frontCount - rearSumZ / rearCount);
    groundPitch = -Math.atan2(avgFrontY - avgRearY, wheelbase);
  }

  let groundRoll = 0;
  if (posXCount > 0 && negXCount > 0) {
    const avgPosXY = posXSumY / posXCount;
    const avgNegXY = negXSumY / negXCount;
    const trackWidth = Math.max(0.3, posXSum / posXCount - negXSum / negXCount);
    groundRoll = Math.atan2(avgPosXY - avgNegXY, trackWidth);
  }

  const crownClearance = Math.max(0, centerGroundY - avgGroundY);

  if (suspState) {
    if (dt <= 0) {
      suspState.chassisPitch = groundPitch;
      suspState.chassisRoll = groundRoll;
      suspState.chassisHeave = crownClearance;
      suspState.prevSpeed = speed;
      suspState.prevAvgGroundY = avgGroundY;
    } else {
      const accel = THREE.MathUtils.clamp((speed - suspState.prevSpeed) / Math.max(0.001, dt), -22, 22);
      suspState.prevSpeed = speed;
      const bumpDelta =
        suspState.prevAvgGroundY === null ? 0 : avgGroundY - suspState.prevAvgGroundY;
      suspState.prevAvgGroundY = avgGroundY;

      const divePitch = THREE.MathUtils.clamp(
        -accel * 0.0038 + (braking && Math.abs(speed) > 0.4 ? 0.024 * Math.sign(speed) : 0),
        -0.06,
        0.07
      );
      const speedNorm = Math.min(1, Math.abs(speed) / 14);
      const dirSign = speed >= 0 ? 1 : -1;
      const cornerRoll = THREE.MathUtils.clamp(
        -steerInput * speedNorm * 0.055 * dirSign,
        -0.065,
        0.065
      );
      const targetHeave = THREE.MathUtils.clamp(
        crownClearance - bumpDelta * 0.18 - Math.abs(accel) * 0.0012,
        -0.04,
        0.055
      );

      suspState.chassisPitch = THREE.MathUtils.damp(
        suspState.chassisPitch,
        groundPitch + divePitch,
        11,
        dt
      );
      suspState.chassisRoll = THREE.MathUtils.damp(
        suspState.chassisRoll,
        groundRoll + cornerRoll,
        11,
        dt
      );
      suspState.chassisHeave = THREE.MathUtils.damp(
        suspState.chassisHeave,
        targetHeave,
        12,
        dt
      );
    }

    visual.chassisGroup.rotation.set(suspState.chassisPitch, 0, suspState.chassisRoll);
    visual.chassisGroup.position.y = suspState.chassisHeave;
  } else {
    if (dt <= 0) {
      visual.chassisGroup.rotation.set(groundPitch, 0, groundRoll);
      visual.chassisGroup.position.y = crownClearance;
    } else {
      visual.chassisGroup.rotation.x = THREE.MathUtils.damp(
        visual.chassisGroup.rotation.x,
        groundPitch,
        14,
        dt
      );
      visual.chassisGroup.rotation.z = THREE.MathUtils.damp(
        visual.chassisGroup.rotation.z,
        groundRoll,
        14,
        dt
      );
      visual.chassisGroup.position.y = THREE.MathUtils.damp(
        visual.chassisGroup.position.y,
        crownClearance,
        14,
        dt
      );
    }
  }

  visual.shadowMesh.position.y = Math.max(0.012, crownClearance + 0.012);
  return avgGroundY;
}

function createWheel(radius: number, width: number, mats: MaterialLibrary, spoked = false): THREE.Group {
  const wg = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 20),
    mats.rubber
  );
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  wg.add(tire);

  if (spoked) {
    // Open thin chrome outer rim ring + radial wire spokes
    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.72, 0.022, 6, 18),
      mats.chrome
    );
    rimRing.rotation.y = Math.PI / 2;
    wg.add(rimRing);

    const spokeGeo = new THREE.CylinderGeometry(0.009, 0.009, radius * 1.4, 4);
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(spokeGeo, mats.chrome);
      spoke.rotation.x = (i * Math.PI) / 4;
      wg.add(spoke);
    }
  } else {
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.6, radius * 0.6, width + 0.02, 14),
      mats.chrome
    );
    rim.rotation.z = Math.PI / 2;
    wg.add(rim);
  }

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.19, radius * 0.19, width + 0.04, 10),
    mats.rubber
  );
  hub.rotation.z = Math.PI / 2;
  wg.add(hub);
  return wg;
}

function extrudeCenteredSideProfile(
  pts: [number, number][],
  width: number,
  bevelSize = 0.06
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();

  const innerW = Math.max(0.05, width - bevelSize * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerW,
    bevelEnabled: bevelSize > 0,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.translate(0, 0, -innerW / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function addTube(
  parent: THREE.Object3D,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  radius: number,
  mat: THREE.Material
): void {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.001) return;
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), mat);
  mesh.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  mesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(dx / len, dy / len, dz / len)
  );
  mesh.castShadow = true;
  parent.add(mesh);
}

export function createVehicleModel(
  kind: VehicleKind,
  primaryColor: string,
  mats: MaterialLibrary
): VehicleVisual {
  const group = new THREE.Group();
  const chassisGroup = new THREE.Group();
  group.add(chassisGroup);

  const wheelMounts: VehicleWheelMount[] = [];
  const wheels: THREE.Object3D[] = [];
  const headlights: THREE.Mesh[] = [];
  const brakelights: THREE.Mesh[] = [];

  const bodyPaint = new THREE.MeshPhysicalMaterial({
    color: primaryColor,
    roughness: 0.28,
    metalness: 0.45,
    clearcoat: 0.76,
    clearcoatRoughness: 0.14,
  });

  const trimDark = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.75,
    metalness: 0.25,
  });

  const addHeadlight = (x: number, y: number, z: number, size = 0.14) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.78, 0.08), mats.headlightOff);
    hl.position.set(x, y, z);
    chassisGroup.add(hl);
    headlights.push(hl);
  };

  const addBrakelight = (x: number, y: number, z: number, size = 0.16) => {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(size, size * 0.65, 0.08), mats.brakelightOff);
    bl.position.set(x, y, z);
    chassisGroup.add(bl);
    brakelights.push(bl);
  };

  const addShadow = (w: number, l: number): THREE.Mesh => {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mats.contactShadow);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.015;
    group.add(sh);
    return sh;
  };

  const addMountedWheel = (
    localX: number,
    radius: number,
    localZ: number,
    width: number,
    spoked: boolean,
    isFront: boolean
  ) => {
    const mount = new THREE.Group();
    mount.position.set(localX, radius, localZ);
    const spinObj = createWheel(radius, width, mats, spoked);
    mount.add(spinObj);
    group.add(mount);
    wheels.push(spinObj);
    wheelMounts.push({
      mount,
      spinObj,
      radius,
      localX,
      localZ,
      restY: radius,
      isFront,
    });
  };

  if (kind === 'rickshaw') {
    // Traditional Bangladeshi Cycle Rickshaw with pleated hood ribs, brass trim & folk art backplate
    const shadowMesh = addShadow(1.65, 2.75);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.38, metalness: 0.68 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.68, metalness: 0.05 });
    const goldTrim = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.55 });
    const artPlateMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.42, metalness: 0.25 });

    const tubGeo = extrudeCenteredSideProfile(
      [
        [-0.95, 0.42],
        [0.08, 0.42],
        [0.14, 0.78],
        [-0.25, 0.82],
        [-0.88, 0.96],
        [-0.98, 0.62],
      ],
      1.1,
      0.04
    );
    const tub = new THREE.Mesh(tubGeo, frameMat);
    tub.castShadow = true;
    chassisGroup.add(tub);

    // Quilted seat cushion + rear folk-art painted license/art panel
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.16, 0.68), goldTrim);
    cushion.position.set(0, 0.85, -0.44);
    const artPlate = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.32, 0.05), artPlateMat);
    artPlate.position.set(0, 0.66, -0.99);
    const footrest = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.06, 0.28), trimDark);
    footrest.position.set(0, 0.32, 0.04);
    chassisGroup.add(cushion, artPlate, footrest);

    // Curved folded pleated hood canopy + external brass folding ribs
    const canopyGeo = extrudeCenteredSideProfile(
      [
        [-0.96, 0.96],
        [-0.86, 1.56],
        [-0.55, 1.78],
        [-0.08, 1.8],
        [-0.04, 1.66],
        [-0.52, 1.62],
        [-0.78, 1.44],
        [-0.82, 0.96],
      ],
      1.16,
      0.03
    );
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.castShadow = true;
    chassisGroup.add(canopy);

    // Brass hood hinge arms
    addTube(chassisGroup, -0.6, 0.94, -0.5, -0.6, 1.65, -0.1, 0.014, goldTrim);
    addTube(chassisGroup, 0.6, 0.94, -0.5, 0.6, 1.65, -0.1, 0.014, goldTrim);

    // Swan-neck tubular chassis, front fork, chain guard & handlebars
    addTube(chassisGroup, 0, 0.52, -0.15, 0, 0.75, 0.72, 0.032, frameMat);
    addTube(chassisGroup, 0, 0.36, 0.92, 0, 1.24, 0.72, 0.032, mats.chrome);
    addTube(chassisGroup, -0.32, 1.24, 0.72, 0.32, 1.24, 0.72, 0.022, mats.chrome);
    addTube(chassisGroup, 0, 0.55, 0.16, 0, 0.94, 0.2, 0.025, mats.chrome);
    addTube(chassisGroup, 0, 0.42, 0.28, 0.16, 0.42, 0.28, 0.014, mats.chrome);

    const mudF = new THREE.Mesh(
      new THREE.CylinderGeometry(0.39, 0.39, 0.1, 10, 1, false, -0.5, 1.4),
      frameMat
    );
    mudF.rotation.z = Math.PI / 2;
    mudF.position.set(0, 0.36, 0.92);
    chassisGroup.add(mudF);

    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.3), trimDark);
    saddle.position.set(0, 0.96, 0.22);
    chassisGroup.add(saddle);

    addMountedWheel(0, 0.36, 0.92, 0.07, true, true);
    addMountedWheel(-0.66, 0.42, -0.48, 0.08, true, false);
    addMountedWheel(0.66, 0.42, -0.48, 0.08, true, false);

    addHeadlight(0, 0.98, 0.88, 0.12);
    addBrakelight(-0.4, 0.62, -0.99, 0.14);
    addBrakelight(0.4, 0.62, -0.99, 0.14);

    return {
      group,
      chassisGroup,
      wheelMounts,
      wheels,
      shadowMesh,
      headlights,
      brakelights,
      seatOffset: new THREE.Vector3(0, 0.35, 0.2),
      roofCameraHeight: 2.3,
      length: 2.5,
      width: 1.45,
    };
  }

  if (kind === 'cng') {
    // Iconic Bangladeshi Sloped-Nose Green & Yellow CNG Auto-Rickshaw
    const shadowMesh = addShadow(1.85, 2.95);
    const cngGreen = new THREE.MeshPhysicalMaterial({
      color: 0x15803d,
      roughness: 0.28,
      metalness: 0.44,
      clearcoat: 0.7,
    });
    const yellowTop = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.6,
      metalness: 0.08,
    });

    const bodyGeo = extrudeCenteredSideProfile(
      [
        [-1.16, 0.28],
        [0.85, 0.28],
        [1.36, 0.56],
        [1.22, 0.96],
        [0.65, 0.96],
        [0.45, 0.46],
        [-0.35, 0.46],
        [-0.45, 0.92],
        [-1.12, 0.96],
      ],
      1.34,
      0.05
    );
    const body = new THREE.Mesh(bodyGeo, cngGreen);
    body.castShadow = true;
    body.receiveShadow = true;
    chassisGroup.add(body);

    // Yellow stripe band, rear mudflaps & front bumper
    const yellowBand = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.1, 0.9), yellowTop);
    yellowBand.position.set(0, 0.62, -0.78);
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.12, 0.12), trimDark);
    frontBumper.position.set(0, 0.36, 1.32);
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 0.12), trimDark);
    rearBumper.position.set(0, 0.36, -1.2);
    // Fare meter pod & steering tiller inside cockpit
    const meter = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.12), trimDark);
    meter.position.set(0.24, 1.02, 0.8);
    chassisGroup.add(yellowBand, frontBumper, rearBumper, meter);
    addTube(chassisGroup, -0.26, 0.98, 0.72, 0.26, 0.98, 0.72, 0.022, trimDark);

    const fender = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.2, 12, 1, false, 0, Math.PI),
      cngGreen
    );
    fender.rotation.z = Math.PI / 2;
    fender.rotation.y = Math.PI / 2;
    fender.position.set(0, 0.32, 1.1);
    chassisGroup.add(fender);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.6, 0.06), mats.glass);
    windshield.position.set(0, 1.24, 0.94);
    windshield.rotation.x = -0.3;
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.36, 0.03), trimDark);
    wiper.position.set(0, 1.18, 0.98);
    wiper.rotation.set(-0.3, 0, 0.35);
    chassisGroup.add(windshield, wiper);

    const canopyGeo = extrudeCenteredSideProfile(
      [
        [-1.12, 1.56],
        [-1.02, 1.72],
        [0.05, 1.74],
        [0.86, 1.58],
        [0.84, 1.48],
        [0.05, 1.62],
        [-1.02, 1.6],
      ],
      1.3,
      0.03
    );
    const roof = new THREE.Mesh(canopyGeo, yellowTop);
    roof.castShadow = true;
    chassisGroup.add(roof);

    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.22, 0.46), trimDark);
    bench.position.set(0, 0.66, -0.78);
    chassisGroup.add(bench);

    // Tubular security cage & roof ribs
    addTube(chassisGroup, -0.6, 0.94, -1.04, -0.58, 1.6, -1.0, 0.025, mats.chrome);
    addTube(chassisGroup, 0.6, 0.94, -1.04, 0.58, 1.6, -1.0, 0.025, mats.chrome);
    addTube(chassisGroup, -0.62, 0.85, 0.1, -0.58, 1.66, 0.05, 0.025, mats.chrome);
    addTube(chassisGroup, 0.62, 0.85, 0.1, 0.58, 1.66, 0.05, 0.025, mats.chrome);
    addTube(chassisGroup, -0.55, 0.96, 1.04, -0.52, 1.54, 0.84, 0.025, mats.chrome);
    addTube(chassisGroup, 0.55, 0.96, 1.04, 0.52, 1.54, 0.84, 0.025, mats.chrome);
    addTube(chassisGroup, -0.64, 1.15, -1.0, -0.62, 1.15, 0.05, 0.018, trimDark);
    addTube(chassisGroup, 0.64, 1.15, -1.0, 0.62, 1.15, 0.05, 0.018, trimDark);

    addMountedWheel(0, 0.28, 1.1, 0.14, false, true);
    addMountedWheel(-0.68, 0.29, -0.78, 0.16, false, false);
    addMountedWheel(0.68, 0.29, -0.78, 0.16, false, false);

    addHeadlight(-0.34, 0.72, 1.36, 0.15);
    addHeadlight(0.34, 0.72, 1.36, 0.15);
    addBrakelight(-0.48, 0.74, -1.18, 0.16);
    addBrakelight(0.48, 0.74, -1.18, 0.16);

    return {
      group,
      chassisGroup,
      wheelMounts,
      wheels,
      shadowMesh,
      headlights,
      brakelights,
      seatOffset: new THREE.Vector3(0, 0.2, 0.25),
      roofCameraHeight: 2.3,
      length: 2.75,
      width: 1.5,
    };
  }

  if (kind === 'motorcycle') {
    const shadowMesh = addShadow(0.95, 2.25);

    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.44), mats.chrome);
    engine.position.set(0, 0.45, 0.04);
    engine.castShadow = true;
    chassisGroup.add(engine);

    addTube(chassisGroup, 0, 0.36, -0.7, 0, 0.68, -0.1, 0.028, trimDark);
    addTube(chassisGroup, 0, 0.56, 0.08, 0, 0.88, 0.56, 0.03, trimDark);
    // Twin rear shock springs
    addTube(chassisGroup, -0.14, 0.36, -0.68, -0.12, 0.76, -0.44, 0.022, mats.chrome);
    addTube(chassisGroup, 0.14, 0.36, -0.68, 0.12, 0.76, -0.44, 0.022, mats.chrome);

    const tankGeo = extrudeCenteredSideProfile(
      [
        [-0.08, 0.74],
        [0.42, 0.74],
        [0.48, 0.92],
        [0.25, 1.0],
        [-0.04, 0.88],
      ],
      0.34,
      0.06
    );
    const tank = new THREE.Mesh(tankGeo, bodyPaint);
    tank.castShadow = true;
    chassisGroup.add(tank);

    const seatGeo = extrudeCenteredSideProfile(
      [
        [-0.74, 0.78],
        [-0.05, 0.7],
        [-0.04, 0.82],
        [-0.4, 0.84],
        [-0.78, 0.92],
      ],
      0.26,
      0.04
    );
    const seat = new THREE.Mesh(seatGeo, trimDark);
    chassisGroup.add(seat);

    // Front forks, handlebars & side mirrors + headlamp cowl
    addTube(chassisGroup, -0.09, 0.33, 0.78, -0.09, 1.0, 0.54, 0.024, mats.chrome);
    addTube(chassisGroup, 0.09, 0.33, 0.78, 0.09, 1.0, 0.54, 0.024, mats.chrome);
    addTube(chassisGroup, -0.34, 1.02, 0.52, 0.34, 1.02, 0.52, 0.02, mats.chrome);
    addTube(chassisGroup, -0.26, 1.02, 0.52, -0.32, 1.18, 0.56, 0.01, trimDark);
    addTube(chassisGroup, 0.26, 1.02, 0.52, 0.32, 1.18, 0.56, 0.01, trimDark);

    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.16), bodyPaint);
    cowl.position.set(0, 0.94, 0.65);
    const mirrorL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.03), trimDark);
    mirrorL.position.set(-0.32, 1.19, 0.56);
    const mirrorR = mirrorL.clone();
    mirrorR.position.x = 0.32;
    chassisGroup.add(cowl, mirrorL, mirrorR);

    const mudF = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.14, 10, 1, false, -0.6, 1.4),
      bodyPaint
    );
    mudF.rotation.z = Math.PI / 2;
    mudF.position.set(0, 0.34, 0.78);
    chassisGroup.add(mudF);

    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.92, 8), mats.chrome);
    exhaust.rotation.x = Math.PI / 2 - 0.1;
    exhaust.position.set(0.2, 0.38, -0.38);
    chassisGroup.add(exhaust);

    addMountedWheel(0, 0.33, 0.78, 0.11, true, true);
    addMountedWheel(0, 0.33, -0.72, 0.13, true, false);

    addHeadlight(0, 0.92, 0.74, 0.16);
    addBrakelight(0, 0.84, -0.8, 0.14);

    return {
      group,
      chassisGroup,
      wheelMounts,
      wheels,
      shadowMesh,
      headlights,
      brakelights,
      seatOffset: new THREE.Vector3(0, 0.25, -0.2),
      roofCameraHeight: 1.9,
      length: 2.1,
      width: 0.75,
    };
  }

  if (kind === 'bicycle') {
    const shadowMesh = addShadow(0.75, 1.9);
    addTube(chassisGroup, 0, 0.35, -0.64, 0, 0.44, -0.04, 0.018, bodyPaint);
    addTube(chassisGroup, 0, 0.35, -0.64, 0, 0.78, -0.22, 0.016, bodyPaint);
    addTube(chassisGroup, 0, 0.44, -0.04, 0, 0.86, -0.24, 0.022, bodyPaint);
    addTube(chassisGroup, 0, 0.44, -0.04, 0, 0.76, 0.46, 0.022, bodyPaint);
    addTube(chassisGroup, 0, 0.78, -0.22, 0, 0.78, 0.46, 0.022, bodyPaint);
    addTube(chassisGroup, 0, 0.35, 0.64, 0, 1.02, 0.44, 0.022, mats.chrome);
    addTube(chassisGroup, -0.28, 1.03, 0.44, 0.28, 1.03, 0.44, 0.016, mats.chrome);

    // Chainring disc & rear carrier rack
    const chainring = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 12), mats.chrome);
    chainring.rotation.z = Math.PI / 2;
    chainring.position.set(0.05, 0.42, -0.04);
    const carrier = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.44), trimDark);
    carrier.position.set(0, 0.76, -0.58);
    chassisGroup.add(chainring, carrier);

    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.24), trimDark);
    saddle.position.set(0, 0.92, -0.26);
    chassisGroup.add(saddle);

    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.22), trimDark);
    basket.position.set(0, 0.84, 0.62);
    chassisGroup.add(basket);

    addMountedWheel(0, 0.35, 0.64, 0.05, true, true);
    addMountedWheel(0, 0.35, -0.64, 0.05, true, false);

    addHeadlight(0, 0.94, 0.66, 0.1);
    addBrakelight(0, 0.55, -0.78, 0.09);

    return {
      group,
      chassisGroup,
      wheelMounts,
      wheels,
      shadowMesh,
      headlights,
      brakelights,
      seatOffset: new THREE.Vector3(0, 0.32, -0.15),
      roofCameraHeight: 1.85,
      length: 1.9,
      width: 0.62,
    };
  }

  if (kind === 'bus') {
    // Bangladeshi Highway / Inter-District Coach
    const shadowMesh = addShadow(3.1, 8.6);
    const busStripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.2 });

    const hullGeo = extrudeCenteredSideProfile(
      [
        [-4.08, 0.48],
        [3.92, 0.48],
        [4.12, 0.92],
        [4.04, 1.56],
        [3.76, 2.74],
        [3.45, 2.86],
        [-3.92, 2.86],
        [-4.08, 2.66],
      ],
      2.52,
      0.09
    );
    const hull = new THREE.Mesh(hullGeo, bodyPaint);
    hull.castShadow = true;
    hull.receiveShadow = true;
    chassisGroup.add(hull);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.28, 8.0), busStripeMat);
    stripe.position.set(0, 1.32, -0.02);
    // Front route destination board (Habiganj - Dhaka / Sylhet)
    const destBoard = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.26, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0xfbbf24, emissiveIntensity: 0.55 })
    );
    destBoard.position.set(0, 2.62, 3.74);
    // Front radiator grille
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.42, 0.08), trimDark);
    grille.position.set(0, 0.95, 4.13);
    chassisGroup.add(stripe, destBoard, grille);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.96, 0.08), mats.glass);
    windshield.position.set(0, 2.12, 3.92);
    windshield.rotation.x = -0.22;
    chassisGroup.add(windshield);

    const sideWinL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.74, 6.7), mats.glass);
    sideWinL.position.set(-1.26, 2.16, -0.15);
    const sideWinR = sideWinL.clone();
    sideWinR.position.x = 1.26;
    chassisGroup.add(sideWinL, sideWinR);

    // Window pillar ribs
    for (let pz = -3.0; pz <= 3.0; pz += 1.2) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.76, 0.12), bodyPaint);
      rib.position.set(0, 2.16, pz);
      chassisGroup.add(rib);
    }

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.24, 0.2), trimDark);
    frontBumper.position.set(0, 0.54, 4.14);
    const rearBumper = frontBumper.clone();
    rearBumper.position.z = -4.1;
    chassisGroup.add(frontBumper, rearBumper);

    addTube(chassisGroup, -1.26, 2.3, 3.8, -1.48, 2.15, 3.98, 0.025, trimDark);
    addTube(chassisGroup, 1.26, 2.3, 3.8, 1.48, 2.15, 3.98, 0.025, trimDark);

    const roofRack = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 6.2), trimDark);
    roofRack.position.set(0, 2.94, -0.3);
    chassisGroup.add(roofRack);

    const busWheelCoords: [number, number, boolean][] = [
      [-1.18, 2.55, true],
      [1.18, 2.55, true],
      [-1.18, -2.45, false],
      [1.18, -2.45, false],
    ];
    busWheelCoords.forEach(([wx, wz, isFront]) => {
      addMountedWheel(wx, 0.48, wz, 0.3, false, isFront);
    });

    addHeadlight(-0.92, 0.92, 4.14, 0.24);
    addHeadlight(0.92, 0.92, 4.14, 0.24);
    addBrakelight(-0.95, 1.05, -4.12, 0.26);
    addBrakelight(0.95, 1.05, -4.12, 0.26);

    return {
      group,
      chassisGroup,
      wheelMounts,
      wheels,
      shadowMesh,
      headlights,
      brakelights,
      seatOffset: new THREE.Vector3(-0.6, 0.75, 2.8),
      roofCameraHeight: 4.1,
      length: 8.3,
      width: 2.6,
    };
  }

  // Contoured Sedan Car (default 'car') with B-pillar, door handles, roof antenna & plates
  const shadowMesh = addShadow(2.35, 4.75);
  const carGeo = extrudeCenteredSideProfile(
    [
      [-2.14, 0.36],
      [2.12, 0.36],
      [2.18, 0.68],
      [1.92, 0.88],
      [1.06, 0.96],
      [0.48, 1.48],
      [-0.86, 1.48],
      [-1.56, 1.0],
      [-2.08, 0.94],
      [-2.16, 0.66],
    ],
    1.88,
    0.08
  );
  const carBody = new THREE.Mesh(carGeo, bodyPaint);
  carBody.castShadow = true;
  carBody.receiveShadow = true;
  chassisGroup.add(carBody);

  const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.56, 0.06), mats.glass);
  frontGlass.position.set(0, 1.22, 0.78);
  frontGlass.rotation.x = -0.78;
  chassisGroup.add(frontGlass);

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.58, 0.06), mats.glass);
  rearGlass.position.set(0, 1.24, -1.2);
  rearGlass.rotation.x = 0.82;
  chassisGroup.add(rearGlass);

  const sideWinL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 1.72), mats.glass);
  sideWinL.position.set(-0.92, 1.2, -0.2);
  const sideWinR = sideWinL.clone();
  sideWinR.position.x = 0.92;
  // B-pillar & door handles
  const bPillar = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.42, 0.14), trimDark);
  bPillar.position.set(0, 1.22, -0.18);
  const handleFL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.18), mats.chrome);
  handleFL.position.set(-0.96, 0.92, 0.15);
  const handleRL = handleFL.clone();
  handleRL.position.z = -0.68;
  const handleFR = handleFL.clone();
  handleFR.position.x = 0.96;
  const handleRR = handleRL.clone();
  handleRR.position.x = 0.96;
  chassisGroup.add(sideWinL, sideWinR, bPillar, handleFL, handleRL, handleFR, handleRR);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.08), trimDark);
  grille.position.set(0, 0.62, 2.18);
  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.04), mats.windowFrame);
  frontPlate.position.set(0, 0.46, 2.24);
  const rearPlate = frontPlate.clone();
  rearPlate.position.set(0, 0.68, -2.18);
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.18, 0.16), trimDark);
  frontBumper.position.set(0, 0.38, 2.18);
  const rearBumper = frontBumper.clone();
  rearBumper.position.z = -2.18;

  const mirrorL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.12), bodyPaint);
  mirrorL.position.set(-1.02, 0.98, 0.55);
  const mirrorR = mirrorL.clone();
  mirrorR.position.x = 1.02;
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.18), trimDark);
  fin.position.set(0, 1.54, -0.65);
  chassisGroup.add(grille, frontPlate, rearPlate, frontBumper, rearBumper, mirrorL, mirrorR, fin);

  const carWheelCoords: [number, number, boolean][] = [
    [-0.92, 1.38, true],
    [0.92, 1.38, true],
    [-0.92, -1.38, false],
    [0.92, -1.38, false],
  ];
  carWheelCoords.forEach(([wx, wz, isFront]) => {
    addMountedWheel(wx, 0.35, wz, 0.24, false, isFront);
  });

  addHeadlight(-0.68, 0.72, 2.18, 0.24);
  addHeadlight(0.68, 0.72, 2.18, 0.24);
  addBrakelight(-0.68, 0.76, -2.16, 0.26);
  addBrakelight(0.68, 0.76, -2.16, 0.26);

  return {
    group,
    chassisGroup,
    wheelMounts,
    wheels,
    shadowMesh,
    headlights,
    brakelights,
    seatOffset: new THREE.Vector3(-0.38, 0.18, 0.1),
    roofCameraHeight: 2.35,
    length: 4.4,
    width: 1.98,
  };
}
