import * as THREE from 'three';
import { getGroundHeightAt } from './mapData';
import { ChallengeDef } from './types';

/**
 * Pooled, zero-allocation-per-frame 3D prop visualizer for active Baper Shohor challenges:
 * - Glowing checkpoint rings & golden vertical beacons
 * - Parking bay rectangle (shifts amber -> emerald when aligned & slow)
 * - Floating festival balloons (with string)
 * - Shimmering golden tea cups (collectibles)
 * - Missing rubber sandal + search clue markers
 * - Safe orange/white traffic & agility cones
 */
export class ChallengeWorldVisuals {
  public readonly group = new THREE.Group();

  private beaconMesh: THREE.Mesh;
  private ringMesh: THREE.Mesh;
  private parkingBayGroup = new THREE.Group();
  private parkingBayFill: THREE.Mesh;
  private parkingBayMat: THREE.MeshBasicMaterial;
  private parkingBorderMat: THREE.MeshBasicMaterial;

  private balloonPool: THREE.Group[] = [];
  private cupPool: THREE.Group[] = [];
  private cluePool: THREE.Mesh[] = [];
  private conePool: THREE.Group[] = [];
  private sandalGroup: THREE.Group;

  private sharedGeos: THREE.BufferGeometry[] = [];
  private sharedMats: THREE.Material[] = [];

  private activeConeCoords: { x: number; z: number; cooldown: number }[] = [];

  constructor() {
    this.group.name = 'baper_shohor_challenge_props';

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.sharedGeos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      this.sharedMats.push(m);
      return m;
    };

