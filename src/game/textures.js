import * as THREE from "three";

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

function imageToSquareCanvas(image, opts = {}) {
  const targetSize = opts.targetSize ?? 64;
  const cropTopPercent = opts.cropTopPercent ?? null;
  const fitMode = opts.fitMode ?? "scale";
  const canvas = document.createElement("canvas");
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  const srcW = image.width;
  const srcH = image.height;

  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;

  if (cropTopPercent !== null) {
    sh = Math.max(1, Math.floor(srcH * cropTopPercent));
  } else if (fitMode === "crop") {
    const square = Math.min(srcW, srcH);
    sx = Math.floor((srcW - square) * 0.5);
    sy = Math.floor((srcH - square) * 0.5);
    sw = square;
    sh = square;
  } else {
    sx = 0;
    sy = 0;
    sw = srcW;
    sh = srcH;
  }

  ctx.drawImage(image, sx, sy, sw, sh, 0, 0, targetSize, targetSize);
  return canvas;
}

function textureFromImage(image, opts = {}) {
  const canvas = imageToSquareCanvas(image, opts);
  return configureTexture(new THREE.CanvasTexture(canvas));
}

function makeCanvasTexture(drawFn, size = 16) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  drawFn(ctx, size);
  return configureTexture(new THREE.CanvasTexture(canvas));
}

function deriveLeavesFromImage(image) {
  const canvas = imageToSquareCanvas(image, { targetSize: 64, fitMode: "scale" });
  const ctx = canvas.getContext("2d");
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const dark = lum * 0.45;
    d[i] = Math.max(16, Math.min(120, dark * 0.45));
    d[i + 1] = Math.max(45, Math.min(170, dark * 0.95));
    d[i + 2] = Math.max(12, Math.min(80, dark * 0.35));

    const x = ((i / 4) % canvas.width) | 0;
    const y = (((i / 4) / canvas.width) | 0);
    const noise = (x * 17 + y * 31 + x * y) % 19;
    d[i + 3] = noise < 2 ? 140 : 255;
  }

  ctx.putImageData(img, 0, 0);
  return configureTexture(new THREE.CanvasTexture(canvas));
}

function deriveGrassTopFromSide(image) {
  const canvas = imageToSquareCanvas(image, { targetSize: 64, cropTopPercent: 0.14 });
  const ctx = canvas.getContext("2d");
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const lum = (r + g + b) / 3;

    // Force a grass-top palette so brown spikes from side texture do not leak onto the top face.
    const greenBoost = g >= r + 8 ? 1.0 : 1.2;
    let rr = lum * 0.42;
    let gg = lum * 0.95 * greenBoost + 24;
    let bb = lum * 0.35;

    const x = ((i / 4) % canvas.width) | 0;
    const y = (((i / 4) / canvas.width) | 0);
    const noise = ((x * 13 + y * 17) % 9) - 4;

    d[i] = Math.max(24, Math.min(92, rr + noise * 0.8));
    d[i + 1] = Math.max(86, Math.min(190, gg + noise * 1.2));
    d[i + 2] = Math.max(18, Math.min(84, bb + noise * 0.7));
  }

  ctx.putImageData(img, 0, 0);
  return configureTexture(new THREE.CanvasTexture(canvas));
}

function sampleImageStats(image) {
  const canvas = imageToSquareCanvas(image, { targetSize: 64, fitMode: "scale" });
  const ctx = canvas.getContext("2d");
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

  const topRows = Math.max(1, Math.floor(canvas.height * 0.2));
  const bottomStart = Math.floor(canvas.height * 0.4);

  const top = { r: 0, g: 0, b: 0, n: 0 };
  const bottom = { r: 0, g: 0, b: 0, n: 0 };

  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      const i = (y * canvas.width + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      if (y < topRows) {
        top.r += r;
        top.g += g;
        top.b += b;
        top.n += 1;
      }
      if (y >= bottomStart) {
        bottom.r += r;
        bottom.g += g;
        bottom.b += b;
        bottom.n += 1;
      }
    }
  }

  if (top.n > 0) {
    top.r /= top.n;
    top.g /= top.n;
    top.b /= top.n;
  }
  if (bottom.n > 0) {
    bottom.r /= bottom.n;
    bottom.g /= bottom.n;
    bottom.b /= bottom.n;
  }

  return { top, bottom };
}

function looksLikeGrassSide(image) {
  const s = sampleImageStats(image);
  const topLooksGreen = s.top.g > s.top.r + 12 && s.top.g > s.top.b + 12;
  const bottomLooksDirt =
    s.bottom.r > s.bottom.g - 8 &&
    s.bottom.r > s.bottom.b + 10 &&
    s.bottom.g > s.bottom.b;
  return topLooksGreen && bottomLooksDirt;
}

