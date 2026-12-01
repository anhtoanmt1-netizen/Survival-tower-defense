import test from 'node:test'; import assert from 'node:assert/strict';
import { pickDpr, dprCap, textRes, DPR } from '../src/ui/dpr.js';
import * as m from '../src/ui/dpr.js';
test('DPR theo màn hình, bị chặn bởi chế độ hiệu năng', () => {
  assert.equal(pickDpr('balanced', 3, ''), 2); assert.equal(pickDpr('high', 3, ''), 2.5); assert.equal(pickDpr('saver', 3, ''), 1.5);
  assert.equal(pickDpr('balanced', 2, ''), 2); assert.equal(pickDpr('balanced', 1, ''), 1); assert.equal(pickDpr('high', 1.02, ''), 1);
});
test('?dpr= ép giá trị; DPR là live binding', () => { assert.equal(pickDpr('balanced', 3, '?dpr=1'), 1); assert.equal(pickDpr('balanced', 1, '?dpr=2'), 2); assert.equal(m.DPR, 2); assert.equal(dprCap('x'), 2); });
test('độ phân giải chữ theo zoom, trong [2,4]', () => { pickDpr('high', 1, ''); assert.equal(textRes(1), 2); assert.equal(textRes(3.2), 4); assert.equal(textRes(9), 4); pickDpr('high', 3, ''); assert.equal(textRes(1), 3); /* 2.5 -> ceil 3 */ });
