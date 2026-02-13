import * as THREE from "three";
import {
  BLOCK_AIR,
  BLOCK_CRAFTING_TABLE,
  BLOCK_DIRT,
  BLOCK_GRASS,
  BLOCK_LEAVES,
  BLOCK_LOG,
  BLOCK_PLANKS,
  BLOCK_SAND,
  BLOCK_STONE,
  BLOCK_WATER,
  ITEM_APPLE,
  ITEM_LEATHER,
  ITEM_RAW_BEEF,
  ITEM_RAW_PORK,
  ITEM_STICK,
  ITEM_WOOD_SWORD,
  MAX_HEALTH,
  MAX_HUNGER,
  PLAYER_HEIGHT,
  PLAYER_WIDTH
} from "./game/constants.js";
import { loadTextureSet, createMaterials } from "./game/textures.js";
import { World } from "./game/world.js";
import { PlayerController } from "./game/player.js";
import { raycastVoxel } from "./game/raycast.js";
import { HUD } from "./game/ui.js";
import { ItemDrops } from "./game/drops.js";
import { blockName, isPlaceable } from "./game/blocks.js";
import { PassiveMobs } from "./game/mobs.js";

const HOTBAR_SIZE = 9;
const MAIN_INVENTORY_SIZE = 27;
const TOTAL_INVENTORY_SLOTS = HOTBAR_SIZE + MAIN_INVENTORY_SIZE;
const CRAFT_GRID_SIZE = 3;
const CRAFT_SLOTS = CRAFT_GRID_SIZE * CRAFT_GRID_SIZE;
const MAX_STACK_SIZE = 64;
const DAY_NIGHT_CYCLE_SECONDS = 1800;
const SMALL_CRAFT_INDICES = [0, 1, 3, 4];

const root = document.getElementById("game-root");

const scene = new THREE.Scene();
scene.background = new THREE.Color("#86b4ff");
scene.fog = new THREE.Fog("#86b4ff", 10, 180);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.rotation.order = "YXZ";

const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false;
root.appendChild(renderer.domElement);

const ambientLight = new THREE.AmbientLight(0xffffff, 0.35);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0xfff4ce, 0.92);
sunLight.position.set(45, 75, 18);
scene.add(sunLight);

const hud = new HUD();
const textureResult = await loadTextureSet();
const materials = createMaterials(textureResult.textures);
const world = new World(scene, materials);
const mobs = await PassiveMobs.create(scene, world);

const player = new PlayerController(camera, renderer.domElement, world);
player.attachToScene(scene);

function createEmptySlot() {
  return { id: BLOCK_AIR, count: 0 };
}

function normalizeSlot(slot) {
  if (slot.count <= 0 || slot.id === BLOCK_AIR) {
    slot.id = BLOCK_AIR;
    slot.count = 0;
  }
}

function isEmptySlot(slot) {
  return slot.count <= 0 || slot.id === BLOCK_AIR;
}

function activeCraftMask(size) {
  const mask = Array.from({ length: CRAFT_SLOTS }, () => false);
  if (size >= 3) {
    mask.fill(true);
    return mask;
  }
  for (const idx of SMALL_CRAFT_INDICES) {
    mask[idx] = true;
  }
  return mask;
}

function isCraftSlotActive(index) {
  return craftingSize >= 3 || SMALL_CRAFT_INDICES.includes(index);
}

function isEdible(itemId) {
  return (
    itemId === ITEM_APPLE ||
    itemId === ITEM_RAW_PORK ||
    itemId === ITEM_RAW_BEEF
  );
}

function foodValue(itemId) {
  if (itemId === ITEM_APPLE) return 4;
  if (itemId === ITEM_RAW_PORK) return 6;
  if (itemId === ITEM_RAW_BEEF) return 6;
  return 0;
}

function applyDamage(amount) {
  if (amount <= 0) {
    return;
  }
  health = Math.max(0, health - amount);
  hud.renderStatusBars(health, MAX_HEALTH, hunger, MAX_HUNGER);
}

function restoreHunger(amount) {
  if (amount <= 0) {
    return;
  }
  hunger = Math.min(MAX_HUNGER, hunger + amount);
  hud.renderStatusBars(health, MAX_HEALTH, hunger, MAX_HUNGER);
}