function looksLikeWood(image) {
  const s = sampleImageStats(image);
  const topNotGreen = s.top.g < s.top.r + 10;
  const bottomBrownish =
    s.bottom.r >= s.bottom.g - 8 &&
    s.bottom.g > s.bottom.b + 8 &&
    s.bottom.r > s.bottom.b + 14;
  return topNotGreen && bottomBrownish && !looksLikeGrassSide(image);
}

function fallbackWoodTexture() {
  return makeCanvasTexture((ctx, size) => {
    ctx.fillStyle = "#8f744f";
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 2) {
      const v = (x * 37) % 7;
      if (v < 2) ctx.fillStyle = "#5a472f";
      else if (v < 4) ctx.fillStyle = "#7a6343";
      else ctx.fillStyle = "#a38458";
      ctx.fillRect(x, 0, 1, size);
    }
    for (let y = 0; y < size; y += 3) {
      const tone = y % 2 ? "#6a5438" : "#8a704d";
      ctx.fillStyle = tone;
      ctx.fillRect(0, y, size, 1);
    }
  });
}

function derivePlanksTexture(baseTexture) {
  const source = baseTexture?.image;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (source) {
    ctx.drawImage(source, 0, 0, 64, 64);
  } else {
    ctx.fillStyle = "#9b7a52";
    ctx.fillRect(0, 0, 64, 64);
  }
  for (let y = 0; y < 64; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? "rgba(40,20,6,0.45)" : "rgba(255,240,210,0.16)";
    ctx.fillRect(0, y, 64, 1);
  }
  for (let x = 0; x < 64; x += 16) {
    ctx.fillStyle = "rgba(25,15,8,0.24)";
    ctx.fillRect(x, 0, 1, 64);
  }
  return configureTexture(new THREE.CanvasTexture(canvas));
}

function deriveCraftingTableTexture(planksTexture) {
  const source = planksTexture?.image;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (source) {
    ctx.drawImage(source, 0, 0, 64, 64);
  } else {
    ctx.fillStyle = "#8f6e46";
    ctx.fillRect(0, 0, 64, 64);
  }
  ctx.strokeStyle = "rgba(25,12,4,0.75)";
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 60, 60);
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, 44, 44);
  ctx.beginPath();
  ctx.moveTo(32, 10);
  ctx.lineTo(32, 54);
  ctx.moveTo(10, 32);
  ctx.lineTo(54, 32);
  ctx.stroke();
  return configureTexture(new THREE.CanvasTexture(canvas));
}

function makeStickIcon() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 64, 64);
  ctx.translate(18, 50);
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = "#8d6c43";
  ctx.fillRect(0, 0, 8, 36);
  ctx.fillStyle = "#6f5131";
  ctx.fillRect(0, 0, 8, 4);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return canvas.toDataURL("image/png");
}

function makeAppleIcon() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, 64, 64);
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = "#d64545";
  ctx.beginPath();
  ctx.arc(32, 34, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#b52d2d";
  ctx.beginPath();
  ctx.arc(26, 30, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#5f3b1c";
  ctx.fillRect(30, 12, 4, 8);
  ctx.fillStyle = "#4aa94a";
  ctx.beginPath();
  ctx.ellipse(38, 16, 8, 4, -0.5, 0, Math.PI * 2);
  ctx.fill();
  return canvas.toDataURL("image/png");
}

function makeMeatIcon(primary, secondary) {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.ellipse(32, 34, 18, 12, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = secondary;
  ctx.beginPath();
  ctx.ellipse(28, 30, 9, 6, 0.3, 0, Math.PI * 2);
  ctx.fill();
  return canvas.toDataURL("image/png");
}

function makeLeatherIcon() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = "#8a5b32";
  ctx.fillRect(14, 18, 36, 28);
  ctx.fillStyle = "#6f4525";
  ctx.fillRect(18, 22, 28, 20);
  return canvas.toDataURL("image/png");
}

function makeSwordIcon() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 64, 64);
  ctx.translate(16, 50);
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = "#d9d9d9";
  ctx.fillRect(20, -36, 6, 36);
  ctx.fillStyle = "#bdbdbd";
  ctx.fillRect(20, -36, 6, 6);
  ctx.fillStyle = "#8a5b32";
  ctx.fillRect(17, -4, 12, 6);
  ctx.fillStyle = "#6f4525";
  ctx.fillRect(21, 2, 4, 10);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return canvas.toDataURL("image/png");
}

