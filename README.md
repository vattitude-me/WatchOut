# WATCH OUT!

A 3D road-crossing puzzle game for the browser. Guide your character across busy city roads one tile at a time. Each road you cross earns a point. Spend points on hints, power-ups and cosmetics.

Built with Three.js, TypeScript and Vite. It runs as a static site.

## Run it locally

You need Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:5173. The dev server also listens on your local network, so you can open the "Network" address it prints on a phone.

## Other commands

| Command | What it does |
| --- | --- |
| `npm run build` | Type-checks and builds the static site into `dist/` |
| `npm run preview` | Serves the built `dist/` folder |
| `npm run typecheck` | Runs the TypeScript checker only |
| `npm run validate` | Generates all 80 campaign levels and 7 days of Daily Challenges and proves each one solvable |

## Deploy

The build output in `dist/` is a plain static site with relative paths. It works on any static host.

- Vercel or Netlify: build command `npm run build`, output directory `dist`.
- GitHub Pages: build, then publish the `dist` folder (for example with the `actions/deploy-pages` workflow). Relative asset paths mean it also works from a sub-path.

## Controls

- Keyboard: arrow keys or WASD to move. P or Esc pauses, R restarts, H opens hints, 1 uses Slow-Mo, 2 uses Shield, N goes to the next level.
- Menus work from the keyboard too: arrow keys pick a button, Enter or Space presses it, Esc goes back. The main button is selected when a screen opens, so after a level clear Enter goes to the next level. Buttons show their keys on devices with a mouse.
- Touch: swipe in any direction, or tap to step forward.
- On-screen arrows: shown on touch screens by default. Settings can force them on or off.

## How the game is put together

```
src/
  config/gameConfig.json   every tunable number: worlds, speeds, lanes, gaps, prices, store, achievements
  config/themes.json       lighting and colour palette per world
  sim/                     pure game logic, no rendering (also runs in Node)
    traffic.ts             deterministic traffic math: where every vehicle is at any time
    planner.ts             solver: search over (tile, time, key, button phase)
    LevelGenerator.ts      builds campaign, daily and endless levels from config and a seed
  game/
    GameManager.ts         menus, runs, rewards, hints, power-ups, settings
    LevelLoader.ts         loads and caches levels
    Session.ts             one play-through: movement, collisions, crossings, respawns, hints
    TrafficSystem.ts       draws vehicles, traffic lights, near misses, horns
    PlayerController.ts    the character, hops and animation
    LevelView.ts           ground, tiles, street props, buildings, animated details
    SceneRig.ts            renderer, camera follow, shake, Peek zoom, lighting themes
    Effects.ts             pooled particles: confetti, trails, hit effects, footprints
    Input.ts               keyboard, swipe and on-screen buttons
  render/                  procedural low-poly model builders (characters, vehicles, props, buildings)
  services/
    SaveService.ts         SaveService interface + localStorage implementation
    EconomyService.ts      the only code that changes points
    HintService.ts         hint prices and hint packs
    StoreService.ts        catalogue, purchases, equipping
    AudioManager.ts        synthesised music and sound effects, separate volume buses
    AchievementService.ts  achievements from config
    DailyService.ts        login streak and Daily Challenge best times
  ui/                      UIManager (all screens), icons, store preview, styles
scripts/validate-levels.ts level validator
```

### Every level is solvable

Traffic is deterministic: each vehicle's position is a function of the traffic clock. Traffic lights and pedestrian buttons freeze a lane's own clock, barges move one tile per step, and manholes steam on a timer. Because of that, `sim/planner.ts` can search over tiles and time to find a safe route. It uses a safety margin larger than the in-game hit box.

The generator only accepts a layout if the planner finds a route from the start at t = 0. If a seed fails, it retries with a new seed, then slows traffic and widens gaps. `npm run validate` checks every level the same way. The par time for 3 stars comes from the planner's best time.

The Arrow hint and the Ghost Guide use the same planner from wherever you stand. You are only charged if a route exists.

### Tuning

Change `src/config/gameConfig.json`. No code changes are needed for:

- world lane counts, road counts, base speed, speed growth per level, gaps between vehicles, vehicle mix
- the global speed cap (`traffic.maxSpeed`)
- when each puzzle mechanic is introduced and how often it appears afterwards
- hint prices and durations, power-up strength, store items and prices
- star rules, daily rewards, achievement goals, endless mode difficulty

Run `npm run validate` after changing balance numbers.

### Hearts and diamonds

Each level has a floating heart on safe ground and, from level 2, a diamond out on a road near the edge, so grabbing it is a risky detour. Hop onto the tile to collect it. The first pickup in a level pays full value (heart 2, diamond 5). Gems you already collected show faded on replays and pay 1 point, so replays cannot farm them. Endless mode spawns hearts now and then. Values and placement settings are under `collectibles` in `gameConfig.json`. Gems are optional and never affect whether a level is solvable.

### Saving and the economy

Progress, points and purchases are saved in `localStorage` through the `SaveService` interface in `services/SaveService.ts`. To move saves to a backend such as Supabase, implement that interface and pass it to `Profile` in `GameManager`.

Points change only in `EconomyService`. Amounts must be whole numbers, spending checks the balance first, and every change is saved at once. Each road awards its point once per run, so a point cannot be earned twice by walking back and forth. Loaded saves are clamped to whole, non-negative numbers.

## Differences from the original plan

- The plan asks for Blender-made glTF models compressed with Draco. Blender was not available when this was built, so all models are generated in code (`src/render/`) as merged, vertex-coloured low-poly meshes. The whole static city is a few draw calls. Swapping in GLB models later means loading them in `render/models.ts`.
- The plan asks for CC0 sound files. All music and sound effects are synthesised at runtime with the Web Audio API instead, so the game ships no audio files.
- The Daily Challenge keeps a local best time. There is no online leaderboard in the web version.

## Milestone status

| Milestone | Status |
| --- | --- |
| M1 grid movement, roads, cars, collision, +1 per crossing | Done |
| M2 level system, config-driven difficulty, worlds, save/load | Done (5 worlds, 80 levels) |
| M3 puzzle mechanics, level validator, hints | Done (barriers, fences, buttons, keys and gates, lane changers, manholes, one-way tiles, traffic lights, barges, mazes) |
| M4 store, cosmetics, power-ups | Done |
| M5 environment art, lighting, audio, juice | Done, with procedural models and synthesised audio (see above) |
| M6 daily streak, Daily Challenge, achievements, endless mode | Done |

### Ideas for next steps

- Replace procedural models with Blender GLB assets if you want a more detailed look.
- Add an online leaderboard for the Daily Challenge behind a backend `SaveService`.
- Playtest the difficulty curve with real players and adjust `gameConfig.json`.
