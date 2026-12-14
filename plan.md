You are a senior game designer and developer. Build a complete, polished, playable game called "WATCH OUT!".

## 1. Concept
WATCH OUT! is a 3D road-crossing puzzle game. The player guides a character across busy city roads where cars move fast. Each successful road crossing earns 1 point. Levels get harder: cars go faster, there are more lanes, and the roads turn into maze-like puzzles. Players who get stuck can spend points on hints. There is also a store where they can spend points on hint packs and cosmetics. The game should feel bright, tense and very replayable. Players should finish each session thinking "one more level."

## 2. Target platform (KEEP ONE BLOCK, DELETE THE OTHER)

### Option A: Web browser
- Three.js + TypeScript + Vite. Rapier or cannon-es physics only if needed; grid-based movement is preferred.
- 3D assets in glTF/GLB format, made in Blender, loaded with GLTFLoader and compressed with Draco.
- Runs at 60 fps on a mid-range laptop and at a playable rate on mobile browsers. Controls: keyboard, swipe and on-screen buttons.
- Save progress, points and purchases in localStorage behind a SaveService interface, so a backend (e.g. Supabase) can replace it later.
- Deployable as a static site (Vercel/Netlify/GitHub Pages).

### Option B: Roblox
- Roblox Studio with Luau. Use ModuleScripts with a clear client/server split (ReplicatedStorage, ServerScriptService, StarterPlayerScripts).
- Import Blender models as FBX/OBJ with the 3D Importer. Keep each model under the Roblox triangle limits.
- All points, hint and store purchases are validated on the server only (never trust the client). Save data with DataStoreService, with retries and session locking.
- Use RemoteEvents/RemoteFunctions with rate limiting. Support mobile, PC and console controls.
- The in-game currency is points earned through play. Do NOT add Robux purchases in this version.

## 3. Core gameplay loop
1. The level starts on a safe sidewalk. The goal is the far sidewalk or a goal zone.
2. The player moves on a grid, one tile per input: forward, back, left, right.
3. Cars, buses, trucks, taxis and bikes travel along lanes at set speeds, with readable but varied timing.
4. Getting hit means a cartoon "bonk" with no gore. The player respawns at the last safe sidewalk and loses that crossing's point.
5. Each full road crossing (one curb to the next curb) = +1 point, shown with a satisfying pop animation and sound.
6. A level has 1–5 roads in sequence, separated by safe medians or sidewalks.
7. Clearing a level unlocks the next one and gives a 1–3 star rating based on time and number of hits.

## 4. Difficulty progression
- World 1 "Quiet Street" (levels 1–10): 2–3 lanes, slow cars, no puzzles. Teaches the controls.
- World 2 "Downtown" (11–25): 4–5 lanes, base speed +10% per level, buses that block your view.
- World 3 "Highway Rush" (26–40): 6+ lanes, speeding sports cars, lane-changing vehicles.
- World 4 "Night City" (41–60): lower visibility, cars shown by their headlights, traffic-light puzzles.
- World 5 "Gridlock Maze" (61+): full maze levels that mix every mechanic.
Keep every speed, lane count and spawn interval in one data-driven config file (JSON or a Luau module), so balancing never needs code changes. Cap the top speed so a careful player can always pass every level.

## 5. Puzzle and maze mechanics (introduce one at a time)
- Barriers and construction zones: blocked tiles force a winding route, like a maze.
- Fenced medians with one gap: the player has to find the opening.
- Pedestrian buttons: press one to turn a lane's light red for a few seconds.
- Keys and gates: pick up a key on one median to unlock the gate on the final sidewalk.
- Manholes and puddles: unsafe tiles that switch on and off on a timer.
- One-way crosswalks: arrows that only let you move in one direction.
- Moving platforms (later worlds): floating logs or barges on a river road.
Every level must be solvable. Include a level validator script that checks a path exists.

## 6. Points economy and hints
- Earn: +1 point per crossing. Optional daily-login bonus and first-time star bonuses (tunable).
- Hints (spend points while stuck; the hint button pulses after 2 failed attempts):
  - Tier 1 "Peek" (3 pts): the camera zooms out to show the whole level layout for 5 seconds.
  - Tier 2 "Arrow" (8 pts): glowing footprints show the next 3–4 safe moves.
  - Tier 3 "Ghost Guide" (15 pts): a ghost character plays through the full solution once.
- Hint prices go in the config file. Show the cost clearly and ask for confirmation before spending.

## 7. Store
- Hint packs (e.g. 5 Peeks for 12 pts, 3 Arrows for 20 pts) priced cheaper than single hints.
- Cosmetics: character skins (kid, robot, chicken, astronaut), trails, hit/celebration effects, hats.
- Power-ups (limited, unlocked by world): "Slow-Mo" (traffic at 50% for 5 s), "Shield" (absorbs one hit).
- The store UI has tabs, previews of items on the character, an "owned" state and a points balance in the header.

## 8. Engagement and retention
- Daily streak calendar with rising rewards.
- Daily Challenge level (seeded, the same for every player), with a leaderboard on Roblox or a local best on web.
- Achievements (e.g. "100 crossings", "No-hit world", "Never used a hint").
- An endless mode, unlocked after World 2: procedurally generated roads, score = crossings in a row.
- Short, punchy runs (30–90 s per level), instant restart and a "Next Level" button that is always visible.

## 9. Environment and art direction
- Style: stylized low-poly, saturated colors, soft shadows, slightly tilted top-down camera that follows the player.
- Build with Blender and open-source/CC0 assets (Kenney City Kit, Quaternius, Poly Pizza). List every asset and its license in CREDITS.md.
- Buildings lining every road: shops with awnings, apartment blocks, a café, a fire station, a school, skyscrapers downtown, neon signs at night.
- Street details: lamp posts, trees, benches, hydrants, mailboxes, parked bikes, pigeons, pedestrians waving from windows.
- Each world has its own theme and lighting (morning, noon, sunset, night with emissive windows and headlights).
- Juice: screen shake on near-misses, a "WHOOSH" when a car passes within one tile, confetti when a level is cleared.

## 10. Audio
- Upbeat looping music per world. Car horns, tire whooshes, footstep taps, a point "ding", a level-clear jingle.
- Use CC0 sound effects. Separate music and SFX volume sliders.

## 11. UI screens
Title screen → World map (levels as nodes with stars) → Level HUD (points, level, hint button, pause) → Pause menu → Level complete → Store → Settings → Achievements.
Large, readable, kid-friendly UI. Colorblind-safe palette and a reduced-motion option.

## 12. Code quality
- Modular architecture: GameManager, LevelLoader, TrafficSystem, PlayerController, EconomyService, HintService, StoreService, SaveService, AudioManager, UIManager.
- All tunables in config. No magic numbers.
- Comment the important systems. Include a README with setup, build and deploy steps.

## 13. Build order (deliver in milestones, each one playable)
M1: grid movement, one road, cars, collision, +1 point per crossing.
M2: level system, config-driven difficulty, Worlds 1–2, save/load.
M3: puzzle mechanics + level validator + hint system.
M4: store, cosmetics, power-ups.
M5: environment art pass, buildings, lighting, audio, juice.
M6: retention features (daily streak, challenges, achievements, endless mode) + polish and performance pass.

## 14. Acceptance criteria
- New players understand the controls within 10 seconds, with no text tutorial needed.
- Every level is validated as solvable.
- Points can never go negative or be duplicated (server-validated on Roblox).
- Steady 60 fps on target hardware.
- At the end of each milestone, list what was built, how to run it and what is next.

Start with Milestone 1. Before writing code, briefly confirm the file structure.