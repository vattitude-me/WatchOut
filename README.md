# WATCH OUT!

A 3D road-crossing puzzle game that runs in the browser. You guide a small character across busy city roads one tile at a time. Traffic follows fixed patterns, so every level is a timing puzzle with a known solution. Crossing roads earns points, and you spend them on hints, power-ups and cosmetics.

Play it at **https://watchout.vattitude.ca/**. It runs on desktop and phones, with no install or account.

Built with Three.js, TypeScript and Vite. It ships as a static site with no backend, no image files and no audio files: every model is built in code and every sound is synthesised at runtime.

![Title screen](docs/title.jpg)

| Quiet Street | Highway Rush | Night City |
| --- | --- | --- |
| ![Level 10 with a heart and traffic](docs/level-quiet-street.jpg) | ![Level 33 with cones on the median](docs/level-highway.jpg) | ![Level 47 with river barges and headlights](docs/level-night-city.jpg) |

## Contents

- [How to play](#how-to-play)
- [Features](#features)
- [Controls](#controls)
- [Run it locally](#run-it-locally)
- [Deploy](#deploy)
- [How the game is put together](#how-the-game-is-put-together)
- [Tuning](#tuning)
- [Differences from the original plan](#differences-from-the-original-plan)
- [Credits](#credits)

## How to play

Get from the start strip at the bottom to the finish gate at the top. Roads have lanes of traffic, and safe medians sit between roads. Each hop moves you one tile. Anything that touches you knocks you back to the last safe tile you stood on. Past the finish line, your character climbs a fire escape to the roof of the building ahead and plants a flag.

- Each road you cross earns 1 point, once per run.
- Finishing a level gives 1 to 3 stars. Three stars means no hits and a time at or under par. Two stars allows one hit and some extra time. Each new star is worth a bonus point.
- A floating heart and a diamond in each level pay extra points. The diamond usually sits out on a road, so it is a risky detour.
- When you get stuck, spend points on a hint. Hints never lead into a dead end, because they come from the same solver that checks the levels.

## Features

### Five worlds, 80 levels

| World | Levels | Look |
| --- | --- | --- |
| Quiet Street | 1 to 10 | Morning light, 2 to 3 lanes per road, slow traffic |
| Downtown | 11 to 25 | Midday, up to 4 roads of 4 to 5 lanes |
| Highway Rush | 26 to 40 | Sunset, 6 to 7 lane highways, fast traffic |
| Night City | 41 to 60 | Night, street lamps and headlight beams |
| Gridlock Maze | 61 to 80 | Dusk, every puzzle mechanic mixed together |

Levels come from a seeded generator, so the same level number always builds the same layout.

![Level map](docs/map.jpg)

### Cows, trains and deer

From level 2, each level features one surprise on about half its roads, rotating so the next level is always different:

| Kind | What changes |
| --- | --- |
| Cows | A dirt country lane. Cows walk slowly in tight herds and never stop for you. They moo when one is about to reach you. |
| Trains | Railway tracks with a fast train on each. Crossing lights flash and a bell rings a couple of seconds before a train arrives. |
| Deer | Deer bound across the road quickly, with wider gaps between them. |

Level 1 and the levels that introduce a new mechanic keep ordinary cars, so the new idea gets your full attention. A short "Watch out for cows!" banner names the twist when a level starts. The Daily Challenge picks one of the three, and endless mode mixes them in as you go. All of them use the same deterministic traffic math as cars, so every level is still checked solvable.

### Puzzle mechanics

A new mechanic arrives every few levels, with a short card that explains it the first time.

| Level | Mechanic | What it does |
| --- | --- | --- |
| 12 | Construction zone | Cones and barriers block some tiles |
| 15 | Fenced median | The fence has one gap you have to find |
| 18 | Crossing button | Step on it to turn the next road red for a few seconds |
| 22 | Key and gate | The finish gate is locked until you pick up the key |
| 27 | Lane changers | Some cars switch lanes, with a blinking signal first |
| 30 | Steaming manholes | Manholes puff steam on a timer |
| 35 | One-way tiles | Arrow tiles only let you move the way they point |
| 41 | Traffic lights | Cars stop on red, so you learn the rhythm |
| 47 | River barges | Ride barges across the river and hop off before the edge |
| 61 | Gridlock maze | Wide medians become full mazes |

### Hints and power-ups

| Item | Cost or unlock | Effect |
| --- | --- | --- |
| Peek | 3 points | Zooms the camera out to show the whole level for 5 seconds |
| Arrow | 8 points | Glowing footprints show your next 4 safe moves |
| Ghost Guide | 15 points | A ghost walks the full solution from where you stand |
| Shield | From level 10 | Absorbs one hit |
| Slow-Mo | From level 25 | Traffic moves at half speed for 5 seconds |

A hint only charges you if a safe route exists from your current position. Hint packs and power-ups are also sold in the store.

### Game modes

- Campaign: the 80 levels, unlocked in order, with a level map that shows your stars.
- Daily Challenge: one new level per day, built from the date, so everyone gets the same one. Your best time is saved, and the first clear each day pays a 5-point bonus.
- Endless: unlocks at level 25. The road keeps going and traffic speeds up as your score grows.
- Daily login rewards grow over a 7-day streak.

### Store and cosmetics

Spend points on skins (Kid, Robot, Chicken, Astronaut), hats, hop trails and celebration effects. The store shows a live 3D preview of each item before you buy.

![Store with a 3D skin preview](docs/store.jpg)

### Awards

16 achievements, such as "First steps", "Untouchable", "Gridlock master" and "Gem hunter".

### Accessibility

- A colour-blind setting swaps red and green signals for orange and blue from the Okabe-Ito palette.
- A reduced-motion setting turns off camera shake, cuts particle effects and skips the rooftop climb.
- Music and sound effects have separate volume sliders.
- Every screen works with the keyboard alone.

## Controls

- Touch: swipe in any direction, or tap to step forward. The first level shows a swiping hand.
- On-screen arrows: off by default, because swiping is quicker. Settings can turn them on. They sit bottom right under the right thumb, and the hint and power-up buttons move to the left.
- Keyboard: arrow keys or WASD to move. P or Esc pauses, R restarts, H opens hints, 1 uses Slow-Mo, 2 uses Shield, N goes to the next level.
- Menus work from the keyboard too: arrow keys pick a button, Enter or Space presses it, Esc goes back. The main button is selected when a screen opens, so after a level clear Enter goes to the next level. Buttons show their keys on devices with a mouse.
- After a level clear, any key or tap skips the rooftop climb and shows the results.
- Phones work in portrait and landscape. In landscape the title screen puts the logo beside the menu, and the results card gets more compact.

## Run it locally

You need Node.js 20 or newer.

```bash
git clone https://github.com/vattitude-me/WatchOut.git
cd WatchOut
npm install
npm run dev
```

Open http://localhost:5173. The dev server also listens on your local network, so you can open the "Network" address it prints on a phone.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the Vite dev server with hot reload |
| `npm run build` | Type-checks and builds the static site into `dist/` |
| `npm run preview` | Serves the built `dist/` folder |
| `npm run typecheck` | Runs the TypeScript checker only |
| `npm run validate` | Generates all 80 campaign levels and 7 days of Daily Challenges and proves each one solvable |

## Deploy

The build output in `dist/` is a plain static site with relative paths, so it works on any static host.

- Vercel or Netlify: import the repo. Build command `npm run build`, output directory `dist`. No environment variables are needed.
- GitHub Pages: build, then publish the `dist` folder, for example with the `actions/deploy-pages` workflow. Relative asset paths mean it also works from a sub-path.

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
    TrafficSystem.ts       draws vehicles and animals, traffic lights, railway crossings, near misses, horns
    PlayerController.ts    the character, hops and animation
    LevelView.ts           ground, tiles, railways, country lanes, street props, buildings, collectibles
    Victory.ts             the rooftop climb after the finish line
    SceneRig.ts            renderer, camera follow, shake, Peek zoom, lighting themes
    Effects.ts             pooled particles: confetti, trails, hit effects, footprints
    Input.ts               keyboard, swipe and on-screen buttons
  render/                  procedural low-poly model builders (characters, vehicles, animals, trains, props, buildings)
  services/
    SaveService.ts         SaveService interface + localStorage implementation
    EconomyService.ts      the only code that changes points
    HintService.ts         hint prices and hint packs
    StoreService.ts        catalogue, purchases, equipping
    AudioManager.ts        synthesised music and sound effects, separate volume buses
    AchievementService.ts  achievements from config
    DailyService.ts        login streak and Daily Challenge best times
  ui/                      UIManager (all screens and keyboard navigation), icons, store preview, styles
scripts/validate-levels.ts level validator
docs/                      README screenshots
```

### Every level is solvable

Traffic is deterministic: each vehicle's position is a function of the traffic clock. Traffic lights and pedestrian buttons freeze a lane's own clock, barges move one tile per step, and manholes steam on a timer. Because of that, `sim/planner.ts` can search over tiles and time to find a safe route. It uses a safety margin larger than the in-game hit box.

The generator only accepts a layout if the planner finds a route from the start at t = 0. If a seed fails, it retries with a new seed, then slows traffic and widens gaps. `npm run validate` checks every level the same way. The par time for 3 stars comes from the planner's best time.

The Arrow hint and the Ghost Guide use the same planner from wherever you stand.

### Hearts and diamonds

Each level has a floating heart on safe ground and, from level 2, a diamond out on a road near the edge. Hop onto the tile to collect it. The first pickup in a level pays full value (heart 2, diamond 5). Gems you already collected show faded on replays and pay 1 point, so replays cannot farm them. Endless mode spawns hearts now and then. Gems are placed after a level passes the solvability check, using their own random seed, so they never change whether a level can be solved.

### Saving and the economy

Progress, points and purchases are saved in `localStorage` through the `SaveService` interface in `services/SaveService.ts`. To move saves to a backend such as Supabase, implement that interface and pass it to `Profile` in `GameManager`.

Points change only in `EconomyService`. Amounts must be whole numbers, spending checks the balance first, and every change is saved at once. Each road awards its point once per run, so a point cannot be earned twice by walking back and forth. Loaded saves are clamped to whole, non-negative numbers.

## Tuning

Change `src/config/gameConfig.json`. No code changes are needed for:

- world lane counts, road counts, base speed, speed growth per level, gaps between vehicles, vehicle mix
- the global speed cap (`traffic.maxSpeed`)
- when each puzzle mechanic is introduced and how often it appears afterwards
- hint prices and durations, power-up strength, store items and prices
- gem values and placement (`collectibles`)
- cows, deer and trains: speeds, gaps, train length, warning time, banner text and rotation (`roadThemes`)
- star rules, daily rewards, achievement goals, endless mode difficulty

Run `npm run validate` after changing balance numbers.

## Differences from the original plan

The design plan is in [plan.md](plan.md). Where the build differs:

- The plan asks for Blender-made glTF models compressed with Draco. All models are generated in code (`src/render/`) as merged, vertex-coloured low-poly meshes instead. The whole static city is a few draw calls. Swapping in GLB models later means loading them in `render/models.ts`.
- The plan asks for CC0 sound files. All music and sound effects are synthesised with the Web Audio API instead, so the game ships no audio files.
- The Daily Challenge keeps a local best time. There is no online leaderboard yet.

| Milestone | Status |
| --- | --- |
| M1 grid movement, roads, cars, collision, +1 per crossing | Done |
| M2 level system, config-driven difficulty, worlds, save/load | Done (5 worlds, 80 levels) |
| M3 puzzle mechanics, level validator, hints | Done (10 mechanics) |
| M4 store, cosmetics, power-ups | Done |
| M5 environment art, lighting, audio, juice | Done, with procedural models and synthesised audio |
| M6 daily streak, Daily Challenge, achievements, endless mode | Done |

### Ideas for next steps

- Replace procedural models with Blender GLB assets for a more detailed look.
- Add an online leaderboard for the Daily Challenge behind a backend `SaveService`.
- Playtest the difficulty curve with real players and adjust `gameConfig.json`.

## Credits

See [CREDITS.md](CREDITS.md). three.js, Vite, TypeScript and tsx are the only third-party code. All art, icons and audio are original to this project.
