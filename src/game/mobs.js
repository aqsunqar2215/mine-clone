import * as THREE from "three";
import { isSolid } from "./blocks.js";
import { BLOCK_DIRT, BLOCK_GRASS, GRAVITY, WORLD_HEIGHT } from "./constants.js";

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function moveToward(current, target, maxDelta) {
  if (Math.abs(target - current) <= maxDelta) {
    return target;
  }
  return current + Math.sign(target - current) * maxDelta;
}

function configureTexture(texture) {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/* ─── Seeded random for reproducible patterns ─── */
function seededRandom(seed) {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/* ─── Pixel-art canvas texture helper ─── */
function makePixelTexture(drawFn, size = 16) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, size);
  return configureTexture(new THREE.CanvasTexture(canvas));
}

function hexToRgb(hex) {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

function rgbStr(r, g, b) {
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

/* ═══════════════════════════════════════════════════
   COW TEXTURES — Minecraft-style black & white spots
   ═══════════════════════════════════════════════════ */

function drawCowBodyTexture(ctx, size) {
  const rng = seededRandom(42);
  // White base
  ctx.fillStyle = "#f4eee5";
  ctx.fillRect(0, 0, size, size);

  // Subtle white noise
  for (let i = 0; i < size * size * 0.15; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    ctx.fillStyle = rng() > 0.5 ? "#ebe4d8" : "#faf6ef";
    ctx.fillRect(x, y, 1, 1);
  }

  // Black spots (irregular shapes)
  const spotColor = "#2a2218";
  const spotCount = 4 + Math.floor(rng() * 3);
  for (let s = 0; s < spotCount; s++) {
    const cx = Math.floor(rng() * size);
    const cy = Math.floor(rng() * size);
    const w = 2 + Math.floor(rng() * 4);
    const h = 2 + Math.floor(rng() * 3);
    ctx.fillStyle = spotColor;
    for (let dx = -w; dx <= w; dx++) {
      for (let dy = -h; dy <= h; dy++) {
        const dist = (dx * dx) / (w * w) + (dy * dy) / (h * h);
        if (dist < 0.85 + rng() * 0.4) {
          const px = (cx + dx + size) % size;
          const py = (cy + dy + size) % size;
          ctx.fillRect(px, py, 1, 1);
        }
      }
    }
  }

  // Brown tint border on spots
  const imgData = ctx.getImageData(0, 0, size, size);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    if (lum < 80) {
      // Dark area — add very subtle brown edge
      d[i] = Math.min(255, d[i] + 8);
      d[i + 1] = Math.min(255, d[i + 1] + 4);
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

function drawCowHeadTexture(ctx, size) {
  const rng = seededRandom(137);
  // White base
  ctx.fillStyle = "#f0e9dc";
  ctx.fillRect(0, 0, size, size);

  // Darker forehead patch
  ctx.fillStyle = "#3a3028";
  const patchW = Math.floor(size * 0.5);
  const patchH = Math.floor(size * 0.35);
  const px = Math.floor((size - patchW) / 2);
  ctx.fillRect(px, 1, patchW, patchH);

  // Add noise
  for (let i = 0; i < size * size * 0.12; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    ctx.fillStyle = rng() > 0.6 ? "#ddd6c8" : "#e8e1d4";
    ctx.fillRect(x, y, 1, 1);
  }

  // Eyes — small dark pixels
  const eyeY = Math.floor(size * 0.45);
  const eyeL = Math.floor(size * 0.3);
  const eyeR = Math.floor(size * 0.7);
  ctx.fillStyle = "#1a1510";
  ctx.fillRect(eyeL, eyeY, 2, 2);
  ctx.fillRect(eyeR, eyeY, 2, 2);
  // Eye highlight
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(eyeL + 1, eyeY, 1, 1);
  ctx.fillRect(eyeR + 1, eyeY, 1, 1);
}

function drawCowSnoutTexture(ctx, size) {
  // Light gray / pinkish snout
  ctx.fillStyle = "#c4b8a8";
  ctx.fillRect(0, 0, size, size);
  // Nostrils
  const nw = Math.max(2, Math.floor(size * 0.15));
  ctx.fillStyle = "#4a3e32";
  ctx.fillRect(Math.floor(size * 0.25), Math.floor(size * 0.4), nw, nw);
  ctx.fillRect(Math.floor(size * 0.6), Math.floor(size * 0.4), nw, nw);
  // Subtle noise
  const rng = seededRandom(99);
  for (let i = 0; i < size * size * 0.08; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    ctx.fillStyle = rng() > 0.5 ? "#b8ab9c" : "#d0c4b6";
    ctx.fillRect(x, y, 1, 1);
  }
}

function drawCowLegTexture(ctx, size) {
  const rng = seededRandom(201);
  // Upper part — white/cream
  ctx.fillStyle = "#e8e1d4";
  ctx.fillRect(0, 0, size, size);
  // Lower part — dark brown (hoof)
  const hoofStart = Math.floor(size * 0.65);
  ctx.fillStyle = "#3b2e1e";
  ctx.fillRect(0, hoofStart, size, size - hoofStart);
  // Transition zone
  ctx.fillStyle = "#6b5840";
  ctx.fillRect(0, hoofStart, size, 2);
  // Noise
  for (let i = 0; i < size * size * 0.1; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    if (y < hoofStart) {
      ctx.fillStyle = rng() > 0.5 ? "#ddd6c8" : "#f0e9dc";
    } else {
      ctx.fillStyle = rng() > 0.5 ? "#2e2316" : "#4a3b28";
    }
    ctx.fillRect(x, y, 1, 1);
  }
}

function drawCowHornTexture(ctx, size) {
  // Bone/ivory color
  ctx.fillStyle = "#d4c9a8";
  ctx.fillRect(0, 0, size, size);
  // Darker tip
  ctx.fillStyle = "#8a7e60";
  ctx.fillRect(0, 0, size, Math.floor(size * 0.3));
  // Subtle noise
  const rng = seededRandom(333);
  for (let i = 0; i < size * size * 0.06; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    ctx.fillStyle = rng() > 0.5 ? "#c8bc98" : "#e0d6b8";
    ctx.fillRect(x, y, 1, 1);
  }
}

/* ═══════════════════════════════════════════════════
   PIG TEXTURES — Minecraft-style pink with shading
   ═══════════════════════════════════════════════════ */

function drawPigBodyTexture(ctx, size) {
  const rng = seededRandom(77);
  // Base pink
  ctx.fillStyle = "#f0a8b8";
  ctx.fillRect(0, 0, size, size);

  // Subtle belly shading — lighter bottom half
  const midY = Math.floor(size * 0.55);
  ctx.fillStyle = "#f4bcc8";
  ctx.fillRect(0, midY, size, size - midY);

  // Pixel noise for organic feel
  for (let i = 0; i < size * size * 0.2; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    const variants = ["#e89caa", "#f2b4c2", "#d99aaa", "#f0aab8", "#e6a0b0"];
    ctx.fillStyle = variants[Math.floor(rng() * variants.length)];
    ctx.fillRect(x, y, 1, 1);
  }

  // Subtle skin folds — tiny darker lines
  for (let i = 0; i < 3; i++) {
    const y = Math.floor(size * 0.3 + rng() * size * 0.4);
    ctx.fillStyle = "rgba(180,100,120,0.2)";
    ctx.fillRect(2, y, size - 4, 1);
  }
}

function drawPigHeadTexture(ctx, size) {
  const rng = seededRandom(88);
  // Base pink
  ctx.fillStyle = "#eca8b4";
  ctx.fillRect(0, 0, size, size);

  // Slightly darker top (forehead)
  ctx.fillStyle = "#e09caa";
  ctx.fillRect(0, 0, size, Math.floor(size * 0.3));

  // Eyes
  const eyeY = Math.floor(size * 0.4);
  const eyeL = Math.floor(size * 0.28);
  const eyeR = Math.floor(size * 0.65);
  ctx.fillStyle = "#2a1a18";
  ctx.fillRect(eyeL, eyeY, 2, 2);
  ctx.fillRect(eyeR, eyeY, 2, 2);
  // Eye highlight
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(eyeL + 1, eyeY, 1, 1);
  ctx.fillRect(eyeR + 1, eyeY, 1, 1);

  // Noise
  for (let i = 0; i < size * size * 0.1; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    ctx.fillStyle = rng() > 0.5 ? "#e4a0ae" : "#f0b0be";
    ctx.fillRect(x, y, 1, 1);
  }
}

function drawPigSnoutTexture(ctx, size) {
  // Darker pink snout
  ctx.fillStyle = "#d88898";
  ctx.fillRect(0, 0, size, size);

  // Flat nose area – slightly lighter center
  const noseW = Math.floor(size * 0.6);
  const noseH = Math.floor(size * 0.5);
  const nx = Math.floor((size - noseW) / 2);
  const ny = Math.floor((size - noseH) / 2);
  ctx.fillStyle = "#e09ca8";
  ctx.fillRect(nx, ny, noseW, noseH);

  // Nostrils
  const nw = Math.max(2, Math.floor(size * 0.12));
  ctx.fillStyle = "#6a3848";
  ctx.fillRect(Math.floor(size * 0.28), Math.floor(size * 0.4), nw, nw);
  ctx.fillRect(Math.floor(size * 0.58), Math.floor(size * 0.4), nw, nw);

  // Noise
  const rng = seededRandom(111);
  for (let i = 0; i < size * size * 0.06; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    ctx.fillStyle = rng() > 0.5 ? "#cc8090" : "#e494a4";
    ctx.fillRect(x, y, 1, 1);
  }
}

function drawPigLegTexture(ctx, size) {
  const rng = seededRandom(222);
  // Pink upper
  ctx.fillStyle = "#e8a0b0";
  ctx.fillRect(0, 0, size, size);
  // Darker hoof area
  const hoofStart = Math.floor(size * 0.7);
  ctx.fillStyle = "#c07888";
  ctx.fillRect(0, hoofStart, size, size - hoofStart);
  // Bottom-most is darkest
  ctx.fillStyle = "#a06070";
  ctx.fillRect(0, size - 2, size, 2);
  // Noise
  for (let i = 0; i < size * size * 0.08; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    if (y < hoofStart) {
      ctx.fillStyle = rng() > 0.5 ? "#e098a8" : "#eca8b8";
    } else {
      ctx.fillStyle = rng() > 0.5 ? "#b87080" : "#c88090";
    }
    ctx.fillRect(x, y, 1, 1);
  }
}

/* ═══════════════════════════════════════════════
   Material builders from procedural textures
   ═══════════════════════════════════════════════ */

function makeMat(drawFn, size = 16) {
  return new THREE.MeshLambertMaterial({
    map: makePixelTexture(drawFn, size)
  });
}

function createCowMaterials() {
  return {
    body: makeMat(drawCowBodyTexture, 32),
    head: makeMat(drawCowHeadTexture, 16),
    snout: makeMat(drawCowSnoutTexture, 16),
    horn: makeMat(drawCowHornTexture, 8),
    leg: makeMat(drawCowLegTexture, 16)
  };
}

function createPigMaterials() {
  return {
    body: makeMat(drawPigBodyTexture, 32),
    head: makeMat(drawPigHeadTexture, 16),
    snout: makeMat(drawPigSnoutTexture, 16),
    leg: makeMat(drawPigLegTexture, 16)
  };
}

/* ═══════════════════════════════════════════════
   Model builders — each part uses its own material
   ═══════════════════════════════════════════════ */

function createLeg(material, x, z, h = 0.56) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, h, 0.24), material);
  mesh.position.set(x, h * 0.5, z);
  return mesh;
}

function createPigModel(materials) {
  const root = new THREE.Group();

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 1.52), materials.body);
  body.position.set(0, 0.96, 0);
  root.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.52, 0.62), materials.head);
  head.position.set(0, 0.96, 1.02);
  root.add(head);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.18), materials.snout);
  nose.position.set(0, 0.88, 1.38);
  root.add(nose);

  const legs = [
    createLeg(materials.leg, -0.3, 0.55, 0.56),
    createLeg(materials.leg, 0.3, 0.55, 0.56),
    createLeg(materials.leg, -0.3, -0.55, 0.56),
    createLeg(materials.leg, 0.3, -0.55, 0.56)
  ];
  for (const leg of legs) {
    root.add(leg);
  }

  return { root, legs, head };
}

