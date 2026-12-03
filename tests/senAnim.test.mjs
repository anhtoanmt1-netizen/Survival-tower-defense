import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SEN, TOWER_STAGE_LEVELS, towerStage } from '../src/config/art.js';
import { ALL_FRAMES, ANIMS, EXPR, SenBrain, STAGE_FX, ORBIT_FRAMES, SLEEP_AFTER, TIMELINES, attackTiming, attackFrame, projFrame, variantOf, sampleTimeline, timelineLength, DIE } from '../src/render/senAnim.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../public/assets/sen/${f}`, import.meta.url), 'utf8'));
const char = read('sen_da.json'), fx = read('sen_fx.json');
const base = { dt: 0.016, sdt: 0.016, building: false, p: 1, target: false, cd: undefined, interval: 0.77, shot: false, dbf: null, win: false, lose: false };
const run = (b, secs, over = {}, dt = 0.016) => { const ev = []; let o; for (let t = 0; t < secs; t += dt) { o = b.update({ ...base, ...over, dt, sdt: dt }); ev.push(...o.ev); } return { o, ev }; };

test('atlas nhân vật: đủ 41 khung, cùng canvas + cùng pivot khớp config SEN', () => {
  for (const f of ALL_FRAMES) assert.ok(char.frames[f], 'thiếu khung ' + f);
  assert.equal(Object.keys(char.frames).length, 41);
  for (const [n, fr] of Object.entries(char.frames)) {
    assert.deepEqual([fr.sourceSize.w, fr.sourceSize.h], SEN.cell, n);
    assert.ok(Math.abs(fr.pivot.x - SEN.pivot[0]) < 2e-3 && Math.abs(fr.pivot.y - SEN.pivot[1]) < 2e-3, 'pivot ' + n);
    assert.ok(fr.frame.x + fr.frame.w <= char.meta.size.w && fr.frame.y + fr.frame.h <= char.meta.size.h, 'ngoài atlas ' + n);
  }
});
test('thân Sen Đá rộng ~2 ô (64px) theo tỉ lệ wpp; thân không vượt khối 2x2 quá nhiều', () => {
  const w = char.frames.idle_1.frame.w * SEN.wpp;
  assert.ok(w > 56 && w < 78, 'rộng ' + w);           // gồm cả viền mờ; thân đặc ~64px
  for (let s = 0; s < 6; s++) assert.ok(SEN.stageScale[s] * SEN.bodyW <= 70 && SEN.stageScale[s] * SEN.bodyW >= 58);
});
test('atlas hiệu ứng: đạn/va chạm/chém/phụ đủ 3 hệ màu g/i/f', () => {
  for (const v of ['g', 'i', 'f']) {
    for (let i = 1; i <= 6; i++) assert.ok(fx.frames[`proj_${v}_${i}`], `proj_${v}_${i}`);
    for (let i = 1; i <= 4; i++) assert.ok(fx.frames[`impact_${v}_${i}`]);
    for (let i = 1; i <= 7; i++) assert.ok(fx.frames[`afx_${v}_${i}`]);
    for (let i = 1; i <= 19; i++) assert.ok(fx.frames[`sec_${v}_${String(i).padStart(2, '0')}`]);
    for (const o of ORBIT_FRAMES) assert.ok(fx.frames[o.replace('%', v)], o);
    assert.ok(fx.frames[`sec_${v}_12`] && fx.frames[`afx_${v}_5`]);
  }
  assert.ok(fx.frames.sec_g_15);
});
test('gai bay: 6 hình tiến hóa <-> 6 khung đạn; chí mạng lớn hơn một bậc; hệ màu theo kind', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((s) => projFrame('arrow', s)), ['proj_g_1', 'proj_g_2', 'proj_g_3', 'proj_g_4', 'proj_g_5', 'proj_g_6']);
  assert.equal(projFrame('ice', 0, true), 'proj_i_2'); assert.equal(projFrame('fire', 5, true), 'proj_f_6'); assert.equal(variantOf('zzz'), 'g');
  assert.equal(TOWER_STAGE_LEVELS.length + 1, SEN.names.length); assert.equal(STAGE_FX.orbit.length, 6);
  assert.equal(SEN.names[towerStage(15)], 'Sen Vương');
});
test('mọi hoạt ảnh gốc đều được dùng: idle/move/attack/hurt/die/victory/jump/expression', () => {
  const used = new Set([...Object.values(ANIMS).flatMap((a) => a.frames), ...Object.values(EXPR)]);
  for (const g of ['idle_7', 'move_8', 'attack_6', 'hurt_4', 'die_3', 'victory_4', 'jump_4', 'expr_sad', 'expr_sleepy', 'expr_calm', 'expr_angry', 'expr_default']) assert.ok(used.has(g), g);
});

