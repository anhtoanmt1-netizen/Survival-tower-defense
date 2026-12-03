// Danh mục tài nguyên hình ảnh: cây (Tree.png) ở public/assets, tháp Sen Đá ở public/assets/sen (atlas, xem ATLASES); địa hình ở map/terrain/registry.js (Asset Registry).
// Kích thước hiển thị của cây/bóng đổ nằm ở config/visual.js.
export const TREE_NAMES = ['Phong đỏ', 'Liễu', 'Anh đào', 'Hoa đỏ rủ', 'Sồi', 'Táo', 'Tre', 'Khô', 'Thông'];
// Nhóm loài cây theo VÙNG: rừng thông, sồi, vườn táo, hoa anh đào... Chỉ số = tree_<i>.png
export const TREE_ZONES = [
  { name: 'oak', species: [4, 4, 4, 5, 1] }, { name: 'pine', species: [8, 8, 8, 4, 7] }, { name: 'orchard', species: [5, 5, 4, 2, 3] },
  { name: 'blossom', species: [2, 2, 3, 4, 1] }, { name: 'autumn', species: [0, 0, 0, 4, 7] }, { name: 'bamboo', species: [6, 6, 6, 4, 1] },
];
// THÁP = nhân vật "Sen Đá" (atlas public/assets/sen/*, dựng bởi tools/build_sen_da_assets.py). Tháp chiếm 2x2 ô = 64px: thân Sen Đá rộng đúng ~2 ô nên hai tháp liền kề không đè nhau.
// Atlas nhân vật thu 5/12 so với ảnh gốc => 1 texel = SEN.wpp px thế giới (mật độ 2,5 texel/px: nét ở DPR tới 2,5). Atlas hiệu ứng mềm hơn (1 texel = SEN.fxWpp px).
// pivot = giữa-đáy thân (mặt đất) tính theo tỉ lệ canvas khung; MỌI khung nhân vật dùng chung canvas + pivot nên đổi khung không bị trượt.
export const SEN = {
  atlas: 'sen_da', fx: 'sen_fx', cell: [237, 234], pivot: [0.4993, 0.8725], wpp: 0.4, fxWpp: 0.505,
  bodyW: 64,                                         // bề rộng thân (px thế giới) = 2 ô
  stageScale: [0.94, 0.96, 0.98, 1, 1.03, 1.07],     // kích thước thân theo hình tiến hóa (tối đa ~2,1 ô; vòng sáng/hiệu ứng được phép rộng hơn)
  muzzle: [3, -18],                                  // miệng (chỗ nhả gai) so với chân thân, px thế giới (khi scale = 1)
  names: ['Sen Mầm', 'Sen Non', 'Sen Xanh', 'Sen Gió', 'Sen Nguyệt', 'Sen Vương'], // tên 6 hình tiến hóa (LV1-4, 5-6, 7-8, 9-11, 12-14, 15)
};
export const WALL_DISPLAY = { width: 68 };   // tường chiếm 2x2 ô: rộng ~2 ô, các khối tường kề nhau nối liền (xếp theo Y)
export const PLAYER_DISPLAY = { scale: 0.36, originY: 128 / 136, cell: [96, 136] }; // main_sheet.png: 3 cột x 4 hàng (xuống/trái/phải/lên), chân ở y=128
export const TOWER_STAGE_LEVELS = [5, 7, 9, 12, 15];
export const towerStage = (level) => TOWER_STAGE_LEVELS.filter((l) => level >= l).length;
export const GRASS_SPRITES = 9;   // grass_0..8.png: cắt từ tools/src/grass.png bằng tools/build_grass_assets.py
export const LOTUS_COUNT = 7;     // lotus_0..6.png: cắt từ tools/src/hoasen.png bằng tools/build_lotus_assets.py
export function assetManifest() {
  const img = [];
  for (let i = 0; i < 9; i++) img.push([`tree_${i}`, `trees/tree_${i}.png`]);
  img.push(['wall', 'wall/wall.png'], ['main_sheet', 'player/main_sheet.png'], ['main_base', 'player/main_base.png'], ['main_hair', 'player/main_hair.png']);
  for (let i = 0; i < GRASS_SPRITES; i++) img.push([`grass_img_${i}`, `grass/grass_${i}.png`]);
  for (let i = 0; i < LOTUS_COUNT; i++) img.push([`lotus_${i}`, `lotus/lotus_${i}.png`]);
  return img;
}
// Atlas Phaser [khóa, ảnh, json] (đường dẫn tính từ public/assets/): nạp bằng load.atlas ở preloadWorldAssets.
export const ATLASES = [[SEN.atlas, 'sen/sen_da.png', 'sen/sen_da.json'], [SEN.fx, 'sen/sen_fx.png', 'sen/sen_fx.json']];
