import Phaser from 'phaser';
import { textRes } from './dpr.js';
// Chữ Phaser mặc định là canvas độ phân giải 1 + lọc NEAREST (do pixelArt) => mờ/vỡ hạt. Cài MỘT lần: mọi `add.text` (UI, nhãn, số sát thương, nhãn tháp…)
// dùng độ phân giải theo zoom camera của cảnh chứa nó và lọc tuyến tính; mã gọi setResolution(2) cũ cũng được nâng lên cùng mức.
let done = false;
export function installTextQuality() {
  if (done) return; done = true;
  const F = Phaser.GameObjects.GameObjectFactory.prototype, T = Phaser.GameObjects.Text.prototype, make = F.text, setRes = T.setResolution;
  const res = (t) => textRes(t.scene?.cameras?.main?.zoom || 1);
  T.setResolution = function (v) { return setRes.call(this, Math.max(v || 1, res(this))); };
  F.text = function (...a) { const t = make.apply(this, a); t.setResolution(0); t.texture?.setFilter?.(Phaser.Textures.FilterMode.LINEAR); return t; };
}