function createCowModel(materials) {
  const root = new THREE.Group();

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.78, 1.86), materials.body);
  body.position.set(0, 1.08, 0);
  root.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.66, 0.72), materials.head);
  head.position.set(0, 1.08, 1.22);
  root.add(head);

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.32, 0.25), materials.snout);
  snout.position.set(0, 0.95, 1.64);
  root.add(snout);

  const hornL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), materials.horn);
  hornL.position.set(-0.22, 1.44, 1.43);
  root.add(hornL);
  const hornR = hornL.clone();
  hornR.position.x = 0.22;
  root.add(hornR);

  const legs = [
    createLeg(materials.leg, -0.4, 0.66, 0.7),
    createLeg(materials.leg, 0.4, 0.66, 0.7),
    createLeg(materials.leg, -0.4, -0.66, 0.7),
    createLeg(materials.leg, 0.4, -0.66, 0.7)
  ];
  for (const leg of legs) {
    root.add(leg);
  }

  return { root, legs, head };
}

function removeFromScene(scene, mob) {
  scene.remove(mob.group);
  mob.group.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry.dispose();
    }
  });
}

function mobCollision(world, x, y, z, width, height) {
  const skin = 0.02;
  const minX = x - width * 0.5 + skin;
  const maxX = x + width * 0.5 - skin;
  const minY = y + skin;
  const maxY = y + height - skin;
  const minZ = z - width * 0.5 + skin;
  const maxZ = z + width * 0.5 - skin;

  const x0 = Math.floor(minX);
  const x1 = Math.floor(maxX - 1e-6);
  const y0 = Math.floor(minY);
  const y1 = Math.floor(maxY - 1e-6);
  const z0 = Math.floor(minZ);
  const z1 = Math.floor(maxZ - 1e-6);

  for (let by = y0; by <= y1; by += 1) {
    if (by < 0 || by >= WORLD_HEIGHT) {
      return true;
    }
    for (let bz = z0; bz <= z1; bz += 1) {
      for (let bx = x0; bx <= x1; bx += 1) {
        if (isSolid(world.getBlock(bx, by, bz, true))) {
          return true;
        }
      }
    }
  }
  return false;
}