function respawnPlayer() {
  const rx = Math.floor(player.position.x);
  const rz = Math.floor(player.position.z);
  let baseY = world.getSurfaceY(rx, rz);
  while (baseY > 1) {
    const top = world.getBlock(rx, baseY, rz, true);
    if (top !== BLOCK_LEAVES && top !== BLOCK_LOG) {
      break;
    }
    baseY -= 1;
  }
  let waterTop = baseY;
  while (
    waterTop < 90 &&
    world.getBlock(rx, waterTop + 1, rz, true) === BLOCK_WATER
  ) {
    waterTop += 1;
  }
  player.setSpawn(player.position.x, waterTop + 3, player.position.z);
  player.velocity.set(0, 0, 0);
  health = MAX_HEALTH;
  hunger = MAX_HUNGER;
  hungerExhaustion = 0;
  regenTimer = 0;
  starvationTimer = 0;
  fallStartY = null;
  hud.renderStatusBars(health, MAX_HEALTH, hunger, MAX_HUNGER);
}

function isMovingInput() {
  return (
    player.keys.has("KeyW") ||
    player.keys.has("KeyA") ||
    player.keys.has("KeyS") ||
    player.keys.has("KeyD")
  );
}

function isSprintingInput() {
  return (
    (player.keys.has("ControlLeft") || player.keys.has("ControlRight")) &&
    isMovingInput()
  );
}

const inventorySlots = Array.from({ length: TOTAL_INVENTORY_SLOTS }, createEmptySlot);
const craftSlots = Array.from({ length: CRAFT_SLOTS }, createEmptySlot);
const heldItem = createEmptySlot();

const starterHotbarBlocks = [
  BLOCK_GRASS,
  BLOCK_DIRT,
  BLOCK_STONE,
  BLOCK_SAND,
  BLOCK_LOG,
  BLOCK_LEAVES,
  BLOCK_PLANKS,
  BLOCK_GRASS,
  BLOCK_DIRT
];
const starterHotbarCounts = [48, 64, 48, 24, 24, 24, 12, 48, 64];
for (let i = 0; i < HOTBAR_SIZE; i += 1) {
  inventorySlots[i].id = starterHotbarBlocks[i];
  inventorySlots[i].count = starterHotbarCounts[i];
}

let selectedSlot = 0;
let inventoryOpen = false;
let lastHit = null;
let worldTime = 0.16;
let fps = 0;
let fpsCounter = 0;
let fpsTimer = 0;

let health = MAX_HEALTH;
let hunger = MAX_HUNGER;
let hungerExhaustion = 0;
let regenTimer = 0;
let starvationTimer = 0;
let attackCooldown = 0;
let fallStartY = null;
let craftingSize = 2;
let craftingNearby = false;
let craftCheckTimer = 0;

let miningHeld = false;
let miningTargetKey = "";
let miningProgress = 0;
let miningDuration = 0.5;
let miningPercent = 0;

function countItemInSlots(slots, itemId) {
  let total = 0;
  for (const slot of slots) {
    if (slot.id === itemId) {
      total += slot.count;
    }
  }
  return total;
}

function addItemToInventory(itemId, amount = 1) {
  let remaining = amount;
  for (const slot of inventorySlots) {
    if (remaining <= 0) {
      break;
    }
    if (slot.id !== itemId || slot.count >= MAX_STACK_SIZE) {
      continue;
    }
    const canAdd = Math.min(MAX_STACK_SIZE - slot.count, remaining);
    slot.count += canAdd;
    remaining -= canAdd;
  }
  for (const slot of inventorySlots) {
    if (remaining <= 0) {
      break;
    }
    if (!isEmptySlot(slot)) {
      continue;
    }
    const canAdd = Math.min(MAX_STACK_SIZE, remaining);
    slot.id = itemId;
    slot.count = canAdd;
    remaining -= canAdd;
  }
  syncInventoryUI();
  return remaining;
}

