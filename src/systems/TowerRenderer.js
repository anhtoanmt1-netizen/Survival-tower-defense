import { GAME_CONFIG } from '../config/gameConfig.js';
import { ECON } from '../config/economy.js';
import { BRANCHES } from '../config/towers.js';
import { SEN } from '../config/art.js';
import { FONT } from '../config/ui.js';
import { FX } from '../config/fx.js';
import { VISUAL } from '../config/visual.js';
import { SenBrain, STAGE_FX, ORBIT_FRAMES, variantOf, projFrame } from '../render/senAnim.js';
import { SenChat, PERSONA_COLOR } from '../render/senChat.js';
import { settings } from '../config/settings.js';
import { SpriteFx } from './SpriteFx.js';
import { ChatBubbles } from './ChatBubbles.js';
import { perf } from './Perf.js';
import { audio } from './Audio.js';
import Phaser from 'phaser';
const TS = GAME_CONFIG.tileSize, NONE = 0xfff0c0, rnd = (a, b) => a + Math.random() * (b - a), ADD = Phaser.BlendModes.ADD;
const hexOf = (h) => parseInt(h.slice(1), 16);
const BODY_H = 66;                                  // chiều cao thân Sen Đá (px thế giới, scale 1) — dùng đặt nhãn/hào quang
const ORBIT_SCALE = [0.65, 0.55, 0.55, 0.5, 0.42, 0.55];   // phóng từng khung bay quanh (đơn vị: px thế giới / texel; khung lá/sao có kích thước gốc khác nhau)
const MUZZLE_EASE = 0.16;                           // giây: gai từ MIỆNG Sen Đá trượt dần về quỹ đạo mô phỏng (mô phỏng không đổi)
// THÁP = Sen Đá. Mỗi tháp: bóng, vệt sáng nền, [gió xoay + vầng trăng sau lưng], thân (khung do SenBrain chọn), vòng gồng, hào quang đỉnh, lá/tia sáng bay quanh, nhãn LV.
// Hình tiến hóa (stage 0..5) = lớn dần + thêm lớp hiệu ứng (STAGE_FX); hệ màu hiệu ứng theo gai (g tự nhiên / i băng / f lửa), hào quang theo nhánh chính.
// dt = giây MÔ PHỎNG (0 khi game đứng yên), real = giây THẬT: hoạt ảnh trang trí/nâng cấp/tiến hóa chạy theo real để vẫn sống động khi mở bảng tháp (game tạm dừng).
export class TowerRenderer {
  constructor(scene, sys, fx) {
    this.scene = scene; this.sys = sys; this.fx = fx; this.views = new Map(); this.arrows = []; this.glows = []; this.t = 0; this.win = false; this.lose = false;
    this.sfx = new SpriteFx(scene); this.ctx = {}; this.chat = new SenChat({ maxLive: 3 }); this.bubbles = new ChatBubbles(scene, 5); this.snap = { towers: [], active: 0 };
    this.barG = scene.add.graphics().setDepth(9e5); this.rangeG = scene.add.graphics().setDepth(5e5);
  }
  // ---------- gai bay ----------
  acquireArrow(p) {
    const name = projFrame(p.kind, p.tower?.stage ?? 0, p.crit), sc = 0.85 * (p.crit ? 1.12 : 1) * SEN.fxWpp;
    const s = (this.arrows.pop() || this.scene.add.image(0, 0, SEN.fx, name)).setFrame(name).setVisible(true).setScale(sc);
    if (p.kind !== 'arrow' || p.crit) { const g = (this.glows.pop() || this.scene.add.image(0, 0, 'fx_glow').setBlendMode(ADD)).setVisible(true).setTint(p.crit ? 0xffd24a : FX.kinds[p.kind].glow).setScale(p.crit ? 0.7 : 0.5).setAlpha(0.8); p.glowView = g; }
    const v = p.tower ? this.views.get(p.tower.id) : null; p.mx = p.my = 0;
    if (v) { const m = this.muzzle(v); p.mx = m.x - p.x * TS; p.my = m.y - p.y * TS; }   // lệch từ miệng tới điểm xuất phát của mô phỏng, tan dần theo tuổi đạn
    return s;
  }
  releaseArrow(p) { if (p.view) { p.view.setVisible(false); this.arrows.push(p.view); p.view = null; } if (p.glowView) { p.glowView.setVisible(false); this.glows.push(p.glowView); p.glowView = null; } }
  muzzle(v) { const kk = v.k0 / SEN.wpp; return { x: v.x + SEN.muzzle[0] * v.face * kk, y: v.gy + SEN.muzzle[1] * kk }; }
  // ---------- tạo / tạo kiểu ----------
  create(t) {
    const F = ECON.footprint.tower, S = this.scene, x = (t.x + F / 2) * TS, bottom = (t.y + F) * TS, gy = bottom - 4, d = bottom - 2, [sw, sh, sa] = VISUAL.shadow.tower;
    const kind = t.stats?.kind || 'arrow', vr = variantOf(kind), at = (a, f) => S.add.image(x, gy - 30, a, f);
    const v = {
      id: t.id, x, gy, d, bottom, sw, sh, sa, brain: new SenBrain(t.id * 2654435761 + 7), kind, vr, stage: t.stage || 0, face: 1, ang: 0, tgt: false, tgtT: (t.id % 7) * 0.014, ph: Math.random() * 6.28, orbT: Math.random() * 6.28,
      lastCd: typeof t.cd === 'number' ? t.cd : 0, lastFlash: 0, fname: 'idle_1', text: '', tinted: false, evolving: false, dying: false, lv: 1, col: NONE, fl: 0, extrasOn: true, orbs: [], k0: SEN.wpp, h: BODY_H,
      shadow: S.add.image(x, bottom - 3, 'fx_shadow').setDepth(0.6).setDisplaySize(sw, sh).setAlpha(sa),
      pool: S.add.image(x, bottom - 6, 'fx_glow').setBlendMode(ADD).setDepth(d - 1).setScale(3, 1.2).setAlpha(0),
      wind: at(SEN.fx, `sec_${vr}_12`).setBlendMode(ADD).setDepth(d - 0.6).setVisible(false), moon: at(SEN.fx, `afx_${vr}_5`).setBlendMode(ADD).setDepth(d - 0.55).setVisible(false),
      body: S.add.sprite(x, gy, SEN.atlas, 'idle_1').setOrigin(SEN.pivot[0], SEN.pivot[1]).setDepth(d),
      swirl: at(SEN.fx, `afx_${vr}_1`).setBlendMode(ADD).setDepth(d + 1).setVisible(false),
      crown: S.add.image(x, gy - 60, 'fx_glow').setBlendMode(ADD).setDepth(d + 2).setAlpha(0), twinkle: at(SEN.fx, 'sec_g_15').setBlendMode(ADD).setDepth(d + 2.5).setVisible(false),
      label: S.add.text(x, gy - 70, 'LV1', { fontFamily: FONT, fontStyle: '700', fontSize: '10px', color: '#fff', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5, 1).setDepth(9e5).setResolution(2),
    };
    this.restyle(v, t); this.views.set(t.id, v); return v;
  }
  // Đổi kích thước / lớp hiệu ứng / hệ màu khi tiến hóa hoặc đổi hệ gai
  restyle(v, t) {
    const st = t.stage || 0, vr = variantOf(t.stats.kind), sc = SEN.stageScale[st] ?? 1;
    v.stage = st; v.kind = t.stats.kind; v.vr = vr; v.k0 = SEN.wpp * sc; v.h = BODY_H * sc; v.wind.setFrame(`sec_${vr}_12`); v.moon.setFrame(`afx_${vr}_5`);
    const want = Math.round(STAGE_FX.orbit[st] * (perf.mode === 'saver' ? 0.5 : 1));
    while (v.orbs.length > want) v.orbs.pop().s.destroy();
    while (v.orbs.length < want) { const i = v.orbs.length; v.orbs.push({ s: this.scene.add.image(v.x, v.gy, SEN.fx, ORBIT_FRAMES[i % 6].replace('%', vr)), i, a: (i / Math.max(1, want)) * 6.283 + v.orbT, spd: rnd(0.9, 1.5) * (i % 2 ? -1 : 1) }); }
    for (const o of v.orbs) o.s.setFrame(ORBIT_FRAMES[o.i % 6].replace('%', vr));
  }
  // ---------- gọi từ GameScene ----------
  evolve(t) { const v = this.views.get(t.id); if (v) { v.brain.evolve(); v.evolving = true; } }
  cheer(t) { const v = this.views.get(t.id); if (!v) return; v.brain.cheer(); audio.play('sen_cheer'); this.sparkles(v, 5); }
  hurt(t) { const v = this.views.get(t.id); if (v) v.brain.hurt(); }
  celebrate(won) { this.win = !!won; this.lose = !won; this.chat.notify(won ? 'win' : 'lose'); }
  onKill(m) { if (m.cfg?.boss) this.chat.notify('boss'); }   // hạ Boss: vài cây reo lên
  scan(v, t) {
    const F = ECON.footprint.tower, cx = t.x + F / 2, cy = t.y + F / 2; let best = null, bd = t.stats.range, big = false;
    for (const m of this.sys.world.monsters) { if (m.dying) continue; const d = Math.hypot(m.x - cx, m.y - cy); if (d <= t.stats.range) { if (m.cfg.boss || m.cfg.scale >= 1.25 || m.maxHp >= 250) big = true; if (d <= bd) { bd = d; best = m; } } }
    v.bigNear = big; v.dist = best ? bd : Infinity; v.tgt = !!best; if (best) { v.ang = Math.atan2(best.y - cy, best.x - cx); const c = Math.cos(v.ang); if (Math.abs(c) > 0.2) v.face = c >= 0 ? 1 : -1; }
  }
  dominant(t) { if (!t.picks.length) return null; const c = {}; for (const b of t.picks) c[b] = (c[b] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; }
  // ---------- hiệu ứng theo sự kiện ----------
  attackFx(v) {
    const kk = v.k0 / SEN.wpp, m = this.muzzle(v), dx = Math.cos(v.ang), dy = Math.sin(v.ang), st = v.stage, vr = v.vr, dep = v.d + 2;
    this.sfx.spawn({ frames: [`afx_${vr}_5`], x: m.x + dx * 16 * kk, y: m.y + dy * 16 * kk, rot: v.ang + Math.PI, scale: (0.42 + 0.05 * st) * kk, s1: (0.62 + 0.06 * st) * kk, life: 0.22, a0: 0.95, fade: 0.25, add: true, depth: dep });   // vầng trăng chém ra hướng bắn
    this.sfx.spawn({ frames: [`afx_${vr}_6`], x: m.x, y: m.y, scale: 0.2 * kk, s1: 0.36 * kk, life: 0.14, a0: 1, fade: 0.2, add: true, depth: dep + 0.1 });                                                               // chớp ở miệng
    if (this.fx.density > 0.5) this.sfx.spawn({ frames: [`afx_${vr}_7`], x: v.x, y: v.gy - v.h * 0.42, scale: (0.34 + 0.03 * st) * kk, s1: (0.52 + 0.04 * st) * kk, life: 0.36, a0: 0.9, fade: 0.35, depth: dep });          // lá bung quanh thân
  }
  leaves(x, y, n, vr, kk = 1, spread = 46) {
    n = Math.max(1, Math.round(n * this.fx.density));
    for (let i = 0; i < n; i++) { const a = rnd(-2.9, -0.25); this.sfx.spawn({ frames: [`sec_${vr}_${['07', '08', '18'][i % 3]}`], x: x + rnd(-6, 6), y, scale: rnd(1, 1.5) * kk, s1: 0.8 * kk, rot: rnd(0, 6.28), spin: rnd(-6, 6), life: rnd(0.5, 0.85), vx: Math.cos(a) * spread * rnd(0.4, 1), vy: Math.sin(a) * spread * rnd(0.6, 1.1), g: 90, fade: 0.55, a0: 0.95 }); }
  }
  sparkles(v, n) {
    n = Math.max(2, Math.round(n * this.fx.density));
    for (let i = 0; i < n; i++) this.sfx.spawn({ frames: [`sec_${v.vr}_${i % 2 ? 14 : 13}`], x: v.x + rnd(-26, 26), y: v.gy - rnd(10, v.h), scale: rnd(0.8, 1.3), s1: 0.3, life: rnd(0.55, 0.9), vy: -rnd(18, 36), a0: 1, fade: 0.3, add: true, depth: v.d + 3 });
  }
  landFx(v, big) {
    const kk = v.k0 / SEN.wpp, sc = (big ? 1 : 0.62) * kk, vr = v.vr;
    this.sfx.spawn({ frames: [`impact_${vr}_4`], x: v.x, y: v.gy + 2, scale: sc * 0.7, s1: sc * 1.3, life: 0.5, a0: 0.9, fade: 0.2, add: true, depth: v.d - 0.5 });
    this.fx.dust(v.x, v.gy + 2, 0, 0, big ? 5 : 3, big ? 1.5 : 1.1); this.leaves(v.x, v.gy - 6, big ? 8 : 5, vr, kk, big ? 70 : 50);
  }
  events(v, o) {
    for (const e of o.ev) {
      if (e === 'release') this.attackFx(v);
      else if (e === 'charge') { if (!v.evolving) audio.play('sen_wake'); }
      else if (e === 'hop') { this.fx.dust(v.x, v.gy + 2, 0, 0, 3, 1.1); this.leaves(v.x, v.gy - 4, v.evolving ? 5 : 3, v.vr, v.k0 / SEN.wpp, 40); audio.play('sen_hop'); }
      else if (e === 'peak') { const c = v.col; this.fx.glow(v.x, v.gy - v.h * 0.5, c, 120, 0.5, 0.9); this.fx.ring(v.x, v.gy - v.h * 0.45, c, 10, 70, 0.5); this.sparkles(v, 8); }
      else if (e === 'land') { this.landFx(v, v.evolving); v.evolving = false; audio.play('sen_land'); }
      else if (e === 'hurt') { audio.play('sen_hurt'); this.sparkles(v, 3); }
      else if (e === 'die') audio.play('sen_die');
      else if (e === 'poof') { this.fx.puff(v.x, v.gy - v.h * 0.4, 0xb6e66a, 10, 54, 0.5); this.leaves(v.x, v.gy - v.h * 0.4, 7, v.vr, v.k0 / SEN.wpp, 60); }
    }
  }
  // Va chạm của gai (gọi từ onHitFx): đòn thường = chớp nhỏ; chí mạng = chớp lớn + mảnh vỡ/khói
  impact(p, m) {
    const vr = variantOf(p.kind), x = m.x * TS, y = m.y * TS - 8, dep = 7.9e5;
    this.sfx.spawn({ frames: [`impact_${vr}_1`], x, y, scale: p.crit ? 0.52 : 0.3, s1: p.crit ? 0.78 : 0.42, life: p.crit ? 0.24 : 0.16, a0: 1, fade: 0.3, add: true, depth: dep });
    if (p.crit) this.sfx.spawn({ frames: [`impact_${vr}_2`, `impact_${vr}_3`], x, y: y + 4, scale: 0.5, s1: 0.7, life: 0.42, a0: 0.9, fade: 0.4, depth: dep - 0.1 });
    else if (this.fx.density > 0.6 && Math.random() < 0.4) this.sfx.spawn({ frames: [`impact_${vr}_4`], x, y: y + 6, scale: 0.22, s1: 0.4, life: 0.28, a0: 0.8, fade: 0.2, add: true, depth: dep - 0.1 });
  }
  // ---------- mỗi khung ----------
  sync(dt, selected, real = dt) {
    this.t += real; const sys = this.sys, g = this.barG, alive = new Set(), now = this.t, ctx = this.ctx; g.clear(); this.sfx.update(real);
    const cam = this.scene.cameras.main.worldView, towers = this.snap.towers; towers.length = 0;
    for (const t of sys.towers) {
      alive.add(t.id); const v = this.views.get(t.id) || this.create(t), building = t.state === 'building', p = building ? 1 - t.buildT / ECON.buildTime : 1;
      if (v.stage !== t.stage || v.kind !== t.stats.kind) this.restyle(v, t);
      v.tgtT -= real; if (v.tgtT <= 0) { v.tgtT = 0.1; this.scan(v, t); }
      const cd = typeof t.cd === 'number' ? t.cd : undefined, f = t.flash || 0;
      const shot = !building && ((cd !== undefined && cd > v.lastCd + 1e-4) || (f >= 0.999 && v.lastFlash < 0.999)); v.lastCd = cd ?? 0; v.lastFlash = f;
      ctx.dt = real; ctx.sdt = dt; ctx.building = building; ctx.p = p; ctx.target = v.tgt; ctx.cd = cd; ctx.interval = 1 / Math.max(0.1, t.stats.fireRate); ctx.shot = shot; ctx.dbf = t.dbf || null; ctx.win = this.win; ctx.lose = this.lose;
      const top = this.dominant(t); v.col = top ? hexOf(BRANCHES[top].color) : NONE; v.lv = t.level; t.flash = Math.max(0, f - dt * 7); v.fl = t.flash;
      const o = v.brain.update(ctx); this.events(v, o);
      const on = v.x > cam.left - 60 && v.x < cam.right + 60 && v.gy > cam.top - 30 && v.gy - v.h < cam.bottom + 60;
      this.draw(v, o, real, now, on, t.pending > 0); v.on = on; v.lift = o.lift;
      const sn = v.snap || (v.snap = {}); sn.id = t.id; sn.x = t.x + 1; sn.y = t.y + 1; sn.tgt = v.tgt; sn.d = v.dist ?? Infinity; sn.bigNear = !!v.bigNear; sn.kills = t.kills || 0; sn.onScreen = on && !building; sn.mood = o.mood; towers.push(sn);
      if (building) { const by = v.gy - v.h - 8; g.fillStyle(0x000000, 0.65).fillRect(v.x - 22, by, 44, 6); g.fillStyle(0xffd24a, 1).fillRect(v.x - 21, by + 1, 42 * Math.max(0, p), 4); v.puffT = (v.puffT ?? 0) - real; if (v.puffT <= 0) { v.puffT = 0.25; this.fx.puff(v.x + rnd(-14, 14), v.gy, 0xb89a6a, 2, 28, 0.4); } }
    }
    for (const [id, v] of this.views) {   // tháp bị bán: gục xuống rồi tan (không biến mất đột ngột)
      if (alive.has(id)) continue;
      if (!v.dying) { v.dying = true; v.brain.die(); this.extras(v, false); v.label.setVisible(false); v.pool.setAlpha(0); v.crown.setAlpha(0); v.swirl.setVisible(false); }
      ctx.dt = real; ctx.sdt = 0; ctx.building = false; ctx.shot = false; ctx.target = false; ctx.dbf = null; const o = v.brain.update(ctx); this.events(v, o); this.draw(v, o, real, now, true, false);
      if (v.brain.dead) { this.destroyView(v); this.views.delete(id); }
    }
    this.talk(real, sys.world.active);
    for (const p of sys.projectiles) {
      const s = p.view || (p.view = this.acquireArrow(p)); let x = p.x * TS, y = p.y * TS;
      const e = 1 - Math.pow(1 - Math.min(1, p.age / MUZZLE_EASE), 2); x += (p.mx || 0) * (1 - e); y += (p.my || 0) * (1 - e);
      s.setPosition(x, y).setRotation(Math.atan2(p.vy, p.vx)).setDepth(p.y * TS + 40);
      if (p.glowView) p.glowView.setPosition(x, y).setDepth(p.y * TS + 39);
      p.trailT = (p.trailT ?? 0) - dt; if (p.trailT <= 0) {
        p.trailT = p.kind === 'arrow' ? 0.09 : 0.05; const c = p.crit ? 0xffd24a : FX.kinds[p.kind].color; this.fx.trail(x, y, c, p.crit ? 1 : 0.7);
        if (this.fx.density > 0.6 && Math.random() < 0.5) this.sfx.spawn({ frames: [`sec_${variantOf(p.kind)}_13`], x, y, scale: 0.8, s1: 0.2, life: 0.3, a0: 0.9, fade: 0.2, add: true, depth: p.y * TS + 38 });
      }
    }
    this.rangeG.clear();
    if (selected && sys.towers.includes(selected)) { const F = ECON.footprint.tower; this.rangeG.lineStyle(2, 0xffffff, 0.5).strokeCircle((selected.x + F / 2) * TS, (selected.y + F / 2) * TS, selected.stats.range * TS); this.rangeG.fillStyle(0xffffff, 0.06).fillCircle((selected.x + F / 2) * TS, (selected.y + F / 2) * TS, selected.stats.range * TS); }
  }
  // Hội thoại: SenChat quyết định ai nói gì, ChatBubbles vẽ. Tắt bằng cài đặt (fx.chat) hoặc khi thu nhỏ quá (chữ không đọc được); chế độ tiết kiệm nói ít bong bóng hơn.
  talk(real, active) {
    const on = settings.data.fx.chat !== false && this.scene.cameras.main.zoom >= 0.5, live = perf.mode === 'saver' ? 2 : perf.mode === 'high' ? 4 : 3;
    this.chat.enabled = on; this.chat.maxLive = live; this.bubbles.cap = live + 1; this.snap.active = active;
    if (!on) { if (this.bubbles.live.length) { this.bubbles.clear(); this.chat.live.length = 0; this.chat.pending.length = 0; } return; }
    for (const m of this.chat.update(real, this.snap)) {
      const v = this.views.get(m.id); if (!v || v.dying) continue; const x = v.x, y = v.gy - v.h - 18 - (v.lift || 0);
      if (this.bubbles.crowded(x, y)) continue; this.bubbles.show(m.id, m.text, m.ttl, PERSONA_COLOR[this.chat.state(m.id).persona]);
    }
    this.bubbles.update(real, (id) => { const v = this.views.get(id); return v && !v.dying ? { x: v.x, y: v.gy - v.h - 18 - (v.lift || 0), on: v.on } : null; });
  }
  extras(v, on) { if (v.extrasOn === on) return; v.extrasOn = on; if (!on) { v.wind.setVisible(false); v.moon.setVisible(false); v.twinkle.setVisible(false); for (const o of v.orbs) o.s.setVisible(false); } }
  // Đặt thân + lớp hiệu ứng theo pose của SenBrain
  draw(v, o, real, now, on, pending) {
    const k = v.k0, b = v.body, st = v.stage, ph = now * 2.4 + v.ph;
    if (o.frame !== v.fname) { v.fname = o.frame; b.setFrame(o.frame); }
    const br = o.breathe ? 1 + 0.028 * Math.sin(ph) : 1, brx = o.breathe ? 1 - 0.014 * Math.sin(ph) : 1, rec = o.recoil * 2.6, trem = o.mood === 'alert' ? Math.sin(now * 46 + v.ph) * 0.45 : 0;
    const lean = o.phase === 'windup' ? -0.05 * o.u : o.recoil * 0.06;
    b.setScale(k * o.grow * o.sx * brx, k * o.grow * o.sy * br).setFlipX(v.face < 0).setPosition(v.x - v.face * rec + trem, v.gy - o.lift).setRotation(v.face * lean + o.sway).setAlpha(o.alpha);
    if (o.flash > 0.62) { b.setTintFill(0xffffff); v.tinted = true; } else if (o.flash > 0.12) { b.setTintFill(v.col); v.tinted = true; } else if (v.tinted) { b.clearTint(); v.tinted = false; }
    const lift = Math.min(1, o.lift / 40); v.shadow.setDisplaySize(v.sw * (1 - 0.3 * lift) * (0.7 + 0.3 * o.grow), v.sh * (1 - 0.3 * lift)).setAlpha(v.sa * (1 - 0.5 * lift) * o.alpha);
    if (v.dying) return;
    const building = o.mood === 'build', col = v.col, lv = v.lv, ph2 = 0.75 + 0.25 * Math.sin(now * 2.2 + v.id), fl = v.fl;
    const txt = `LV${lv}${pending ? ' ★' : ''}`; if (txt !== v.text) { v.text = txt; v.label.setText(txt); }
    v.label.setColor(col === NONE ? '#ffffff' : '#' + col.toString(16).padStart(6, '0')).setVisible(!building).setPosition(v.x, v.gy - v.h * o.grow - 3);
    v.pool.setTint(col).setAlpha(building ? 0 : Math.min(0.5, 0.1 + lv * 0.03) * ph2 * (1 + 0.6 * fl));
    v.crown.setPosition(v.x, v.gy - v.h * 0.88 - o.lift).setTint(col).setScale(0.55 + st * 0.12 + fl * 0.25).setAlpha(building ? 0 : st >= 2 ? Math.min(0.7, 0.22 + st * 0.08) * ph2 + fl * 0.5 : fl * 0.45);
    const kk = k / SEN.wpp;
    if (o.phase === 'windup' && on) { const n = Math.min(4, Math.floor(o.u * 4) + 1); v.swirl.setVisible(true).setFrame(`afx_${v.vr}_${n}`).setPosition(v.x, v.gy - v.h * 0.45).setScale(0.49 * kk).setRotation(now * 5).setAlpha(0.25 + 0.55 * o.u); }   // vòng gồng (xoáy) chuẩn bị bắn
    else if (v.swirl.visible) v.swirl.setVisible(false);
    if (building || !on) { if (building) this.extras(v, false); return; }
    this.extras(v, true); const fx = STAGE_FX, cy = v.gy - v.h * 0.5 - o.lift;
    if (fx.wind[st] > 0) v.wind.setVisible(true).setPosition(v.x, cy).setScale((SEN.bodyW * kk * fx.windScale[st]) / v.wind.width).setRotation(now * 0.55 + v.ph).setAlpha(fx.wind[st] * (0.8 + 0.2 * Math.sin(now * 1.7 + v.ph))).setTint(col === NONE ? 0xffffff : col); else if (v.wind.visible) v.wind.setVisible(false);
    if (fx.moon[st] > 0) v.moon.setVisible(true).setPosition(v.x, cy - 3).setScale(0.46 * kk * (1 + 0.04 * Math.sin(now * 2 + v.ph))).setRotation(-now * 0.32).setAlpha(fx.moon[st] * (0.75 + 0.25 * Math.sin(now * 1.3 + v.ph))); else if (v.moon.visible) v.moon.setVisible(false);
    if (fx.twinkle[st]) v.twinkle.setVisible(true).setPosition(v.x, v.gy - v.h - 10 - o.lift).setScale(0.4 * (0.85 + 0.25 * Math.sin(now * 3 + v.ph))).setAlpha(0.45 + 0.45 * Math.max(0, Math.sin(now * 2.6 + v.ph)));
    for (let i = 0; i < v.orbs.length; i++) {   // lá / tia sáng bay quanh theo quỹ đạo elip: nửa sau ở sau thân, nửa trước ở trước thân
      const ob = v.orbs[i]; ob.a += ob.spd * real; const sn = Math.sin(ob.a), rx = 38 * kk, ry = 12 * kk;
      ob.s.setVisible(true).setPosition(v.x + Math.cos(ob.a) * rx, cy + 4 * kk + sn * ry + Math.sin(now * 2 + i) * 2).setDepth(sn > 0 ? v.d + 0.8 : v.d - 0.7)
        .setScale(ORBIT_SCALE[ob.i % 6] * kk * (0.85 + 0.2 * sn)).setRotation(ob.i % 6 < 3 ? ob.a * 2 : 0).setAlpha((sn > 0 ? 0.95 : 0.6) * (0.75 + 0.25 * Math.sin(now * 3 + i)));
    }
  }
  destroyView(v) { for (const k of ['shadow', 'pool', 'wind', 'moon', 'body', 'swirl', 'crown', 'twinkle', 'label']) v[k].destroy(); for (const o of v.orbs) o.s.destroy(); }
  destroy() { for (const v of this.views.values()) this.destroyView(v); this.views.clear(); this.sfx.destroy(); this.bubbles.destroy(); }
}