function hasGroundAhead(world, mob, lookAhead = 0.7) {
  const fx = mob.position.x + Math.sin(mob.yaw) * lookAhead;
  const fz = mob.position.z + Math.cos(mob.yaw) * lookAhead;
  const yBelow = Math.floor(mob.position.y - 0.08);
  return isSolid(world.getBlock(Math.floor(fx), yBelow, Math.floor(fz), true));
}

function isSpawnCellValid(world, x, y, z) {
  if (y < 2 || y > WORLD_HEIGHT - 4) {
    return false;
  }
  const base = world.getBlock(x, y - 1, z, true);
  if (base !== BLOCK_GRASS && base !== BLOCK_DIRT) {
    return false;
  }
  for (let by = y; by <= y + 2; by += 1) {
    if (isSolid(world.getBlock(x, by, z, true))) {
      return false;
    }
  }
  return true;
}

function mobDimensions(type) {
  return type === "cow"
    ? { width: 0.96, height: 1.68, speed: 1.35, accel: 4.7, health: 14 }
    : { width: 0.84, height: 1.42, speed: 1.55, accel: 5.1, health: 10 };
}

function createMobInstance(type, model, x, y, z) {
  const dimensions = mobDimensions(type);

  model.root.position.set(x, y, z);
  model.root.rotation.y = Math.random() * Math.PI * 2;

  return {
    type,
    group: model.root,
    legs: model.legs,
    head: model.head,
    position: model.root.position,
    velocity: new THREE.Vector3(),
    onGround: false,
    yaw: model.root.rotation.y,
    walkSpeed: dimensions.speed,
    accel: dimensions.accel,
    width: dimensions.width,
    height: dimensions.height,
    maxHealth: dimensions.health,
    health: dimensions.health,
    hurtTimer: 0,
    fleeTimer: 0,
    aiTimer: 0.3 + Math.random() * 1.8,
    moveTime: 1.4 + Math.random() * 2.8,
    idleTime: 0.7 + Math.random() * 2.1,
    moving: true,
    phase: Math.random() * Math.PI * 2
  };
}

