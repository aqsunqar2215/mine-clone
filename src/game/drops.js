import * as THREE from "three";
import {
  BLOCK_CRAFTING_TABLE,
  BLOCK_DIRT,
  BLOCK_GRASS,
  BLOCK_LEAVES,
  BLOCK_LOG,
  BLOCK_PLANKS,
  BLOCK_SAND,
  BLOCK_STONE,
  ITEM_APPLE,
  ITEM_LEATHER,
  ITEM_RAW_BEEF,
  ITEM_RAW_PORK,
  ITEM_WOOD_SWORD
} from "./constants.js";
import { isSolid } from "./blocks.js";

function materialForBlock(materials, itemMaterials, blockId) {
  if (itemMaterials[blockId]) {
    return itemMaterials[blockId];
  }
  if (blockId === BLOCK_GRASS) {
    return [
      materials.grassSide,
      materials.grassSide,
      materials.grassTop,
      materials.dirt,
      materials.grassSide,
      materials.grassSide
    ];
  }
  if (blockId === BLOCK_DIRT) {
    return materials.dirt;
  }
  if (blockId === BLOCK_LOG) {
    return materials.wood;
  }
  if (blockId === BLOCK_LEAVES) {
    return materials.leaves;
  }
  if (blockId === BLOCK_PLANKS) {
    return materials.planks;
  }
  if (blockId === BLOCK_CRAFTING_TABLE) {
    return materials.craftingTable;
  }
  if (blockId === BLOCK_STONE) {
    return materials.stone;
  }
  if (blockId === BLOCK_SAND) {
    return materials.sand;
  }
  return materials.dirt;
}

export class ItemDrops {
  constructor(scene, materials, onPickup) {
    this.scene = scene;
    this.materials = materials;
    this.onPickup = onPickup;
    this.items = [];
    this.sharedGeometry = new THREE.BoxGeometry(0.28, 0.28, 0.28);
    this.itemMaterials = {
      [ITEM_RAW_PORK]: new THREE.MeshLambertMaterial({ color: "#e59aa7" }),
      [ITEM_RAW_BEEF]: new THREE.MeshLambertMaterial({ color: "#b24646" }),
      [ITEM_LEATHER]: new THREE.MeshLambertMaterial({ color: "#7a4e2b" }),
      [ITEM_APPLE]: new THREE.MeshLambertMaterial({ color: "#d14e4e" }),
      [ITEM_WOOD_SWORD]: new THREE.MeshLambertMaterial({ color: "#c6b28e" })
    };
  }

  spawn(blockId, x, y, z) {
    const mesh = new THREE.Mesh(
      this.sharedGeometry,
      materialForBlock(this.materials, this.itemMaterials, blockId)
    );
    mesh.position.set(x, y, z);
    const vx = (Math.random() - 0.5) * 1.2;
    const vz = (Math.random() - 0.5) * 1.2;
    const vy = 2.5 + Math.random() * 1.3;
    const item = {
      blockId,
      mesh,
      velocity: new THREE.Vector3(vx, vy, vz),
      age: 0
    };
    this.items.push(item);
    this.scene.add(mesh);
  }

  update(dt, world, playerPos) {
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const item = this.items[i];
      item.age += dt;
      item.mesh.rotation.y += dt * 3.5;

      item.velocity.y -= 18 * dt;
      const nextX = item.mesh.position.x + item.velocity.x * dt;
      const nextY = item.mesh.position.y + item.velocity.y * dt;
      const nextZ = item.mesh.position.z + item.velocity.z * dt;

      const footY = nextY - 0.15;
      const below = world.getBlock(Math.floor(nextX), Math.floor(footY), Math.floor(nextZ), true);
      if (isSolid(below) && item.velocity.y < 0) {
        item.mesh.position.y = Math.floor(footY) + 1 + 0.15;
        item.velocity.y = 0;
        item.velocity.x *= 0.82;
        item.velocity.z *= 0.82;
      } else {
        item.mesh.position.set(nextX, nextY, nextZ);
      }

      const dx = playerPos.x - item.mesh.position.x;
      const dy = playerPos.y + 0.85 - item.mesh.position.y;
      const dz = playerPos.z - item.mesh.position.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (distSq < 2.5 * 2.5) {
        const dist = Math.max(0.001, Math.sqrt(distSq));
        item.velocity.x += (dx / dist) * dt * 12;
        item.velocity.y += (dy / dist) * dt * 12;
        item.velocity.z += (dz / dist) * dt * 12;
      }

      if (distSq < 1.05 * 1.05) {
        const picked = this.onPickup(item.blockId);
        if (picked === false) {
          continue;
        }
        this.scene.remove(item.mesh);
        this.items.splice(i, 1);
        continue;
      }

      if (item.age > 30) {
        this.scene.remove(item.mesh);
        this.items.splice(i, 1);
      }
    }
  }
}
