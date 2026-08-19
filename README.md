# Clockwork Garden Defense

A **3D isometric twin-stick shooter** built in **Three.js**. You are a clockwork gardener defending the last **Primal Chrono-Seedling** from cog-beetle swarms.

Core hook: **rewind the last two seconds** — revert HP, position, and hazards.

## How to run

```bash
cd /home/ubuntu/threejs_clockworkgardendefense
chmod +x start.sh
./start.sh
```

Then open http://127.0.0.1:8765 in a browser. ES modules and textures will **not** load from `file://`.

Equivalent:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

## Controls

| Input | Action |
|---|---|
| `W A S D` / arrows | Move (isometric) |
| Mouse | Aim |
| **L-Click** (hold) | Dual Gatling Seeders |
| `Space` | Temporal Rewind (last 2.0s, 3 charges) |
| `Q` | Chrono-Mortar |
| `E` | Bramble Barrier |
| `Enter` | Start / defend again |

## How to play

Survive **20 waves**. Cog-bees and brutes path toward the seedling; the **Goliath Cog-Beetle** arrives on waves 8, 16 and 20.

- **Aether Shield** absorbs hits before Health. It regenerates slowly.
- **Steam Pressure** builds as you fire. At 80% you enter **Overclock** (rate of fire + move speed).
- **Barrel Heat** climbs while the gatlings spin; too hot and they stutter.
- **Combo** grows with each kill and decays if you stop. Combo 8+ starts **Frenzy**.
- **Temporal Rewind** restores your HP, shield, position, seedling HP, and enemy placement from two seconds ago. An echo snapshot marks that moment on the floor.
- You have **3 lives**. If you or the seedling drop to 0 HP, a life is spent and the grove is restored.

## HUD (matches the design mockup)

- Top left: gear portrait, Health / Aether Shield / Steam Pressure, lives, scrap & nectar
- Top center: **CLOCKWORK GARDEN DEFENSE** · wave · objective · time
- Top right: total score, high score, combo & frenzy
- Bottom left: Dual Gatling Seeders, barrel heat, Chrono-Mortar, Bramble Barrier
- Bottom center: **TEMPORAL REWIND** timeline, charges, Space / L2 ready pill
- Bottom right: Sector Radar (50m) with N/E/S/W compass
