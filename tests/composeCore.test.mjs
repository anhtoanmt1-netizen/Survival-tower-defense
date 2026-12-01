import test from 'node:test'; import assert from 'node:assert/strict';
import { createComposeCore } from '../src/render/composeCore.js';
import { Composer } from '../src/map/terrain/compose.js';
import { generateMap } from '../src/map/index.js'; import { formatMapId } from '../src/map/mapId.js';
import { ASSET_MANIFEST } from '../src/map/terrain/registryIndex.js';
test('lõi worker ghép nền cho kết quả y hệt ghép trực tiếp; thiếu ảnh thì báo lỗi rõ', () => {
  const map = generateMap(formatMapId({ theme: 'RIVER', edition: 2028, seed: 5 })), images = {};
  for (const [id] of ASSET_MANIFEST) { const w = 48, d = new Uint8ClampedArray(w * w * 4); for (let i = 0; i < d.length; i += 4) { d[i] = (i * 7) & 255; d[i + 1] = 150; d[i + 2] = 80; d[i + 3] = 255; } images[id] = { w, h: w, data: d }; }
  const core = createComposeCore(); core.init({ map, S: 48, images });
  const a = core.job({ cx: 2, cy: 3, CH: 8, grade: null }), b = new Composer({ get: (id) => images[id] }, map, 48).compose(2, 3, 8, null);
  assert.equal(a.w, 384); assert.deepEqual(Buffer.from(a.data), Buffer.from(b.data));
  assert.throws(() => createComposeCore().init({ map, S: 48, images: {} }), /thiếu ảnh/); // worker báo 'err' -> máy chính quay về ghép trực tiếp
});
