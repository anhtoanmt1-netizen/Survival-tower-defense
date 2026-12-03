// HỘI THOẠI GIỮA CÁC CÂY SEN ĐÁ — phần THUẦN (không Phaser), kiểm thử bằng node (tests/senChat.test.mjs).
// SenChat nhận ảnh chụp trạng thái mỗi khung (tháp nào đang đánh, quái gần/lớn, số hạ gục…) và quyết định AI nói gì; ChatBubbles (Phaser) chỉ việc vẽ.
// Không đụng mô phỏng: chỉ ĐỌC trạng thái. Nhịp nói được chặn chặt (khoảng cách tối thiểu giữa 2 câu, số bong bóng đồng thời, hồi chiêu từng cây) để không rối màn hình và không tốn hiệu năng.
// Lời thoại: ngắn (<= 28 ký tự), tiếng Việt, mỗi cây có TÍNH CÁCH riêng (cố định theo id) nên có cây hay trêu, cây nóng tính, cây lười…
export const LINES = {
  taunt: ['Cũng ra gì đấy!', 'Yếu xìu!', 'Khò kú!', 'To đấy nhỉ!', 'Chỉ có vậy thôi hả?', 'Gãi ngứa cho ta à?', 'Xí, nhẹ hều!', 'Tới đây mà chịu trận!'],
  power: ['Máu trâu ghê!', 'Đánh lâu cũng chết thôi!', 'Ta là sen đá bất tử!', 'Cứng đầu hen!', 'Gai ta còn nhiều lắm!', 'Chịu đòn dai đấy!'],
  challenge: ['Xem ai mạnh hơn!', 'Ai nhanh hơn nào?', 'Nhào vô!', 'Thí sinh tiếp theo!', 'Một chọi một đi!', 'Lên đây nào!', 'Đứa nào dám tới?'],
  kill: ['Hết rồi sao?', 'Dễ như ăn kẹo!', 'Chưa kịp nóng máy!', 'Tiếp đi nào!', 'Gọn lẹ!', 'Một cái là xong!', 'Bye bye nha!', 'Hạ gục!'],
  fun: ['Ăn cơm chưa?', 'Ai tưới cho miếng nước!', 'Píu píu!', 'Hí hí!', 'Hôm nay nắng đẹp ghê!', 'Tui xinh không?', 'Lá tui bóng chưa?', 'Hát tí nhé la la!'],
  idle: ['Èo, buồn ngủ quá!', 'Chán ghê!', 'Có gì vui không?', 'Ngủ một chút nhé!', 'Quái đâu hết rồi?', 'Ngáp... hoáng...', 'Đếm lá cho vui nè!'],
  angry: ['Ta thật sự bực rồi đấy!', 'Đừng chọc ta!', 'Lần này tới công chuyện!', 'Hết chịu nổi rồi!', 'Gai ta không đùa đâu!', 'Grrr... lại gần thử xem!'],
  big: ['Wow, to chưa kìa!', 'Khổng lồ luôn!', 'Để ta xử lý!', 'Trông cũng đáng gờm đấy!', 'Ối giồi ôi, bự quá!', 'Cả team ơi, hàng khủng!'],
  near: ['Gần quá rồi!', 'Lại gần làm gì?', 'Ê, đứng yên đó!', 'Đừng có cắn ta!', 'Quái tới sát nách rồi!', 'Bắn nhanh lên!'],
  streak: ['Combo luôn nè!', 'Ta đang lên đồng!', 'Liên hoàn gai!', 'Không dừng lại được!', 'Nóng máy rồi nha!', 'Hạ gục hàng loạt!'],
  assist: ['Giỏi lắm bạn ơi!', 'Đỉnh nè!', 'Yểm trợ tốt đấy!', 'Hai ta một nhà!', 'Cảm ơn nha!', 'Cùng nhau nào!'],
  boss: ['Hạ được Boss rồi!', 'Boss mà cũng gục!', 'Cả vườn thắng rồi!', 'Hết hồn con Boss!', 'Đỉnh của chóp!'],
  win: ['Chiến thắng rồi!', 'Cả vườn ăn mừng!', 'Quá đã luôn!', 'Tụi mình làm được rồi!', 'Hoan hô sen đá!'],
  lose: ['Huhu, thua rồi...', 'Lần sau nhé...', 'Hic... tiếc quá...'],
  wait: ['Chờ mòn cả lá...', 'Sao lâu thế nhỉ?', 'Đợt sau khi nào tới?', 'Rảnh quá đi mất!', 'Ngồi không mọc rễ luôn...'],
  wake: ['Hửm? Có quái hả?', 'Ai đánh thức ta đấy?', 'Dậy rồi dậy rồi!', 'Tỉnh ngủ rồi nè!'],
};
// Lời thoại riêng theo tính cách (cộng thêm vào kho chung của ngữ cảnh đó)
export const PERSONA_LINES = {
  nghich: { taunt: ['Lêu lêu, đuổi không kịp!', 'Bắt ta đi nè!'], fun: ['Píu píu bùm!', 'Chơi trốn tìm không?'], kill: ['Bùm chéo!'] },
  nong: { angry: ['Ta nổ tung bây giờ!', 'Muốn ăn gai hả?!'], kill: ['Đã chưa?!', 'Còn đứa nào nữa?!'], near: ['Tránh ra!'] },
  luoi: { idle: ['Zzz... năm phút nữa thôi...', 'Lười nhúc nhích quá...'], wait: ['Cho ta ngủ tiếp đi...'], taunt: ['Lười đánh mà vẫn thắng.'] },
  ngau: { power: ['Bất bại là ta.'], taunt: ['Thế thôi à?', 'Chán, không đủ trình.'], big: ['Hàng đẹp đấy.'] },
  ngot: { fun: ['Tụi mình dễ thương nhất!', 'Thương cả vườn nhiều lắm!'], assist: ['Bạn mạnh quá à!', 'Có bạn thật vui!'], kill: ['Xin lỗi nha, hết giờ rồi!'] },
};
// Đối đáp giữa hai cây gần nhau: [câu hỏi, các câu trả lời]
export const PAIRS = [
  ['Ăn cơm chưa?', ['Ăn rồi, no ú!', 'Chưa, đang đợi nước nè!', 'Ăn gì, đánh quái đã!']],
  ['Ai tưới cho miếng nước!', ['Đợi mưa đi bạn!', 'Có ngay, nước đây!', 'Ta cũng khát nè!']],
  ['Píu píu!', ['Píu píu bùm!', 'Hí hí, trúng rồi!', 'Bắn cho đã vào!']],
  ['Tui xinh không?', ['Xinh nhất vườn luôn!', 'Lá hơi lệch nha!', 'Xinh, mà ta xinh hơn!']],
  ['Hôm nay nắng đẹp ghê!', ['Quang hợp thôi!', 'Nắng quá, lá cháy mất!', 'Đẹp để bắn quái!']],
  ['Hát tí nhé la la!', ['La la la~', 'Hát dở ẹc à!', 'Cho ta hát cùng!']],
  ['Cược không, ai hạ nhiều hơn?', ['Chơi luôn, thua mời nước!', 'Ta thắng chắc!', 'Cược thì cược!']],
];
export const CONTEXTS = Object.keys(LINES);
export const PERSONAS = { nghich: 'Nghịch ngợm', nong: 'Nóng tính', luoi: 'Lười biếng', ngau: 'Ngầu lòi', ngot: 'Ngọt ngào' };
export const PERSONA_IDS = Object.keys(PERSONAS);
export const PERSONA_COLOR = { nghich: 0xf07ab0, nong: 0xe5533d, luoi: 0x6f9fd8, ngau: 0x3b6fb5, ngot: 0xf2b134 };   // viền bong bóng theo tính cách
// Trọng số chọn ngữ cảnh theo tính cách (chiến đấu / rảnh)
const FIGHT = ['taunt', 'power', 'challenge', 'angry'], QUIET = ['idle', 'wait', 'fun'];
export const WEIGHTS = {
  nghich: { taunt: 1.5, power: 0.8, challenge: 1.3, angry: 0.4, idle: 0.8, wait: 0.8, fun: 1.8 },
  nong:   { taunt: 1.2, power: 0.6, challenge: 1.5, angry: 2.2, idle: 0.6, wait: 1, fun: 0.5 },
  luoi:   { taunt: 0.7, power: 0.8, challenge: 0.4, angry: 0.5, idle: 2, wait: 2, fun: 0.8 },
  ngau:   { taunt: 1.2, power: 1.7, challenge: 1.2, angry: 0.7, idle: 0.7, wait: 0.8, fun: 0.6 },
  ngot:   { taunt: 0.5, power: 0.8, challenge: 0.7, angry: 0.3, idle: 1, wait: 1, fun: 2 },
};
export const TUNING = { gap: 0.9, decide: 0.3, coolFight: [7, 12], coolKill: [3, 6], quietAfter: 8, replyDelay: 1.05, pairRange: 8, nearDist: 2, bigRepeat: 25 };
export const MAX_LEN = 28;
export const ttlOf = (text) => Math.max(2, Math.min(3.6, 1.7 + 0.055 * text.length));
export const personaOf = (id) => PERSONA_IDS[(Math.imul(id | 0, 2654435761) >>> 0) % PERSONA_IDS.length];
const poolOf = (ctx, persona) => [...LINES[ctx], ...(PERSONA_LINES[persona]?.[ctx] || [])];