function fallbackGrassTexture() {
  return makeCanvasTexture((ctx, size) => {
    ctx.fillStyle = "#7dbd4c";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#66a63d";
    for (let x = 0; x < size; x += 2) {
      ctx.fillRect(x, 0, 1, 3);
    }
    ctx.fillStyle = "#7b5636";
    ctx.fillRect(0, 3, size, size - 3);
    for (let i = 0; i < 34; i += 1) {
      const x = Math.floor(Math.random() * size);
      const y = 3 + Math.floor(Math.random() * (size - 3));
      ctx.fillStyle = i % 6 === 0 ? "#8a8a8a" : i % 2 ? "#8a613f" : "#6b4a31";
      ctx.fillRect(x, y, 1, 1);
    }
  });
}

function fallbackDirtTexture() {
  return makeCanvasTexture((ctx, size) => {
    ctx.fillStyle = "#8f6643";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 52; i += 1) {
      const x = Math.floor(Math.random() * size);
      const y = Math.floor(Math.random() * size);
      ctx.fillStyle = i % 7 === 0 ? "#8a8a8a" : i % 2 ? "#765033" : "#b4875f";
      ctx.fillRect(x, y, 1, 1);
    }
  });
}

function fallbackStoneTexture() {
  return makeCanvasTexture((ctx, size) => {
    ctx.fillStyle = "#8a8e92";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 60; i += 1) {
      const x = Math.floor(Math.random() * size);
      const y = Math.floor(Math.random() * size);
      const tone = i % 3 === 0 ? "#6e7075" : i % 2 ? "#9a9fa5" : "#7b7f84";
      ctx.fillStyle = tone;
      ctx.fillRect(x, y, 1, 1);
    }
  });
}

function fallbackSandTexture() {
  return makeCanvasTexture((ctx, size) => {
    ctx.fillStyle = "#d9c07a";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 50; i += 1) {
      const x = Math.floor(Math.random() * size);
      const y = Math.floor(Math.random() * size);
      const tone = i % 2 ? "#e5d092" : "#c9b06b";
      ctx.fillStyle = tone;
      ctx.fillRect(x, y, 1, 1);
    }
  });
}

function fallbackWaterTexture() {
  return makeCanvasTexture((ctx, size) => {
    ctx.fillStyle = "#2f6cc6";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 40; i += 1) {
      const x = Math.floor(Math.random() * size);
      const y = Math.floor(Math.random() * size);
      const tone = i % 2 ? "rgba(120,175,255,0.5)" : "rgba(30,80,160,0.5)";
      ctx.fillStyle = tone;
      ctx.fillRect(x, y, 1, 1);
    }
  });
}

function fallbackLeavesTexture() {
  return makeCanvasTexture((ctx, size) => {
    ctx.fillStyle = "#21480f";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 80; i += 1) {
      const x = Math.floor(Math.random() * size);
      const y = Math.floor(Math.random() * size);
      const pick = i % 3;
      ctx.fillStyle = pick === 0 ? "#2f6215" : pick === 1 ? "#3f7b1f" : "#1a3a0d";
      ctx.fillRect(x, y, 1, 1);
    }
  });
}

function toIcon(texture) {
  const canvas = texture.image;
  if (!canvas) {
    return "";
  }
  if (canvas instanceof HTMLCanvasElement) {
    return canvas.toDataURL("image/png");
  }
  const icon = document.createElement("canvas");
  icon.width = canvas.width;
  icon.height = canvas.height;
  icon.getContext("2d").drawImage(canvas, 0, 0);
  return icon.toDataURL("image/png");
}

async function tryLoadTexture(paths) {
  const loader = new THREE.TextureLoader();
  const versionTag = "threecraft_tex_v7";
  for (const path of paths) {
    try {
      const url = path.includes("?") ? `${path}&v=${versionTag}` : `${path}?v=${versionTag}`;
      const texture = await loader.loadAsync(url);
      return textureFromImage(texture.image, { fitMode: "scale" });
    } catch {
      // Try next candidate.
    }
  }
  return null;
}

