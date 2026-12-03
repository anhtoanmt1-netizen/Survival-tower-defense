// HOẠT ẢNH THÁP "SEN ĐÁ" — phần THUẦN (không Phaser) nên kiểm thử được bằng node (tests/senAnim.test.mjs).
// TowerRenderer chỉ việc đọc "pose" do SenBrain trả về mỗi khung rồi đặt vào sprite. Ánh xạ hoạt ảnh gốc -> vai trò tháp:
//   idle      : đứng thở khi không có quái                       expression: angry khi có quái trong tầm / calm thi thoảng thư giãn / sleepy khi quá lâu không có quái / sad khi bị làm yếu hoặc thua
//   attack    : 3 khung gồng (đếm ngược tới phát bắn, ĐỒNG BỘ với t.cd của mô phỏng) -> khung 4 là lúc nhả gai -> 2 khung thu chiêu
//   hurt      : bị slime V2 làm yếu (mở đầu) / bị đặt lại nhánh; choáng (sao) lặp khi bị ảo giác/khóa    die : bị bán (gục dần rồi tan)
//   jump      : xây xong "thức dậy nhảy lên" và tiến hóa (nhảy cao hơn + chớp sáng)                       victory: nâng cấp / chọn nhánh / thắng ván
//   move      : bóng kéo-thả khi đặt tháp (Sen Đá chạy theo ngón tay) + thẻ xây
const seq = (p, n) => Array.from({ length: n }, (_, i) => `${p}_${i + 1}`);
export const ANIMS = {
  idle: { frames: seq('idle', 7), fps: 8, loop: true },
  move: { frames: seq('move', 8), fps: 12, loop: true },
  attack: { frames: seq('attack', 6), fps: 12, loop: false },
  hurt: { frames: seq('hurt', 4), fps: 10, loop: false },
  dizzy: { frames: ['hurt_3', 'hurt_4'], fps: 5, loop: true },
  die: { frames: seq('die', 3), fps: 6, loop: false },
  victory: { frames: seq('victory', 4), fps: 8, loop: true },
  jump: { frames: seq('jump', 4), fps: 8, loop: false },
};
export const EXPR = { default: 'expr_default', angry: 'expr_angry', calm: 'expr_calm', sleepy: 'expr_sleepy', sad: 'expr_sad' };
export const ALL_FRAMES = [...new Set([...Object.values(ANIMS).flatMap((a) => a.frames), ...Object.values(EXPR)])];
export const frameAt = (anim, t) => { const a = ANIMS[anim], n = a.frames.length, i = Math.floor(t * a.fps); return a.frames[a.loop ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i))]; };

// Hệ màu theo hệ gai (stats.kind): g = tự nhiên (xanh/hồng), i = băng, f = lửa. Khớp tiền tố khung trong sen_fx.json.
export const VARIANT = { arrow: 'g', ice: 'i', fire: 'f' };
export const variantOf = (kind) => VARIANT[kind] || 'g';
// Gai bay theo hình tiến hóa (6 hình <-> 6 khung đạn nhỏ -> lớn); chí mạng dùng khung lớn hơn một bậc.
export const projFrame = (kind, stage, crit = false) => `proj_${variantOf(kind)}_${Math.min(6, Math.max(1, stage + 1 + (crit ? 1 : 0)))}`;

// ---- Đòn đánh: tổng thời lượng L <= 0,9 chu kỳ bắn (không chồng đòn sau), gồng W = nửa đầu (3/6 khung) ----
export const ATTACK = { maxLen: 0.5, minLen: 0.22, fill: 0.9, recoilTime: 0.12 };
export function attackTiming(interval) { const L = Math.max(ATTACK.minLen, Math.min(ATTACK.maxLen, (interval || 0.8) * ATTACK.fill)); return { L, W: L * 0.5 }; }
export const attackFrame = (t, L) => `attack_${Math.max(1, Math.min(6, Math.floor((t / L) * 6) + 1))}`;

