import * as THREE from 'three';
import { MaterialLibrary } from '../materials';
import { BuildingDef, ShopType } from '../types';

type InteriorKitKind = 'pharmacy' | 'food_tea' | 'grocery' | 'bank_plaza' | 'retail';

function shopTypeToKit(shopType: ShopType): InteriorKitKind {
  if (shopType === 'pharmacy' || shopType === 'diagnostic') return 'pharmacy';
  if (shopType === 'tea_stall' || shopType === 'restaurant' || shopType === 'bakery' || shopType === 'local_food') {
    return 'food_tea';
  }
  if (shopType === 'grocery' || shopType === 'fish' || shopType === 'vegetable' || shopType === 'market_hall') {
    return 'grocery';
  }
  if (shopType === 'bank' || shopType === 'mixed_commercial') return 'bank_plaza';
  return 'retail';
}

interface InteriorSlot {
  kind: InteriorKitKind;
  group: THREE.Group;
  assignedBuildingId: string | null;
}

/**
 * Distance-pooled 3D interior manager for enterable Habiganj shops & market stalls.
 * Keeps at most 5 lightweight pre-built interior assemblies active within 44m of the player
 * to preserve Android GPU & memory budgets while delivering detailed open shopfronts.
 */
export class ShopInteriorPool {
  private readonly slots: InteriorSlot[] = [];
  private readonly enterableBuildings: BuildingDef[] = [];
  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];
  private readonly getGroundY: (x: number, z: number) => number;
  private readonly parentScene: THREE.Scene;
  private readonly interiorLight: THREE.PointLight;
  private lastRefX = Infinity;
  private lastRefZ = Infinity;

  constructor(
    scene: THREE.Scene,
    buildings: BuildingDef[],
    mats: MaterialLibrary,
    getGroundY: (x: number, z: number) => number
  ) {
    this.parentScene = scene;
    this.getGroundY = getGroundY;
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (b.enterable && b.commercialMeta) {
        this.enterableBuildings.push(b);
      }
    }

    // Shared lightweight materials & primitives across pooled kits
    const shelfMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 }));
    const counterTopMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4 }));
    const sackMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xc2a878, roughness: 0.92 }));
    const teaKettleMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.65 }));
    const jarRedMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 }));
    const jarGreenMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.45 }));
    const jarBlueMat = this.trackMat(new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.45 }));
    const warmTubeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xfbbf24,
        emissiveIntensity: 0.9,
        roughness: 0.3,
      })
    );

    const counterGeo = this.trackGeo(new THREE.BoxGeometry(3.1, 0.95, 0.72));
    const glassTopGeo = this.trackGeo(new THREE.BoxGeometry(2.9, 0.38, 0.64));
    const shelfBackGeo = this.trackGeo(new THREE.BoxGeometry(3.8, 2.1, 0.42));
    const itemBoxGeo = this.trackGeo(new THREE.BoxGeometry(0.32, 0.28, 0.24));
    const sackGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.32, 0.68, 8));
    const tableGeo = this.trackGeo(new THREE.BoxGeometry(1.4, 0.72, 0.76));
    const stoolGeo = this.trackGeo(new THREE.BoxGeometry(0.42, 0.44, 0.42));
    const kettleGeo = this.trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 0.36, 8));
    const lightTubeGeo = this.trackGeo(new THREE.BoxGeometry(2.4, 0.08, 0.14));

    // Pre-build 1 reusable pool slot per shop interior archetype
    const kinds: InteriorKitKind[] = ['pharmacy', 'food_tea', 'grocery', 'bank_plaza', 'retail'];
    for (const kind of kinds) {
      const group = new THREE.Group();
      group.visible = false;
      group.name = `interior-pool-${kind}`;

      // Overhead glowing tube light
      const tube = new THREE.Mesh(lightTubeGeo, warmTubeMat);
      tube.position.set(0, 2.75, 0.6);
      group.add(tube);

      if (kind === 'pharmacy') {
        const counter = new THREE.Mesh(counterGeo, shelfMat);
        counter.position.set(0, 0.48, 0.9);
        const glassCase = new THREE.Mesh(glassTopGeo, mats.windowGlass);
        glassCase.position.set(0, 1.14, 0.9);
        const rack = new THREE.Mesh(shelfBackGeo, shelfMat);
        rack.position.set(0, 1.08, -1.2);
        group.add(counter, glassCase, rack);
        for (let ix = -1.4; ix <= 1.4; ix += 0.7) {
          const box = new THREE.Mesh(itemBoxGeo, ix < 0 ? jarGreenMat : jarRedMat);
          box.position.set(ix, 1.55, -0.95);
          const box2 = new THREE.Mesh(itemBoxGeo, jarBlueMat);
          box2.position.set(ix, 1.05, -0.95);
          group.add(box, box2);
        }
      } else if (kind === 'food_tea') {
        const counter = new THREE.Mesh(counterGeo, mats.wood);
        counter.position.set(0, 0.48, 0.85);
        const showcase = new THREE.Mesh(glassTopGeo, mats.windowGlass);
        showcase.position.set(-0.5, 1.14, 0.85);
        const kettle = new THREE.Mesh(kettleGeo, teaKettleMat);
        kettle.position.set(0.95, 1.14, 0.85);
        const tbl = new THREE.Mesh(tableGeo, mats.wood);
        tbl.position.set(0, 0.36, -0.55);
        const s1 = new THREE.Mesh(stoolGeo, mats.wood);
        s1.position.set(-0.95, 0.22, -0.55);
        const s2 = new THREE.Mesh(stoolGeo, mats.wood);
        s2.position.set(0.95, 0.22, -0.55);
        group.add(counter, showcase, kettle, tbl, s1, s2);
      } else if (kind === 'grocery') {
        const counter = new THREE.Mesh(counterGeo, mats.wood);
        counter.position.set(0, 0.48, 0.8);
        const rack = new THREE.Mesh(shelfBackGeo, mats.wood);
        rack.position.set(0, 1.05, -1.15);
        group.add(counter, rack);
        for (let sx = -1.2; sx <= 1.2; sx += 0.6) {
          const sack = new THREE.Mesh(sackGeo, sackMat);
          sack.position.set(sx, 0.34, 0.05);
          const jar = new THREE.Mesh(itemBoxGeo, sx < 0 ? jarRedMat : jarGreenMat);
          jar.position.set(sx, 1.45, -0.92);
          group.add(sack, jar);
        }
      } else if (kind === 'bank_plaza') {
        const desk = new THREE.Mesh(counterGeo, counterTopMat);
        desk.position.set(0, 0.48, 0.75);
        const glassDiv = new THREE.Mesh(glassTopGeo, mats.windowGlass);
        glassDiv.position.set(0, 1.16, 0.75);
        const backdrop = new THREE.Mesh(shelfBackGeo, mats.wood);
        backdrop.position.set(0, 1.1, -1.25);
        group.add(desk, glassDiv, backdrop);
      } else {
        const counter = new THREE.Mesh(counterGeo, mats.wood);
        counter.position.set(0, 0.48, 0.85);
        const glassCase = new THREE.Mesh(glassTopGeo, mats.windowGlass);
        glassCase.position.set(0, 1.14, 0.85);
        const rack = new THREE.Mesh(shelfBackGeo, shelfMat);
        rack.position.set(0, 1.05, -1.15);
        group.add(counter, glassCase, rack);
        for (let ix = -1.2; ix <= 1.2; ix += 0.6) {
          const item = new THREE.Mesh(itemBoxGeo, jarBlueMat);
          item.position.set(ix, 1.42, -0.92);
          group.add(item);
        }
      }

      this.parentScene.add(group);
      this.slots.push({ kind, group, assignedBuildingId: null });
    }

    // Single shared non-shadow PointLight moved onto whichever open shopfront is closest (<18m)
    this.interiorLight = new THREE.PointLight(0xfde68a, 1.1, 14, 1.8);
    this.interiorLight.castShadow = false;
    this.interiorLight.visible = false;
    this.parentScene.add(this.interiorLight);
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.sharedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.sharedMats.push(m);
    return m;
  }

  /**
   * Distance-based loading/recycling: updates only when player moves > 2.5m.
   * Zero allocations during frame loop.
   */
  public update(playerX: number, playerZ: number): void {
    const moveDist = Math.hypot(playerX - this.lastRefX, playerZ - this.lastRefZ);
    if (moveDist < 2.5) return;
    this.lastRefX = playerX;
    this.lastRefZ = playerZ;

    // Pick closest enterable building per kit kind within 44m
    const bestByKind: Partial<Record<InteriorKitKind, { b: BuildingDef; d: number }>> = {};
    let overallClosest: BuildingDef | null = null;
    let overallBestD = 22;

    for (let i = 0; i < this.enterableBuildings.length; i++) {
      const b = this.enterableBuildings[i];
      const d = Math.hypot(b.x - playerX, b.z - playerZ);
      if (d > 44) continue;
      const kind = shopTypeToKit(b.commercialMeta!.shopType);
      const cur = bestByKind[kind];
      if (!cur || d < cur.d) {
        bestByKind[kind] = { b, d };
      }
      if (d < overallBestD) {
        overallBestD = d;
        overallClosest = b;
      }
    }

    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      const match = bestByKind[slot.kind];
      if (!match) {
        slot.group.visible = false;
        slot.assignedBuildingId = null;
        continue;
      }
      const b = match.b;
      if (slot.assignedBuildingId !== b.id) {
        slot.assignedBuildingId = b.id;
        const gy = this.getGroundY(b.x, b.z) + 0.36;
        // Center interior kit just inside the open front bay
        const offsetForward = Math.max(0.2, b.depth * 0.5 - 2.35);
        slot.group.position.set(
          b.x + Math.sin(b.rotationY) * offsetForward,
          gy,
          b.z + Math.cos(b.rotationY) * offsetForward
        );
        slot.group.rotation.y = b.rotationY;
      }
      slot.group.visible = true;
    }

    if (overallClosest) {
      const gy = this.getGroundY(overallClosest.x, overallClosest.z) + 2.65;
      const fwd = Math.max(0.4, overallClosest.depth * 0.5 - 1.5);
      this.interiorLight.position.set(
        overallClosest.x + Math.sin(overallClosest.rotationY) * fwd,
        gy,
        overallClosest.z + Math.cos(overallClosest.rotationY) * fwd
      );
      this.interiorLight.visible = true;
    } else {
      this.interiorLight.visible = false;
    }
  }

  public getActiveCount(): number {
    let count = 0;
    for (let i = 0; i < this.slots.length; i++) {
      if (this.slots[i].group.visible) count++;
    }
    return count;
  }

  public dispose(): void {
    for (let i = 0; i < this.slots.length; i++) {
      this.parentScene.remove(this.slots[i].group);
    }
    this.slots.length = 0;
    this.parentScene.remove(this.interiorLight);
    this.sharedGeos.forEach((g) => g.dispose());
    this.sharedGeos.length = 0;
    this.sharedMats.forEach((m) => m.dispose());
    this.sharedMats.length = 0;
  }
}