export async function loadTextureSet() {
  const woodPaths = [
    "/textures/block_wood.png",
    "/textures/wood.png",
    "/textures/log.png",
    "/textures/block_log.png",
    "/textures/texture1.png",
    "/textures/1.png"
  ];
  const grassSidePaths = ["/textures/block_grass.png", "/textures/grass_side.png", "/textures/grass.png", "/textures/texture2.png", "/textures/2.png"];
  const grassTopPaths = ["/textures/block_grass_top.png", "/textures/grass_top.png", "/textures/grasstop.png"];
  const dirtPaths = ["/textures/block_dirt.png", "/textures/dirt.png", "/textures/texture3.png", "/textures/3.png"];
  const stonePaths = ["/textures/block_stone.png", "/textures/stone.png"];
  const leavesPaths = [
    "/textures/block_leaves.png",
    "/textures/leaves.png",
    "/textures/leaf.png",
    "/textures/block_leaf.png",
    "/textures/texture4.png",
    "/textures/4.png"
  ];

  const [wood, grassSide, grassTopDirect, dirt, stone, leaves] = await Promise.all([
    tryLoadTexture(woodPaths),
    tryLoadTexture(grassSidePaths),
    tryLoadTexture(grassTopPaths),
    tryLoadTexture(dirtPaths),
    tryLoadTexture(stonePaths),
    tryLoadTexture(leavesPaths)
  ]);

  let resolvedWood = wood;
  let resolvedGrassSide = grassSide;

  if (resolvedWood?.image && resolvedGrassSide?.image) {
    const woodLooksGrass = looksLikeGrassSide(resolvedWood.image);
    const grassLooksWood = looksLikeWood(resolvedGrassSide.image);
    if (woodLooksGrass && grassLooksWood) {
      const tmp = resolvedWood;
      resolvedWood = resolvedGrassSide;
      resolvedGrassSide = tmp;
    }
  }

  let grassTop = grassTopDirect;
  if (!grassTop && resolvedGrassSide?.image) {
    grassTop = deriveGrassTopFromSide(resolvedGrassSide.image);
  }

  const resolved = {
    wood: resolvedWood ?? fallbackWoodTexture(),
    grassSide: resolvedGrassSide ?? fallbackGrassTexture(),
    grassTop: grassTop ?? makeCanvasTexture((ctx, size) => {
      ctx.fillStyle = "#6fb649";
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = "#80cb5a";
      for (let i = 0; i < 34; i += 1) {
        const x = Math.floor(Math.random() * size);
        const y = Math.floor(Math.random() * size);
        ctx.fillRect(x, y, 1, 1);
      }
    }),
    dirt: dirt ?? fallbackDirtTexture(),
    stone: stone ?? fallbackStoneTexture(),
    sand: fallbackSandTexture(),
    water: fallbackWaterTexture(),
    leaves: leaves ?? (resolvedGrassSide?.image ? deriveLeavesFromImage(resolvedGrassSide.image) : fallbackLeavesTexture())
  };
  const planks = derivePlanksTexture(resolved.wood);
  const craftingTable = deriveCraftingTableTexture(planks);

  return {
    textures: {
      ...resolved,
      planks,
      craftingTable
    },
    icons: {
      wood: toIcon(resolved.wood),
      log: toIcon(resolved.wood),
      grass: toIcon(resolved.grassSide),
      dirt: toIcon(resolved.dirt),
      stone: toIcon(resolved.stone),
      sand: toIcon(resolved.sand),
      water: toIcon(resolved.water),
      leaves: toIcon(resolved.leaves),
      planks: toIcon(planks),
      crafting_table: toIcon(craftingTable),
      stick: makeStickIcon(),
      raw_pork: makeMeatIcon("#e08a9a", "#f2b6c2"),
      raw_beef: makeMeatIcon("#a33a3a", "#d06a6a"),
      leather: makeLeatherIcon(),
      apple: makeAppleIcon(),
      wood_sword: makeSwordIcon()
    }
  };
}

export function createMaterials(textureSet) {
  return {
    grassSide: new THREE.MeshLambertMaterial({ map: textureSet.grassSide }),
    grassTop: new THREE.MeshLambertMaterial({ map: textureSet.grassTop }),
    dirt: new THREE.MeshLambertMaterial({ map: textureSet.dirt }),
    stone: new THREE.MeshLambertMaterial({ map: textureSet.stone }),
    sand: new THREE.MeshLambertMaterial({ map: textureSet.sand }),
    water: new THREE.MeshLambertMaterial({
      map: textureSet.water,
      transparent: true,
      opacity: 0.7,
      depthWrite: false
    }),
    wood: new THREE.MeshLambertMaterial({ map: textureSet.wood }),
    planks: new THREE.MeshLambertMaterial({ map: textureSet.planks }),
    craftingTable: new THREE.MeshLambertMaterial({ map: textureSet.craftingTable }),
    leaves: new THREE.MeshLambertMaterial({
      map: textureSet.leaves,
      transparent: true,
      alphaTest: 0.35
    })
  };
}
