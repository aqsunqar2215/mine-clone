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
  CHUNK_SIZE,
  RENDER_DISTANCE,
  SAVE_KEY,
  WATER_LEVEL,
  WORLD_HEIGHT,
  WORLD_SEED
} from "./constants.js";
import { isOpaque, isSolid } from "./blocks.js";
import { fbm2D, terrainHeight, treeChance } from "./noise.js";

const FACE_DEFS = [
  {
    key: "px",
    normal: [1, 0, 0],
    neighbor: [1, 0, 0],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1]
    ],
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1]
    ]
  },
  {
    key: "nx",
    normal: [-1, 0, 0],
    neighbor: [-1, 0, 0],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1]
    ],
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0]
    ]
  },
  {
    key: "py",
    normal: [0, 1, 0],
    neighbor: [0, 1, 0],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1]
    ],
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0]
    ]
  },
  {
    key: "ny",
    normal: [0, -1, 0],
    neighbor: [0, -1, 0],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1]
    ],
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1]
    ]
  },
  {
    key: "pz",
    normal: [0, 0, 1],
    neighbor: [0, 0, 1],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1]
    ],
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1]
    ]
  },
  {
    key: "nz",
    normal: [0, 0, -1],
    neighbor: [0, 0, -1],
    uvs: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1]
    ],
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0]
    ]
  }
];

function floorDiv(n, d) {
  return Math.floor(n / d);
}

function mod(n, d) {
  return ((n % d) + d) % d;
}

function chunkKey(cx, cz) {
  return `${cx},${cz}`;
}

function blockKey(x, y, z) {
  return `${x}|${y}|${z}`;
}

function indexLocal(lx, y, lz) {
  return y * CHUNK_SIZE * CHUNK_SIZE + lz * CHUNK_SIZE + lx;
}

function makeChunk(cx, cz) {
  return {
    x: cx,
    z: cz,
    data: new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT),
    group: null
  };
}

function setLocal(chunk, lx, y, lz, id) {
  if (lx < 0 || lz < 0 || lx >= CHUNK_SIZE || lz >= CHUNK_SIZE || y < 0 || y >= WORLD_HEIGHT) {
    return;
  }
  chunk.data[indexLocal(lx, y, lz)] = id;
}

function getLocal(chunk, lx, y, lz) {
  if (lx < 0 || lz < 0 || lx >= CHUNK_SIZE || lz >= CHUNK_SIZE || y < 0 || y >= WORLD_HEIGHT) {
    return BLOCK_AIR;
  }
  return chunk.data[indexLocal(lx, y, lz)];
}

function treeHeight(x, z, seed) {
  const v = Math.abs(Math.sin((x * 0.73 + z * 0.41 + seed) * 17.1));
  return 4 + Math.floor(v * 2);
}

function hash01(x, z, seed) {
  const h = Math.sin(x * 127.1 + z * 311.7 + seed * 0.1117) * 43758.5453123;
  return h - Math.floor(h);
}

function shouldSpawnTreeAt(x, z, seed) {
  if (hash01(x, z, seed + 91) < 0.984) {
    return false;
  }
  return hash01(x + 11, z - 7, seed + 127) > 0.42;
}

function treeLeafRadius(layer) {
  if (layer <= -2) return 2;
  if (layer <= 0) return 2;
  if (layer === 1) return 1;
  return 0;
}

function shouldRenderFace(blockId, neighborId) {
  if (neighborId === BLOCK_AIR) {
    return true;
  }
  if (blockId === BLOCK_WATER && neighborId === BLOCK_WATER) {
    return false;
  }
  if (blockId === BLOCK_LEAVES && neighborId === BLOCK_LEAVES) {
    return false;
  }
  if (neighborId === blockId && isOpaque(neighborId)) {
    return false;
  }
  return !isOpaque(neighborId);
}

function chooseBucket(blockId, faceKey) {
  if (blockId === BLOCK_GRASS) {
    if (faceKey === "py") {
      return "grassTop";
    }
    if (faceKey === "ny") {
      return "dirt";
    }
    return "grassSide";
  }
  if (blockId === BLOCK_DIRT) {
    return "dirt";
  }
  if (blockId === BLOCK_LOG) {
    return "wood";
  }
  if (blockId === BLOCK_LEAVES) {
    return "leaves";
  }
  if (blockId === BLOCK_PLANKS) {
    return "planks";
  }
  if (blockId === BLOCK_CRAFTING_TABLE) {
    return "craftingTable";
  }
  if (blockId === BLOCK_STONE) {
    return "stone";
  }
  if (blockId === BLOCK_SAND) {
    return "sand";
  }
  if (blockId === BLOCK_WATER) {
    return "water";
  }
  return null;
}

