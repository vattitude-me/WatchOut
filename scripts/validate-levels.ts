// Level validator. Generates every campaign level plus a week of Daily
// Challenges and checks that a safe route exists from the start at t = 0.
// Run with: npm run validate   (add --verbose for per-level details)

import { CONFIG } from '../src/sim/config';
import { generateCampaignLevel, generateDailyLevel } from '../src/sim/LevelGenerator';
import { planDuration, solve, staticReachable } from '../src/sim/planner';
import { LevelIndex } from '../src/sim/traffic';
import type { Level } from '../src/sim/types';

const verbose = process.argv.includes('--verbose');
let failures = 0;

function check(level: Level, label: string, meta: string): void {
  const t0 = performance.now();
  const reach = staticReachable(level);
  const plan = reach ? solve(level, new LevelIndex(level), { c: level.start.c, r: level.start.r, t: 0, hasKey: false, btn: null }) : null;
  const ms = (performance.now() - t0).toFixed(0);
  const ok = reach && !!plan;
  if (!ok) failures++;
  if (verbose || !ok) {
    const lanes = level.lanes.length;
    const mech = level.mechanics.join(',') || '-';
    console.log(
      `${ok ? 'OK  ' : 'FAIL'} ${label.padEnd(16)} rows=${String(level.rows.length).padStart(2)} lanes=${String(lanes).padStart(2)} ` +
        `roads=${level.roadCount} solve=${plan ? planDuration(plan).toFixed(1) + 's' : '-'} par=${level.parTime}s mech=${mech} ${meta} (${ms}ms)`,
    );
  }
}

const start = performance.now();
for (let n = 1; n <= CONFIG.levelCount; n++) {
  const g = generateCampaignLevel(n);
  check(g.level, `Level ${n}`, `attempts=${g.attempts}${g.relaxed ? ' relaxed' : ''}${g.fallback ? ' FALLBACK' : ''}`);
}
const today = new Date();
for (let d = 0; d < 7; d++) {
  const day = new Date(today.getTime() + d * 86400000).toISOString().slice(0, 10);
  const g = generateDailyLevel(day);
  check(g.level, `Daily ${day}`, `attempts=${g.attempts}`);
}
const secs = ((performance.now() - start) / 1000).toFixed(1);
if (failures) {
  console.error(`\n${failures} level(s) failed validation (${secs}s).`);
  process.exit(1);
}
console.log(`\nAll ${CONFIG.levelCount} campaign levels and 7 daily challenges are solvable (${secs}s).`);
