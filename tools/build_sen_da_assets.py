#!/usr/bin/env python3
"""Dựng atlas nhân vật THÁP "Sen Đá" từ bộ asset lotus_chibi_assets.

Dùng:  python3 tools/build_sen_da_assets.py [--src tools/src/sen_da] [--out public/assets/sen] [--preview /tmp/sen]
  --src : thư mục đã giải nén lotus_assets (có character/, projectile/, fx/). KHÔNG commit bản gốc (~40MB), chỉ commit atlas đầu ra.
Đầu ra (Phaser atlas, JSON Hash):
  sen_da.png/.json : 41 khung nhân vật (idle, expr, move, jump, attack, hurt, die, victory), cùng canvas + cùng pivot.
  sen_fx.png/.json : đạn gai, va chạm, hiệu ứng tấn công, hiệu ứng phụ — mỗi loại 3 biến thể màu: g (tự nhiên), i (băng), f (lửa).
Quy ước tỉ lệ (PHẢI khớp src/config/art.js → SEN):
  thân nhân vật rộng ~384px ở bản gốc = đúng 2 ô (64px thế giới). Atlas nhân vật thu bởi S_CHAR = 5/12 → 1 texel = 0.4px thế giới (mật độ 2,5x → nét ở DPR tới 2,5 và ở mọi tầm nhìn).
  Atlas hiệu ứng thu S_FX = 0.33 (hiệu ứng mềm/phát sáng nên không cần mật độ cao hơn).
"""
import argparse, json, math, os, sys
import numpy as np
from PIL import Image

S_CHAR = 5 / 12          # 568x562 -> 237x234
S_FX = 0.33
SRC_PIVOT = (284, 490)   # pivot gốc (giữa-đáy thân, mặt đất) trên canvas 568x562
PAD = 2                  # đệm giữa các khung trong atlas (chống lem khi lọc tuyến tính)
MAX_ATLAS = 2048

CHAR_GROUPS = {          # nhóm -> (thư mục, tiền tố tệp, tên khung đầu ra)
    'idle': ('idle', 'idle_0', [f'idle_{i}' for i in range(1, 8)]),
    'move': ('move', 'move_0', [f'move_{i}' for i in range(1, 9)]),
    'attack': ('attack', 'attack_0', [f'attack_{i}' for i in range(1, 7)]),
    'hurt': ('hurt', 'hurt_0', [f'hurt_{i}' for i in range(1, 5)]),
    'die': ('die', 'die_0', [f'die_{i}' for i in range(1, 4)]),
    'victory': ('victory', 'victory_0', [f'victory_{i}' for i in range(1, 5)]),
}
JUMP_FILES = ['jump_01_crouch', 'jump_02_rise', 'jump_03_fall', 'jump_04_land']
EXPR_FILES = ['expression_01_default', 'expression_02_angry', 'expression_03_calm', 'expression_04_sleepy', 'expression_05_sad']
EXPR_NAMES = ['expr_default', 'expr_angry', 'expr_calm', 'expr_sleepy', 'expr_sad']

# ---- đổi màu theo nhánh: bản đồ hue (độ) từng đoạn; trắng/xám (độ bão hòa thấp) được giữ nguyên ----
HUE_SRC = [0, 20, 50, 75, 110, 150, 200, 300, 330, 360]
HUE_TO = {
    'i': [195, 190, 185, 198, 204, 208, 214, 214, 195, 195],     # xanh lá/hồng -> xanh băng
    'f': [2, 14, 38, 33, 29, 25, 20, 350, 355, 362],             # xanh lá -> cam lửa, hồng giữ đỏ
}
SAT_MUL = {'i': 1.0, 'f': 1.1}
VAL_MUL = {'i': 1.04, 'f': 1.0}


