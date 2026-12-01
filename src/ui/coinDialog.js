import { MAX_GOLD } from '../sim/economy.js';
// Hộp nhập xu ẩn (mở bằng 5 lần chạm liên tiếp vào số vàng). Kiểm tra đầu vào là hàm thuần để kiểm thử được.
export function parseGold(text, max = MAX_GOLD) {
  const t = String(text ?? '').replace(/[\s.,_]/g, '');
  if (t === '') return { ok: false, error: 'Hãy nhập một số.' };
  if (!/^\d+$/.test(t)) return { ok: false, error: 'Chỉ nhập chữ số (0-9).' };
  const v = Number(t); if (!Number.isSafeInteger(v)) return { ok: false, error: 'Số quá lớn.' };
  if (v > max) return { ok: false, error: `Tối đa ${max.toLocaleString('vi-VN')} vàng.` };
  return { ok: true, value: v };
}
export function initCoinDialog() {
  const $ = (id) => document.getElementById(id), modal = $('coinmodal'), inp = $('coininp'), err = $('coinerr'), god = $('coingod'); let done = null;
  const close = (v, g = null) => { if (modal.hidden) return; modal.hidden = true; inp.blur(); const f = done; done = null; f?.(v, g); };
  const submit = () => { if (inp.value.trim() === '') return close(undefined, god.checked); /* chỉ đổi công tắc bất tử, giữ nguyên vàng */ const r = parseGold(inp.value); if (!r.ok) { err.textContent = r.error; inp.focus(); return; } close(r.value, god.checked); };
  $('coinok').onclick = submit; $('coincancel').onclick = () => close(null); $('coinclose').onclick = () => close(null);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); else if (e.key === 'Escape') close(null); });
  inp.addEventListener('input', () => { err.textContent = ''; });
  modal.addEventListener('pointerdown', (e) => { if (e.target === modal) close(null); });
  // callback(vàng | undefined(giữ nguyên) | null(hủy), bất tử) được gọi đúng một lần
  return (current, cb, invincible = false) => { done = cb; god.checked = !!invincible; $('coincur').textContent = Number(current).toLocaleString('vi-VN'); inp.value = ''; err.textContent = ''; modal.hidden = false; setTimeout(() => inp.focus(), 60); };
}
