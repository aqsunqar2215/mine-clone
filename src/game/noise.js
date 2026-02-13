function fract(v) {
  return v - Math.floor(v);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function hash2(x, z, seed) {
  const h = Math.sin(x * 127.1 + z * 311.7 + seed * 0.3183) * 43758.5453;
  return fract(h);
}

function valueNoise(x, z, seed) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const x1 = x0 + 1;
  const z1 = z0 + 1;

  const tx = x - x0;
  const tz = z - z0;

  const sx = smoothstep(tx);
  const sz = smoothstep(tz);

  const n00 = hash2(x0, z0, seed);
  const n10 = hash2(x1, z0, seed);
  const n01 = hash2(x0, z1, seed);
  const n11 = hash2(x1, z1, seed);

  const nx0 = lerp(n00, n10, sx);
  const nx1 = lerp(n01, n11, sx);
  return lerp(nx0, nx1, sz);
}

export function fbm2D(x, z, seed, octaves = 5) {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;

  for (let i = 0; i < octaves; i += 1) {
    sum += valueNoise(x * freq, z * freq, seed + i * 101) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

export function terrainHeight(x, z, seed) {
  const continental = fbm2D(x * 0.0035, z * 0.0035, seed, 5);
  const hills = fbm2D(x * 0.018, z * 0.018, seed + 17, 4);
  const detail = fbm2D(x * 0.065, z * 0.065, seed + 29, 3);
  const base = 28 + continental * 24 + hills * 8 + detail * 3;
  return Math.max(4, Math.floor(base));
}

export function treeChance(x, z, seed) {
  const n = fbm2D(x * 0.09, z * 0.09, seed + 71, 2);
  return n;
}
