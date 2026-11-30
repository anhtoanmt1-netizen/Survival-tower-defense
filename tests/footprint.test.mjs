import test from 'node:test'; import assert from 'node:assert/strict';
import { Grid } from '../src/map/grid.js'; import { T } from '../src/map/tiles.js';
import { TowerSystem } from '../src/sim/towers.js'; import { ECON } from '../src/config/economy.js';
import { generateMap } from '../src/map/index.js'; import { formatMapId } from '../src/map/mapId.js';
const open = (w = 20, h = 20) => new Grid({ width: w, height: h, tiles: new Array(w * h).fill(T.GRASS) });
const sys = (g) => new TowerSystem({ grid: g, world: {}, economy: { gold: 1e6, spend() { return true; }, add() {} }, gates: [{ x: 0, y: 10 }] });
const pl = (x, y) => ({ x, y, r: 0.3, dead: false });
test('footprint tháp = 2x2 đúng', () => { assert.equal(ECON.footprint.tower, 2); assert.equal(ECON.footprint.wall, 2); });
test('tháp chỉ chặn đúng 2x2; ô sát cạnh (phần hình ảnh dư) vẫn đi được và xây tiếp sát cạnh được', () => {
  const g = open(), s = sys(g), P = [pl(2, 2)];
  const r = s.build(8, 8, P); assert.ok(r.ok, r.message);
  for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) assert.equal(!g.isWalkable(x, y), x >= 8 && x < 10 && y >= 8 && y < 10, `ô ${x},${y}`);
  assert.ok(g.isWalkable(8, 7) && g.isWalkable(9, 7) && g.isWalkable(8, 6)); // vùng ảnh cao 2x3 phía trên: đi được
  assert.ok(s.checkPlacement(10, 8, P).ok, 'tháp sát cạnh phải xây được');
  assert.ok(s.checkPlacement(8, 6, P).ok, 'tháp ngay phía trên phải xây được');
  assert.equal(s.checkPlacement(9, 9, P).reason, 'occupied'); assert.equal(s.checkPlacement(7, 7, P).reason, 'occupied');
});
test('cây bản đồ mới: mỗi cây đúng 2x2 ô chặn, không ô cây lẻ', () => {
  for (const theme of ['MEADOW', 'RIVER', 'HIGHLAND', 'LAKE', 'FALLS', 'COAST', 'WILD']) for (const seed of [1, 2]) {
    const m = generateMap(formatMapId({ theme, edition: 2028, seed })), set = new Set();
    for (const [x, y] of m.trees) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { assert.equal(m.tiles[(y + dy) * m.width + x + dx], T.TREE, `${theme}${seed} cây ${x},${y}`); set.add((y + dy) * m.width + x + dx); }
    let n = 0; for (let i = 0; i < m.tiles.length; i++) if (m.tiles[i] === T.TREE) { n++; assert.ok(set.has(i), `${theme}${seed}: ô cây lẻ ${i}`); }
    assert.equal(n, set.size);
  }
});
