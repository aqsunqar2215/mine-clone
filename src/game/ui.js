import { BLOCKS } from "./blocks.js";

const ICON_FALLBACKS = {
  grass: "/textures/block_grass.png",
  dirt: "/textures/block_dirt.png",
  stone: "/textures/block_stone.png",
  sand: "",
  water: "",
  log: "/textures/block_wood.png",
  leaves: "/textures/leaves.png",
  planks: "/textures/block_wood.png",
  crafting_table: "/textures/block_wood.png",
  stick: "",
  raw_pork: "",
  raw_beef: "",
  leather: "",
  apple: "",
  wood_sword: ""
};

function createSlotElement({ numbered = false, number = 0, onMouseDown = null } = {}) {
  const slot = document.createElement("div");
  slot.className = "slot";

  if (numbered) {
    const num = document.createElement("div");
    num.className = "slot-num";
    num.textContent = String(number);
    slot.appendChild(num);
  }

  const icon = document.createElement("div");
  icon.className = "slot-icon";
  const iconImg = document.createElement("img");
  iconImg.className = "slot-icon-img";
  iconImg.alt = "";
  icon.appendChild(iconImg);

  const name = document.createElement("div");
  name.className = "slot-name";
  name.textContent = "";

  const count = document.createElement("div");
  count.className = "slot-count";
  count.textContent = "";

  slot.append(icon, name, count);

  if (onMouseDown) {
    slot.addEventListener("mousedown", (event) => {
      event.preventDefault();
      onMouseDown(event.button);
    });
  }

  return { el: slot, iconEl: icon, iconImgEl: iconImg, nameEl: name, countEl: count };
}

function renderSlot(slotUi, data, icons) {
  const id = data?.id ?? 0;
  const count = data?.count ?? 0;
  const block = BLOCKS[id] ?? BLOCKS[0];
  let iconUrl = "";
  if (count > 0) {
    iconUrl = icons[block.key] || ICON_FALLBACKS[block.key] || "";
  }

  if (iconUrl) {
    slotUi.iconImgEl.src = iconUrl;
    slotUi.iconImgEl.style.display = "block";
    slotUi.iconEl.style.background = "";
  } else {
    slotUi.iconImgEl.removeAttribute("src");
    slotUi.iconImgEl.style.display = "none";
    slotUi.iconEl.style.background = "rgba(255,255,255,0.06)";
  }

  slotUi.nameEl.textContent = count > 0 ? block.name : "";
  slotUi.countEl.textContent = count > 0 ? String(count) : "";
}

export class HUD {
  constructor() {
    this.debugEl = document.getElementById("debug");
    this.hotbarEl = document.getElementById("hotbar");
    this.inventoryEl = document.getElementById("inventory");
    this.inventoryMainGridEl = document.getElementById("inventory-main-grid");
    this.inventoryHotbarGridEl = document.getElementById("inventory-hotbar-grid");
    this.craftGridEl = document.getElementById("craft-grid");
    this.craftResultEl = document.getElementById("craft-result");
    this.heldItemLabelEl = document.getElementById("held-item-label");
    this.instructionsEl = document.getElementById("instructions");
    this.playButton = document.getElementById("play-btn");
    this.heartsEl = document.getElementById("hearts");
    this.hungerEl = document.getElementById("hunger");
    this.craftTitleEl = document.getElementById("craft-title");
    this.craftHintEl = document.getElementById("craft-hint");

    this.icons = {};
    this.hotbarSlots = [];
    this.inventoryMainSlots = [];
    this.inventoryHotbarSlots = [];
    this.craftSlots = [];
    this.craftResultSlot = null;
    this.heartSlots = [];
    this.hungerSlots = [];
  }

  onPlay(callback) {
    this.playButton?.addEventListener("click", callback);
  }

  setInstructionsVisible(visible) {
    if (!this.instructionsEl) {
      return;
    }
    this.instructionsEl.classList.toggle("hidden", !visible);
  }

  setDebug(lines) {
    if (!this.debugEl) {
      return;
    }
    this.debugEl.innerHTML = lines.join("<br />");
  }

  setInventoryVisible(visible) {
    if (!this.inventoryEl) {
      return;
    }
    this.inventoryEl.classList.toggle("hidden", !visible);
  }

  setCrosshairVisible(visible) {
    const crosshair = document.getElementById("crosshair");
    if (!crosshair) {
      return;
    }
    crosshair.classList.toggle("hidden", !visible);
  }

  createHotbar(slotCount, icons) {
    this.icons = icons ?? {};
    this.hotbarEl.innerHTML = "";
    this.hotbarSlots = Array.from({ length: slotCount }, (_, index) => {
      const slot = createSlotElement({ numbered: true, number: index + 1 });
      this.hotbarEl.appendChild(slot.el);
      return slot;
    });
  }