export class PassiveMobs {
  constructor(scene, world, assets) {
    this.scene = scene;
    this.world = world;
    this.assets = assets;
    this.mobs = [];
    this.maxMobs = 10;
    this.spawnTimer = 2.6;
    this.spawnPeriod = 4.4;
  }

  static async create(scene, world) {
    const assets = {
      cowMaterials: createCowMaterials(),
      pigMaterials: createPigMaterials()
    };
    return new PassiveMobs(scene, world, assets);
  }

  dispose() {
    for (let i = this.mobs.length - 1; i >= 0; i -= 1) {
      removeFromScene(this.scene, this.mobs[i]);
    }
    this.mobs.length = 0;
    for (const mats of [this.assets.cowMaterials, this.assets.pigMaterials]) {
      for (const mat of Object.values(mats)) {
        mat.dispose();
      }
    }
  }

  spawnNear(playerPos) {
    if (this.mobs.length >= this.maxMobs) {
      return;
    }

    for (let i = 0; i < 20; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 12 + Math.random() * 26;
      const x = Math.floor(playerPos.x + Math.cos(angle) * radius);
      const z = Math.floor(playerPos.z + Math.sin(angle) * radius);
      const y = this.world.getSurfaceY(x, z) + 1;

      if (!isSpawnCellValid(this.world, x, y, z)) {
        continue;
      }

      const dx = x + 0.5 - playerPos.x;
      const dz = z + 0.5 - playerPos.z;
      if (dx * dx + dz * dz < 9 * 9) {
        continue;
      }

      const type = Math.random() < 0.5 ? "pig" : "cow";
      const dims = mobDimensions(type);
      if (mobCollision(this.world, x + 0.5, y, z + 0.5, dims.width, dims.height)) {
        continue;
      }
      const model = type === "cow"
        ? createCowModel(this.assets.cowMaterials)
        : createPigModel(this.assets.pigMaterials);

      const mob = createMobInstance(type, model, x + 0.5, y, z + 0.5);
      this.mobs.push(mob);
      this.scene.add(mob.group);
      return;
    }
  }

