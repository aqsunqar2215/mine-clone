import * as THREE from "three";
import {
  ACCELERATION,
  AIR_CONTROL,
  BLOCK_AIR,
  FRICTION,
  GRAVITY,
  JUMP_SPEED,
  MAX_PITCH,
  MOUSE_SENSITIVITY,
  PLAYER_EYE_HEIGHT,
  PLAYER_HEIGHT,
  PLAYER_WIDTH,
  SPRINT_SPEED,
  WALK_SPEED
} from "./constants.js";
import { isSolid } from "./blocks.js";

function moveToward(current, target, maxDelta) {
  if (Math.abs(target - current) <= maxDelta) {
    return target;
  }
  return current + Math.sign(target - current) * maxDelta;
}

export class PlayerController {
  constructor(camera, canvas, world) {
    this.camera = camera;
    this.canvas = canvas;
    this.world = world;

    this.pitchObject = new THREE.Object3D();
    this.yawObject = new THREE.Object3D();
    this.pitchObject.position.set(0, PLAYER_EYE_HEIGHT, 0);
    this.pitchObject.add(camera);
    this.camera.position.set(0, 0, 0);
    this.yawObject.add(this.pitchObject);

    this.velocity = new THREE.Vector3();
    this._eyePosition = new THREE.Vector3();
    this.keys = new Set();
    this.onGround = false;
    this.isLocked = false;

    this.bindInput();
  }