test('xây: Sen Mầm ngủ lớn dần; xong thì nhảy lên rồi đáp (sự kiện hop -> land), rồi về idle', () => {
  const b = new SenBrain(3), gs = [];
  for (let i = 0; i <= 10; i++) { const o = b.update({ ...base, building: true, p: i / 10 }); assert.equal(o.frame, 'expr_sleepy'); gs.push(o.grow); }
  assert.ok(gs[0] < 0.4 && Math.max(...gs) >= 1 && Math.max(...gs) < 1.1 && Math.abs(gs[10] - 1) < 1e-9);   // nhỏ -> lớn dần, nhô nhẹ quá cỡ rồi về 1
  const { ev, o } = run(b, 1.2); assert.deepEqual(ev, ['charge', 'hop', 'land']); assert.match(o.frame, /^(idle|calm|expr)/);
  assert.ok(Math.abs(timelineLength('land') - 0.72) < 1e-9);
});
test('tiến hóa: gồng -> bật cao chớp sáng -> đỉnh -> đáp mạnh -> mừng', () => {
  const b = new SenBrain(4); run(b, 0.1); b.evolve(); let maxLift = 0, maxFlash = 0; const ev = [];
  for (let t = 0; t < timelineLength('evolve') + 0.05; t += 0.016) { const o = b.update({ ...base }); ev.push(...o.ev); maxLift = Math.max(maxLift, o.lift); maxFlash = Math.max(maxFlash, o.flash); }
  assert.deepEqual(ev, ['charge', 'hop', 'peak', 'land']); assert.ok(maxLift >= 30 && maxFlash > 0.9);
  assert.equal(run(b, 0.2).o.mood, 'cheer');
});
test('timeline: lấy mẫu đúng đoạn và kết thúc', () => {
  assert.equal(sampleTimeline('land', 0).seg.f, 'jump_1'); assert.equal(sampleTimeline('land', 0.2).seg.f, 'jump_2'); assert.equal(sampleTimeline('land', 5).done, true);
  for (const k of Object.keys(TIMELINES)) assert.ok(TIMELINES[k].every((g) => g.d > 0));
});
test('đòn đánh: thời lượng <= 0,9 chu kỳ bắn, gồng 3 khung rồi nhả ở khung 4', () => {
  for (const iv of [0.2, 0.3, 0.5, 0.77, 1.5]) { const t = attackTiming(iv); assert.ok(t.L <= Math.max(0.22, iv * 0.9) + 1e-9 && t.L >= 0.22 && Math.abs(t.W - t.L / 2) < 1e-9); }
  const { L, W } = attackTiming(0.77); assert.equal(attackFrame(0, L), 'attack_1'); assert.equal(attackFrame(W - 1e-3, L), 'attack_3'); assert.equal(attackFrame(W + 1e-3, L), 'attack_4'); assert.equal(attackFrame(L + 1, L), 'attack_6');
});
test('đòn đánh ĐỒNG BỘ với đếm ngược cd: nhả gai đúng khung 4, không nhả khi chưa bắn', () => {
  const b = new SenBrain(5); const { W } = attackTiming(0.77); run(b, 0.1, { target: true, cd: 0.6 });
  let o = b.update({ ...base, target: true, cd: W }); assert.equal(o.mood, 'attack'); assert.equal(o.phase, 'windup'); assert.equal(o.frame, 'attack_1');
  o = b.update({ ...base, target: true, cd: W / 2 }); assert.equal(o.frame, 'attack_2');
  o = b.update({ ...base, target: true, cd: 0 }); assert.equal(o.frame, 'attack_3'); assert.equal(o.ev.includes('release'), false); // giữ ở khung 3 tới khi mô phỏng bắn
  o = b.update({ ...base, target: true, cd: 0.77, shot: true }); assert.ok(o.ev.includes('release')); assert.equal(o.frame, 'attack_4'); assert.equal(o.phase, 'release'); assert.ok(o.recoil > 0.8);
  const r = run(b, 0.3, { target: true, cd: 0.4 }); assert.equal(r.ev.includes('release'), false); // chỉ một lần nhả mỗi phát bắn
});
test('đòn đánh: quái chạy khỏi tầm khi đang gồng thì hủy; bắn liên tục không chồng đòn', () => {
  const b = new SenBrain(6); b.update({ ...base, target: true, cd: 0.1 }); const o = b.update({ ...base, target: false, cd: 0.05 }); assert.notEqual(o.mood, 'attack');
  // mô phỏng 10 giây với tháp bắn thật: mỗi phát bắn đúng 1 sự kiện release
  const c = new SenBrain(7); let cd = 0.5, shots = 0, rel = 0, iv = 0.4;
  for (let t = 0; t < 10; t += 0.016) { cd -= 0.016; let shot = false; if (cd <= 0) { cd += iv; shot = true; shots++; } const oo = c.update({ ...base, target: true, cd, interval: iv, shot }); if (oo.ev.includes('release')) rel++; }
  assert.equal(rel, shots);
});
test('biểu cảm: có quái = angry; rảnh = idle, thi thoảng calm, ngủ gật sau SLEEP_AFTER giây, thức dậy khi có quái', () => {
  const b = new SenBrain(8); assert.equal(b.update({ ...base, target: true }).frame, EXPR.angry);
  const seen = new Set(); for (let t = 0; t < SLEEP_AFTER - 1; t += 0.05) seen.add(b.update({ ...base, dt: 0.05 }).mood); assert.ok(seen.has('idle') && seen.has('calm') && !seen.has('sleepy'));
  for (let t = 0; t < 2; t += 0.05) b.update({ ...base, dt: 0.05 }); assert.equal(b.update({ ...base }).mood, 'sleepy');
  const o = b.update({ ...base, target: true }); assert.ok(o.ev.includes('wake')); assert.equal(o.frame, EXPR.angry);
});
test('bị làm yếu (slime V2): mở đầu bị đánh, rồi choáng (ảo giác/khóa) hoặc buồn (chậm tốc bắn); hết thì hồi phục', () => {
  const b = new SenBrain(9); let o = b.update({ ...base, dbf: { miss: 0.3, lock: false, rate: 1 } }); assert.ok(o.ev.includes('hurt')); assert.equal(o.mood, 'hurt');
  o = run(b, 0.6, { dbf: { miss: 0.3, lock: false, rate: 1 } }).o; assert.equal(o.mood, 'dizzy'); assert.ok(['hurt_3', 'hurt_4'].includes(o.frame));
  assert.equal(run(new SenBrain(10), 0.6, { dbf: { miss: 0, lock: false, rate: 0.5 } }).o.mood, 'sad');
  assert.notEqual(run(b, 0.2, { dbf: null }).o.mood, 'dizzy');
});
test('nâng cấp mừng (victory), thắng = mừng mãi, thua = buồn', () => {
  const b = new SenBrain(11); b.cheer(); assert.equal(b.update({ ...base }).mood, 'cheer'); run(b, 1.1); assert.notEqual(b.update({ ...base }).mood, 'cheer');
  assert.equal(run(new SenBrain(12), 3, { win: true }).o.mood, 'victory'); assert.equal(run(new SenBrain(13), 1, { lose: true }).o.frame, EXPR.sad);
});
test('bị bán: gục 3 khung, mờ dần rồi tan (poof) đúng một lần; chớp trắng/lift không rò sang trạng thái khác', () => {
  const b = new SenBrain(14); run(b, 0.2); b.die(); const { ev, o } = run(b, DIE.len + 0.1);
  assert.deepEqual(ev, ['die', 'poof']); assert.equal(b.dead, true); assert.equal(o.alpha, 0); assert.equal(o.frame, 'die_3');
  const c = new SenBrain(15); c.evolve(); run(c, 2); const p = c.update({ ...base }); assert.equal(p.lift, 0); assert.equal(p.flash, 0); assert.equal(p.sx, 1);
});
test('hoạt ảnh chạy theo đồng hồ thật: dt thật > 0 dù mô phỏng đứng yên (sdt = 0)', () => {
  const b = new SenBrain(16); b.cheer(); let moved = false; for (let i = 0; i < 20; i++) { const o = b.update({ ...base, dt: 0.05, sdt: 0 }); if (o.frame === 'victory_3') moved = true; } assert.ok(moved);
});