function getCraftMatch(size) {
  const activeMask = activeCraftMask(size);
  const activeIndices = [];
  for (let i = 0; i < craftSlots.length; i += 1) {
    if (activeMask[i]) {
      activeIndices.push(i);
    }
  }
  const nonEmpty = activeIndices.filter((idx) => !isEmptySlot(craftSlots[idx]));
  if (nonEmpty.length === 0) {
    return null;
  }

  if (nonEmpty.length === 1) {
    const idx = nonEmpty[0];
    if (craftSlots[idx].id === BLOCK_LOG && craftSlots[idx].count >= 1) {
      return {
        output: { id: BLOCK_PLANKS, count: 4 },
        consume: [{ index: idx, count: 1 }]
      };
    }
  }

  const extraFilled = activeIndices.some(
    (idx) => !SMALL_CRAFT_INDICES.includes(idx) && !isEmptySlot(craftSlots[idx])
  );

  if (!extraFilled) {
    const smallNonEmpty = SMALL_CRAFT_INDICES.filter((idx) => !isEmptySlot(craftSlots[idx]));
    const allPlanks = smallNonEmpty.every((idx) => craftSlots[idx].id === BLOCK_PLANKS);

    if (allPlanks && smallNonEmpty.length === 2) {
      const verticalLeft = smallNonEmpty.includes(0) && smallNonEmpty.includes(3);
      const verticalRight = smallNonEmpty.includes(1) && smallNonEmpty.includes(4);
      if (verticalLeft || verticalRight) {
        return {
          output: { id: ITEM_STICK, count: 4 },
          consume: smallNonEmpty.map((index) => ({ index, count: 1 }))
        };
      }
    }

    if (allPlanks && smallNonEmpty.length === 4) {
      return {
        output: { id: BLOCK_CRAFTING_TABLE, count: 1 },
        consume: smallNonEmpty.map((index) => ({ index, count: 1 }))
      };
    }
  }

  if (size >= 3) {
    const swordPattern = [1, 4, 7];
    const otherFilled = nonEmpty.some((idx) => !swordPattern.includes(idx));
    if (!otherFilled) {
      const topPlank = craftSlots[1];
      const midPlank = craftSlots[4];
      const stick = craftSlots[7];
      if (
        topPlank.id === BLOCK_PLANKS &&
        midPlank.id === BLOCK_PLANKS &&
        stick.id === ITEM_STICK
      ) {
        return {
          output: { id: ITEM_WOOD_SWORD, count: 1 },
          consume: swordPattern.map((index) => ({ index, count: 1 }))
        };
      }
    }
  }

  return null;
}

function craftResultData() {
  const match = getCraftMatch(craftingSize);
  return match ? match.output : createEmptySlot();
}

function craftOnce() {
  const match = getCraftMatch(craftingSize);
  if (!match) {
    return;
  }
  if (
    !isEmptySlot(heldItem) &&
    (heldItem.id !== match.output.id || heldItem.count + match.output.count > MAX_STACK_SIZE)
  ) {
    return;
  }

  if (isEmptySlot(heldItem)) {
    heldItem.id = match.output.id;
    heldItem.count = match.output.count;
  } else {
    heldItem.count += match.output.count;
  }

  for (const step of match.consume) {
    craftSlots[step.index].count -= step.count;
    normalizeSlot(craftSlots[step.index]);
  }
  syncInventoryUI();
}

function moveItemsBetweenSlotAndCursor(slot, button) {
  if (button === 2) {
    if (isEmptySlot(heldItem)) {
      if (isEmptySlot(slot)) {
        return;
      }
      const take = Math.ceil(slot.count / 2);
      heldItem.id = slot.id;
      heldItem.count = take;
      slot.count -= take;
      normalizeSlot(slot);
      return;
    }
    if (isEmptySlot(slot)) {
      slot.id = heldItem.id;
      slot.count = 1;
      heldItem.count -= 1;
      normalizeSlot(heldItem);
      return;
    }
    if (slot.id === heldItem.id && slot.count < MAX_STACK_SIZE) {
      slot.count += 1;
      heldItem.count -= 1;
      normalizeSlot(heldItem);
    }
    return;
  }

  if (isEmptySlot(heldItem)) {
    if (isEmptySlot(slot)) {
      return;
    }
    heldItem.id = slot.id;
    heldItem.count = slot.count;
    slot.id = BLOCK_AIR;
    slot.count = 0;
    return;
  }

  if (isEmptySlot(slot)) {
    slot.id = heldItem.id;
    slot.count = heldItem.count;
    heldItem.id = BLOCK_AIR;
    heldItem.count = 0;
    return;
  }

  if (slot.id === heldItem.id) {
    const canMove = Math.min(MAX_STACK_SIZE - slot.count, heldItem.count);
    slot.count += canMove;
    heldItem.count -= canMove;
    normalizeSlot(heldItem);
    return;
  }

  const tmpId = slot.id;
  const tmpCount = slot.count;
  slot.id = heldItem.id;
  slot.count = heldItem.count;
  heldItem.id = tmpId;
  heldItem.count = tmpCount;
}

function onMainInventoryMouseDown(index, button) {
  const slot = inventorySlots[HOTBAR_SIZE + index];
  moveItemsBetweenSlotAndCursor(slot, button);
  syncInventoryUI();
}