  bindInput() {
    document.addEventListener("keydown", (event) => {
      this.keys.add(event.code);
    });

    document.addEventListener("keyup", (event) => {
      this.keys.delete(event.code);
    });

    document.addEventListener("mousemove", (event) => {
      if (!this.isLocked) {
        return;
      }
      this.yawObject.rotation.y -= event.movementX * MOUSE_SENSITIVITY;
      this.pitchObject.rotation.x -= event.movementY * MOUSE_SENSITIVITY;
      this.pitchObject.rotation.x = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitchObject.rotation.x));
    });

    document.addEventListener("pointerlockchange", () => {
      this.isLocked = document.pointerLockElement === this.canvas;
    });

    window.addEventListener("blur", () => {
      this.keys.clear();
    });
  }

  lock() {
    this.canvas.requestPointerLock();
  }

  attachToScene(scene) {
    scene.add(this.yawObject);
  }

  setSpawn(x, y, z) {
    this.yawObject.position.set(x, y, z);
  }

  get position() {
    return this.yawObject.position;
  }

  get eyePosition() {
    return this.camera.getWorldPosition(this._eyePosition);
  }

  getLookDirection() {
    const dir = new THREE.Vector3(0, 0, -1);
    dir.applyQuaternion(this.camera.getWorldQuaternion(new THREE.Quaternion()));
    return dir.normalize();
  }

  update(dt) {
    const forward = (this.keys.has("KeyW") ? 1 : 0) - (this.keys.has("KeyS") ? 1 : 0);
    const strafe = (this.keys.has("KeyD") ? 1 : 0) - (this.keys.has("KeyA") ? 1 : 0);
    const sprint = this.keys.has("ControlLeft") || this.keys.has("ControlRight");

    let inputX = strafe;
    let inputZ = forward;
    const length = Math.hypot(inputX, inputZ);
    if (length > 0) {
      inputX /= length;
      inputZ /= length;
    }

    const yaw = this.yawObject.rotation.y;
    const worldX = inputX * Math.cos(yaw) + inputZ * -Math.sin(yaw);
    const worldZ = inputX * -Math.sin(yaw) + inputZ * -Math.cos(yaw);

    const speed = sprint ? SPRINT_SPEED : WALK_SPEED;
    const targetVx = worldX * speed;
    const targetVz = worldZ * speed;

    const control = this.onGround ? 1 : AIR_CONTROL;
    this.velocity.x = moveToward(this.velocity.x, targetVx, ACCELERATION * control * dt);
    this.velocity.z = moveToward(this.velocity.z, targetVz, ACCELERATION * control * dt);

    if (this.onGround && length === 0) {
      this.velocity.x = moveToward(this.velocity.x, 0, FRICTION * dt);
      this.velocity.z = moveToward(this.velocity.z, 0, FRICTION * dt);
    }

    if (this.onGround && this.keys.has("Space")) {
      this.velocity.y = JUMP_SPEED;
      this.onGround = false;
    }

    this.velocity.y -= GRAVITY * dt;
    if (this.velocity.y < -60) {
      this.velocity.y = -60;
    }

    this.moveAxis("x", this.velocity.x * dt);
    this.moveAxis("z", this.velocity.z * dt);
    this.onGround = false;
    this.moveAxis("y", this.velocity.y * dt);
    this.resolvePenetration3D();
  }

  moveAxis(axis, amount) {
    if (amount === 0) {
      return;
    }
    const maxStep = 0.02;
    const steps = Math.max(1, Math.ceil(Math.abs(amount) / maxStep));
    const delta = amount / steps;

    for (let i = 0; i < steps; i += 1) {
      const nextX = axis === "x" ? this.position.x + delta : this.position.x;
      const nextY = axis === "y" ? this.position.y + delta : this.position.y;
      const nextZ = axis === "z" ? this.position.z + delta : this.position.z;

      if (this.collidesAt(nextX, nextY, nextZ)) {
        if (axis === "y" && delta < 0) {
          this.onGround = true;
        }
        if (axis === "x") {
          this.velocity.x = 0;
        } else if (axis === "y") {
          this.velocity.y = 0;
        } else {
          this.velocity.z = 0;
        }
        break;
      }

      if (axis === "x") {
        this.position.x = nextX;
      } else if (axis === "y") {
        this.position.y = nextY;
      } else {
        this.position.z = nextZ;
      }
    }
  }

  collidesAt(x, y, z) {
    const skin = 0.001;
    const minX = x - PLAYER_WIDTH / 2 + skin;
    const maxX = x + PLAYER_WIDTH / 2 - skin;
    const minY = y + skin;
    const maxY = y + PLAYER_HEIGHT - skin;
    const minZ = z - PLAYER_WIDTH / 2 + skin;
    const maxZ = z + PLAYER_WIDTH / 2 - skin;

    const x0 = Math.floor(minX);
    const x1 = Math.floor(maxX - 1e-6);
    const y0 = Math.floor(minY);
    const y1 = Math.floor(maxY - 1e-6);
    const z0 = Math.floor(minZ);
    const z1 = Math.floor(maxZ - 1e-6);

    for (let by = y0; by <= y1; by += 1) {
      for (let bz = z0; bz <= z1; bz += 1) {
        for (let bx = x0; bx <= x1; bx += 1) {
          if (isSolid(this.world.getBlock(bx, by, bz, true))) {
            return true;
          }
        }
      }
    }
    return false;
  }

  resolvePenetration3D() {
    const px = this.position.x;
    const py = this.position.y;
    const pz = this.position.z;

    const eyeBlock = this.world.getBlock(
      Math.floor(this.eyePosition.x),
      Math.floor(this.eyePosition.y),
      Math.floor(this.eyePosition.z),
      true
    );
    const isStuck = this.collidesAt(px, py, pz) || eyeBlock !== BLOCK_AIR;
    if (!isStuck) {
      return;
    }

    let best = null;
    let bestDistSq = Infinity;

    const maxRadius = 0.8;
    const step = 0.05;
    for (let y = 0; y <= 1.2; y += step) {
      for (let x = -maxRadius; x <= maxRadius; x += step) {
        for (let z = -maxRadius; z <= maxRadius; z += step) {
          const nx = px + x;
          const ny = py + y;
          const nz = pz + z;
          if (this.collidesAt(nx, ny, nz)) {
            continue;
          }
          const d2 = x * x + y * y + z * z;
          if (d2 < bestDistSq) {
            bestDistSq = d2;
            best = { x: nx, y: ny, z: nz, oy: y };
          }
        }
      }
    }

    if (best) {
      this.position.set(best.x, best.y, best.z);
      if (best.oy > 0.001 && this.velocity.y < 0) {
        this.velocity.y = 0;
      }
      return;
    }

    for (let i = 0; i < 220; i += 1) {
      this.position.y += 0.01;
      if (!this.collidesAt(this.position.x, this.position.y, this.position.z)) {
        if (this.velocity.y < 0) {
          this.velocity.y = 0;
        }
        return;
      }
    }
  }
}
