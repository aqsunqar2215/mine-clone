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
  ITEM_WOOD_SWORD
} from "./constants.js";

export const BLOCKS = {
  [BLOCK_AIR]: {
    id: BLOCK_AIR,
    key: "air",
    name: "Air",
    solid: false,
    opaque: false
  },
  [BLOCK_GRASS]: {
    id: BLOCK_GRASS,
    key: "grass",
    name: "Grass",
    solid: true,
    opaque: true,
    placeable: true
  },
  [BLOCK_DIRT]: {
    id: BLOCK_DIRT,
    key: "dirt",
    name: "Dirt",
    solid: true,
    opaque: true,
    placeable: true
  },
  [BLOCK_LOG]: {
    id: BLOCK_LOG,
    key: "log",
    name: "Log",
    solid: true,
    opaque: true,
    placeable: true
  },
  [BLOCK_LEAVES]: {
    id: BLOCK_LEAVES,
    key: "leaves",
    name: "Leaves",
    solid: true,
    opaque: false,
    placeable: true
  },
  [BLOCK_PLANKS]: {
    id: BLOCK_PLANKS,
    key: "planks",
    name: "Planks",
    solid: true,
    opaque: true,
    placeable: true
  },
  [BLOCK_CRAFTING_TABLE]: {
    id: BLOCK_CRAFTING_TABLE,
    key: "crafting_table",
    name: "Craft Table",
    solid: true,
    opaque: true,
    placeable: true
  },
  [BLOCK_STONE]: {
    id: BLOCK_STONE,
    key: "stone",
    name: "Stone",
    solid: true,
    opaque: true,
    placeable: true
  },
  [BLOCK_SAND]: {
    id: BLOCK_SAND,
    key: "sand",
    name: "Sand",
    solid: true,
    opaque: true,
    placeable: true
  },
  [BLOCK_WATER]: {
    id: BLOCK_WATER,
    key: "water",
    name: "Water",
    solid: false,
    opaque: false,
    placeable: false
  },
  [ITEM_STICK]: {
    id: ITEM_STICK,
    key: "stick",
    name: "Stick",
    solid: false,
    opaque: false,
    placeable: false
  },
  [ITEM_RAW_PORK]: {
    id: ITEM_RAW_PORK,
    key: "raw_pork",
    name: "Raw Pork",
    solid: false,
    opaque: false,
    placeable: false
  },
  [ITEM_RAW_BEEF]: {
    id: ITEM_RAW_BEEF,
    key: "raw_beef",
    name: "Raw Beef",
    solid: false,
    opaque: false,
    placeable: false
  },
  [ITEM_LEATHER]: {
    id: ITEM_LEATHER,
    key: "leather",
    name: "Leather",
    solid: false,
    opaque: false,
    placeable: false
  },
  [ITEM_APPLE]: {
    id: ITEM_APPLE,
    key: "apple",
    name: "Apple",
    solid: false,
    opaque: false,
    placeable: false
  },
  [ITEM_WOOD_SWORD]: {
    id: ITEM_WOOD_SWORD,
    key: "wood_sword",
    name: "Wood Sword",
    solid: false,
    opaque: false,
    placeable: false
  }
};

export function isSolid(blockId) {
  return Boolean(BLOCKS[blockId]?.solid);
}

export function isOpaque(blockId) {
  return Boolean(BLOCKS[blockId]?.opaque);
}

export function blockName(blockId) {
  return BLOCKS[blockId]?.name ?? "Unknown";
}

export function isPlaceable(blockId) {
  return Boolean(BLOCKS[blockId]?.placeable);
}