function onInventoryHotbarMouseDown(index, button) {
  const slot = inventorySlots[index];
  moveItemsBetweenSlotAndCursor(slot, button);
  syncInventoryUI();
}

function onCraftGridMouseDown(index, button) {
  if (!isCraftSlotActive(index)) {
    return;
  }
  const slot = craftSlots[index];
  moveItemsBetweenSlotAndCursor(slot, button);
  syncInventoryUI();
}

function onCraftResultMouseDown(button) {
  if (button !== 0 && button !== 2) {
    return;
  }
  craftOnce();
}

function hotbarData() {
  return inventorySlots.slice(0, HOTBAR_SIZE);
}

function mainInventoryData() {
  return inventorySlots.slice(HOTBAR_SIZE);
}

function syncInventoryUI() {
  hud.renderHotbar(hotbarData(), selectedSlot);
  hud.renderInventory(mainInventoryData(), hotbarData());
  hud.renderCrafting(craftSlots, craftResultData());
  hud.renderHeldItem(heldItem);
}

function updateCraftingMode(nextSize) {
  const size = nextSize >= 3 ? 3 : 2;
  craftingSize = size;
  const label = size >= 3 ? "Crafting 3x3" : "Crafting 2x2";
  const hint = size >= 3
    ? "Crafting table nearby. Use full 3x3 recipes."
    : "Need a crafting table for 3x3 recipes.";
  if (size < 3) {
    for (let i = 0; i < craftSlots.length; i += 1) {
      if (SMALL_CRAFT_INDICES.includes(i)) {
        continue;
      }
      const slot = craftSlots[i];
      if (isEmptySlot(slot)) {
        continue;
      }
      const remaining = addItemToInventory(slot.id, slot.count);
      if (remaining > 0) {
        for (let r = 0; r < remaining; r += 1) {
          drops.spawn(slot.id, player.position.x, player.position.y + 0.6, player.position.z);
        }
      }
      slot.id = BLOCK_AIR;
      slot.count = 0;
    }
  }
  hud.setCraftingAvailability(activeCraftMask(size), label, hint);
  syncInventoryUI();
}

hud.createHotbar(HOTBAR_SIZE, {
  grass: "/textures/block_grass.png",
  dirt: "/textures/block_dirt.png",
  stone: textureResult.icons.stone,
  sand: textureResult.icons.sand,
  water: textureResult.icons.water,
  log: "/textures/block_wood.png",
  leaves: "/textures/leaves.png",
  planks: "/textures/block_wood.png",
  crafting_table: "/textures/block_wood.png",
  stick: textureResult.icons.stick,
  raw_pork: textureResult.icons.raw_pork,
  raw_beef: textureResult.icons.raw_beef,
  leather: textureResult.icons.leather,
  apple: textureResult.icons.apple,
  wood_sword: textureResult.icons.wood_sword
});
hud.createInventory(
  MAIN_INVENTORY_SIZE,
  HOTBAR_SIZE,
  onMainInventoryMouseDown,
  onInventoryHotbarMouseDown
);
hud.createCrafting(CRAFT_SLOTS, onCraftGridMouseDown, onCraftResultMouseDown);
hud.createStatusBars(10, 10);
syncInventoryUI();
hud.renderStatusBars(health, MAX_HEALTH, hunger, MAX_HUNGER);

world.update(0, 0);
for (let i = 0; i < 26; i += 1) {
  world.rebuildOneChunk();
}

const spawnX = 0;
const spawnZ = 0;
let spawnBaseY = world.getSurfaceY(spawnX, spawnZ);
while (spawnBaseY > 1) {
  const top = world.getBlock(spawnX, spawnBaseY, spawnZ, true);
  if (top !== BLOCK_LEAVES && top !== BLOCK_LOG) {
    break;
  }
  spawnBaseY -= 1;
}
let waterTop = spawnBaseY;
while (
  waterTop < 90 &&
  world.getBlock(spawnX, waterTop + 1, spawnZ, true) === BLOCK_WATER
) {
  waterTop += 1;
}
const spawnY = waterTop + 2;
player.setSpawn(spawnX + 0.5, spawnY, spawnZ + 0.5);

const targetOutline = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.003, 1.003, 1.003)),
  new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 })
);
targetOutline.visible = false;
scene.add(targetOutline);

function seededNoise(seed) {
  let t = seed >>> 0;
  return () => {
    t = (1664525 * t + 1013904223) >>> 0;
    return t / 0xffffffff;
  };
}

