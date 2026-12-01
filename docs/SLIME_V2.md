# Hệ Slime V2 (chế độ đơn)

30 slime (6 nhóm) + 10 boss (wave 10…100), dữ liệu tách rời, chạy ở **chế độ đơn**. Multiplayer/server vẫn dùng slime cũ (`config/slimes.js`) nên `configChecksum` không đổi.

## Bật / tắt / chỉnh
`src/config/slimeRuntime.js` → `SLIME_V2`:
- `enabled` — false: toàn bộ chế độ đơn quay về slime cũ.
- `maxWave` — tới wave này dùng V2 (mặc định 100).
- `hpScale`, `bossHpScale` — nhân máu catalog khi vào game (chỉnh cân bằng ở đây).
- `maxActiveHard` — trần cứng quái đồng thời (kể cả quái do kỹ năng sinh).
- `skillDamage` — số tim mất mỗi đòn kỹ năng (nhân với sát thương chạm của độ khó).

## Cấu trúc
| Tệp | Vai trò |
|---|---|
| `config/slimeStatus.js` | Burn/Freeze/Poison/Shock/Slow/Stun/Shield + phản ứng (tan chảy, dập lửa, vỡ băng, khói độc, dấu sét…) |
| `config/slimeSkills.js` | ~80 kỹ năng (18 kỹ năng chính) |
| `config/slimeCatalog.js` | 30 slime: chỉ số, thân, bảng màu, lõi, chuyển động, VFX, kỹ năng |
| `config/slimeBosses.js` | 10 boss, ≥3 pha, ≥3 kỹ năng mỗi boss |
| `config/slimeWaves.js` | Phân bổ 100 wave / 10 chương, wave đặc biệt, `planWave` |
| `config/slimeRuntime.js` | Cầu nối sang mô phỏng (`v2_<id>`), miễn nhiễm, hệ số cân bằng |
| `sim/status.js`, `sim/slimeRuntime.js` | Trạng thái và runtime kỹ năng (thuần, không Phaser) |
| `render/slimeArt.js` | Vẽ sprite "giả 3D" bằng canvas 2D (40 slime/boss, 16 khung mỗi con) |
| `render/slimeArtPhaser.js` | Tạo texture + anim `slime_v2_<id>:idle|move|die` khi lần đầu cần |

## Kỹ năng đã chạy
projectile, zone (tròn/vòng/quạt), aura (sát thương / hồi máu / giải trạng thái / tăng tốc đồng đội), buff (giáp, tốc độ, né, bất hoại, tàng hình, chu kỳ nguyên tố), shield, summon (có cap, bản sao không triệu hồi tiếp), spawnSplit, drain (đồng đội / người chơi / tháp), chain, teleport, dash, kéo người chơi, hợp nhất, đổi nguyên tố, hồi sinh, hồi máu liên tục, hút máu, nổi giận dưới 30% máu, debuff lên tháp (ảo giác, khóa nhánh, làm chậm tốc bắn), chuyển pha boss (vùng hư không, nuốt slime nhỏ, sương độc bị động, hợp lại tinh thể).

## Chưa có / giản lược
- Trạng thái lên người chơi (làm chậm, đóng băng): kỹ năng chỉ gây sát thương.
- Phản sát thương: quy đổi thành giáp (tháp không có máu).
- Multiplayer: chưa hỗ trợ V2 (cần nâng giao thức).

## Kiểm thử
`node --test` (168+ test: dữ liệu, trạng thái, runtime, wave 1–100, kỹ năng). Cân bằng: `V2=1 IMMORTAL=1 STOPWAVE=60 node tools/balance.mjs <seed> <số tháp>`.

---
## Bản cập nhật v1.10 (sửa lỗi + tính năng)
- **Boss kẹt**: bán kính va chạm ĐỊA HÌNH của quái tách khỏi bán kính chiến đấu (`Monster.cr = min(radius, 0.42)`); AI/chỉ số/combat không đổi. Test: `tests/bossMovement.test.mjs`.
- **Đếm ngược + thả sớm** (`src/ui/WavePanel.js`, `director.callEarly`, `config/earlyWave.js`): thưởng = (20 + 4·đợt) × (còn lại / tổng) × rewardMul; phím N. Chế độ nhiều người không bật.
- **Bảng quái trên bản đồ** (`src/ui/MonsterPanel.js`, `monsterList.js`): dưới minimap, chạm tiêu đề để thu gọn, cập nhật 5 lần/giây.
- **Diện tích 2x2** tháp/tường/cây: logic đã đúng 2x2 (ảnh dư chỉ hiển thị); khóa bằng `tests/footprint.test.mjs`.
- **Chất lượng hình ảnh trên điện thoại/APK**: gốc rễ là canvas chỉ có độ phân giải theo pixel CSS nên bị phóng to ×2–3. Nay canvas có (CSS × DPR) điểm ảnh (`src/ui/dpr.js`; trần 1,5/2,5/3 theo chế độ Tiết kiệm/Cân bằng/Cao cấp; thêm `?dpr=1` để về chế độ cũ). Camera UI zoom = DPR (bố cục vẫn theo pixel CSS), camera thế giới tự đủ điểm ảnh ở cả 3 tầm nhìn; nền địa hình ghép 64px/ô khi DPR≥2. Chữ: `textQuality.js` đặt độ phân giải theo zoom + lọc tuyến tính cho mọi `add.text`; đồng bộ font Montserrat (nhãn người chơi mạng đã đổi từ sans-serif).
- **Hộp nhập vàng (chạm 5 lần vào ô vàng)** có công tắc **Nhân vật bất tử**: bật thì `Player.takeDamage` không trừ máu (hiệu lực đến khi tắt/ván mới). Để trống số vàng = chỉ đổi công tắc.
- **Nền đen / giật (v1.11 → v1.12)**: nền địa hình ghép ở 64px/ô chậm gấp ~4 lần và chạy trên luồng chính → nền không kịp hiện + giật. Nay: 48px/ô, ghép trong **Web Worker** (`render/composeWorker.js`, `composeClient.js`; tự quay về ghép trực tiếp nếu không có worker), ghép trước vòng đệm 2 mảng quanh camera theo thứ tự gần→xa. **Màn hình tải 1–100%** (`ui/loading.js`) chờ tải ảnh + ghép xong nền quanh nhân vật rồi mới vào game. Độ phân giải kết xuất tối đa: Tiết kiệm 1,5× · Cân bằng 2× · Cao cấp 2,5×.