def recolor(im, v):
    if v == 'g':
        return im
    a = np.asarray(im.convert('RGBA'), dtype=np.float32) / 255.0
    rgb, al = a[..., :3], a[..., 3:]
    mx, mn = rgb.max(-1), rgb.min(-1); d = mx - mn
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.zeros_like(mx); nz = d > 1e-6
    rc = np.where(nz, (mx - r) / np.where(nz, d, 1), 0); gc = np.where(nz, (mx - g) / np.where(nz, d, 1), 0); bc = np.where(nz, (mx - b) / np.where(nz, d, 1), 0)
    h = np.where(mx == r, bc - gc, np.where(mx == g, 2 + rc - bc, 4 + gc - rc)); h = (h / 6.0) % 1.0
    s = np.where(mx > 1e-6, d / np.where(mx > 1e-6, mx, 1), 0)
    hd = h * 360.0; nh = np.interp(hd, HUE_SRC, HUE_TO[v]) % 360.0
    w = np.clip(s * 2.2, 0, 1)                      # màu gần trắng/xám: ít đổi tông
    hd = nh                                         # đổi tông; w chỉ giảm mức đổi độ bão hòa ở vùng gần trắng/xám
    s2 = np.clip(s * SAT_MUL[v], 0, 1); s2 = s * (1 - w) + s2 * w
    v2 = np.clip(mx * VAL_MUL[v], 0, 1)
    hh = (hd % 360.0) / 60.0; i = np.floor(hh).astype(int) % 6; f = hh - np.floor(hh)
    p = v2 * (1 - s2); q = v2 * (1 - s2 * f); t = v2 * (1 - s2 * (1 - f))
    out = np.zeros_like(rgb)
    for k, (cr, cg, cb) in enumerate([(v2, t, p), (q, v2, p), (p, v2, t), (p, q, v2), (t, p, v2), (v2, p, q)]):
        m = i == k; out[..., 0][m] = cr[m]; out[..., 1][m] = cg[m]; out[..., 2][m] = cb[m]
    res = np.concatenate([out, al], -1)
    return Image.fromarray((np.clip(res, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')


# ---- tăng sắc: tươi hơn, đậm nét hơn, có chiều sâu (giữ nguyên bảng màu/phong cách) ----
GRADE = {   # vib: tăng bão hòa theo kiểu "vibrance" (màu nhạt được đẩy nhiều hơn màu đã đậm); sat: nhân bão hòa chung; con: độ cong chữ S (tương phản); deep: làm sâu vùng tối; keep: giữ nguyên vùng sáng/kem (mặt, vệt sáng)
    'char': dict(vib=0.42, sat=1.10, con=0.34, deep=0.12, keep=0.55),
    'fx': dict(vib=0.38, sat=1.14, con=0.26, deep=0.05, keep=0.85),
}


def grade(im, kind):
    g = GRADE[kind]; a = np.asarray(im.convert('RGBA'), dtype=np.float32) / 255.0; rgb, al = a[..., :3], a[..., 3:]
    mx, mn = rgb.max(-1), rgb.min(-1); d = mx - mn; s_ = np.where(mx > 1e-6, d / np.where(mx > 1e-6, mx, 1), 0)
    hi = np.clip((mx - 0.86) / 0.14, 0, 1) * np.where(s_ < 0.35, 1.0, 0.0) * g['keep']          # vùng rất sáng + ít màu (kem/trắng/lõi chớp): ít bị đổi
    k = 1 + g['vib'] * (1 - s_) * (1 - hi); s2 = np.clip(s_ * k * (1 + (g['sat'] - 1) * (1 - hi)), 0, 1)
    v = mx; sm = v * v * (3 - 2 * v); v2 = v + (sm - v) * g['con'] * (1 - hi)                    # đường cong S quanh giữa
    v2 = v2 * (1 - g['deep'] * (1 - v2) * (1 - hi))                                                # bóng sâu hơn một chút
    v2 = np.clip(v2, 0, 1); ratio = np.where(mx > 1e-6, v2 / np.where(mx > 1e-6, mx, 1), 1)
    # dựng lại RGB giữ hue: co/giãn quanh mx theo bão hòa mới
    out = np.empty_like(rgb)
    for c in range(3):
        chroma = (mx - rgb[..., c])                                  # khoảng cách tới kênh sáng nhất
        k2 = np.where(s_ > 1e-6, s2 / np.where(s_ > 1e-6, s_, 1), 1)
        out[..., c] = (mx - chroma * k2) * ratio
    return Image.fromarray((np.clip(np.concatenate([out, al], -1), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')


def load(path):
    return Image.open(path).convert('RGBA')


def scale(im, k):
    w, h = max(1, round(im.width * k)), max(1, round(im.height * k))
    out = im.resize((w, h), Image.LANCZOS)   # Pillow nhân alpha trước khi lọc -> không viền đen
    return out


def bleed(im, iters=4):
    """Pixel trong suốt mang màu của pixel đặc gần nhất: lọc tuyến tính ở mép không bị tối viền."""
    a = np.asarray(im, dtype=np.uint8).copy(); al = a[..., 3]; known = al > 0
    rgb = a[..., :3].astype(np.int32)
    for _ in range(iters):
        acc = np.zeros_like(rgb); cnt = np.zeros(al.shape, np.int32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            sh = np.roll(np.roll(known, dy, 0), dx, 1); sr = np.roll(np.roll(rgb, dy, 0), dx, 1)
            m = sh & ~known; acc[m] += sr[m]; cnt[m] += 1
        new = (cnt > 0) & ~known; rgb[new] = acc[new] // cnt[new][:, None]; known = known | new
    a[..., :3] = rgb.astype(np.uint8)
    return Image.fromarray(a, 'RGBA')


def clean(im, floor=3):
    a = np.asarray(im).copy(); a[..., 3][a[..., 3] < floor] = 0
    return Image.fromarray(a, 'RGBA')


def trim(im):
    bb = im.getchannel('A').point(lambda v: 255 if v > 0 else 0).getbbox()
    return (im.crop(bb), bb) if bb else (im.crop((0, 0, 1, 1)), (0, 0, 1, 1))


class Atlas:
    def __init__(self, name, kind):
        self.name = name; self.kind = kind; self.items = []   # (frame, image, src_size, trim_xy, pivot)

    def add(self, frame, canvas_im, pivot_px, k):
        """canvas_im: ảnh canvas gốc. pivot_px: pivot (px gốc) hoặc None => giữa canvas."""
        im = clean(grade(scale(canvas_im, k), self.kind)); sw, sh = im.size
        px, py = ((pivot_px[0] * k, pivot_px[1] * k) if pivot_px else (sw / 2, sh / 2))
        t, bb = trim(im); self.items.append((frame, bleed(t), (sw, sh), (bb[0], bb[1]), (px / sw, py / sh)))

    def pack(self):
        """Xếp theo hàng (cao -> thấp). Thử các kích thước 2^n (cả chữ nhật) nhỏ nhất trước: tiết kiệm bộ nhớ GPU."""
        items = sorted(range(len(self.items)), key=lambda i: -self.items[i][1].height)
        for W, H in sorted([(w, h) for w in (512, 1024, 2048) for h in (512, 1024, 2048)], key=lambda s: (s[0] * s[1], s[0])):
            x = y = rowh = 0; pos = {}; ok = True
            for i in items:
                w, h = self.items[i][1].size; w += PAD; h += PAD
                if x + w > W: x, y, rowh = 0, y + rowh, 0
                if y + h > H or w > W: ok = False; break
                pos[i] = (x, y); x += w; rowh = max(rowh, h)
            if ok: return (W, H), pos
        raise SystemExit(f'Atlas {self.name} không vừa {MAX_ATLAS}x{MAX_ATLAS}: giảm S_FX / số biến thể.')

    def save(self, outdir):
        (aw, ah), pos = self.pack(); sheet = Image.new('RGBA', (aw, ah), (0, 0, 0, 0)); frames = {}
        for i, (name, im, (sw, sh), (tx, ty), (pvx, pvy)) in enumerate(self.items):
            x, y = pos[i]; sheet.paste(im, (x, y)); w, h = im.size
            frames[name] = {'frame': {'x': x, 'y': y, 'w': w, 'h': h}, 'rotated': False, 'trimmed': (w, h) != (sw, sh) or tx or ty,
                            'spriteSourceSize': {'x': tx, 'y': ty, 'w': w, 'h': h}, 'sourceSize': {'w': sw, 'h': sh}, 'pivot': {'x': round(pvx, 5), 'y': round(pvy, 5)}}
        meta = {'app': 'tools/build_sen_da_assets.py', 'image': f'{self.name}.png', 'format': 'RGBA8888', 'size': {'w': aw, 'h': ah}, 'scale': '1'}
        os.makedirs(outdir, exist_ok=True)
        sheet.save(os.path.join(outdir, f'{self.name}.png'), optimize=True)
        with open(os.path.join(outdir, f'{self.name}.json'), 'w') as f: json.dump({'frames': frames, 'meta': meta}, f, separators=(',', ':'))
        return (aw, ah), len(frames), sheet


def build(src, out, preview=None):
    P = lambda *a: os.path.join(src, *a)
    # ---------- nhân vật ----------
    ch = Atlas('sen_da', 'char'); cw, chh = load(P('character', 'idle', 'idle_01.png')).size
    for g, (d, pre, names) in CHAR_GROUPS.items():
        for n, name in enumerate(names, 1): ch.add(name, load(P('character', d, f'{pre}{n}.png')), SRC_PIVOT, S_CHAR)
    for fn, name in zip(['jump_1', 'jump_2', 'jump_3', 'jump_4'], JUMP_FILES): ch.add(fn, load(P('character', 'jump', name + '.png')), SRC_PIVOT, S_CHAR)
    for fn, name in zip(EXPR_NAMES, EXPR_FILES): ch.add(fn, load(P('character', 'expression', name + '.png')), SRC_PIVOT, S_CHAR)
    sz, n, sheet_c = ch.save(out); print(f'sen_da: {n} khung, atlas {sz[0]}x{sz[1]}, canvas khung {round(cw*S_CHAR)}x{round(chh*S_CHAR)}, pivot {SRC_PIVOT[0]*S_CHAR:.1f},{SRC_PIVOT[1]*S_CHAR:.1f}')
    # ---------- hiệu ứng (3 biến thể màu) ----------
    fx = Atlas('sen_fx', 'fx')
    def centroid_head(im):  # tâm "hạt gai" = trọng tâm các pixel đặc (alpha cao) -> điểm neo của đạn
        a = np.asarray(im)[..., 3]; ys, xs = np.where(a > 235); return (float(xs.mean()), float(ys.mean()))
    for v in ('g', 'i', 'f'):
        for k, name in enumerate(['projectile_01', 'projectile_02', 'projectile_03', 'projectile_04', 'projectile_05', 'projectile_06_flight_large'], 1):
            im = recolor(load(P('projectile', name + '.png')), v); fx.add(f'proj_{v}_{k}', im, centroid_head(load(P('projectile', name + '.png'))), S_FX)
        for k in range(1, 5): fx.add(f'impact_{v}_{k}', recolor(load(P('fx', 'impact', f'impact_0{k}.png')), v), None, S_FX)
        for k in range(1, 8): fx.add(f'afx_{v}_{k}', recolor(load(P('fx', 'attack_fx', f'attack_fx_0{k}.png')), v), None, S_FX)
        for k in range(1, 20): fx.add(f'sec_{v}_{k:02d}', recolor(load(P('fx', 'secondary', 'tight', f'secondary_{k:02d}.png')), v), None, S_FX)
    sz, n, sheet_f = fx.save(out); print(f'sen_fx: {n} khung, atlas {sz[0]}x{sz[1]}')
    if preview:
        os.makedirs(preview, exist_ok=True); sheet_c.save(os.path.join(preview, 'atlas_char.png')); sheet_f.save(os.path.join(preview, 'atlas_fx.png'))
    return out


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
    ap.add_argument('--src', default=os.path.join(here, 'src', 'sen_da')); ap.add_argument('--out', default=os.path.join(root, 'public', 'assets', 'sen')); ap.add_argument('--preview')
    a = ap.parse_args()
    if not os.path.isdir(os.path.join(a.src, 'character')): sys.exit(f'Không thấy {a.src}/character — giải nén lotus_chibi_assets.zip (thư mục lotus_assets) vào đó.')
    build(a.src, a.out, a.preview)