  createStatusBars(heartCount, hungerCount) {
    if (this.heartsEl) {
      this.heartsEl.innerHTML = "";
      this.heartSlots = Array.from({ length: heartCount }, () => {
        const el = document.createElement("div");
        el.className = "heart empty";
        this.heartsEl.appendChild(el);
        return el;
      });
    }
    if (this.hungerEl) {
      this.hungerEl.innerHTML = "";
      this.hungerSlots = Array.from({ length: hungerCount }, () => {
        const el = document.createElement("div");
        el.className = "hunger empty";
        this.hungerEl.appendChild(el);
        return el;
      });
    }
  }

  renderStatusBars(health, maxHealth, hunger, maxHunger) {
    const heartValue = Math.max(0, Math.min(maxHealth, health));
    const hungerValue = Math.max(0, Math.min(maxHunger, hunger));
    for (let i = 0; i < this.heartSlots.length; i += 1) {
      const unit = heartValue - i * 2;
      const el = this.heartSlots[i];
      el.classList.remove("full", "half", "empty");
      if (unit >= 2) {
        el.classList.add("full");
      } else if (unit >= 1) {
        el.classList.add("half");
      } else {
        el.classList.add("empty");
      }
    }
    for (let i = 0; i < this.hungerSlots.length; i += 1) {
      const unit = hungerValue - i * 2;
      const el = this.hungerSlots[i];
      el.classList.remove("full", "half", "empty");
      if (unit >= 2) {
        el.classList.add("full");
      } else if (unit >= 1) {
        el.classList.add("half");
      } else {
        el.classList.add("empty");
      }
    }
  }

  renderHotbar(hotbarData, activeIndex) {
    for (let i = 0; i < this.hotbarSlots.length; i += 1) {
      renderSlot(this.hotbarSlots[i], hotbarData[i], this.icons);
      this.hotbarSlots[i].el.classList.toggle("active", i === activeIndex);
    }
  }

  createInventory(mainCount, hotbarCount, onMainMouseDown, onHotbarMouseDown) {
    this.inventoryMainGridEl.innerHTML = "";
    this.inventoryHotbarGridEl.innerHTML = "";

    this.inventoryMainSlots = Array.from({ length: mainCount }, (_, idx) => {
      const slot = createSlotElement({
        onMouseDown: (button) => onMainMouseDown(idx, button)
      });
      this.inventoryMainGridEl.appendChild(slot.el);
      return slot;
    });

    this.inventoryHotbarSlots = Array.from({ length: hotbarCount }, (_, idx) => {
      const slot = createSlotElement({
        onMouseDown: (button) => onHotbarMouseDown(idx, button)
      });
      this.inventoryHotbarGridEl.appendChild(slot.el);
      return slot;
    });
  }

  renderInventory(mainData, hotbarData) {
    for (let i = 0; i < this.inventoryMainSlots.length; i += 1) {
      renderSlot(this.inventoryMainSlots[i], mainData[i], this.icons);
    }
    for (let i = 0; i < this.inventoryHotbarSlots.length; i += 1) {
      renderSlot(this.inventoryHotbarSlots[i], hotbarData[i], this.icons);
    }
  }

  createCrafting(craftCount, onCraftMouseDown, onResultMouseDown) {
    this.craftGridEl.innerHTML = "";
    this.craftResultEl.innerHTML = "";

    this.craftSlots = Array.from({ length: craftCount }, (_, idx) => {
      const slot = createSlotElement({
        onMouseDown: (button) => onCraftMouseDown(idx, button)
      });
      this.craftGridEl.appendChild(slot.el);
      return slot;
    });

    this.craftResultSlot = createSlotElement({
      onMouseDown: (button) => onResultMouseDown(button)
    });
    this.craftResultEl.appendChild(this.craftResultSlot.el);
  }

  renderCrafting(craftData, resultData) {
    for (let i = 0; i < this.craftSlots.length; i += 1) {
      renderSlot(this.craftSlots[i], craftData[i], this.icons);
    }
    if (this.craftResultSlot) {
      renderSlot(this.craftResultSlot, resultData, this.icons);
    }
  }

  setCraftingAvailability(activeMask, label, hint) {
    if (Array.isArray(activeMask)) {
      for (let i = 0; i < this.craftSlots.length; i += 1) {
        this.craftSlots[i].el.classList.toggle("slot-disabled", !activeMask[i]);
      }
    }
    if (this.craftTitleEl && label) {
      this.craftTitleEl.textContent = label;
    }
    if (this.craftHintEl && hint) {
      this.craftHintEl.textContent = hint;
    }
  }

  renderHeldItem(slotData) {
    if (!this.heldItemLabelEl) {
      return;
    }
    const id = slotData?.id ?? 0;
    const count = slotData?.count ?? 0;
    if (count <= 0) {
      this.heldItemLabelEl.textContent = "Cursor: Empty";
      return;
    }
    const block = BLOCKS[id] ?? BLOCKS[0];
    this.heldItemLabelEl.textContent = `Cursor: ${block.name} x${count}`;
  }
}
