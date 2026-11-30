import test from 'node:test'; import assert from 'node:assert/strict';
import { WaveDirector } from '../src/sim/director.js';
import { earlyBonus, EARLY_WAVE } from '../src/config/earlyWave.js';
import { summarize, totalOf } from '../src/ui/monsterList.js';
const mk = () => { const world = { monsters: [], spawn() { return null; }, spawnMonster() { return null; }, active: 0 }; return new WaveDirector({ grid: { isWalkable: () => true, width: 20, height: 20 }, world, gates: [{ x: 1, y: 1 }], rng: () => 0.5 }); };
test('thưởng giảm dần theo thời gian còn lại', () => { assert.ok(earlyBonus(5, 30, 30) > earlyBonus(5, 15, 30)); assert.equal(earlyBonus(5, 0, 30), 0); assert.ok(earlyBonus(10, 30, 30) > earlyBonus(2, 30, 30)); });
test('thả sớm: đợt đầu được, bonus theo countdown, sau đó khóa minGap', () => {
  const d = mk(); assert.ok(d.canCallEarly()); const r = d.callEarly(); assert.equal(r.wave, 1); assert.ok(r.bonus > 0); assert.equal(d.wave, 1);
  assert.equal(d.canCallEarly(), false); assert.equal(d.callEarly(), null);
  d.update(EARLY_WAVE.minGap + 0.1); assert.ok(d.canCallEarly()); assert.ok(d.countdown < d.settings.interval);
});
test('đợt chạy tự nhiên vẫn đúng, không thả được khi countdown hết', () => { const d = mk(); d.countdown = 0.5; assert.equal(d.canCallEarly(), false); });
test('summarize đếm theo loại, bỏ quái chết', () => {
  const l = summarize([{ type: 'green', alive: true }, { type: 'green', alive: true }, { type: 'blue', alive: true }, { type: 'blue', alive: true, dying: true }, { type: 'red', alive: false }]);
  assert.equal(totalOf(l), 3); assert.equal(l.find((e) => e.type === 'green').count, 2); assert.equal(l.length, 2);
});
