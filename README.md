# ❄ Snow Valley — Solo Survival

A playable 3D solo survival game set in a snowbound mountain village. Third-person exploration, seasons, hunting, farming and shepherding — fully in the browser, with no build step and no internet connection required at runtime.

Built with Three.js (vendored locally), plain JavaScript modules and CSS. Inspired by the snow-covered Hunza-style valley in the photos you supplied (those images are **not** bundled in this repo).

## Description

Snow Valley is a solo, third-person 3D survival game set in a snowbound mountain village inspired by the Hunza valley. You explore a winter village, keep your hunger and warmth alive, hunt ibex on the slopes and birds overhead, then switch to summer to plant and harvest wheat. A flock of sheep can be called and sheared for wool.

The game also includes a PUBG-style soldier with a freely aimed scoped rifle, aim-down-sights zoom, target locking, sit/prone stances with stealth hunting, a day/night cycle, objectives, an inventory, a minimap and automatic local saving. It runs entirely in the browser with no backend or database.


## Mobile

On phones/tablets, touch controls appear automatically: a virtual joystick for movement, drag the right side of the screen to look/aim, and buttons for **FIRE**, **SCOPE**, **TARGET**, **RELOAD**, **JUMP**, **USE**, **SIT** and **LIE**. Hold FIRE for repeated shots.

## Run it

Or play the hosted version on GitHub Pages: **https://mubashir-ehsan.github.io/snow_valley/**

To run locally:

```bash
cd "/Users/macbook/Documents/Default Project/snow-valley"
./start.sh
```

Then open **http://localhost:8123** and press **New Game**.

`start.sh` is just a static file server:

```bash
python3 -m http.server 8123 --bind 127.0.0.1
```

A local server is required because the game uses ES modules (`file://` will not work). Any static server works (`npx serve`, nginx, etc.).

**Recommended:** desktop Chrome / Edge / Safari with a mouse. Click the world to capture the mouse; press `Esc` to release it and pause.

## What you can do

| Feature | How |
|---|---|
| Explore the valley | `W A S D` to move, mouse to look, `Shift` to sprint, `Space` to jump |
| Hunt ibex | Ibex roam the mountain slopes. Aim with the crosshair and left-click to fire the scoped rifle; press `R` to reload. When one drops, walk up and press `E` to skin it (+2 raw meat, +1 pelt). |
| Hunt birds | Birds circle above the village. Shoot one for +1 raw meat. Hitscan fire with a tracer and impact puff registers reliably at any frame rate. |
| Target select | Scroll the mouse wheel or press `Tab` to lock the nearest ibex/bird. A marker shows the locked target and the rifle auto-aims at it; `X` clears the lock. Mouse look is free vertically. |
| Scope zoom | Hold right mouse or press `V` to aim down sights: 2× zoom, mil-dot scope overlay and reduced recoil. You move slower while scoped, and can shoot from any stance. |
| Sit / lie down | Press `C` to sit or `Z` to lie prone. Prone movement is a slow crawl, but ibex only flee within 9m instead of 22m — much easier to hunt. You can shoot from both stances. |
| Cook & eat | Raw meat can be cooked on the campfire (`E` nearby, up to 2 at a time). Press `F` to eat cooked meat, grain, or (riskily) raw meat. |
| Farm in summer | Press `T` to switch from winter to summer. Walk to the field plots east of the village and press `E` to plant wheat (1 seed). It ripens in ~42 seconds — press `E` again to harvest (+3 grain, +1 seed). Fields are frozen in winter. |
| Shepherd the flock | Five sheep live in the pen west of the village. Press `G` and they follow you for 30 seconds. Press `E` near one to shear it (+2 wool); wool regrows after ~70 seconds. |
| Survive | Hunger drains steadily. Winter drains warmth; standing near the campfire restores it, and night is colder. Running out of either costs health. Passing out respawns you by the fire. |
| Track progress | Six objectives in the HUD, day/night clock, temperature, inventory counts and a live minimap. Progress auto-saves to `localStorage` every 20 seconds; **Continue** on the title screen restores it. |

## Controls

| Key | Action |
|---|---|
| `W A S D` | Move |
| Mouse | Look around |
| Left click | Fire rifle |
| `Shift` | Sprint |
| `Space` | Jump |
| `E` | Interact (cook, plant, harvest, skin, shear) |
| `F` | Eat |
| `T` | Toggle winter / summer |
| `G` | Call the flock |
| `R` | Reload rifle |
| Right mouse / `V` | Aim down sights (scope) |
| Mouse wheel / `Tab` | Cycle locked target |
| `X` | Clear locked target |
| `C` | Sit / stand |
| `Z` | Lie down / stand |
| `H` | Help panel |
| `M` | Mute / unmute |
| `Esc` | Release mouse / pause |

## Visuals & combat

- The survivor is a **PUBG-style operator**: military helmet with chin strap, face mask, olive tactical vest with pouches, field shirt, cargo trousers with knee pads, combat boots, gloves and a backpack. An assault rifle is held at the ready.
- PBR materials (metallic scope, wood stock, rough fabric) plus ACES tone mapping, bump-mapped terrain, soft contact shadows, round snowflakes and softened sun shadows give a more realistic look.
- The rifle is a standalone 3D object that follows your mouse aim freely, independent of the character body. It uses hitscan fire with a tracer line, muzzle flash, recoil and impact puff. Magazine holds 30 rounds; press `R` to reload from reserve ammo.

## Blender 3D models