export class SenChat {
  constructor({ rand = Math.random, maxLive = 3 } = {}) {
    this.rand = rand; this.maxLive = maxLive; this.enabled = true; this.t = 0; this.gap = 0; this.dec = 0.3; this.quiet = 0;
    this.st = new Map(); this.live = []; this.pending = []; this.out = []; this.recent = []; this.bigT = -99;
  }
  state(id) { let s = this.st.get(id); if (!s) { s = { persona: personaOf(id), cool: this.range([2, 6]), recent: [], kills: null, kt: [], seenBig: false, asleep: false }; this.st.set(id, s); } return s; }
  range([a, b]) { return a + this.rand() * (b - a); }
  roll(p) { return this.rand() < p; }
  // chọn câu: không trùng 6 câu gần nhất của cây đó, cũng không trùng 8 câu gần nhất toàn vườn; hết câu mới thì xóa lịch sử
  pick(ctx, st) {
    let pool = poolOf(ctx, st.persona), fresh = pool.filter((l) => !st.recent.includes(l) && !this.recent.includes(l));
    if (!fresh.length) fresh = pool.filter((l) => !st.recent.includes(l)); if (!fresh.length) { st.recent.length = 0; fresh = pool; }
    const line = fresh[Math.floor(this.rand() * fresh.length)]; st.recent.push(line); if (st.recent.length > 6) st.recent.shift(); this.recent.push(line); if (this.recent.length > 8) this.recent.shift(); return line;
  }
  speaking(id) { return this.live.some((l) => l.id === id) || this.pending.some((p) => p.id === id); }
  free() { return this.live.length < this.maxLive; }
  emit(id, ctx, text) { const m = { id, ctx, text, ttl: ttlOf(text) }; this.out.push(m); this.live.push({ id, until: this.t + m.ttl }); return m; }
  say(tw, ctx, { force = false, cool } = {}) {
    const st = this.state(tw.id); if (!this.enabled || !tw.onScreen || this.speaking(tw.id)) return false;
    if (!force && (this.gap > 0 || !this.free())) return false; if (force && !this.free() && this.live.length >= this.maxLive + 1) return false;
    let text, reply = null;
    if (ctx === 'fun' && this.roll(0.65)) { // đối đáp với cây bên cạnh
      const mate = this.mate(tw); if (mate) { const pr = PAIRS[Math.floor(this.rand() * PAIRS.length)]; if (!this.recent.includes(pr[0]) && !st.recent.includes(pr[0])) { text = pr[0]; reply = { mate, line: pr[1][Math.floor(this.rand() * pr[1].length)] }; } }
    }
    if (!text) text = this.pick(ctx, st); else { st.recent.push(text); if (st.recent.length > 6) st.recent.shift(); this.recent.push(text); if (this.recent.length > 8) this.recent.shift(); }
    this.emit(tw.id, ctx, text); this.gap = TUNING.gap; st.cool = cool ?? this.range(ctx === 'kill' || ctx === 'streak' ? TUNING.coolKill : TUNING.coolFight);
    if (reply) { this.pending.push({ at: this.t + TUNING.replyDelay, id: reply.mate.id, text: reply.line, ctx: 'fun' }); this.state(reply.mate.id).cool = Math.max(this.state(reply.mate.id).cool, 5); }
    return true;
  }
  mate(tw) { let best = null, bd = TUNING.pairRange; for (const o of this.cur || []) { if (o.id === tw.id || !o.onScreen || this.speaking(o.id) || this.state(o.id).cool > 3) continue; const d = Math.hypot(o.x - tw.x, o.y - tw.y); if (d < bd) { bd = d; best = o; } } return best; }
  // Sự kiện từ ngoài: 'boss' (hạ Boss), 'win', 'lose'. Một vài cây nói ngay (bỏ qua khoảng cách nhưng vẫn tôn trọng số bong bóng tối đa)
  notify(type) {
    const list = (this.cur || []).filter((o) => o.onScreen && !this.speaking(o.id)); const n = type === 'lose' ? 2 : type === 'win' ? 3 : 2;
    for (let i = 0; i < n && list.length; i++) { const k = Math.floor(this.rand() * list.length), tw = list.splice(k, 1)[0]; this.say(tw, type, { force: true, cool: 8 }); }
  }
  // snap: {towers:[{id,x,y,tgt,d,bigNear,kills,onScreen,mood}], active}. dt: giây thật. Trả về mảng lời thoại mới {id,ctx,text,ttl} (dùng lại, đọc ngay).
  update(dt, snap) {
    this.out.length = 0; this.t += dt; this.gap = Math.max(0, this.gap - dt); this.cur = snap.towers;
    for (let i = this.live.length - 1; i >= 0; i--) if (this.live[i].until <= this.t) this.live.splice(i, 1);
    for (let i = this.pending.length - 1; i >= 0; i--) { const p = this.pending[i]; if (p.at <= this.t) { this.pending.splice(i, 1); const tw = snap.towers.find((o) => o.id === p.id); if (tw?.onScreen && this.enabled && this.free()) this.emit(p.id, p.ctx, p.text); } }
    this.dec -= dt; if (this.dec > 0) return this.out; const step = TUNING.decide - this.dec; this.dec = TUNING.decide;
    this.quiet = snap.active === 0 ? this.quiet + step : 0;
    for (const tw of snap.towers) {
      const st = this.state(tw.id); st.cool -= step;
      if (st.kills === null) st.kills = tw.kills || 0;
      if (tw.kills > st.kills) {                                       // vừa hạ gục
        st.kills = tw.kills; st.kt.push(this.t); st.kt = st.kt.filter((x) => this.t - x < 4);
        if (st.kt.length >= 3 && this.say(tw, 'streak', { force: true })) st.kt.length = 0;
        else if (this.roll(0.32) && st.cool <= 0 || this.roll(0.12)) this.say(tw, 'kill', { cool: this.range(TUNING.coolKill) });
        const o = snap.towers.find((x) => x.id !== tw.id && x.onScreen && Math.hypot(x.x - tw.x, x.y - tw.y) < TUNING.pairRange); if (o && this.roll(0.18)) this.say(o, 'assist');
        continue;
      }
      if (!tw.onScreen || st.cool > 0) continue;
      if (tw.mood === 'sleepy') st.asleep = true;
      if (tw.tgt) {
        if (st.asleep) { st.asleep = false; if (this.say(tw, 'wake')) continue; }
        if (tw.bigNear && this.t - this.bigT > TUNING.bigRepeat) { if (this.say(tw, 'big')) { this.bigT = this.t; st.seenBig = true; continue; } }
        if (tw.d < TUNING.nearDist && this.roll(0.22)) { if (this.say(tw, st.persona === 'nong' && this.roll(0.5) ? 'angry' : 'near')) continue; }
        if (this.roll(0.12)) { const w = WEIGHTS[st.persona]; if (this.say(tw, this.weighted(FIGHT, w))) continue; }
      } else if (this.quiet >= TUNING.quietAfter && this.roll(0.1)) { const w = WEIGHTS[st.persona]; this.say(tw, this.weighted(QUIET, w)); }
    }
    return this.out;
  }
  weighted(ctxs, w) { let sum = 0; for (const c of ctxs) sum += w[c] ?? 1; let r = this.rand() * sum; for (const c of ctxs) { r -= w[c] ?? 1; if (r <= 0) return c; } return ctxs[0]; }
}
