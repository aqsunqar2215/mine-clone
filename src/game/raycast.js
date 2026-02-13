import { BLOCK_AIR, MAX_INTERACTION_DISTANCE } from "./constants.js";

function intbound(s, ds) {
  if (ds === 0) {
    return Infinity;
  }
  const sIsInteger = Math.floor(s) === s;
  if (ds > 0) {
    return (sIsInteger ? 0 : Math.ceil(s) - s) / ds;
  }
  return (sIsInteger ? 0 : s - Math.floor(s)) / -ds;
}

export function raycastVoxel(world, origin, direction, maxDistance = MAX_INTERACTION_DISTANCE) {
  const dirX = direction.x;
  const dirY = direction.y;
  const dirZ = direction.z;
  const length = Math.hypot(dirX, dirY, dirZ);
  if (length < 1e-8) {
    return null;
  }
  const dx = dirX / length;
  const dy = dirY / length;
  const dz = dirZ / length;

  const startX = origin.x + dx * 0.05;
  const startY = origin.y + dy * 0.05;
  const startZ = origin.z + dz * 0.05;

  let x = Math.floor(startX);
  let y = Math.floor(startY);
  let z = Math.floor(startZ);

  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  const stepZ = Math.sign(dz);

  let tMaxX = intbound(startX, dx);
  let tMaxY = intbound(startY, dy);
  let tMaxZ = intbound(startZ, dz);

  const tDeltaX = stepX === 0 ? Infinity : Math.abs(1 / dx);
  const tDeltaY = stepY === 0 ? Infinity : Math.abs(1 / dy);
  const tDeltaZ = stepZ === 0 ? Infinity : Math.abs(1 / dz);

  let traveled = 0;
  let hitNormal = { x: 0, y: 0, z: 0 };
  let firstCell = true;

  while (traveled <= maxDistance) {
    const id = world.getBlock(x, y, z, false);
    if (id !== BLOCK_AIR && !firstCell) {
      return {
        block: { x, y, z, id },
        normal: hitNormal,
        place: { x: x + hitNormal.x, y: y + hitNormal.y, z: z + hitNormal.z }
      };
    }
    firstCell = false;

    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX;
      traveled = tMaxX;
      tMaxX += tDeltaX;
      hitNormal = { x: -stepX, y: 0, z: 0 };
    } else if (tMaxY < tMaxZ) {
      y += stepY;
      traveled = tMaxY;
      tMaxY += tDeltaY;
      hitNormal = { x: 0, y: -stepY, z: 0 };
    } else {
      z += stepZ;
      traveled = tMaxZ;
      tMaxZ += tDeltaZ;
      hitNormal = { x: 0, y: 0, z: -stepZ };
    }
  }

  return null;
}
