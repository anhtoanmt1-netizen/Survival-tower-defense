import test from 'node:test';
import assert from 'node:assert/strict';
import { generateMap } from '../src/map/index.js';
import { formatMapId } from '../src/map/mapId.js';
import { Grid } from '../src/map/grid.js';
import { T } from '../src/map/tiles.js';
import { MonsterWorld } from '../src/sim/world.js';
import { mulberry32 } from '../src/core/rng.js';
import { v2Type } from '../src/config/slimeRuntime.js';
import { BOSSES } from '../src/config/slimeBosses.js';
import { SLIMES } from '../src/config/slimes.js';

const player = (x, y) => ({ x, y, r: 0.3, dead: false, takeDamage: () => false });
const corridor = (len = 24, gap = 1) => { const W = len, H = 9, tiles = new Uint8Array(W * H).fill(T.TREE); for (let y = 4; y < 4 + gap; y++) for (let x = 0; x < W; x++) tiles[y * W + x] = T.GRASS; return new Grid({ width: W, height: H, tiles }); };
const run = (world, p, secs, dt = 0.05) => { for (let t = 0; t < secs; t += dt) world.update(dt, [p]); };

test('mọi boss đi qua hành lang rộng 1 ô (trước đây bán kính 0,54–0,69 làm boss kẹt)', () => {
  for (const id of Object.keys(BOSSES)) {
    const grid = corridor(), world = new MonsterWorld(grid, {}, mulberry32(1)), p = player(22.5, 4.5), m = world.spawn(v2Type(id), 1.5, 4.5, 1, 1, 1);
    run(world, p, 40); assert.ok(m.x > 18, `${id} kẹt tại x=${m.x.toFixed(2)}`);
  }
});
test('boss không kẹt khi sát tường/cây (cạnh ô đi được) và vẫn đi tiếp theo đường dẫn', () => {
  const W = 16, H = 16, tiles = new Uint8Array(W * H).fill(T.GRASS); for (let y = 0; y < H; y++) tiles[y * W + 8] = T.TREE; tiles[8 * W + 8] = T.GRASS; // tường dọc có 1 khe
  const grid = new Grid({ width: W, height: H, tiles }), world = new MonsterWorld(grid, {}, mulberry32(2)), p = player(14.5, 8.5), m = world.spawn(v2Type('primordial'), 1.5, 2.5, 1, 1, 1);
  run(world, p, 60); assert.ok(m.x > 11, 'boss phải qua được khe: x=' + m.x.toFixed(2));
});
test('quái thường không bị đổi hành vi (bán kính va chạm địa hình không lớn hơn trước)', () => {
  for (const [k, c] of Object.entries(SLIMES)) { const grid = corridor(), world = new MonsterWorld(grid, {}, mulberry32(3)), m = world.spawn(k, 1.5, 4.5, 1, 1, 1); assert.equal(m.cr, c.radius, k); }
});
test('bản đồ thật: boss sinh tại cổng tới được người chơi trên nhiều bản đồ', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const map = generateMap(formatMapId({ theme: 'FOREST', edition: 2026, seed: seed * 104729 & 0x3fffffff })), grid = new Grid(map), s = map.playerStart;
    for (const id of ['ancient_king', 'primordial']) {
      const world = new MonsterWorld(grid, {}, mulberry32(seed)), p = player(s.x + 0.5, s.y + 0.5), g = map.gates[seed % map.gates.length], m = world.spawn(v2Type(id), g.x + 0.5, g.y + 0.5, 1, 1, 1);
      let best = Infinity; for (let t = 0; t < 240; t += 0.1) { world.update(0.1, [p]); best = Math.min(best, Math.hypot(m.x - p.x, m.y - p.y)); if (best < 1.5) break; }
      assert.ok(best < 1.5, `seed ${seed} ${id}: còn cách ${best.toFixed(1)} ô`);
    }
  }
});
