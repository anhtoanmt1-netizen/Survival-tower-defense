import test from 'node:test';
import assert from 'node:assert/strict';
import { LINES, PERSONA_LINES, PAIRS, CONTEXTS, MAX_LEN, SenChat, TUNING, personaOf, PERSONA_IDS, ttlOf } from '../src/render/senChat.js';
import { SenBrain, SWAY } from '../src/render/senAnim.js';

const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const tw = (id, o = {}) => ({ id, x: id * 2, y: 0, tgt: true, d: 5, bigNear: false, kills: 0, onScreen: true, mood: 'alert', ...o });
const run = (chat, towers, secs, active = 3, dt = 0.05, fn) => { const msgs = []; for (let t = 0; t < secs; t += dt) { if (fn) fn(t, towers); for (const m of chat.update(dt, { towers, active })) msgs.push({ ...m, at: chat.t }); } return msgs; };

test('kho lời thoại: có đủ các câu gợi ý của yêu cầu, ngắn gọn, không rỗng', () => {
  const need = { taunt: ['Cũng ra gì đấy!', 'Yếu xìu!', 'Khò kú!', 'To đấy nhỉ!'], power: ['Máu trâu ghê!', 'Đánh lâu cũng chết thôi!', 'Ta là sen đá bất tử!'], challenge: ['Xem ai mạnh hơn!', 'Ai nhanh hơn nào?', 'Nhào vô!', 'Thí sinh tiếp theo!'],
    kill: ['Hết rồi sao?', 'Dễ như ăn kẹo!', 'Chưa kịp nóng máy!', 'Tiếp đi nào!'], fun: ['Ăn cơm chưa?', 'Ai tưới cho miếng nước!', 'Píu píu!', 'Hí hí!'], idle: ['Èo, buồn ngủ quá!', 'Chán ghê!', 'Có gì vui không?', 'Ngủ một chút nhé!'],
    angry: ['Ta thật sự bực rồi đấy!', 'Đừng chọc ta!', 'Lần này tới công chuyện!'], big: ['Wow, to chưa kìa!', 'Khổng lồ luôn!', 'Để ta xử lý!', 'Trông cũng đáng gờm đấy!'] };
  for (const [c, ls] of Object.entries(need)) for (const l of ls) assert.ok(LINES[c].includes(l), `${c}: ${l}`);
  for (const c of ['near', 'streak', 'assist', 'boss', 'win', 'wait', 'lose']) assert.ok(LINES[c].length >= 3, c);   // các tình huống mở rộng
  const all = [...Object.values(LINES).flat(), ...Object.values(PERSONA_LINES).flatMap((p) => Object.values(p).flat()), ...PAIRS.flatMap(([q, a]) => [q, ...a])];
  for (const l of all) assert.ok(l.length > 0 && l.length <= MAX_LEN, `quá dài/rỗng: ${l} (${l.length})`);
  for (const c of Object.keys(LINES)) assert.equal(new Set(LINES[c]).size, LINES[c].length, 'trùng trong ' + c);
  for (const p of Object.values(PERSONA_LINES)) for (const c of Object.keys(p)) assert.ok(CONTEXTS.includes(c), c);
  assert.ok(all.length >= 120);
});
test('tính cách cố định theo id và đủ đa dạng', () => {
  assert.equal(personaOf(7), personaOf(7)); assert.deepEqual(new Set(Array.from({ length: 60 }, (_, i) => personaOf(i + 1))), new Set(PERSONA_IDS));
  assert.ok(ttlOf('x') >= 2 && ttlOf('x'.repeat(28)) <= 3.6);
});
test('chọn câu ngẫu nhiên nhưng KHÔNG lặp liền kề / trong 6 câu gần nhất của cây', () => {
  const c = new SenChat({ rand: rng(1) }), st = c.state(3); const seq = []; for (let i = 0; i < 400; i++) seq.push(c.pick('taunt', st));
  for (let i = 1; i < seq.length; i++) assert.notEqual(seq[i], seq[i - 1]);
  assert.ok(new Set(seq).size >= LINES.taunt.length);   // dùng hết kho theo thời gian
});
test('nhịp nói: không quá maxLive+1 bong bóng, mỗi cây cách nhau >= 3s, tổng số câu có trần', () => {
  const chat = new SenChat({ rand: rng(2), maxLive: 3 }), towers = Array.from({ length: 8 }, (_, i) => tw(i + 1)), live = []; let peak = 0;
  const msgs = run(chat, towers, 180, 6, 0.05, () => { peak = Math.max(peak, chat.live.length); });
  assert.ok(msgs.length > 10, 'phải có hội thoại'); assert.ok(peak <= 4, 'đồng thời ' + peak); assert.ok(msgs.length / 3 <= 40, 'quá nhiều: ' + msgs.length);
  const last = new Map(); for (const m of msgs) { if (last.has(m.id)) assert.ok(m.at - last.get(m.id) >= 3, `cây ${m.id} nói dồn`); last.set(m.id, m.at); }
  for (const m of msgs) assert.ok(m.text && m.ttl >= 2 && m.ttl <= 3.6);
  assert.ok(new Set(msgs.map((m) => m.text)).size >= 15);   // đa dạng
});
test('không nói khi tắt, khi cây ngoài màn hình', () => {
  const a = new SenChat({ rand: rng(3) }); a.enabled = false; assert.equal(run(a, [tw(1), tw(2)], 60).length, 0);
  const b = new SenChat({ rand: rng(3) }); assert.equal(run(b, [tw(1, { onScreen: false }), tw(2, { onScreen: false })], 60).length, 0);
});
test('hạ gục: cây vừa hạ nói câu "kill"; 3 lần trong 4s thì "streak"', () => {
  const chat = new SenChat({ rand: rng(4) }), t1 = tw(1); const seen = new Set();
  const msgs = run(chat, [t1], 4, 3, 0.05, (t) => { if (Math.abs(t - 1) < 0.03 || Math.abs(t - 1.8) < 0.03 || Math.abs(t - 2.6) < 0.03) t1.kills++; });
  for (const m of msgs) seen.add(m.ctx); assert.ok(seen.has('streak'), [...seen].join()); assert.ok(msgs.find((m) => m.ctx === 'streak' && LINES.streak.includes(m.text)));
  const c2 = new SenChat({ rand: () => 0.05 }), t2 = tw(1); const m2 = run(c2, [t2], 3, 3, 0.05, (t) => { if (Math.abs(t - 0.5) < 0.03) t2.kills++; }); assert.ok(m2.some((m) => m.ctx === 'kill'));
});
test('đối đáp: một cây hỏi, cây bên cạnh trả lời sau ~1s bằng câu trong PAIRS', () => {
  const chat = new SenChat({ rand: rng(5) }), a = tw(1, { x: 0 }), b = tw(2, { x: 3 }); chat.cur = [a, b]; let found = false;
  for (let k = 0; k < 40 && !found; k++) { const c = new SenChat({ rand: rng(100 + k) }); c.cur = [a, b]; c.update(0.001, { towers: [a, b], active: 1 }); c.cur = [a, b];
    if (c.say(a, 'fun', { force: true }) && c.pending.length) { const q = c.out[0].text, pr = PAIRS.find((p) => p[0] === q); assert.ok(pr); c.out.length = 0; let reply = null;
      for (let t = 0; t < 2 && !reply; t += 0.05) { const o = c.update(0.05, { towers: [a, b], active: 1 }); reply = o.find((m) => m.id === 2); }
      assert.ok(reply && pr[1].includes(reply.text) && reply.at === undefined); found = true; } }
  assert.ok(found, 'không có cặp đối đáp nào');
});
test('sự kiện: hạ Boss / thắng / thua có lời thoại riêng', () => {
  for (const [type, ctx] of [['boss', 'boss'], ['win', 'win'], ['lose', 'lose']]) { const chat = new SenChat({ rand: rng(6) }), ts = [tw(1), tw(2), tw(3)]; chat.update(0.01, { towers: ts, active: 0 }); chat.out.length = 0; chat.notify(type); assert.ok(chat.out.length >= 1 && chat.out.every((m) => LINES[ctx].includes(m.text)), type); }
});
test('rảnh: chỉ chuyện phiếm (idle/wait/fun) sau quietAfter giây không có quái', () => {
  const chat = new SenChat({ rand: rng(7) }), ts = [tw(1, { tgt: false, mood: 'idle' }), tw(2, { tgt: false, mood: 'idle' })];
  const early = run(chat, ts, TUNING.quietAfter - 1, 0); assert.equal(early.length, 0);
  const late = run(chat, ts, 90, 0); assert.ok(late.length > 0 && late.every((m) => ['idle', 'wait', 'fun'].includes(m.ctx)));
});
test('quái lớn: nói "big" một lần rồi im lặng một khoảng; quái sát nách: "near"/"angry"', () => {
  const chat = new SenChat({ rand: rng(8) }), t1 = tw(1, { bigNear: true }); const msgs = run(chat, [t1], 10, 3); assert.equal(msgs.filter((m) => m.ctx === 'big').length, 1);
  const c2 = new SenChat({ rand: rng(9) }), t2 = tw(1, { d: 1 }); const m2 = run(c2, [t2], 120, 3); assert.ok(m2.some((m) => m.ctx === 'near' || m.ctx === 'angry'));
});
test('ngủ gật rồi có quái: "wake"', () => {
  const chat = new SenChat({ rand: rng(10) }), t1 = tw(1, { tgt: false, mood: 'sleepy' }); chat.state(1).cool = 0; run(chat, [t1], 1, 0); t1.tgt = true; t1.mood = 'alert';
  const msgs = run(chat, [t1], 6, 3); assert.ok(msgs.some((m) => m.ctx === 'wake' || LINES.wake.includes(m.text)));
});