  damageMob(mob, amount, sourcePos) {
    mob.health -= amount;
    mob.hurtTimer = 0.35;
    mob.fleeTimer = Math.max(mob.fleeTimer, 1.8);
    if (sourcePos) {
      const dx = mob.position.x - sourcePos.x;
      const dz = mob.position.z - sourcePos.z;
      const dist = Math.max(0.001, Math.hypot(dx, dz));
      mob.yaw = Math.atan2(dx / dist, dz / dist);
      mob.velocity.x += (dx / dist) * 2.2;
      mob.velocity.z += (dz / dist) * 2.2;
    }
    if (mob.health > 0) {
      return { died: false };
    }

    const drop = {
      type: mob.type,
      x: mob.position.x,
      y: mob.position.y,
      z: mob.position.z
    };
    removeFromScene(this.scene, mob);
    const idx = this.mobs.indexOf(mob);
    if (idx >= 0) {
      this.mobs.splice(idx, 1);
    }
    return { died: true, drop };
  }

  updateAI(mob, dt) {
    if (mob.fleeTimer > 0) {
      mob.fleeTimer -= dt;
      mob.moving = true;
      mob.moveTime = Math.max(mob.moveTime, 0.8);
    }
    mob.aiTimer -= dt;
    if (mob.aiTimer <= 0) {
      if (mob.moving) {
        mob.moveTime -= dt;
        if (mob.moveTime <= 0) {
          mob.moving = false;
          mob.idleTime = 0.9 + Math.random() * 2.6;
          mob.yaw += (Math.random() - 0.5) * 1.4;
        } else if (Math.random() < 0.25) {
          mob.yaw += (Math.random() - 0.5) * 0.55;
        }
      } else {
        mob.idleTime -= dt;
        if (mob.idleTime <= 0) {
          mob.moving = true;
          mob.moveTime = 1.5 + Math.random() * 3.6;
          mob.yaw += (Math.random() - 0.5) * Math.PI;
        }
      }
      mob.aiTimer = 0.28 + Math.random() * 0.45;
    }
    if (!hasGroundAhead(this.world, mob, 0.85)) {
      mob.yaw += Math.PI * (0.5 + Math.random() * 0.3);
      mob.moving = true;
      mob.moveTime = Math.max(1.0, mob.moveTime);
    }
  }

  moveAxis(mob, axis, amount) {
    if (amount === 0) {
      return false;
    }
    const maxStep = 0.05;
    const steps = Math.max(1, Math.ceil(Math.abs(amount) / maxStep));
    const delta = amount / steps;
    let collided = false;

    for (let i = 0; i < steps; i += 1) {
      const nx = axis === "x" ? mob.position.x + delta : mob.position.x;
      const ny = axis === "y" ? mob.position.y + delta : mob.position.y;
      const nz = axis === "z" ? mob.position.z + delta : mob.position.z;
      if (mobCollision(this.world, nx, ny, nz, mob.width, mob.height)) {
        collided = true;
        if (axis === "x") {
          mob.velocity.x = 0;
        } else if (axis === "y") {
          if (delta < 0) {
            mob.onGround = true;
          }
          mob.velocity.y = 0;
        } else {
          mob.velocity.z = 0;
        }
        break;
      }

      if (axis === "x") {
        mob.position.x = nx;
      } else if (axis === "y") {
        mob.position.y = ny;
      } else {
        mob.position.z = nz;
      }
    }
    return collided;
  }

