import { FONT } from '../config/ui.js';
// Bong bóng thoại nhỏ phía TRÊN nhãn LV của cây (không che thân cây), nảy vào, nổi nhẹ rồi mờ dần. Object pooling: số bong bóng tối đa cố định, không tạo/hủy trong lúc chơi.
// Mỗi bong bóng là một Container {Graphics (nền+đuôi, chỉ vẽ lại khi đổi chữ), Text}. Vị trí do TowerRenderer cập nhật theo cây (bám cả khi cây nhảy).
const PAD_X = 6, PAD_Y = 3, TAIL = 4, MAX_W = 104, DEPTH = 9.2e5, POP = 0.18, FADE = 0.35;
const easeOutBack = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
export class ChatBubbles {
  constructor(scene, cap = 5) {
    this.scene = scene; this.cap = cap; this.free = []; this.live = [];
  }
  make() {
    const s = this.scene, g = s.add.graphics(), t = s.add.text(0, 0, '', { fontFamily: FONT, fontStyle: '700', fontSize: '10px', color: '#2d4a1e', align: 'center', wordWrap: { width: MAX_W, useAdvancedWrap: true } }).setOrigin(0.5, 1).setResolution(3);
    return { c: s.add.container(0, 0, [g, t]).setDepth(DEPTH).setVisible(false), g, t };
  }
  // Hiện lời thoại của cây id. Trả false nếu không còn chỗ (đủ bong bóng) hoặc sẽ chồng lên bong bóng khác.
  show(id, text, ttl, accent = 0x6bbf3a) {
    const old = this.live.find((b) => b.id === id); if (old) this.release(old);
    if (this.live.length >= this.cap) return false;
    const b = this.free.pop() || this.make(); b.id = id; b.age = 0; b.ttl = ttl; b.x = b.y = 0; b.ok = false;
    b.t.setText(text); const w = Math.ceil(b.t.width) + PAD_X * 2, h = Math.ceil(b.t.height) + PAD_Y * 2;
    b.w = w; b.h = h; b.t.setPosition(0, -TAIL - PAD_Y);
    b.g.clear().fillStyle(0xfffbe8, 0.95).fillRoundedRect(-w / 2, -h - TAIL, w, h, 7).lineStyle(1.5, accent, 1).strokeRoundedRect(-w / 2, -h - TAIL, w, h, 7)
      .fillStyle(0xfffbe8, 0.95).fillTriangle(-3, -TAIL - 0.5, 3, -TAIL - 0.5, 0, 0).lineStyle(1.5, accent, 1).lineBetween(-3, -TAIL, 0, 0).lineBetween(3, -TAIL, 0, 0);
    b.c.setVisible(true).setAlpha(0).setScale(0.4); this.live.push(b); return b;
  }
  release(b) { b.c.setVisible(false); const i = this.live.indexOf(b); if (i >= 0) this.live.splice(i, 1); this.free.push(b); }
  // anchor(id) -> {x, y (đỉnh nhãn của cây), on} hoặc null nếu cây không còn; dt: giây thật
  update(dt, anchor) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const b = this.live[i], a = anchor(b.id); b.age += dt;
      if (!a || !a.on || b.age >= b.ttl) { this.release(b); continue; }
      const k = Math.min(1, b.age / POP), left = b.ttl - b.age, fade = left < FADE ? left / FADE : 1, rise = Math.min(1, b.age / b.ttl) * 5;
      b.c.setPosition(Math.round(a.x), Math.round(a.y - 6 - rise)).setScale(Math.max(0.01, easeOutBack(k))).setAlpha(Math.min(1, k * 1.4) * fade);
    }
  }
  // Có bong bóng nào đang chiếm vùng quanh (x,y) không? (tránh chồng chữ lên nhau)
  crowded(x, y) { return this.live.some((b) => Math.abs(b.c.x - x) < (b.w + 40) / 2 && Math.abs(b.c.y - y) < 26); }
  clear() { for (const b of [...this.live]) this.release(b); }
  destroy() { for (const b of [...this.live, ...this.free]) b.c.destroy(); this.live.length = 0; this.free.length = 0; }
}
