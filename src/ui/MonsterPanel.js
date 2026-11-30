import { FONT } from '../config/ui.js';
import { glassPanel } from './glass.js';
import { summarize, totalOf } from './monsterList.js';
import { ensureSlimeV2 } from '../render/slimeArtPhaser.js';
// Bảng "QUÁI TRÊN BẢN ĐỒ": icon + tên + số lượng từng loại đang sống. Nhỏ gọn, nền trong, chạm tiêu đề để thu gọn. Cập nhật ~5 lần/giây, chỉ vẽ lại khi dữ liệu đổi.
const T = (size, weight = 600, color = '#fff') => ({ fontFamily: FONT, fontSize: size + 'px', fontStyle: String(weight), color, shadow: { offsetX: 0, offsetY: 1, blur: 3, color: '#000000cc', fill: true } });
const ICX = 24, NX = 42, ROW = 28, HEAD = 26, PAD = 6;
const hexNum = (h) => parseInt(h.slice(1), 16);
export class MonsterPanel {
  constructor(scene) {
    this.scene = scene; this.S = (o) => o.setScrollFactor(0); this.bg = this.S(scene.add.graphics().setDepth(1000)); this.rowsG = this.S(scene.add.graphics().setDepth(1001));
    this.head = this.S(scene.add.text(0, 0, 'QUÁI TRÊN BẢN ĐỒ', T(10, 800, '#cfe0d2')).setDepth(1002)); this.total = this.S(scene.add.text(0, 0, '', T(11, 800, '#ffffff')).setOrigin(1, 0).setDepth(1002)); this.chev = this.S(scene.add.text(0, 0, '▾', T(11, 800, '#cfe0d2')).setDepth(1002));
    this.zone = this.S(scene.add.zone(0, 0, 10, HEAD).setOrigin(0, 0).setDepth(1004).setInteractive()); this.zone.on('pointerdown', () => { this.collapsed = !this.collapsed; this.sig = ''; });
    this.rows = []; this.collapsed = false; this.x = 0; this.y = 0; this.w = 150; this.maxH = 200; this.sig = ''; this.acc = 1; this.list = []; this.shown = true; this.rect = { x: -99, y: -99, w: 0, h: 0 };
  }
  layout(x, y, w, maxH) { if (x === this.x && y === this.y && w === this.w && maxH === this.maxH) return; Object.assign(this, { x, y, w, maxH }); this.sig = ''; }
  hits(p) { const r = this.rect; return this.shown && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }
  row(i) {
    if (this.rows[i]) return this.rows[i]; const S = this.S, a = this.scene.add;
    return (this.rows[i] = { img: S(a.image(0, 0, '__DEFAULT').setDepth(1002)), name: S(a.text(0, 0, '', T(11, 700)).setDepth(1002)), cnt: S(a.text(0, 0, '', T(13, 800)).setOrigin(1, 0.5).setDepth(1002)), nameKey: '' });
  }
  fit(r, name, maxW) { if (r.nameKey === name + '|' + maxW) return; r.nameKey = name + '|' + maxW; r.name.setText(name); if (r.name.width > maxW) { let s = name; while (s.length > 3 && r.name.width > maxW) { s = s.slice(0, -1); r.name.setText(s.trimEnd() + '…'); } } }
  setShown(v) { if (v === this.shown) return; this.shown = v; for (const o of [this.bg, this.rowsG, this.head, this.total, this.chev, this.zone]) o.setVisible(v); if (!v) { for (const r of this.rows) { r.img.setVisible(false); r.name.setVisible(false); r.cnt.setVisible(false); } this.rect = { x: -99, y: -99, w: 0, h: 0 }; this.zone.input.enabled = false; } else { this.zone.input.enabled = true; this.sig = ''; } }
  update(dt, monsters, show) {
    this.setShown(show); if (!show) return; this.acc += dt; if (this.acc < 0.2 && this.sig) return; this.acc = 0;
    const list = summarize(monsters), total = totalOf(list), maxRows = Math.max(1, Math.floor((this.maxH - HEAD - PAD) / ROW)), vis = this.collapsed ? [] : list.slice(0, maxRows), more = this.collapsed ? 0 : list.length - vis.length;
    const sig = [this.x, this.y, this.w, this.maxH, this.collapsed, total, list.map((e) => e.type + ':' + e.count).join(',')].join('|'); if (sig === this.sig) return; this.sig = sig;
    const { x, y, w } = this, h = list.length === 0 && !this.collapsed ? HEAD + 22 : HEAD + (this.collapsed ? 0 : PAD + vis.length * ROW + (more ? 16 : 0));
    this.bg.clear(); glassPanel(this.bg, x, y, w, h, 12, { alpha: 0.62, gloss: 0.05, shadow: false }); this.rect = { x, y, w, h };
    this.head.setPosition(x + 10, y + 8); this.total.setText(String(total)).setPosition(x + w - 26, y + 6); this.chev.setText(this.collapsed ? '▸' : '▾').setPosition(x + w - 20, y + 7); this.zone.setPosition(x, y).setSize(w, HEAD);
    this.rowsG.clear(); const emptyTxt = this.rows[0];
    vis.forEach((e, i) => {
      const r = this.row(i), ry = y + HEAD + PAD + i * ROW, cy = ry + ROW / 2, key = e.v2 ? ensureSlimeV2(this.scene, e.id) : 'slime_' + e.type, col = hexNum(e.color);
      this.rowsG.fillStyle(col, 0.2).fillRoundedRect(x + 6, ry + 1, w - 12, ROW - 2, 8); this.rowsG.fillStyle(col, 0.95).fillRoundedRect(x + 6, ry + 5, 3, ROW - 10, 1.5);
      this.rowsG.fillStyle(0x000000, 0.28).fillCircle(x + ICX, cy, 11); this.rowsG.lineStyle(1.5, col, 0.9).strokeCircle(x + ICX, cy, 11); // ô icon cố định: mọi icon cùng tâm, cùng cỡ
      r.img.setTexture(key, 'idle_0'); const fr = r.img.frame, k = 19 / Math.max(fr.width, fr.height);
      r.img.setOrigin(0.5, 0.5).setScale(k).setPosition(x + ICX, cy + 0.5).setVisible(true);
      this.fit(r, (e.boss ? '★ ' : '') + e.name, w - NX - 40); r.name.setOrigin(0, 0.5).setPosition(x + NX, cy).setVisible(true); r.cnt.setText('×' + e.count).setOrigin(1, 0.5).setPosition(x + w - 12, cy).setVisible(true);
    });
    for (let i = vis.length; i < this.rows.length; i++) { const r = this.rows[i]; r.img.setVisible(false); r.name.setVisible(false); r.cnt.setVisible(false); }
    if (more > 0) { const r = this.row(vis.length); r.img.setVisible(false); r.cnt.setVisible(false); r.nameKey = ''; r.name.setText(`+${more} loại khác`).setPosition(x + 12, y + HEAD + PAD + vis.length * ROW + 8).setOrigin(0, 0.5).setColor('#cfe0d2').setVisible(true); } else if (!vis.length && !this.collapsed) { const r = this.row(0); r.img.setVisible(false); r.cnt.setVisible(false); r.nameKey = ''; r.name.setText('Chưa có quái').setPosition(x + 12, y + HEAD + 12).setOrigin(0, 0.5).setColor('#9fb3a6').setVisible(true); }
    if (vis.length) for (let i = 0; i < vis.length; i++) this.rows[i].name.setColor('#ffffff');
  }
}