  animateMob(mob, dt) {
    if (mob.hurtTimer > 0) {
      mob.hurtTimer -= dt;
      const pulse = 1 + Math.sin(mob.hurtTimer * 22) * 0.02;
      mob.group.scale.set(pulse, pulse * 0.98, pulse);
    } else {
      mob.group.scale.set(1, 1, 1);
    }
    const horizontalSpeed = Math.hypot(mob.velocity.x, mob.velocity.z);
    if (horizontalSpeed > 0.08) {
      mob.phase += dt * (6.2 + horizontalSpeed * 2.6);
    } else {
      mob.phase += dt * 1.3;
    }

    const legSwing = Math.sin(mob.phase) * clamp(horizontalSpeed * 0.35, 0, 0.55);
    mob.legs[0].rotation.x = legSwing;
    mob.legs[3].rotation.x = legSwing;
    mob.legs[1].rotation.x = -legSwing;
    mob.legs[2].rotation.x = -legSwing;

    mob.head.rotation.x = Math.sin(mob.phase * 0.45) * 0.06;
    mob.group.rotation.y = mob.yaw;
  }

  resolvePlayerOverlap(mob, playerPos) {
    const dx = mob.position.x - playerPos.x;
    const dz = mob.position.z - playerPos.z;
    const minDist = mob.width * 0.5 + 0.42;
    const distSq = dx * dx + dz * dz;
    if (distSq >= minDist * minDist || distSq <= 1e-6) {
      return;
    }

    const dist = Math.sqrt(distSq);
    const push = (minDist - dist) * 0.6;
    const nx = dx / dist;
    const nz = dz / dist;

    const tryX = mob.position.x + nx * push;
    if (!mobCollision(this.world, tryX, mob.position.y, mob.position.z, mob.width, mob.height)) {
      mob.position.x = tryX;
    }
    const tryZ = mob.position.z + nz * push;
    if (!mobCollision(this.world, mob.position.x, mob.position.y, tryZ, mob.width, mob.height)) {
      mob.position.z = tryZ;
    }
  }

  updateOne(mob, dt, playerPos) {
    this.updateAI(mob, dt);

    const speedBoost = mob.fleeTimer > 0 ? 1.6 : 1;
    const desiredSpeed = mob.moving ? mob.walkSpeed * speedBoost : 0;
    const targetVx = Math.sin(mob.yaw) * desiredSpeed;
    const targetVz = Math.cos(mob.yaw) * desiredSpeed;
    mob.velocity.x = moveToward(mob.velocity.x, targetVx, mob.accel * dt);
    mob.velocity.z = moveToward(mob.velocity.z, targetVz, mob.accel * dt);

    mob.velocity.y -= GRAVITY * dt;
    mob.velocity.y = clamp(mob.velocity.y, -22, 9);

    const hitX = this.moveAxis(mob, "x", mob.velocity.x * dt);
    const hitZ = this.moveAxis(mob, "z", mob.velocity.z * dt);
    mob.onGround = false;
    this.moveAxis(mob, "y", mob.velocity.y * dt);

    if (hitX || hitZ) {
      mob.yaw += (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.8);
      mob.moving = true;
      mob.moveTime = Math.max(0.9, mob.moveTime);
    }

    this.resolvePlayerOverlap(mob, playerPos);
    this.animateMob(mob, dt);
  }

  update(dt, playerPos) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnNear(playerPos);
      this.spawnTimer = this.spawnPeriod;
    }

    for (let i = this.mobs.length - 1; i >= 0; i -= 1) {
      const mob = this.mobs[i];
      this.updateOne(mob, dt, playerPos);

      const dx = mob.position.x - playerPos.x;
      const dz = mob.position.z - playerPos.z;
      const far = dx * dx + dz * dz > 115 * 115;
      if (far || mob.position.y < -20) {
        removeFromScene(this.scene, mob);
        this.mobs.splice(i, 1);
      }
    }
  }
}
