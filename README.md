# ThreeCraft (Minecraft-Style Clone in Three.js)

A detailed Minecraft-inspired voxel sandbox built with Three.js:

- First-person pointer-lock camera and mouse look
- Minecraft-like movement: walk, sprint, jump, gravity
- Voxel collisions with player AABB
- Procedural terrain with chunk streaming
- Tree generation
- Passive mobs (pig and cow) with wandering AI
- Face-culled chunk meshing for performance
- Break/place blocks with raycast targeting
- Hotbar with 1-9 selection
- Day/night lighting cycle
- Local save for all player block edits

## Run

```bash
npm install
npm run dev
```

Then open the local URL shown by Vite.

## Controls

- Click / Play button: lock mouse
- `WASD`: move
- `Space`: jump
- `Ctrl`: sprint
- Hold left mouse: break block (with progress)
- Right mouse: place selected block
- `1..9`: select hotbar slot

## Your Uploaded Textures

Put your 3 textures into:

`public/textures/`

Use names:

- `block_wood.png`
- `block_grass.png` (grass side)
- `block_dirt.png`
- `block_leaves.png`
- `mob_pig.png` (optional)
- `mob_cow.png` (optional)

Optional:

- `block_grass_top.png`

Alternative filenames are also supported (see `public/textures/README.txt`).

If a texture is missing, the game falls back to procedural pixel textures.