The game ships with detailed GLB models (survivor, ibex, sheep, bird, snow pine, village house) that replace the simpler procedural shapes at load time. They are generated with Blender:

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b -P tools/build_models.py
```

That writes `assets/models/*.glb`. The script is idempotent — it clears the scene and rebuilds every model. If any GLB is missing, the game silently keeps the built-in procedural version, so it stays playable.

### Control Blender from chat (MCP)

Blender is connected to OpenCode through a tiny local bridge:

- Blender side: `tools/blender_socket.py` listens on `127.0.0.1:9876`
- Chat side: `tools/blender_mcp_server.py` exposes MCP tools over stdio
- Registered globally in `~/.config/opencode/opencode.json` as the `blender` server

Start the Blender side when needed (it must stay running):

```bash
./tools/start_blender_bridge.sh
```

Available tools: `blender_execute_blender_code`, `blender_get_scene_info`, `blender_get_object_info`, `blender_export_glb`.

## Project layout

```
snow-valley/
├── index.html          title screen, HUD, pause/death overlays
├── css/style.css       all UI styling (glass panels, bars, toasts, minimap)
├── assets/models/      GLB models exported from Blender
├── tools/build_models.py   headless Blender model generator
├── js/
│   ├── game.js         main loop, input, physics, survival, shooting, save/load
│   ├── world.js        terrain, mountains, village, trees, campfire, sky, snow, lighting
│   ├── player.js       low-poly character model and walk animation
│   ├── entities.js     ibex herd, birds and sheep flocks
│   ├── farming.js      field plots, growth stages and interactions
│   ├── hud.js          vitals, objectives, inventory, toasts, minimap
│   ├── audio.js        synthesized wind and sound effects (Web Audio)
│   └── util.js         noise, math and segment collision helper
├── vendor/three.module.js, GLTFLoader.js, utils/   Three.js r160 (offline)
├── start.sh            one-command static server
└── README.md
```

## Tools Used

| Purpose | Tool / technology |
|---|---|
| Game platform | HTML5, CSS3, JavaScript ES modules |
| 3D engine / rendering | Three.js r160, WebGL, shaders, instanced meshes |
| 3D modelling | Blender 4.5.17 (headless Python/bpy scripts) |
| Model format | glTF / GLB, loaded with GLTFLoader |
| Audio | Web Audio API (procedurally synthesized SFX, no audio files) |
| UI / HUD | HTML + CSS (glass panels, scope overlay, toasts), Canvas 2D minimap |
| Textures | Procedural Canvas textures (snow sprite, terrain bump map) |
| Saving | Browser `localStorage` |
| Local server | Python `http.server` (`./start.sh`) |
| Hosting / CI | GitHub, GitHub Pages, GitHub Actions |
| Version control | Git / GitHub |
| Blender automation from chat | Local MCP bridge (Python socket + stdio MCP server) |

No game engine such as Unity or Unreal is used, and there is no server-side database.

## HTML5 / platform submission

Snow Valley is a static HTML5/WebGL game. For platform forms, select **HTML5** as the technology and **Externally hosted (iframe)** as the hosting method.

A **CrazyGames HTML5 SDK v3** adapter is included at `js/crazygames.js`. The SDK script is loaded in `index.html`, `init()` is awaited, and only documented v3 methods are used: `game.loadingStart()`, `game.loadingStop()`, `game.gameplayStart()`, `game.gameplayStop()`, `game.happytime()` and `game.reportGameCompletedPercentage()`. It respects `muteAudio` and is a no-op unless the environment is `local` or `crazygames`. Embed with:

```html
<iframe src="https://<your-host>/snow-valley/" allow="pointer-lock; fullscreen" allowfullscreen></iframe>
```

## Notes

- No external network calls at runtime — Three.js is vendored in `vendor/`.
- The environment is procedurally generated (deterministic noise terrain), so no asset downloads are needed.
- Sound is synthesized with Web Audio; the browser only enables it after your first click.
- For debugging, `window.__snowValley` exposes the game state and managers in DevTools.

## Quality pass (post-review)

After platform feedback, the following quality fixes were made:

- Fixed house gable walls (no more black roof openings)
- Cleared the spawn/camera lane and limited near-village tree scale
- Compact HUD layout for CrazyGames iframe sizes (907×510, 800×450)
- CrazyGames SDK v3 with environment guard, `muteAudio`, loading/gameplay events and progress reporting
- CrazyGames system info is used for mobile controls instead of touch detection alone
- Audio resumes after iOS interrupts
- Original Blender models and synthesized audio only — no third-party copyrighted assets
- Realistic human character imported from a supplied OBJ (vertex colours preserved), correctly oriented and scaled
- Reactive wildlife: shots alert nearby ibex and birds, which flee or scatter

## Restoration overhaul

To address platform quality feedback, Snow Valley now has a guided progression loop:

- **Waypoint marker**: a glowing 3D beacon and HUD compass point to the next objective (ibex, bird, campfire, field or sheep) with live distance
- **Restoration score** (0/6) in the HUD and XP awarded per objective
- **Ending screen**: completing all six objectives triggers "Valley Restored" with day/level stats and a Play Again button
- Objective progress and XP are saved in localStorage
- Fixed house gables, cleared the spawn/camera lane, compact iframe HUD, CrazyGames SDK v3, SDK-based mobile detection and iOS audio resume

## Submission metadata

Ready-to-copy title, descriptions, controls, tags, age notes and embed snippet: [SUBMISSION.md](SUBMISSION.md).