function createBreakTextures() {
  const textures = [];
  for (let stage = 0; stage < 7; stage += 1) {
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, 32, 32);

    const rand = seededNoise(100 + stage * 73);
    const crackCount = 2 + stage * 3;
    ctx.strokeStyle = "rgba(20,20,20,0.85)";
    ctx.lineWidth = 1 + stage * 0.15;
    for (let i = 0; i < crackCount; i += 1) {
      const x = Math.floor(rand() * 32);
      const y = Math.floor(rand() * 32);
      const branches = 1 + Math.floor(rand() * 3);
      for (let b = 0; b < branches; b += 1) {
        const angle = rand() * Math.PI * 2;
        const len = 6 + rand() * (5 + stage * 1.5);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
        ctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;
    textures.push(tex);
  }
  return textures;
}

const breakTextures = createBreakTextures();
const breakMaterial = new THREE.MeshBasicMaterial({
  map: breakTextures[0],
  transparent: true,
  opacity: 0.85,
  alphaTest: 0.15,
  depthWrite: false
});
const breakOverlay = new THREE.Mesh(new THREE.BoxGeometry(1.015, 1.015, 1.015), breakMaterial);
breakOverlay.visible = false;
breakOverlay.renderOrder = 10;
scene.add(breakOverlay);

function blockHardness(blockId) {
  if (blockId === BLOCK_LOG) return 0.85;
  if (blockId === BLOCK_LEAVES) return 0.2;
  if (blockId === BLOCK_STONE) return 1.1;
  if (blockId === BLOCK_SAND) return 0.35;
  return 0.45;
}

const drops = new ItemDrops(scene, materials, (blockId) => addItemToInventory(blockId, 1) === 0);
updateCraftingMode(2);

function resetMining() {
  miningTargetKey = "";
  miningProgress = 0;
  miningDuration = 0.5;
  miningPercent = 0;
  breakOverlay.visible = false;
}

function setSelectedSlot(index) {
  selectedSlot = Math.max(0, Math.min(HOTBAR_SIZE - 1, index));
  syncInventoryUI();
}

function updateCraftingStation(dt) {
  craftCheckTimer -= dt;
  if (craftCheckTimer > 0) {
    return;
  }
  craftCheckTimer = 0.6;
  const px = Math.floor(player.position.x);
  const py = Math.floor(player.position.y);
  const pz = Math.floor(player.position.z);
  let found = false;
  for (let y = py - 2; y <= py + 2 && !found; y += 1) {
    for (let z = pz - 3; z <= pz + 3 && !found; z += 1) {
      for (let x = px - 3; x <= px + 3; x += 1) {
        if (world.getBlock(x, y, z, true) === BLOCK_CRAFTING_TABLE) {
          found = true;
          break;
        }
      }
    }
  }
  if (found !== craftingNearby) {
    craftingNearby = found;
    updateCraftingMode(craftingNearby ? 3 : 2);
  }
}

function updateSky(dt) {
  worldTime = (worldTime + dt / DAY_NIGHT_CYCLE_SECONDS) % 1;
  const angle = worldTime * Math.PI * 2;
  const sunY = Math.sin(angle);
  const sunX = Math.cos(angle);
  sunLight.position.set(sunX * 80, Math.max(8, sunY * 80), 32);

  const daylight = Math.max(0.1, Math.min(1, sunY * 0.85 + 0.25));
  ambientLight.intensity = 0.18 + daylight * 0.38;
  sunLight.intensity = 0.15 + daylight * 0.95;

  const dayColor = new THREE.Color("#86b4ff");
  const duskColor = new THREE.Color("#1d203f");
  const blend = 1 - daylight;
  const sky = dayColor.clone().lerp(duskColor, blend);
  scene.background = sky;
  scene.fog.color.copy(sky);
}

function playerBox(position) {
  const skin = -0.06;
  return {
    minX: position.x - PLAYER_WIDTH / 2 + skin,
    maxX: position.x + PLAYER_WIDTH / 2 - skin,
    minY: position.y - 0.02,
    maxY: position.y + PLAYER_HEIGHT + 0.06,
    minZ: position.z - PLAYER_WIDTH / 2 + skin,
    maxZ: position.z + PLAYER_WIDTH / 2 - skin
  };
}

function blockOverlapsPlayer(x, y, z, padding = 0) {
  const pb = playerBox(player.position);
  const playerMinY = pb.minY;
  const minX = pb.minX - padding;
  const maxX = pb.maxX + padding;
  const minY = pb.minY - padding;
  const maxY = pb.maxY + padding;
  const minZ = pb.minZ - padding;
  const maxZ = pb.maxZ + padding;
  if (y + 1 <= playerMinY + 0.02) {
    return false;
  }
  return (
    x < maxX &&
    x + 1 > minX &&
    y < maxY &&
    y + 1 > minY &&
    z < maxZ &&
    z + 1 > minZ
  );
}

function pointToAABBDistance(px, py, pz, x, y, z) {
  const minX = x;
  const maxX = x + 1;
  const minY = y;
  const maxY = y + 1;
  const minZ = z;
  const maxZ = z + 1;

  const dx = px < minX ? minX - px : px > maxX ? px - maxX : 0;
  const dy = py < minY ? minY - py : py > maxY ? py - maxY : 0;
  const dz = pz < minZ ? minZ - pz : pz > maxZ ? pz - maxZ : 0;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function canPlaceAt(x, y, z) {
  const pb = playerBox(player.position);
  return !(
    x < pb.maxX &&
    x + 1 > pb.minX &&
    y < pb.maxY &&
    y + 1 > pb.minY &&
    z < pb.maxZ &&
    z + 1 > pb.minZ
  );
}

function updateTarget() {
  if (!player.isLocked) {
    lastHit = null;
    targetOutline.visible = false;
    return;
  }
  const origin = player.eyePosition;
  const dir = player.getLookDirection();
  lastHit = raycastVoxel(world, origin, dir);
  if (!lastHit) {
    targetOutline.visible = false;
    return;
  }
  const eyeCellX = Math.floor(origin.x);
  const eyeCellY = Math.floor(origin.y);
  const eyeCellZ = Math.floor(origin.z);
  if (
    lastHit.block.x === eyeCellX &&
    lastHit.block.y === eyeCellY &&
    lastHit.block.z === eyeCellZ
  ) {
    targetOutline.visible = false;
    return;
  }
  const dx = lastHit.block.x + 0.5 - origin.x;
  const dy = lastHit.block.y + 0.5 - origin.y;
  const dz = lastHit.block.z + 0.5 - origin.z;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const aabbDist = pointToAABBDistance(
    origin.x,
    origin.y,
    origin.z,
    lastHit.block.x,
    lastHit.block.y,
    lastHit.block.z
  );
  if (dist < 1.05 || aabbDist < 0.65) {
    targetOutline.visible = false;
    lastHit = null;
    return;
  }
  if (blockOverlapsPlayer(lastHit.block.x, lastHit.block.y, lastHit.block.z, 0.4)) {
    targetOutline.visible = false;
    lastHit = null;
    return;
  }
  targetOutline.position.set(lastHit.block.x + 0.5, lastHit.block.y + 0.5, lastHit.block.z + 0.5);
  targetOutline.visible = true;
}

function mineBlock() {
  if (!lastHit) {
    return;
  }
  const { x, y, z, id } = lastHit.block;
  if (blockOverlapsPlayer(x, y, z, 0.4)) {
    return;
  }
  world.setBlock(x, y, z, BLOCK_AIR, "player");
  if (id !== BLOCK_WATER) {
    drops.spawn(id, x + 0.5, y + 0.55, z + 0.5);
  }
  if (id === BLOCK_LEAVES && Math.random() < 0.18) {
    drops.spawn(ITEM_APPLE, x + 0.5, y + 0.65, z + 0.5);
  }
  hungerExhaustion += 0.12;
}

function updateMining(dt) {
  if (!player.isLocked || !miningHeld || !lastHit) {
    resetMining();
    return;
  }

  const target = `${lastHit.block.x}|${lastHit.block.y}|${lastHit.block.z}`;
  if (target !== miningTargetKey) {
    miningTargetKey = target;
    miningProgress = 0;
    miningDuration = blockHardness(lastHit.block.id);
  }

  miningProgress += dt;
  miningPercent = Math.min(1, miningProgress / miningDuration);
  const stage = Math.min(
    breakTextures.length - 1,
    Math.floor(miningPercent * breakTextures.length)
  );

  breakMaterial.map = breakTextures[stage];
  breakMaterial.needsUpdate = true;
  breakOverlay.position.set(lastHit.block.x + 0.5, lastHit.block.y + 0.5, lastHit.block.z + 0.5);
  breakOverlay.visible = true;

  if (miningPercent >= 1) {
    mineBlock();
    resetMining();
  }
}

function spawnMobDrops(type, x, y, z) {
  if (type === "pig") {
    const count = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < count; i += 1) {
      drops.spawn(ITEM_RAW_PORK, x, y + 0.4, z);
    }
    return;
  }
  if (type === "cow") {
    const beef = 1 + Math.floor(Math.random() * 2);
    for (let i = 0; i < beef; i += 1) {
      drops.spawn(ITEM_RAW_BEEF, x, y + 0.4, z);
    }
    if (Math.random() < 0.7) {
      drops.spawn(ITEM_LEATHER, x, y + 0.3, z);
    }
  }
}

function findAttackTarget() {
  const origin = player.eyePosition;
  const look = player.getLookDirection();
  let best = null;
  let bestDot = 0.84;
  let bestDist = Infinity;

  for (const mob of mobs.mobs) {
    const target = new THREE.Vector3(
      mob.position.x,
      mob.position.y + mob.height * 0.6,
      mob.position.z
    );
    const toTarget = target.sub(origin);
    const dist = toTarget.length();
    if (dist > 2.8) {
      continue;
    }
    const dir = toTarget.clone().divideScalar(Math.max(dist, 1e-6));
    const dot = dir.dot(look);
    if (dot < bestDot || dist > bestDist) {
      continue;
    }
    const hit = raycastVoxel(world, origin, dir, dist - 0.1);
    if (hit) {
      continue;
    }
    best = mob;
    bestDot = dot;
    bestDist = dist;
  }

  return best;
}

function tryAttack() {
  if (attackCooldown > 0) {
    return false;
  }
  const target = findAttackTarget();
  if (!target) {
    return false;
  }
  const weapon = inventorySlots[selectedSlot]?.id;
  const damage = weapon === ITEM_WOOD_SWORD ? 5 : 2;
  const result = mobs.damageMob(target, damage, player.position);
  attackCooldown = 0.38;
  hungerExhaustion += 0.08;
  if (result?.died && result.drop) {
    spawnMobDrops(result.drop.type, result.drop.x, result.drop.y, result.drop.z);
  }
  return true;
}

function onPlace() {
  const selectedData = inventorySlots[selectedSlot];
  if (selectedData.count <= 0) {
    return;
  }
  if (isEdible(selectedData.id) && !isPlaceable(selectedData.id)) {
    const value = foodValue(selectedData.id);
    restoreHunger(value);
    selectedData.count = Math.max(0, selectedData.count - 1);
    normalizeSlot(selectedData);
    syncInventoryUI();
    return;
  }
  if (!isPlaceable(selectedData.id)) {
    return;
  }
  if (!lastHit) {
    return;
  }
  const place = lastHit.place;
  if (!place || !canPlaceAt(place.x, place.y, place.z)) {
    return;
  }
  if (blockOverlapsPlayer(place.x, place.y, place.z, 0.4)) {
    return;
  }
  if (world.getBlock(place.x, place.y, place.z, true) !== BLOCK_AIR) {
    return;
  }

  world.setBlock(place.x, place.y, place.z, selectedData.id, "player");
  if (player.collidesAt(player.position.x, player.position.y, player.position.z)) {
    world.setBlock(place.x, place.y, place.z, BLOCK_AIR, "player");
    return;
  }

  selectedData.count = Math.max(0, selectedData.count - 1);
  normalizeSlot(selectedData);
  syncInventoryUI();
}

function toggleInventory() {
  inventoryOpen = !inventoryOpen;
  hud.setInventoryVisible(inventoryOpen);
  hud.setCrosshairVisible(!inventoryOpen);
  hud.setInstructionsVisible(!player.isLocked && !inventoryOpen);
  if (inventoryOpen && player.isLocked) {
    document.exitPointerLock();
  }
}

document.addEventListener("keydown", (event) => {
  if (event.code === "KeyE") {
    toggleInventory();
    return;
  }
  if (/^Digit[1-9]$/.test(event.code)) {
    const idx = Number(event.code.slice(-1)) - 1;
    setSelectedSlot(idx);
  }
});

window.addEventListener("contextmenu", (event) => {
  event.preventDefault();
});

window.addEventListener("mousedown", (event) => {
  if (inventoryOpen) {
    return;
  }
  if (!player.isLocked) {
    player.lock();
    return;
  }
  if (event.button === 0) {
    if (!tryAttack()) {
      miningHeld = true;
    }
  } else if (event.button === 2) {
    onPlace();
  }
});

window.addEventListener("mouseup", (event) => {
  if (event.button === 0) {
    miningHeld = false;
    resetMining();
  }
});

window.addEventListener("blur", () => {
  miningHeld = false;
  resetMining();
});

hud.onPlay(() => {
  inventoryOpen = false;
  hud.setInventoryVisible(false);
  hud.setCrosshairVisible(true);
  player.lock();
});

document.addEventListener("pointerlockchange", () => {
  hud.setInstructionsVisible(!player.isLocked && !inventoryOpen);
  if (!player.isLocked) {
    miningHeld = false;
    resetMining();
  }
});

window.addEventListener("beforeunload", () => {
  world.saveNow();
});

const clock = new THREE.Clock();
const FIXED_STEP = 1 / 120;
let accumulator = 0;

function simulate(step) {
  if (attackCooldown > 0) {
    attackCooldown = Math.max(0, attackCooldown - step);
  }
  if (player.isLocked) {
    const prevOnGround = player.onGround;
    const prevY = player.position.y;
    player.update(step);

    if (prevOnGround && !player.onGround) {
      fallStartY = prevY;
    }
    if (!prevOnGround && player.onGround && fallStartY !== null) {
      const fallDistance = fallStartY - player.position.y;
      if (fallDistance > 3.4) {
        const damage = Math.max(1, Math.floor(fallDistance - 3));
        applyDamage(damage);
        hunger = Math.max(0, hunger - 1);
      }
      fallStartY = null;
    }

    if (isSprintingInput()) {
      hungerExhaustion += step * 0.22;
    } else if (isMovingInput()) {
      hungerExhaustion += step * 0.04;
    } else {
      hungerExhaustion += step * 0.015;
    }

    if (prevOnGround && !player.onGround && player.velocity.y > 0) {
      hungerExhaustion += 0.2;
    }

    while (hungerExhaustion >= 1) {
      hunger = Math.max(0, hunger - 1);
      hungerExhaustion -= 1;
    }

    if (hunger >= 16 && health < MAX_HEALTH) {
      regenTimer += step;
      if (regenTimer > 4) {
        health = Math.min(MAX_HEALTH, health + 1);
        hungerExhaustion += 1;
        regenTimer = 0;
      }
    } else {
      regenTimer = 0;
    }

    if (hunger === 0) {
      starvationTimer += step;
      if (starvationTimer > 5) {
        applyDamage(1);
        starvationTimer = 0;
      }
    } else {
      starvationTimer = 0;
    }
  }
  drops.update(step, world, player.position);
  mobs.update(step, player.position);

  if (health <= 0) {
    respawnPlayer();
  }
}

function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);
  accumulator += dt;

  updateSky(dt);
  world.update(player.position.x, player.position.z);
  for (let i = 0; i < 3; i += 1) {
    world.rebuildOneChunk();
  }

  let loops = 0;
  while (accumulator >= FIXED_STEP && loops < 10) {
    simulate(FIXED_STEP);
    accumulator -= FIXED_STEP;
    loops += 1;
  }
  if (loops >= 10) {
    accumulator = 0;
  }

  if (player.position.y < -30) {
    respawnPlayer();
  }

  updateTarget();
  updateMining(dt);
  updateCraftingStation(dt);

  fpsCounter += 1;
  fpsTimer += dt;
  if (fpsTimer >= 0.33) {
    fps = Math.round(fpsCounter / fpsTimer);
    fpsCounter = 0;
    fpsTimer = 0;
  }

  hud.setDebug([
    `FPS: ${fps}`,
    `XYZ: ${player.position.x.toFixed(2)} / ${player.position.y.toFixed(2)} / ${player.position.z.toFixed(2)}`,
    `Chunk: ${Math.floor(player.position.x / 16)}, ${Math.floor(player.position.z / 16)}`,
    `On Ground: ${player.onGround ? "Yes" : "No"}`,
    `Mobs: ${mobs.mobs.length}`,
    `Health: ${health}/${MAX_HEALTH}`,
    `Hunger: ${hunger}/${MAX_HUNGER}`,
    `Selected: Slot ${selectedSlot + 1} ${blockName(inventorySlots[selectedSlot].id)} (${inventorySlots[selectedSlot].count})`,
    `Held: ${blockName(heldItem.id)} (${heldItem.count})`,
    `Break: ${Math.floor(miningPercent * 100)}%`,
    `Craft Logs: ${countItemInSlots(craftSlots, BLOCK_LOG)}`
  ]);

  hud.renderStatusBars(health, MAX_HEALTH, hunger, MAX_HUNGER);

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

requestAnimationFrame(frame);