    const beaconGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.9, 28, 12, 1, true));
    const beaconMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xea580c,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
    this.beaconMesh.visible = false;
    this.group.add(this.beaconMesh);

    const ringGeo = trackGeo(new THREE.TorusGeometry(3.4, 0.16, 10, 32));
    const ringMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xd4af37,
        transparent: true,
        opacity: 0.9,
      })
    );
    this.ringMesh = new THREE.Mesh(ringGeo, ringMat);
    this.ringMesh.rotation.x = Math.PI / 2;
    this.ringMesh.visible = false;
    this.group.add(this.ringMesh);

    // Parking bay rectangle (3.6m x 6.4m)
    const bayFillGeo = trackGeo(new THREE.PlaneGeometry(3.6, 6.4));
    this.parkingBayMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xd4af37,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.parkingBayFill = new THREE.Mesh(bayFillGeo, this.parkingBayMat);
    this.parkingBayFill.rotation.x = -Math.PI / 2;

    const borderGeo = trackGeo(new THREE.EdgesGeometry(new THREE.PlaneGeometry(3.8, 6.6)));
    this.parkingBorderMat = trackMat(new THREE.LineBasicMaterial({ color: 0xfde047 }) as unknown as THREE.MeshBasicMaterial);
    const borderLines = new THREE.LineSegments(borderGeo, this.parkingBorderMat as unknown as THREE.LineBasicMaterial);
    borderLines.rotation.x = -Math.PI / 2;
    borderLines.position.y = 0.04;
    this.parkingBayGroup.add(this.parkingBayFill, borderLines);
    this.parkingBayGroup.visible = false;
    this.group.add(this.parkingBayGroup);

    // Balloon pool (up to 10)
    const balloonColors = [0xea580c, 0xd4af37, 0x38bdf8, 0xf43f5e, 0x10b981, 0xa855f7];
    const bulbGeo = trackGeo(new THREE.SphereGeometry(0.62, 14, 12));
    bulbGeo.scale(1, 1.18, 1);
    const stringGeo = trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 1.8, 4));
    const stringMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      const bMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: balloonColors[i % balloonColors.length],
          roughness: 0.22,
          metalness: 0.1,
          emissive: balloonColors[i % balloonColors.length],
          emissiveIntensity: 0.28,
        })
      );
      const bulb = new THREE.Mesh(bulbGeo, bMat);
      bulb.position.y = 2.4;
      const str = new THREE.Mesh(stringGeo, stringMat);
      str.position.y = 1.25;
      g.add(bulb, str);
      g.visible = false;
      this.group.add(g);
      this.balloonPool.push(g);
    }

    // Golden Tea Cup pool (up to 8)
    const cupGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.3, 0.62, 14));
    const saucerGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.56, 0.08, 16));
    const goldMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd4af37,
        roughness: 0.2,
        metalness: 0.85,
        emissive: 0xd97706,
        emissiveIntensity: 0.35,
      })
    );
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      const cup = new THREE.Mesh(cupGeo, goldMat);
      cup.position.y = 1.3;
      const saucer = new THREE.Mesh(saucerGeo, goldMat);
      saucer.position.y = 0.96;
      g.add(cup, saucer);
      g.visible = false;
      this.group.add(g);
      this.cupPool.push(g);
    }

    // Clue orb pool (up to 6)
    const clueGeo = trackGeo(new THREE.OctahedronGeometry(0.45, 0));
    const clueMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.5,
        roughness: 0.25,
      })
    );
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(clueGeo, clueMat);
      m.visible = false;
      this.group.add(m);
      this.cluePool.push(m);
    }

    // Iconic Missing Blue Rubber Sandal prop
    this.sandalGroup = new THREE.Group();
    const soleMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5, metalness: 0.05 })
    );
    const strapMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, metalness: 0.05 })
    );
    const sole = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.1, 0.92)), soleMat);
    sole.position.y = 0.25;
    const strap = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.18, 0.04, 6, 12, Math.PI)), strapMat);
    strap.position.set(0, 0.3, 0.1);
    strap.rotation.y = Math.PI / 2;
    this.sandalGroup.add(sole, strap);
    this.sandalGroup.visible = false;
    this.group.add(this.sandalGroup);

    // Safe Orange/White Traffic Cone pool (up to 10)
    const coneBaseGeo = trackGeo(new THREE.BoxGeometry(0.75, 0.09, 0.75));
    const coneBodyGeo = trackGeo(new THREE.ConeGeometry(0.32, 0.92, 12));
    const coneStripeGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.16, 12));
    const orangeMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45, metalness: 0.05 })
    );
    const whiteMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0xffffff,
        emissiveIntensity: 0.25,
        roughness: 0.3,
      })
    );
    for (let i = 0; i < 10; i++) {
      const cg = new THREE.Group();
      const base = new THREE.Mesh(coneBaseGeo, orangeMat);
      base.position.y = 0.045;
      const body = new THREE.Mesh(coneBodyGeo, orangeMat);
      body.position.y = 0.52;
      const stripe = new THREE.Mesh(coneStripeGeo, whiteMat);
      stripe.position.y = 0.56;
      cg.add(base, body, stripe);
      cg.visible = false;
      this.group.add(cg);
      this.conePool.push(cg);
    }
  }

  public clearAll(): void {
    this.beaconMesh.visible = false;
    this.ringMesh.visible = false;
    this.parkingBayGroup.visible = false;
    this.sandalGroup.visible = false;
    this.balloonPool.forEach((b) => (b.visible = false));
    this.cupPool.forEach((c) => (c.visible = false));
    this.cluePool.forEach((c) => (c.visible = false));
    this.conePool.forEach((c) => (c.visible = false));
    this.activeConeCoords = [];
  }

  public setupForChallenge(def: ChallengeDef): void {
    this.clearAll();
    if (def.obstacles && def.obstacles.length > 0) {
      def.obstacles.slice(0, this.conePool.length).forEach((o, idx) => {
        const cone = this.conePool[idx];
        const gy = getGroundHeightAt(o.x, o.z);
        cone.position.set(o.x, gy, o.z);
        cone.rotation.set(0, 0, 0);
        cone.visible = true;
        this.activeConeCoords.push({ x: o.x, z: o.z, cooldown: 0 });
      });
    }
  }

  public update(
    def: ChallengeDef,
    stepIndex: number,
    collectedFlags: boolean[],
    elapsedSec: number,
    parkingAligned: boolean,
    playerX: number,
    playerZ: number,
    dt: number
  ): { hitCone: boolean } {
    const pulse = 1 + Math.sin(elapsedSec * 4.2) * 0.08;

    // 1. Checkpoints / Photo / Minigame trigger / Obstacle course active gate
    if (
      def.mechanic === 'checkpoints' ||
      def.mechanic === 'photo' ||
      def.mechanic === 'obstacle_course' ||
      def.mechanic === 'minigame'
    ) {
      const wp = def.waypoints[stepIndex];
      if (wp) {
        const gy = getGroundHeightAt(wp.x, wp.z);
        this.beaconMesh.visible = true;
        this.beaconMesh.position.set(wp.x, gy + 14, wp.z);
        this.ringMesh.visible = true;
        this.ringMesh.position.set(wp.x, gy + 0.35, wp.z);
        const rScale = Math.max(0.7, (wp.radius ?? 8) / 3.4) * 0.55;
        this.ringMesh.scale.set(rScale * pulse, rScale * pulse, 1);
      }
      this.parkingBayGroup.visible = false;
    } else if (def.mechanic === 'parking') {
      const wp = def.waypoints[0];
      if (wp) {
        const gy = getGroundHeightAt(wp.x, wp.z);
        this.parkingBayGroup.visible = true;
        this.parkingBayGroup.position.set(wp.x, gy + 0.16, wp.z);
        this.parkingBayGroup.rotation.y = wp.yaw ?? 0;
        const color = parkingAligned ? 0x10b981 : 0xd4af37;
        this.parkingBayMat.color.setHex(color);
        this.parkingBayMat.opacity = parkingAligned ? 0.42 : 0.25;
        this.beaconMesh.visible = true;
        this.beaconMesh.position.set(wp.x, gy + 14, wp.z);
        this.ringMesh.visible = false;
      }
    } else if (def.mechanic === 'collectibles') {
      const isBalloon = def.collectibleLabel === 'Balloon';
      let nearestDist = Infinity;
      let nearestWp = def.waypoints[0];

      def.waypoints.forEach((wp, idx) => {
        const collected = collectedFlags[idx];
        const gy = getGroundHeightAt(wp.x, wp.z);
        if (isBalloon) {
          const b = this.balloonPool[idx];
          if (b) {
            b.visible = !collected;
            b.position.set(wp.x, gy + Math.sin(elapsedSec * 2.4 + idx) * 0.28, wp.z);
            b.rotation.y = elapsedSec * 0.8 + idx;
          }
        } else {
          const c = this.cupPool[idx];
          if (c) {
            c.visible = !collected;
            c.position.set(wp.x, gy + Math.sin(elapsedSec * 3.0 + idx) * 0.16, wp.z);
            c.rotation.y = elapsedSec * 2.1 + idx;
          }
        }
        if (!collected) {
          const d = Math.hypot(wp.x - playerX, wp.z - playerZ);
          if (d < nearestDist) {
            nearestDist = d;
            nearestWp = wp;
          }
        }
      });

      if (nearestWp && nearestDist < Infinity) {
        const gy = getGroundHeightAt(nearestWp.x, nearestWp.z);
        this.beaconMesh.visible = true;
        this.beaconMesh.position.set(nearestWp.x, gy + 14, nearestWp.z);
        this.ringMesh.visible = true;
        this.ringMesh.position.set(nearestWp.x, gy + 0.3, nearestWp.z);
        this.ringMesh.scale.set(0.65 * pulse, 0.65 * pulse, 1);
      } else {
        this.beaconMesh.visible = false;
        this.ringMesh.visible = false;
      }
    } else if (def.mechanic === 'search_clue') {
      let nearestDist = Infinity;
      let nearestWp = def.waypoints[0];
      def.waypoints.forEach((wp, idx) => {
        const done = collectedFlags[idx];
        const gy = getGroundHeightAt(wp.x, wp.z);
        if (!wp.isDecoy) {
          this.sandalGroup.visible = !done;
          this.sandalGroup.position.set(wp.x, gy + Math.sin(elapsedSec * 2.5) * 0.08, wp.z);
          this.sandalGroup.rotation.y = elapsedSec * 1.4;
        }
        const orb = this.cluePool[idx];
        if (orb) {
          orb.visible = !done && Boolean(wp.isDecoy);
          orb.position.set(wp.x, gy + 0.95 + Math.sin(elapsedSec * 3.2 + idx) * 0.2, wp.z);
          orb.rotation.y = elapsedSec * 2.0;
        }
        if (!done) {
          const d = Math.hypot(wp.x - playerX, wp.z - playerZ);
          if (d < nearestDist) {
            nearestDist = d;
            nearestWp = wp;
          }
        }
      });
      if (nearestWp && nearestDist < Infinity) {
        const gy = getGroundHeightAt(nearestWp.x, nearestWp.z);
        this.beaconMesh.visible = false;
        this.ringMesh.visible = true;
        this.ringMesh.position.set(nearestWp.x, gy + 0.28, nearestWp.z);
        this.ringMesh.scale.set(0.75 * pulse, 0.75 * pulse, 1);
      }
    }

    // Soft traffic cone bump check (harmless bounce + penalty timer)
    let hitCone = false;
    for (let i = 0; i < this.activeConeCoords.length; i++) {
      const c = this.activeConeCoords[i];
      if (c.cooldown > 0) {
        c.cooldown -= dt;
        continue;
      }
      const d = Math.hypot(playerX - c.x, playerZ - c.z);
      if (d < 1.35) {
        c.cooldown = 2.5;
        hitCone = true;
        const coneMesh = this.conePool[i];
        if (coneMesh) {
          coneMesh.rotation.z = 0.65;
        }
      }
    }

    return { hitCone };
  }

  public dispose(): void {
    this.sharedGeos.forEach((g) => g.dispose());
    this.sharedMats.forEach((m) => m.dispose());
  }
}
