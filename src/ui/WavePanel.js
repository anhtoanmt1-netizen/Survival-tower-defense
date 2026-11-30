import { FONT } from '../config/ui.js';
import { glassPanel } from './glass.js';
// Bảng ĐẾM NGƯỢC đợt tiếp theo + nút THẢ SỚM kèm vàng thưởng. Đặt dưới HUD nhân vật (cột trái), Montserrat, nền kính trong như HUD.
// Chỉ vẽ lại khung khi kích thước đổi; thanh thời gian vẽ lại khi đổi >0,5%.
const T = (size, weight = 700, color = '#fff') => ({ fontFamily: FONT, fontSize: size + 'px', fontStyle: String(weight), color, shadow: { offsetX: 0, offsetY: 1, blur: 3, color: '#000000cc', fill: true } });
const fmt = (s) => { const t = Math.max(0, Math.ceil(s)); return t >= 60 ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : `${t}s`; };
export class WavePanel {
  constructor(scene, { onCall }) {
    this.scene = scene; this.onCall = onCall; const S = (o) => o.setScrollFactor(0), add = scene.add;
    this.bg = S(add.graphics().setDepth(1000)); this.bar = S(add.graphics().setDepth(1001)); this.btnG = S(add.graphics().setDepth(1001));
    this.title = S(add.text(0, 0, '', T(12.5, 800)).setDepth(1002)); this.time = S(add.text(0, 0, '', T(15, 800)).setOrigin(1, 0).setDepth(1002));
    this.label = S(add.text(0, 0, 'THẢ SỚM', T(12, 800, '#2b1f06')).setOrigin(0, 0.5).setDepth(1003).setShadow(0, 0));
    this.coin = S(add.image(0, 0, 'ui_icon_coin').setDepth(1003).setDisplaySize(15, 15)); this.bonus = S(add.text(0, 0, '', T(13, 800, '#2b1f06')).setOrigin(1, 0.5).setDepth(1003).setShadow(0, 0));
    this.zone = S(add.zone(0, 0, 10, 10).setOrigin(0, 0).setDepth(1004).setInteractive()); this.zone.on('pointerdown', () => { if (this.can) { this.press = 0.94; this.onCall?.(); } });
    this.parts = [this.bg, this.bar, this.btnG, this.title, this.time, this.label, this.coin, this.bonus, this.zone];
    this.x = 0; this.y = 0; this.w = 160; this.h = 84; this.sig = ''; this.barKey = -1; this.btnKey = ''; this.can = false; this.press = 1; this.shown = true; this.rect = { x: -99, y: -99, w: 0, h: 0 }; this.hasBtn = true;
  }
  layout(x, y, w) { if (x === this.x && y === this.y && w === this.w) return; this.x = x; this.y = y; this.w = w; this.sig = ''; this.btnKey = ''; this.barKey = -1; }
  hits(p) { const r = this.rect; return this.shown && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }
  setShown(v) { if (v === this.shown) return; this.shown = v; for (const o of this.parts) o.setVisible(v); if (!v) this.rect = { x: -99, y: -99, w: 0, h: 0 }; else this.sig = ''; }
  // st: {show, wave, remaining, full, count, boss, bonus, canCall, supportsCall}
  update(dt, st) {
    this.setShown(st.show); if (!st.show) return;
    const { x, y, w } = this, btn = st.supportsCall, h = btn ? 84 : 52, can = btn && st.canCall; this.can = can; this.hasBtn = btn;
    const sig = [w, h, btn].join('|'); if (sig !== this.sig) { this.sig = sig; this.h = h; this.bg.clear(); glassPanel(this.bg, x, y, w, h, 14, { alpha: 0.8, gloss: 0.07 }); this.rect = { x, y, w, h }; this.zone.setPosition(x + 8, y + 52).setSize(w - 16, 26); this.zone.input.enabled = btn; }
    const hurry = st.remaining <= 5, pulse = hurry ? 1 + 0.05 * Math.sin(this.scene.time.now / 90) : 1, title = `${st.wave === 1 ? 'Đợt đầu' : 'Đợt ' + st.wave} · ${st.count} slime${st.boss ? ' · THỬ THÁCH' : ''}`;
    if (this.title.text !== title) this.title.setText(title); this.title.setPosition(x + 10, y + 7).setColor(st.boss ? '#ffd24a' : '#ffffff');
    const tt = fmt(st.remaining); if (this.time.text !== tt) this.time.setText(tt); this.time.setPosition(x + w - 10, y + 5).setColor(hurry ? '#ff9a8a' : '#ffffff').setScale(pulse).setOrigin(1, 0);
    const frac = Math.max(0, Math.min(1, st.remaining / Math.max(0.001, st.full))), k = Math.round(frac * 200);
    if (k !== this.barKey || hurry !== this.hurryPrev) { this.barKey = k; this.hurryPrev = hurry; const bx = x + 10, by = y + 31, bw = w - 20; this.bar.clear().fillStyle(0x000000, 0.35).fillRoundedRect(bx, by, bw, 6, 3); if (frac > 0) this.bar.fillStyle(hurry ? 0xff8a70 : frac < 0.5 ? 0xf0c040 : 0x7ddc7d, 1).fillRoundedRect(bx, by, Math.max(6, bw * frac), 6, 3); }
    if (btn) {
      const bonusTxt = st.bonus > 0 ? String(st.bonus) : '', key = [w, can, bonusTxt, this.press < 1].join('|');
      this.press = Math.min(1, this.press + dt * 5);
      if (key !== this.btnKey) { this.btnKey = key; const bx = x + 8, by = y + 52, bw = w - 16; this.btnG.clear(); this.btnG.fillStyle(can ? 0xe0b13a : 0x56604f, can ? 0.96 : 0.7).fillRoundedRect(bx, by, bw, 26, 10); this.btnG.fillStyle(0xffffff, can ? 0.28 : 0.1).fillRoundedRect(bx + 2, by + 2, bw - 4, 10, { tl: 8, tr: 8, bl: 3, br: 3 }); this.btnG.lineStyle(1.5, can ? 0xfff0b0 : 0x8a9486, 0.9).strokeRoundedRect(bx, by, bw, 26, 10); }
      this.label.setPosition(x + 18, y + 65).setAlpha(can ? 1 : 0.65).setVisible(true); this.bonus.setText(bonusTxt).setPosition(x + w - 18, y + 65).setVisible(!!bonusTxt).setAlpha(can ? 1 : 0.65);
      this.coin.setPosition(x + w - 18 - (bonusTxt ? this.bonus.width + 11 : 0), y + 65).setVisible(!!bonusTxt).setAlpha(can ? 1 : 0.65);
    } else { this.btnG.clear(); this.label.setVisible(false); this.bonus.setVisible(false); this.coin.setVisible(false); this.btnKey = ''; }
  }
}
