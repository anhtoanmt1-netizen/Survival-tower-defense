// Màn hình tải 1% → 100%. Phần trăm chỉ tăng (không lùi), cập nhật mượt; ẩn khi game sẵn sàng.
const TIPS = ['Đặt tháp sát cạnh nhau: mỗi tháp chỉ chiếm 2×2 ô.', 'Thả đợt quái sớm để nhận thêm vàng thưởng.', 'Chạm 5 lần vào ô vàng để mở bảng nhập vàng và chế độ bất tử.', 'Đổi tầm nhìn Gần / Xa / Rộng bằng nút camera cạnh bản đồ nhỏ.'];
let pct = 0;
const $ = (id) => document.getElementById(id);
export const loading = {
  show(text = 'Đang chuẩn bị…') { pct = 0; const el = $('loading'); if (!el) return; el.hidden = false; el.classList.remove('fade'); $('ldtip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)]; this.set(0, text); },
  set(p, text) { p = Math.max(pct, Math.min(100, Math.round(p))); pct = p; const b = $('ldbar'); if (!b) return; b.style.width = p + '%'; $('ldpct').textContent = p + '%'; if (text) $('ldtxt').textContent = text; },
  hide() { const el = $('loading'); if (!el || el.hidden) return; this.set(100, 'Sẵn sàng!'); el.classList.add('fade'); setTimeout(() => { el.hidden = true; el.classList.remove('fade'); }, 380); },
  get percent() { return pct; },
};