// ---- Timeline nhảy: mỗi đoạn {f: khung, d: giây, lift: [đầu,cuối] px nhấc khỏi đất, sx/sy: co giãn, flash: chớp 0..1, ease, ev: sự kiện khi VÀO đoạn} ----
export const TIMELINES = {
  land: [   // xây xong: thức dậy, nhảy lên, đáp xuống
    { f: 'jump_1', d: 0.14, sx: [1.05, 1.07], sy: [0.93, 0.9], ev: 'charge' },
    { f: 'jump_2', d: 0.22, lift: [0, 20], sx: [0.97, 0.97], sy: [1.05, 1.05], ease: 'out', ev: 'hop' },
    { f: 'jump_3', d: 0.16, lift: [20, 0], ease: 'in' },
    { f: 'jump_4', d: 0.2, sx: [1.07, 1], sy: [0.9, 1], ev: 'land' },
  ],
  evolve: [ // tiến hóa: gồng lực, bật cao + chớp trắng, đáp mạnh
    { f: 'jump_1', d: 0.2, sx: [1.06, 1.1], sy: [0.92, 0.86], ev: 'charge' },
    { f: 'jump_2', d: 0.3, lift: [0, 30], flash: [0.4, 1], ease: 'out', sx: [0.96, 0.96], sy: [1.06, 1.06], ev: 'hop' },
    { f: 'jump_2', d: 0.16, lift: [30, 32], flash: [1, 0.7], ev: 'peak' },
    { f: 'jump_3', d: 0.2, lift: [32, 0], flash: [0.5, 0], ease: 'in' },
    { f: 'jump_4', d: 0.22, sx: [1.1, 1], sy: [0.86, 1], ev: 'land' },
  ],
};
export const timelineLength = (tl) => TIMELINES[tl].reduce((s, g) => s + g.d, 0);
const EASE = { out: (u) => 1 - (1 - u) * (1 - u), in: (u) => u * u };
const mix = (r, u, def) => (r ? r[0] + (r[1] - r[0]) * u : def);
// Lấy mẫu timeline tại thời điểm t (giây). Trả về {idx, seg, u, done}
export function sampleTimeline(name, t) {
  const tl = TIMELINES[name]; let acc = 0;
  for (let i = 0; i < tl.length; i++) { const g = tl[i]; if (t < acc + g.d) return { idx: i, seg: g, u: (t - acc) / g.d, done: false }; acc += g.d; }
  const last = tl[tl.length - 1]; return { idx: tl.length - 1, seg: last, u: 1, done: true };
}

export const SLEEP_AFTER = 16;           // giây không có quái trong tầm -> ngủ gật (zZ)
export const RELAX = { every: [7, 12], len: 1.15 };  // thi thoảng nhắm mắt thư giãn (calm) khi rảnh
export const HURT_LEN = 0.42, CHEER_LEN = 1.0;
// Đung đưa tự nhiên: hai sóng chậm chồng nhau + thỉnh thoảng "ngó" sang trái/phải một nhịp mềm. CHỈ xoay thân quanh gốc (rad) — không đổi vị trí/tầm/vùng đánh.
// Biên độ theo trạng thái: đứng chơi lắc nhiều, đang canh chừng ít, đang đánh/nhảy/bị đánh/gục thì tắt (đã có chuyển động riêng).
export const SWAY = { base: 0.026, slow: 0.012, kick: [0.03, 0.065], kickLen: 1.1, kickEvery: [4, 10], max: 0.12,
  amp: { idle: 1, calm: 0.8, sleepy: 0.5, alert: 0.35, sad: 0.6, dizzy: 0.5, cheer: 0.25, victory: 0.2 } };
export const DIE = { len: 1.0, frames: [0.25, 0.5], fadeFrom: 0.62 };