test('đung đưa: nhỏ (<= ~7°), liên tục (không giật), có cả hai chiều, tắt khi đánh/gục', () => {
  const b = new SenBrain(21), base = { dt: 0.016, sdt: 0.016, building: false, p: 1, target: false, interval: 0.77, dbf: null }; let mx = -9, mn = 9, prev = 0, jump = 0;
  for (let t = 0; t < 120; t += 0.016) { const o = b.update({ ...base }); mx = Math.max(mx, o.sway); mn = Math.min(mn, o.sway); if (t > 0.2) jump = Math.max(jump, Math.abs(o.sway - prev)); prev = o.sway; }
  assert.ok(mx > 0.02 && mn < -0.02, `biên độ ${mn} .. ${mx}`); assert.ok(mx <= SWAY.max && mn >= -SWAY.max && SWAY.max < 0.13); assert.ok(jump < 0.006, 'giật ' + jump);
  const a = new SenBrain(22); for (let i = 0; i < 200; i++) a.update({ ...base }); let o; for (let i = 0; i < 80; i++) o = a.update({ ...base, target: true, cd: 0.1 }); assert.ok(Math.abs(o.sway) < 0.01, 'đang đánh phải gần như không lắc: ' + o.sway);
  const d = new SenBrain(23); for (let i = 0; i < 100; i++) d.update({ ...base }); d.die(); for (let i = 0; i < 100; i++) o = d.update({ ...base }); assert.ok(Math.abs(o.sway) < 1e-3);
});
test('đung đưa: mỗi cây có nhịp riêng (không đồng loạt)', () => {
  const base = { dt: 0.016, sdt: 0.016, building: false, p: 1, target: false, interval: 0.77, dbf: null }, a = new SenBrain(31), b = new SenBrain(97); let diff = 0;
  for (let i = 0; i < 600; i++) diff = Math.max(diff, Math.abs(a.update({ ...base }).sway - b.update({ ...base }).sway)); assert.ok(diff > 0.01);
});