function pushFace(bucket, face, x, y, z) {
  const c = face.corners;
  const n = face.normal;
  const uv = face.uvs ?? [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1]
  ];
  const v = [
    [x + c[0][0], y + c[0][1], z + c[0][2], uv[0][0], uv[0][1]],
    [x + c[1][0], y + c[1][1], z + c[1][2], uv[1][0], uv[1][1]],
    [x + c[2][0], y + c[2][1], z + c[2][2], uv[2][0], uv[2][1]],
    [x + c[3][0], y + c[3][1], z + c[3][2], uv[3][0], uv[3][1]]
  ];

  const triOrder = [0, 1, 2, 0, 2, 3];
  for (let i = 0; i < triOrder.length; i += 1) {
    const p = v[triOrder[i]];
    bucket.positions.push(p[0], p[1], p[2]);
    bucket.normals.push(n[0], n[1], n[2]);
    bucket.uvs.push(p[3], p[4]);
  }
}

function setWorldToChunk(chunk, cx, cz, wx, wy, wz, blockId) {
  if (wy < 0 || wy >= WORLD_HEIGHT) {
    return;
  }
  const originX = cx * CHUNK_SIZE;
  const originZ = cz * CHUNK_SIZE;
  const lx = wx - originX;
  const lz = wz - originZ;
  if (lx < 0 || lz < 0 || lx >= CHUNK_SIZE || lz >= CHUNK_SIZE) {
    return;
  }
  const current = getLocal(chunk, lx, wy, lz);
  if (blockId === BLOCK_LEAVES) {
    if (current !== BLOCK_AIR && current !== BLOCK_LEAVES) {
      return;
    }
  }
  setLocal(chunk, lx, wy, lz, blockId);
}

function stampTreeIntoChunk(chunk, cx, cz, tx, tz, seed) {
  const groundY = terrainHeight(tx, tz, seed);
  if (groundY < 6 || groundY > WORLD_HEIGHT - 12) {
    return;
  }

  const trunk = treeHeight(tx, tz, seed);
  for (let i = 1; i <= trunk; i += 1) {
    setWorldToChunk(chunk, cx, cz, tx, groundY + i, tz, BLOCK_LOG);
  }

  const topY = groundY + trunk;
  for (let layer = -2; layer <= 1; layer += 1) {
    const radius = treeLeafRadius(layer);
    for (let dz = -radius; dz <= radius; dz += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        const manhattan = Math.abs(dx) + Math.abs(dz);
        const corner = Math.abs(dx) === radius && Math.abs(dz) === radius;
        if (radius === 2 && manhattan > 3) {
          continue;
        }
        if (corner && hash01(tx + dx * 3, tz + dz * 5, seed + layer * 17) < 0.45) {
          continue;
        }
        if (dx === 0 && dz === 0 && layer <= 0) {
          continue;
        }
        setWorldToChunk(chunk, cx, cz, tx + dx, topY + layer, tz + dz, BLOCK_LEAVES);
      }
    }
  }
  setWorldToChunk(chunk, cx, cz, tx, topY + 2, tz, BLOCK_LEAVES);
}

function disposeGroup(group) {
  if (!group) {
    return;
  }
  group.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry.dispose();
    }
  });
}

export class World {
  constructor(scene, materials) {
    this.scene = scene;
    this.materials = materials;
    this.seed = WORLD_SEED;
    this.chunks = new Map();
    this.dirtyChunks = new Set();
    this.edits = new Map();
    this.lastSave = performance.now();
    this.loadSave();
  }

  loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) {
        return;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") {
        return;
      }
      if (Number.isInteger(parsed.seed)) {
        this.seed = parsed.seed;
      }
      if (Array.isArray(parsed.edits)) {
        for (const entry of parsed.edits) {
          if (!entry || typeof entry.k !== "string" || !Number.isInteger(entry.id)) {
            continue;
          }
          this.edits.set(entry.k, entry.id);
        }
      }
    } catch {
      // Ignore bad save payloads.
    }
  }

  saveNow() {
    const edits = [];
    for (const [k, id] of this.edits) {
      edits.push({ k, id });
    }
    const payload = {
      seed: this.seed,
      edits
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    this.lastSave = performance.now();
  }

  maybeSave() {
    if (performance.now() - this.lastSave > 8000) {
      this.saveNow();
    }
  }

  getChunk(cx, cz, create = true) {
    const key = chunkKey(cx, cz);
    const existing = this.chunks.get(key);
    if (existing) {
      return existing;
    }
    if (!create) {
      return null;
    }
    const generated = this.generateChunk(cx, cz);
    this.chunks.set(key, generated);
    this.dirtyChunks.add(key);
    this.dirtyChunks.add(chunkKey(cx - 1, cz));
    this.dirtyChunks.add(chunkKey(cx + 1, cz));
    this.dirtyChunks.add(chunkKey(cx, cz - 1));
    this.dirtyChunks.add(chunkKey(cx, cz + 1));
    return generated;
  }

  generateChunk(cx, cz) {
    const chunk = makeChunk(cx, cz);
    const originX = cx * CHUNK_SIZE;
    const originZ = cz * CHUNK_SIZE;

    for (let lz = 0; lz < CHUNK_SIZE; lz += 1) {
      for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
        const wx = originX + lx;
        const wz = originZ + lz;
        const h = terrainHeight(wx, wz, this.seed);
        const lakeNoise = fbm2D(wx * 0.008, wz * 0.008, this.seed + 133, 3);
        const shouldLake = lakeNoise > 0.6 && h < WATER_LEVEL + 3;
        const surfaceBlock =
          shouldLake && h <= WATER_LEVEL + 1 ? BLOCK_SAND : BLOCK_GRASS;
        for (let y = 0; y <= h; y += 1) {
          if (y === h) {
            setLocal(chunk, lx, y, lz, surfaceBlock);
          } else if (y >= h - 3) {
            setLocal(chunk, lx, y, lz, BLOCK_DIRT);
          } else {
            setLocal(chunk, lx, y, lz, BLOCK_STONE);
          }
        }
        if (shouldLake && h < WATER_LEVEL) {
          for (let y = h + 1; y <= WATER_LEVEL; y += 1) {
            setLocal(chunk, lx, y, lz, BLOCK_WATER);
          }
          if (h <= WATER_LEVEL) {
            setLocal(chunk, lx, h, lz, BLOCK_SAND);
          }
        }
      }
    }

    for (let wz = originZ - 4; wz < originZ + CHUNK_SIZE + 4; wz += 1) {
      for (let wx = originX - 4; wx < originX + CHUNK_SIZE + 4; wx += 1) {
        if (!shouldSpawnTreeAt(wx, wz, this.seed)) {
          continue;
        }
        if (treeChance(wx, wz, this.seed) < 0.58) {
          continue;
        }
        stampTreeIntoChunk(chunk, cx, cz, wx, wz, this.seed);
      }
    }

    for (const [k, id] of this.edits) {
      const [xStr, yStr, zStr] = k.split("|");
      const wx = Number(xStr);
      const wy = Number(yStr);
      const wz = Number(zStr);
      if (!Number.isFinite(wx) || !Number.isFinite(wy) || !Number.isFinite(wz)) {
        continue;
      }
      const targetCx = floorDiv(wx, CHUNK_SIZE);
      const targetCz = floorDiv(wz, CHUNK_SIZE);
      if (targetCx !== cx || targetCz !== cz) {
        continue;
      }
      const lx = mod(wx, CHUNK_SIZE);
      const lz = mod(wz, CHUNK_SIZE);
      setLocal(chunk, lx, wy, lz, id);
    }

    return chunk;
  }

  ensureChunksNear(worldX, worldZ) {
    const pcx = floorDiv(worldX, CHUNK_SIZE);
    const pcz = floorDiv(worldZ, CHUNK_SIZE);

    for (let dz = -RENDER_DISTANCE; dz <= RENDER_DISTANCE; dz += 1) {
      for (let dx = -RENDER_DISTANCE; dx <= RENDER_DISTANCE; dx += 1) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        this.getChunk(cx, cz, true);
      }
    }

    const unload = [];
    for (const [key, chunk] of this.chunks) {
      const dxc = Math.abs(chunk.x - pcx);
      const dzc = Math.abs(chunk.z - pcz);
      if (dxc > RENDER_DISTANCE + 1 || dzc > RENDER_DISTANCE + 1) {
        unload.push(key);
      }
    }

    for (const key of unload) {
      const chunk = this.chunks.get(key);
      if (!chunk) {
        continue;
      }
      if (chunk.group) {
        this.scene.remove(chunk.group);
        disposeGroup(chunk.group);
      }
      this.chunks.delete(key);
      this.dirtyChunks.delete(key);
    }
  }

  rebuildOneChunk() {
    const first = this.dirtyChunks.values().next();
    if (first.done) {
      return;
    }
    const key = first.value;
    this.dirtyChunks.delete(key);
    const chunk = this.chunks.get(key);
    if (!chunk) {
      return;
    }
    this.rebuildChunkMesh(chunk);
  }

  rebuildChunkMesh(chunk) {
    if (chunk.group) {
      this.scene.remove(chunk.group);
      disposeGroup(chunk.group);
    }

    const buckets = {
      grassSide: { positions: [], normals: [], uvs: [] },
      grassTop: { positions: [], normals: [], uvs: [] },
      dirt: { positions: [], normals: [], uvs: [] },
      stone: { positions: [], normals: [], uvs: [] },
      sand: { positions: [], normals: [], uvs: [] },
      wood: { positions: [], normals: [], uvs: [] },
      leaves: { positions: [], normals: [], uvs: [] },
      planks: { positions: [], normals: [], uvs: [] },
      craftingTable: { positions: [], normals: [], uvs: [] },
      water: { positions: [], normals: [], uvs: [] }
    };

    const originX = chunk.x * CHUNK_SIZE;
    const originZ = chunk.z * CHUNK_SIZE;

    for (let y = 0; y < WORLD_HEIGHT; y += 1) {
      for (let lz = 0; lz < CHUNK_SIZE; lz += 1) {
        for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
          const id = getLocal(chunk, lx, y, lz);
          if (id === BLOCK_AIR) {
            continue;
          }

          const wx = originX + lx;
          const wz = originZ + lz;

          for (const face of FACE_DEFS) {
            const nx = wx + face.neighbor[0];
            const ny = y + face.neighbor[1];
            const nz = wz + face.neighbor[2];
            const neighbor = this.getBlock(nx, ny, nz, false);
            if (!shouldRenderFace(id, neighbor)) {
              continue;
            }
            const bucketName = chooseBucket(id, face.key);
            if (!bucketName) {
              continue;
            }
            pushFace(buckets[bucketName], face, wx, y, wz);
          }
        }
      }
    }

    const group = new THREE.Group();
    group.name = `chunk-${chunk.x}-${chunk.z}`;

    for (const [name, bucket] of Object.entries(buckets)) {
      if (!bucket.positions.length) {
        continue;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(bucket.positions, 3));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(bucket.normals, 3));
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(bucket.uvs, 2));
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, this.materials[name]);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      group.add(mesh);
    }

    chunk.group = group;
    this.scene.add(group);
  }

  getBlock(x, y, z, createChunk = false) {
    if (y < 0 || y >= WORLD_HEIGHT) {
      return BLOCK_AIR;
    }
    const cx = floorDiv(x, CHUNK_SIZE);
    const cz = floorDiv(z, CHUNK_SIZE);
    const chunk = this.getChunk(cx, cz, createChunk);
    if (!chunk) {
      return BLOCK_AIR;
    }
    const lx = mod(x, CHUNK_SIZE);
    const lz = mod(z, CHUNK_SIZE);
    return getLocal(chunk, lx, y, lz);
  }

  setBlock(x, y, z, id, source = "player") {
    if (y < 0 || y >= WORLD_HEIGHT) {
      return;
    }
    const cx = floorDiv(x, CHUNK_SIZE);
    const cz = floorDiv(z, CHUNK_SIZE);
    const chunk = this.getChunk(cx, cz, true);
    const lx = mod(x, CHUNK_SIZE);
    const lz = mod(z, CHUNK_SIZE);
    setLocal(chunk, lx, y, lz, id);
    this.dirtyChunks.add(chunkKey(cx, cz));

    if (lx === 0) this.dirtyChunks.add(chunkKey(cx - 1, cz));
    if (lx === CHUNK_SIZE - 1) this.dirtyChunks.add(chunkKey(cx + 1, cz));
    if (lz === 0) this.dirtyChunks.add(chunkKey(cx, cz - 1));
    if (lz === CHUNK_SIZE - 1) this.dirtyChunks.add(chunkKey(cx, cz + 1));

    if (source === "player") {
      this.edits.set(blockKey(x, y, z), id);
      this.maybeSave();
    }
  }

  getSurfaceY(x, z) {
    for (let y = WORLD_HEIGHT - 1; y >= 0; y -= 1) {
      if (isSolid(this.getBlock(x, y, z, true))) {
        return y;
      }
    }
    return 0;
  }

  update(playerX, playerZ) {
    this.ensureChunksNear(playerX, playerZ);
    this.rebuildOneChunk();
    this.maybeSave();
  }
}