// Bảng hiệu ứng theo HÌNH TIẾN HÓA (0..5). orbit: số lá/tia sáng bay quanh; wind: vòng gió xoay sau lưng; moon: vầng trăng; twinkle: lấp lánh trên đỉnh.
export const STAGE_FX = {
  orbit:   [0, 2, 3, 4, 5, 6],
  wind:    [0, 0, 0, 0.45, 0.55, 0.62],
  moon:    [0, 0, 0, 0, 0.45, 0.6],
  twinkle: [0, 0, 0, 0, 0, 1],
  windScale: [0, 0, 0, 1.55, 1.7, 1.9],
};
export const ORBIT_FRAMES = ['sec_%_07', 'sec_%_08', 'sec_%_18', 'sec_%_13', 'sec_%_14', 'sec_%_08'];   // % = hệ màu; lá nhỏ, lá dài, lá, sao nhỏ, sao lớn

// Bộ não trạng thái của MỘT tháp. update(ctx) mỗi khung -> pose (đối tượng dùng lại, KHÔNG giữ tham chiếu qua khung).
//  ctx: {dt (giây THẬT: hoạt ảnh trang trí chạy cả khi game tạm dừng vì mở bảng tháp), sdt (giây MÔ PHỎNG: thu chiêu sau đòn), building, p (0..1 tiến độ xây),
//        target (có quái trong tầm), cd (đếm ngược tới phát bắn của mô phỏng, giây; undefined = không biết), interval (1/tốc độ bắn), shot (vừa bắn trong khung này),
//        dbf (null | {lock,miss,rate}), win, lose}
export class SenBrain {
  constructor(seed = 1) {
    this.rs = (seed >>> 0) || 1; this.clock = 0; this.phase = this.rand() * 6.28; this.mode = 'idle';
    this.tl = null; this.tlT = 0; this.tlIdx = -1; this.then = null; this.atk = null; this.cheerT = 0; this.hurtT = 0; this.hadDbf = false;
    this.sinceTarget = 0; this.relaxIn = this.nextRelax(); this.relaxT = 0; this.alertT = 0; this.wasSleepy = false; this.dieT = 0; this.dead = false; this.dieStarted = false;
    this.swW = 0.9 + this.rand() * 0.7; this.swPh = this.rand() * 6.28; this.swAmp = 0; this.kickIn = SWAY.kickEvery[0] * this.rand(); this.kickT = 0; this.kickDir = 1; this.kickA = 0.04;
    this.pose = { frame: 'idle_1', sway: 0, lift: 0, sx: 1, sy: 1, grow: 1, alpha: 1, flash: 0, recoil: 0, phase: null, u: 0, mood: 'idle', breathe: false, ev: [] };
  }
  rand() { this.rs = (Math.imul(this.rs, 1664525) + 1013904223) >>> 0; return this.rs / 4294967296; }
  nextRelax() { const [a, b] = RELAX.every; return a + this.rand() * (b - a); }
  play(name, then = null) { this.tl = name; this.tlT = 0; this.tlIdx = -1; this.then = then; this.atk = null; this.hurtT = 0; }
  evolve() { if (this.mode !== 'die') this.play('evolve', 'cheer'); }
  cheer(sec = CHEER_LEN) { if (this.mode !== 'die') this.cheerT = Math.max(this.cheerT, sec); }
  hurt() { if (this.mode !== 'die' && !this.tl) { this.hurtT = HURT_LEN; this.atk = null; } }
  die() { if (this.mode !== 'die') { this.mode = 'die'; this.dieT = 0; this.tl = null; this.atk = null; this.cheerT = 0; this.hurtT = 0; this.dieStarted = false; } }
  // Một nhịp đung đưa: trả về góc xoay (rad), mượt theo thời gian, biên độ chuyển dần giữa các trạng thái (không giật)
  swayStep(dt, mood) {
    const target = SWAY.amp[mood] ?? 0; this.swAmp += (target - this.swAmp) * Math.min(1, dt * 6);
    this.kickIn -= dt; if (this.kickIn <= 0 && this.swAmp > 0.3 && !this.kickT) { this.kickT = SWAY.kickLen; this.kickDir = this.rand() < 0.5 ? -1 : 1; const [a, b] = SWAY.kick; this.kickA = a + this.rand() * (b - a); const [e, f] = SWAY.kickEvery; this.kickIn = e + this.rand() * (f - e); }
    let k = 0; if (this.kickT > 0) { this.kickT = Math.max(0, this.kickT - dt); k = this.kickDir * this.kickA * Math.sin(Math.PI * (1 - this.kickT / SWAY.kickLen)); }
    this.swT = (this.swT || 0) + dt * (mood === 'sleepy' ? 0.55 : 1) * this.swW;   // cộng dồn pha (đổi tốc độ không làm nhảy góc)
    return Math.max(-SWAY.max, Math.min(SWAY.max, this.swAmp * (SWAY.base * Math.sin(this.swT + this.swPh) + SWAY.slow * Math.sin(this.swT * 0.43 + this.swPh * 1.7) + k)));
  }
  update(c) { const o = this.step(c); o.sway = this.swayStep(c.dt || 0, o.mood); return o; }
  step(c) {
    const o = this.pose, dt = c.dt || 0, sdt = c.sdt ?? 0; o.ev.length = 0;
    o.lift = 0; o.sx = 1; o.sy = 1; o.grow = 1; o.alpha = 1; o.flash = 0; o.recoil = 0; o.phase = null; o.u = 0; o.breathe = false; o.mood = 'idle';
    this.clock += dt;
    // 1) bị bán: gục dần rồi tan
    if (this.mode === 'die') {
      if (!this.dieStarted) { this.dieStarted = true; o.ev.push('die'); }
      this.dieT += dt; const t = this.dieT, [a, b] = DIE.frames; o.frame = t < a ? 'die_1' : t < b ? 'die_2' : 'die_3'; o.mood = 'die';
      o.sy = 1 - 0.12 * Math.min(1, t / DIE.len); o.alpha = t < DIE.fadeFrom ? 1 : Math.max(0, 1 - (t - DIE.fadeFrom) / (DIE.len - DIE.fadeFrom));
      if (t >= DIE.len && !this.dead) { this.dead = true; o.ev.push('poof'); } return o;
    }
    // 2) đang xây: Sen Mầm ngủ, lớn dần
    if (c.building) {
      this.mode = 'build'; this.tl = null; this.atk = null; const p = Math.max(0, Math.min(1, c.p ?? 0)), c1 = 1.70158; // easeOutBack: lớn dần rồi nhô nhẹ quá cỡ
      const eo = 1 + (c1 + 1) * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
      o.frame = EXPR.sleepy; o.grow = 0.3 + 0.7 * Math.max(0, Math.min(1.08, eo)); o.alpha = 0.45 + 0.55 * p; o.mood = 'build'; o.breathe = true; this.sinceTarget = 0; return o;
    }
    if (this.mode === 'build') { this.mode = 'idle'; this.play('land'); }
    // 3) timeline nhảy (xây xong / tiến hóa)
    if (this.tl) {
      this.tlT += dt; const s = sampleTimeline(this.tl, this.tlT);
      for (let i = this.tlIdx + 1; i <= s.idx; i++) { const e = TIMELINES[this.tl][i].ev; if (e) o.ev.push(e); } this.tlIdx = Math.max(this.tlIdx, s.idx);
      const g = s.seg, k = EASE[g.ease] ? EASE[g.ease](s.u) : s.u;
      o.frame = g.f; o.lift = mix(g.lift, k, 0); o.sx = mix(g.sx, s.u, 1); o.sy = mix(g.sy, s.u, 1); o.flash = mix(g.flash, s.u, 0); o.mood = 'jump';
      if (s.done) { const th = this.then; this.tl = null; this.then = null; if (th === 'cheer') this.cheerT = CHEER_LEN; }
      return o;
    }
    // 4) bị đánh (mở đầu bị làm yếu / đặt lại nhánh)
    if (this.hurtT > 0) {
      this.hurtT = Math.max(0, this.hurtT - dt); o.frame = `hurt_${Math.max(1, Math.min(4, Math.floor(((HURT_LEN - this.hurtT) / HURT_LEN) * 4) + 1))}`; o.mood = 'hurt'; return o;
    }
    const dbf = c.dbf || null; if (dbf && !this.hadDbf) { this.hadDbf = true; this.hurtT = HURT_LEN; o.ev.push('hurt'); this.atk = null; o.frame = 'hurt_1'; o.mood = 'hurt'; return o; }
    if (!dbf) this.hadDbf = false;
    // 5) hết ván: thắng = mừng, thua = buồn
    if (c.win) { o.frame = frameAt('victory', this.clock); o.mood = 'victory'; return o; }
    if (c.lose) { o.frame = EXPR.sad; o.mood = 'sad'; o.breathe = true; return o; }
    // 6) đòn đánh
    const iv = c.interval || 0.8, tm = attackTiming(iv);
    if (this.atk) {
      const a = this.atk;
      if (!a.released) {
        if (c.shot) { a.released = true; a.t = Math.max(a.t, tm.W); o.ev.push('release'); }
        else if (!c.target) this.atk = null;                                                           // quái chạy khỏi tầm trước khi bắn: hủy đòn
        else if (c.cd !== undefined) a.t = Math.min(tm.W - 1e-4, Math.max(a.t, tm.W - Math.max(0, c.cd))); // gồng bám theo đếm ngược của mô phỏng
        else a.t = Math.min(tm.W - 1e-4, a.t + sdt);
      } else { a.t += sdt; if (a.t >= tm.L) this.atk = null; }
    } else if (c.shot) { this.atk = { t: tm.W, released: true }; o.ev.push('release'); }
    else if (c.target && c.cd !== undefined && c.cd >= 0 && c.cd <= tm.W) this.atk = { t: tm.W - c.cd, released: false };
    if (this.atk) {
      const a = this.atk; this.sinceTarget = 0; this.wasSleepy = false; this.relaxIn = this.nextRelax(); this.relaxT = 0;
      o.frame = attackFrame(a.t, tm.L); o.mood = 'attack'; o.phase = !a.released ? 'windup' : a.t - tm.W < 0.1 ? 'release' : 'recover'; o.u = !a.released ? a.t / tm.W : (a.t - tm.W) / (tm.L - tm.W);
      if (a.released) o.recoil = Math.max(0, 1 - (a.t - tm.W) / ATTACK.recoilTime); return o;
    }
    // 7) mừng (nâng cấp / chọn nhánh)
    if (this.cheerT > 0) { this.cheerT = Math.max(0, this.cheerT - dt); o.frame = frameAt('victory', CHEER_LEN - this.cheerT); o.mood = 'cheer'; return o; }
    // 8) bị làm yếu: choáng (ảo giác/khóa) hoặc buồn (chậm tốc bắn)
    if (dbf && (dbf.lock || dbf.miss > 0)) { o.frame = frameAt('dizzy', this.clock); o.mood = 'dizzy'; return o; }
    if (dbf && dbf.rate < 1) { o.frame = EXPR.sad; o.mood = 'sad'; o.breathe = true; return o; }
    // 9) rảnh / cảnh giác / ngủ gật
    if (c.target) {
      if (this.wasSleepy) { this.wasSleepy = false; this.alertT = 0.5; o.ev.push('wake'); }
      this.sinceTarget = 0; this.relaxT = 0; o.frame = EXPR.angry; o.mood = 'alert'; o.breathe = true; return o;
    }
    this.sinceTarget += dt;
    if (this.sinceTarget >= SLEEP_AFTER) { this.wasSleepy = true; o.frame = EXPR.sleepy; o.mood = 'sleepy'; o.breathe = true; return o; }
    if (this.relaxT > 0) { this.relaxT -= dt; o.frame = EXPR.calm; o.mood = 'calm'; o.breathe = true; return o; }
    this.relaxIn -= dt; if (this.relaxIn <= 0) { this.relaxIn = this.nextRelax(); this.relaxT = RELAX.len; }
    o.frame = frameAt('idle', this.clock); o.mood = 'idle'; return o;
  }
}
