import { settings, VIEW_PRESETS, VIEW_RANGE, viewPresetOf } from '../config/settings.js';
import { GRADE_DEFAULT, isIdentity } from '../render/mapGrade.js';
import { VISUAL } from '../config/visual.js';
import { orientationNote } from './screen.js';
import { hydrateIcons, iconSvg } from './icons.js';
import { audio } from '../systems/Audio.js';
import { PERF_MODES, PERF_PROFILES } from '../config/performance.js';
import { supported as hapticsSupported, vibrate } from '../platform/haptics.js';
const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const TABS = [['play', 'Lối chơi', 'sword'], ['audio', 'Âm thanh', 'speaker'], ['perf', 'Hiệu năng', 'bolt'], ['screen', 'Màn hình', 'screen'], ['visual', 'Hình ảnh', 'eye']];
// Menu Cài đặt thống nhất, chia 4 tab (không bị dài): mỗi nhóm có icon + tiêu đề + mô tả; thay đổi áp dụng ngay và được lưu.
export function initSettingsPanel({ onToggle, onCopy, onPause, onMenu }) {
  const body = $('setbody'), tabsEl = $('settabs'), redraws = [], panes = {}; let open = false, cur = 'play';
  const group = (icon, title, desc) => { const g = el('section', 'group'); g.innerHTML = `<header><span class="badge" data-icon="${icon}"></span><div><h3>${title}</h3>${desc ? `<small>${desc}</small>` : ''}</div></header>`; return g; };
  const seg = (items, get, set) => { const w = el('div', 'seg'); for (const [v, label, ic] of items) { const b = el('button', 'btn', (ic ? `<span data-icon="${ic}"></span>` : '') + label); b.type = 'button'; b.dataset.v = v; b.onclick = () => { set(v); audio.play('click'); }; w.appendChild(b); } w.redraw = () => [...w.children].forEach((b) => b.classList.toggle('sel', b.dataset.v === get())); redraws.push(w.redraw); return w; };
  const toggle = (icon, title, desc, get, set) => { const r = el('div', 'set'), sw = el('button', 'switch'); sw.type = 'button'; sw.setAttribute('role', 'switch'); r.innerHTML = `<span class="si" data-icon="${icon}"></span><div>${title}<small>${desc}</small></div>`; r.appendChild(sw);
    sw.onclick = () => { set(!get()); audio.unlock(); audio.play(!get() ? 'close' : 'open'); }; redraws.push(() => { sw.classList.toggle('on', !!get()); sw.setAttribute('aria-checked', !!get()); }); r.sw = sw; return r; };
  const slider = (icon, title, min, max, step, get, set, fmt, { peek = false, mini = false } = {}) => {
    const r = el('div', 'set slider' + (mini ? ' mini' : '')), inp = el('input'), out = el('output'); inp.type = 'range'; Object.assign(inp, { min, max, step });
    r.innerHTML = mini ? '' : `<span class="si" data-icon="${icon}"></span><div class="tx">${title}</div>`; r.append(out, inp);
    const paint = () => { inp.value = get(); inp.style.setProperty('--p', ((inp.value - min) / (max - min)) * 100 + '%'); out.textContent = fmt(+inp.value); }; inp.oninput = () => { set(+inp.value); paint(); }; redraws.push(paint); r.inp = inp;
    if (peek) { const g = () => r.closest('.group'); const on = () => { g()?.classList.add('active'); $('settings').classList.add('peek'); }, off = () => { $('settings').classList.remove('peek'); g()?.classList.remove('active'); }; inp.addEventListener('pointerdown', on); inp.addEventListener('touchstart', on, { passive: true }); for (const ev of ['pointerup', 'pointercancel', 'touchend', 'touchcancel', 'blur', 'change']) inp.addEventListener(ev, off); }
    return r; };
  const setAudio = (o) => settings.set({ audio: o }), A = () => settings.data.audio;
  // ---------- tab Lối chơi ----------
  const run = el('section', 'group'); run.hidden = true; const runInfo = el('small'), runId = el('div'); runId.id = 'runid'; const cp = el('button', 'btn', '<span data-icon="copy"></span>Chép mã'); cp.type = 'button';
  cp.onclick = () => { cp.classList.add('busy'); Promise.resolve(onCopy?.()).then(() => { cp.classList.remove('busy'); cp.classList.add('done'); cp.innerHTML = iconSvg('check') + 'Đã chép'; setTimeout(() => { cp.classList.remove('done'); cp.innerHTML = '<span data-icon="copy"></span>Chép mã'; hydrateIcons(cp); }, 1200); }); };
  const rb = el('div', 'grid2'), bp = el('button', 'btn', '<span data-icon="pause"></span>Tạm dừng'), bm = el('button', 'btn danger', '<span data-icon="home"></span>Về menu'); bp.type = bm.type = 'button';
  bp.onclick = () => { setOpen(false); onPause?.(); }; bm.onclick = () => { if (confirm('Thoát về menu? Ván hiện tại sẽ mất.')) { setOpen(false); onMenu?.(); } }; rb.append(bp, bm);
  run.innerHTML = '<header><span class="badge" data-icon="map"></span><div><h3>Ván đang chơi</h3></div></header>'; run.append(runInfo, runId, cp, rb);
  const gp = group('sword', 'Trong trận', 'Cách game xử lý thời gian khi bạn nâng cấp.');
  gp.append(toggle('pause', 'Tự động tạm dừng khi nâng cấp', 'Dừng thời gian khi mở bảng tháp hoặc chọn nhánh kỹ năng. Tắt = game vẫn chạy trong lúc bạn chọn.', () => settings.data.gameplay.autoPause, (v) => settings.set({ gameplay: { autoPause: v } })));
  panes.play = el('div', 'pane'); panes.play.append(gp, run);
  // ---------- tab Âm thanh ----------
  // 4 nhóm âm độc lập: mỗi nhóm có icon, công tắc tắt/bật (mute) và thanh âm lượng riêng
  const AUDIO_GROUPS = [['music', 'music', 'Nhạc nền & môi trường', 'Nhạc theo nhịp trận, tiếng gió, âm nền.', null],
    ['tower', 'tower', 'Tháp', 'Tiếng bắn, trúng đạn, xây và nâng cấp tháp.', 'shoot_arrow'],
    ['monster', 'skull', 'Quái vật', 'Tiếng quái xuất hiện, bị đánh, chết.', 'slime_attack'],
    ['character', 'person', 'Nhân vật', 'Bước chân, kỹ năng, lướt, nhận sát thương.', 'footstep']];
  panes.audio = el('div', 'pane');
  for (const [k, ic, title, desc, sample] of AUDIO_GROUPS) {
    const g = group(ic, title, desc), mute = el('button', 'mutebtn'); mute.type = 'button'; mute.setAttribute('aria-label', 'Tắt/bật ' + title);
    mute.onclick = () => { setAudio({ [k]: !A()[k] }); audio.unlock(); if (A()[k] && sample) audio.play(sample); }; g.querySelector('header').appendChild(mute);
    redraws.push(() => { const on = !!A()[k]; mute.classList.toggle('off', !on); mute.innerHTML = iconSvg(on ? 'speaker' : 'mute'); g.classList.toggle('muted', !on); });
    g.append(slider('speaker', 'Âm lượng', 0, 100, 1, () => Math.round(A()[k + 'Vol'] * 100), (v) => { setAudio({ [k + 'Vol']: v / 100 }); audio.unlock(); }, (v) => v + '%', { mini: true }));
    const inp = g.querySelector('input'); if (sample) inp.addEventListener('change', () => { if (A()[k]) audio.play(sample); });
    panes.audio.append(g);
  }
  // ---------- tab Hiệu năng ----------
  const gm = group('bolt', 'Chế độ hiệu năng', 'Chỉ đổi độ mượt, nhiệt và pin; lối chơi giống hệt nhau ở mọi chế độ.'), modes = el('div', 'perfmodes');
  for (const id of PERF_MODES) { const P = PERF_PROFILES[id], b = el('button', 'perfmode', `<span class="pi" data-icon="${P.icon}"></span><div><b>${P.name}</b><small>${P.blurb}</small></div><i class="rec"></i>`); b.type = 'button'; b.dataset.v = id;
    b.onclick = () => { settings.set({ perf: { mode: id, auto: false } }); audio.play('click'); }; modes.appendChild(b); }
  const recNote = el('small', 'recnote'); gm.append(modes, recNote);
  redraws.push(() => { const m = settings.data.perf.mode; [...modes.children].forEach((b) => { const on = b.dataset.v === m; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); b.querySelector('.rec').textContent = on && settings.data.perf.auto ? 'Đề xuất' : on ? 'Đang dùng' : ''; }); recNote.textContent = settings.data.perf.auto ? 'Đang dùng chế độ được đề xuất cho máy này. Bạn có thể đổi bất cứ lúc nào.' : 'Bạn đã chọn thủ công.'; });
  const ra = el('button', 'btn', '<span data-icon="refresh"></span>Dùng đề xuất cho máy này'); ra.type = 'button'; ra.onclick = async () => { const { recommendMode } = await import('../config/performance.js'), { hardware } = await import('../platform/device.js'); settings.set({ perf: { mode: recommendMode(hardware()), auto: true } }); audio.play('close'); }; gm.append(ra);
  const gad = group('target', 'Tự điều chỉnh', 'Khi máy tụt FPS kéo dài, tạm thưa bớt hiệu ứng phụ để đỡ nóng, tự trở lại khi ổn.'); gad.append(toggle('target', 'Tự điều chỉnh theo FPS', 'Không thay đổi lối chơi hay hình nhân vật', () => settings.data.perf.adaptive, (v) => settings.set({ perf: { adaptive: v } })));
  const gh = group('vibrate', 'Rung', 'Rung nhẹ khi nhân vật thật sự mất máu.'); const hs = toggle('vibrate', 'Rung khi mất máu', hapticsSupported() ? 'Chỉ khi bị mất máu, không rung khi hồi hoặc lướt' : 'Thiết bị này không hỗ trợ rung', () => settings.data.haptics.enabled, (v) => { settings.set({ haptics: { enabled: v } }); if (v) vibrate([30]); });
  if (!hapticsSupported()) hs.classList.add('disabled'); gh.append(hs);
  panes.perf = el('div', 'pane'); panes.perf.append(gm, gad, gh);
  // ---------- tab Màn hình ----------
  const gd = group('screen', 'Hướng màn hình', 'Dọc, ngang hoặc tự xoay theo thiết bị.'); const orient = seg([['portrait', 'Dọc'], ['landscape', 'Ngang'], ['auto', 'Tự xoay']], () => settings.data.display.orientation, (v) => { settings.set({ display: { orientation: v } }); refresh(); });
  const ratioLbl = el('small', '', 'Tỷ lệ khung khi chơi ngang'), ratio = seg([['19.5:9', '19.5:9'], ['16:9', '16:9'], ['full', 'Toàn màn hình']], () => settings.data.display.ratio, (v) => settings.set({ display: { ratio: v } })), note = el('small'); note.style.color = '#ffcf6b'; gd.append(orient, ratioLbl, ratio, note);
  const gc = group('eye', 'Tầm nhìn camera', 'Số ô nhìn thấy theo cạnh ngắn màn hình.'); const presets = seg([['near', 'Gần'], ['far', 'Xa'], ['wide', 'Rộng']], () => viewPresetOf(settings.data.display.view), (v) => { settings.set({ display: { view: VIEW_PRESETS[v] } }); refresh(); });
  gc.append(presets, slider('eye', 'Tầm nhìn', VIEW_RANGE.min, VIEW_RANGE.max, VIEW_RANGE.step, () => settings.data.display.view, (v) => { settings.set({ display: { view: v } }); presets.redraw(); }, (v) => v.toFixed(1) + ' ô', { mini: true }));
  const gj = group('target', 'Điều khiển', 'Joystick cố định ở góc dưới-trái (mặc định). Bật "nổi" để joystick xuất hiện ngay dưới ngón khi chạm vùng thuận tay trái.');
  gj.append(toggle('target', 'Joystick nổi', 'Màn ngang: nửa trái; màn dọc: nửa trái, 40% dưới cùng', () => settings.data.controls.floatingJoystick, (v) => settings.set({ controls: { floatingJoystick: v } })));
  panes.screen = el('div', 'pane'); panes.screen.append(gd, gc, gj);
  // ---------- tab Hình ảnh ----------
  const gf = group('water', 'Hiệu ứng môi trường', 'Tắt để tiết kiệm pin; hình nền tĩnh vẫn được giữ.'); gf.append(
    toggle('water', 'Hiệu ứng nước', 'Gợn sóng và ánh phản chiếu trên sông, hồ, biển', () => settings.data.fx.water, (v) => settings.set({ fx: { water: v } })),
    toggle('grass', 'Hiệu ứng cỏ', 'Cỏ lay theo gió, nghiêng khi nhân vật bước qua', () => settings.data.fx.grass, (v) => settings.set({ fx: { grass: v } })),
    toggle('chat', 'Lời thoại Sen Đá', 'Các cây sen đá trò chuyện, trêu quái bằng bong bóng chữ nhỏ', () => settings.data.fx.chat, (v) => settings.set({ fx: { chat: v } })));
  const gg = group('palette', 'Màu sắc bản đồ', 'Chỉ ảnh hưởng cảnh quan, không đổi giao diện/nhân vật. Giữ thanh kéo để nhìn bản đồ.'), G = VISUAL.grade, pc = (v) => Math.round(v * 100);
  const gset = (k) => (v) => settings.set({ grade: { [k]: v } }), reset = el('button', 'btn', '<span data-icon="refresh"></span>Khôi phục mặc định'); reset.type = 'button'; reset.onclick = () => { settings.set({ grade: { ...GRADE_DEFAULT } }); audio.play('close'); };
  gg.append(slider('sun', 'Độ sáng', G.brightness.min, G.brightness.max, 0.01, () => settings.data.grade.brightness, gset('brightness'), (v) => (v > 0 ? '+' : '') + pc(v) + '%', { peek: true }),
    slider('contrast', 'Độ tương phản', G.contrast.min, G.contrast.max, 0.01, () => settings.data.grade.contrast, gset('contrast'), (v) => pc(v) + '%', { peek: true }),
    slider('palette', 'Độ bão hòa màu', G.saturation.min, G.saturation.max, 0.01, () => settings.data.grade.saturation, gset('saturation'), (v) => pc(v) + '%', { peek: true }), reset);
  redraws.push(() => { reset.disabled = isIdentity(settings.data.grade); });
  panes.visual = el('div', 'pane'); panes.visual.append(gf, gg);
  // ---------- tab điều hướng ----------
  tabsEl.style.setProperty('--n', TABS.length); TABS.forEach(([id, label, ic], i) => { const b = el('button', 'tab', `<span data-icon="${ic}"></span>${label}`); b.type = 'button'; b.dataset.tab = id; b.setAttribute('role', 'tab'); b.onclick = () => go(id, i); tabsEl.appendChild(b); });
  function go(id, i = TABS.findIndex((t) => t[0] === id), instant = false) { const old = TABS.findIndex((t) => t[0] === cur), pane = panes[id]; pane.classList.toggle('left', i < old); pane.style.animation = 'none'; void pane.offsetWidth; pane.style.animation = instant ? 'none' : ''; cur = id;
    body.replaceChildren(pane); tabsEl.style.setProperty('--i', i); [...tabsEl.children].forEach((b) => { b.classList.toggle('sel', b.dataset.tab === id); b.setAttribute('aria-selected', b.dataset.tab === id); }); body.scrollTop = 0; if (!instant) audio.play('click'); }
  function refresh() { redraws.forEach((f) => f()); orient.redraw(); ratio.redraw(); presets.redraw(); const land = settings.data.display.orientation !== 'portrait'; ratioLbl.hidden = ratio.hidden = !land; note.textContent = orientationNote(); note.hidden = !note.textContent; }
  hydrateIcons($('settings')); settings.on(refresh); refresh(); go('play', 0, true);
  const setOpen = (v) => { open = v; $('settings').hidden = !v; if (!v) $('settings').classList.remove('peek'); if (v) { refresh(); audio.play('open'); } else audio.play('close'); onToggle?.(v); };
  $('setclose').onclick = () => setOpen(false); $('settings').addEventListener('pointerdown', (e) => { if (e.target === $('settings')) setOpen(false); });
  const setRun = (id, info = '') => { run.hidden = !id; runId.textContent = id || ''; runInfo.textContent = info ? 'Chủ đề: ' + info : 'Mã bản đồ'; if (!id && cur === 'play') go('play', 0, true); };
  return { setRun, open: () => setOpen(true), close: () => setOpen(false), isOpen: () => open };
}
