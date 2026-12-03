import Phaser from 'phaser';
import { GAME_CONFIG } from '../config/gameConfig.js';
import { TOWER_TYPES, BRANCHES } from '../config/towers.js';
import { SKILLS, DASH, SPEED_UPGRADE, speedUpgradeCost } from '../config/skills.js';
import { GAME_SPEEDS, nextSpeed, subSteps } from '../sim/gameSpeed.js';
import { perf } from '../systems/Perf.js';
import { DashFx } from '../systems/DashFx.js';
import { vibrate, patternFor, cancelVibration } from '../platform/haptics.js';
import { WAVE_SETTINGS } from '../config/waves.js';
import { generateMap, parseMapId } from '../map/index.js';
import { Grid } from '../map/grid.js';
import { preloadWorldAssets, smoothWorldTextures, ObjectLayer, Ambient } from '../render/world.js';
import { WaterFx, createWaterTextures } from '../render/waterFx.js';
import { LotusLayer } from '../render/lotusLayer.js';
import { GrassLayer, GRASS_KEYS, createGrassTextures } from '../render/grassLayer.js';
import { TextureGrader, isIdentity } from '../render/mapGrade.js';
import { createFxTextures } from '../render/towerTextures.js';
import { TerrainRenderer } from '../render/terrainView.js';
import { getDifficulty } from '../config/difficulty.js';
import { ECON } from '../config/economy.js';
import { settings } from '../config/settings.js';
import { audio } from '../systems/Audio.js';
import { FX } from '../config/fx.js';
import { PauseState } from '../systems/PauseState.js';
import { Player } from '../entities/Player.js';
import { MonsterWorld } from '../sim/world.js';
import { WaveDirector, selectGates } from '../sim/director.js';
import { SLIME_V2 } from '../config/slimeRuntime.js';
import { TowerSystem } from '../sim/towers.js';
import { Economy } from '../sim/economy.js';
import { MonsterRenderer } from '../systems/MonsterRenderer.js';
import { TowerRenderer } from '../systems/TowerRenderer.js';
import { WallRenderer } from '../systems/WallRenderer.js';
import { SEN, WALL_DISPLAY } from '../config/art.js';
import { ANIMS } from '../render/senAnim.js';
import { Effects } from '../systems/Effects.js';
import { Panels } from '../ui/panels.js';
import { DPR } from '../ui/dpr.js';
import { loading } from '../ui/loading.js';
import { mulberry32 } from '../core/rng.js';
const TS = GAME_CONFIG.tileSize, PAN_SLOP = 12; // px kéo tối thiểu để tính là kéo (không phải chạm)
const KIND_COLOR = { arrow: 0xc8f55c, ice: 0x74ccff, fire: 0xff7a1c };
export class GameScene extends Phaser.Scene {
  constructor() { super('Game'); }
  init(data) { this.opts = data; }
  preload() { this.load.on('progress', (v) => loading.set(v * 40, 'Đang tải hình ảnh…')); preloadWorldAssets(this); }
  create() {
    const diff = (this.diff = getDifficulty(this.opts.difficulty)), map = (this.map = generateMap(this.opts.mapId)); this.grid = new Grid(map);
    loading.set(42, 'Đang dựng bản đồ…'); smoothWorldTextures(this); createFxTextures(this); createWaterTextures(this); createGrassTextures(this); this.grader = new TextureGrader(this);
    this.ground = new TerrainRenderer(this, map, settings.data.grade); this.objects = new ObjectLayer(this, map); this.ambient = new Ambient(this, this.objects); this.water = new WaterFx(this, map); this.lotus = new LotusLayer(this, map); this.grass = new GrassLayer(this, map);
    const rng = mulberry32((Date.now() ^ map.seed) >>> 0), s = map.playerStart;
    this.economy = new Economy({ ...ECON, startGold: diff.startGold, safetyIncome: diff.safetyIncome }); this.fx = new Effects(this); this.renderer = new MonsterRenderer(this, this.fx);
    this.world = new MonsterWorld(this.grid, {
      onFree: (m) => this.renderer.release(m),
      onSpawn: () => audio.play('slime_spawn'),
      onKill: (m) => { this.towerView?.onKill(m); this.economy.add(m.reward); this.fx.float(m.x * TS, m.y * TS - 26, '+' + m.reward); this.fx.puff(m.x * TS, m.y * TS - 8, 0xffffff, 8, 50, 0.4); audio.play('slime_die', { pitch: 1.5 - m.cfg.scale * 0.5 }); audio.play('coin'); },
      onCast: (m, def, a) => { if (a.r) this.fx.ring(a.x * TS, a.y * TS, 0xff5a3a, 6, a.r * TS, def.cast || 0.6); },
      onPhase: (m, ph, first) => { if (first) return; this.fx.ring(m.x * TS, m.y * TS - 10, 0xffffff, 10, 120, 0.7); this.fx.glow(m.x * TS, m.y * TS - 14, 0xffe9a0, 140, 0.6); this.cameras.main.shake(180, 0.004); this.panels?.toast(`${m.cfg.name}: giai đoạn mới!`, 'ok'); },
      onReaction: (m, name) => { this.fx.puff(m.x * TS, m.y * TS - 12, 0xffffff, 6, 50, 0.4); },
      onChain: (m, p) => { this.fx.spark(p.x * TS, p.y * TS - 14, 0xbfe0ff, 8, 70, 0.3, 1); this.fx.glow(m.x * TS, m.y * TS - 14, 0xbfe0ff, 60, 0.2, 0.8); },
      onTeleport: (m, from) => { this.fx.puff(from.x * TS, from.y * TS - 10, 0xb46bff, 8, 50, 0.4); this.fx.ring(m.x * TS, m.y * TS - 8, 0xb46bff, 6, 36, 0.3); },
      onRebirth: (m) => { this.fx.ring(m.x * TS, m.y * TS - 10, 0xff8a3a, 10, 90, 0.7); this.fx.glow(m.x * TS, m.y * TS - 14, 0xffe0a0, 120, 0.7); },
      onRage: (m) => { this.fx.puff(m.x * TS, m.y * TS - 12, 0xff4a3a, 8, 60, 0.4); },
      onSupport: (m, def, c) => { this.fx.ring(c.x * TS, c.y * TS - 8, 0x9fffc0, 8, (def.effect.radius ?? 2.5) * TS, 0.5); },
      onElement: (m, el) => { this.fx.puff(m.x * TS, m.y * TS - 14, ({ fire: 0xff7a2a, ice: 0x7ad8ff, thunder: 0xffe65a, poison: 0x7aff5a, dark: 0xb46bff })[el] ?? 0xffffff, 5, 50, 0.35); },
      onFuse: (m) => { this.fx.ring(m.x * TS, m.y * TS - 10, 0xffffff, 8, 70, 0.5); this.fx.glow(m.x * TS, m.y * TS - 14, 0xffe9a0, 90, 0.5); },
      onPull: (m, p) => { this.fx.spark(p.x * TS, p.y * TS - 10, 0xc890ff, 6, 50, 0.3, 1); },
      onDash: (m) => { this.fx.puff(m.x * TS, m.y * TS - 6, 0xdddddd, 5, 50, 0.3); },
      onShieldBreak: (m) => { this.fx.ring(m.x * TS, m.y * TS - 10, 0x9fe8ff, 8, 40, 0.3); },
      onBurnTick: (m, n) => { this.fx.damage(m.x * TS, m.y * TS - 26 * m.cfg.scale, n, false, 'burn'); },
    }, rng, { contactDamage: diff.contactDamage });
    this.player = new Player(this, this.grid, s.x + 0.5, s.y + 0.5, { name: this.opts.name, shirt: this.opts.shirt, hp: diff.playerHp, skillCdMul: diff.skillCdMul });
    this.player.onPhaseEnd = (pl) => { this.fx.ring(pl.x * TS, pl.y * TS - 10, 0x9ad0ff, 6, 40, 0.4); this.fx.puff(pl.x * TS, pl.y * TS - 10, 0x9ad0ff, 8, 50, 0.4); this.panels.toast('Hết xuyên vật thể: đưa về ô hợp lệ gần nhất.', 'ok'); audio.play('phase_end'); };
    this.speed = 1; this.lastStep = 0; this.dashFx = new DashFx(this); this.ambDt = 0; this.supportsSpeed = true; this.supportsDash = true; this.supportsCoin = true;
    this.player.onStep = (foot, pl) => this.footstep(foot, pl);
    this.player.onDashStart = (pl, dx, dy) => { const x = pl.x * TS, y = pl.y * TS - 14; audio.play('dash'); this.dashFx.begin(); this.fx.ring(x, y + 8, 0x8fd0ff, 6, 34, 0.3); this.fx.glow(x, y, 0xbfe6ff, 70, 0.3, 0.7); this.fx.dust(pl.x * TS, pl.y * TS, dx, dy, perf.p.dust + 2, 1.4); };
    this.player.onDashTick = (pl, dt) => { this.dashFx.trail(pl, dt); if (Math.random() < 0.5) this.fx.spark(pl.x * TS, pl.y * TS - 14, 0xbfe6ff, 1, 40, 0.25, 0.7); };
    this.player.onDashEnd = (pl) => { this.fx.puff(pl.x * TS, pl.y * TS - 8, 0xdde8f5, 5, 36, 0.3); this.fx.dust(pl.x * TS, pl.y * TS, 0, 0, perf.p.dust + 1, 1.2); };
    this.player.onDashReady = () => { audio.play('dash_ready'); };
    this.visHandler = () => { if (document.hidden && this.state === 'playing' && !this.pause.wanted.has('user')) { this.togglePause(); } if (document.hidden) cancelVibration(); }; document.addEventListener('visibilitychange', this.visHandler); // chạy nền / khóa màn hình: tự tạm dừng, không chạy mô phỏng ngầm
    this.events.once('shutdown', () => { document.removeEventListener('visibilitychange', this.visHandler); this.dashFx.destroy(); cancelVibration(); }); this.unsubPerf = settings.on((d, keys) => { if (keys.includes('perf')) perf.applyToGame(this.game); }); this.events.once('shutdown', () => this.unsubPerf?.());
    this.activeGates = selectGates(map.gates, 1, rng); // 1 người = 1 cổng (multiplayer: n người = n cổng)
    this.director = new WaveDirector({ v2: SLIME_V2.enabled, grid: this.grid, world: this.world, gates: this.activeGates, rng, diff, maxActive: diff.maxActive,
      settings: { ...WAVE_SETTINGS, firstWaveDelay: diff.firstWaveDelay, interval: diff.waveInterval, spawnPerSecond: diff.spawnPerSecond } });
    for (const g of this.activeGates) {
      const o = this.add.ellipse(g.x * TS + 16, g.y * TS + 22, 64, 40, 0x8e44ff, 0.35).setStrokeStyle(2, 0xd2a8ff).setDepth(1);
      this.tweens.add({ targets: o, scale: 1.15, alpha: 0.6, yoyo: true, repeat: -1, duration: 700 });
    }
    this.ts = new TowerSystem({ grid: this.grid, world: this.world, economy: this.economy, gates: this.activeGates, rng, diff, hooks: {
      onBuildStart: () => { this.player.startBuild(); audio.play('build_start'); },
      onBuilt: (t) => { this.fx.ring(t.x * TS + TS, t.y * TS + TS, 0xffffff, 8, 44, 0.5); this.fx.puff(t.x * TS + TS, t.y * TS + TS, 0xffe08a, 10, 60, 0.5); this.fx.glow(t.x * TS + TS, t.y * TS, 0xffe9a0, 90, 0.5); audio.play('build_done'); this.panels.refresh(); },
      onEvolve: (t) => { this.towerView.evolve(t); const x = t.x * TS + TS, y = t.y * TS; this.fx.ring(x, y + 10, 0xffffff, 10, 70, 0.7); this.fx.ring(x, y + 10, 0xffd24a, 6, 50, 0.9); this.fx.glow(x, y, 0xffe9a0, 130, 0.8); this.fx.spark(x, y, 0xffe9a0, 14, 90, 0.9, 1.2); this.cameras.main.flash(180, 255, 245, 200, true); audio.play('evolve'); this.panels.toast(`Tháp tiến hóa! (LV${t.level})`, 'ok'); },
      onShoot: (t) => { const c = t.stats.kind, F = FX.kinds[c]; audio.play('shoot_' + c); if (this.fx.flashes < FX.flashMax) { this.fx.flashes++; this.fx.glow(t.x * TS + TS, t.y * TS - 12, F.glow, 34, 0.14, 0.7); } },
      onSold: (t) => { audio.play('sell'); if (this.selected === t) this.select(null); },
      onWallBuilt: (w) => { audio.play('build_done'); this.panels.refresh(); },
      onWallSold: () => { audio.play('sell'); },
      onProjFree: (p) => this.towerView.releaseArrow(p),
      onHitFx: (p, m) => { // va chạm theo hệ: tên = bụi + tia lửa, băng = mảnh băng + vòng sương, lửa = than hồng + chớp; chí mạng = chớp lớn + sao
        const x = m.x * TS, y = m.y * TS - 8 * m.cfg.scale, F = FX.kinds[p.kind], big = p.crit;
        this.towerView.impact(p, m);   // chớp/mảnh vỡ/khói bằng khung hình Sen Đá (atlas sen_fx); phần hạt bên dưới chỉ bổ trợ
        this.fx.puff(x, y, KIND_COLOR[p.kind], big ? 6 : 2, p.kind === 'fire' ? 55 : 40, 0.3);
        if (p.kind === 'ice') this.fx.spark(x, y, 0xbfeaff, big ? 6 : 3, 60, 0.35, 0.8); else if (p.kind === 'fire') this.fx.spark(x, y, 0xffc060, big ? 6 : 3, 55, 0.5, 0.7); else this.fx.spark(x, y, 0xfff1c9, big ? 5 : 2, 55, 0.25, 0.7);
        this.fx.glow(x, y, F.glow, big ? 56 : 30, 0.2, big ? 1 : 0.7);
        if (big) { this.fx.ring(x, y, 0xffd24a, 4, 26, 0.32); this.fx.spark(x, y, 0xffd24a, 6, 90, 0.5, 1.1); }
        if (p.slow && p.slow.radius > 0) this.fx.ring(x, y + 8, 0x8fd0ff, 6, p.slow.radius * TS, 0.4);
        this.fx.damage(x, y - 14 * m.cfg.scale, p.dmg, big, p.kind); audio.play(big ? 'crit' : 'hit');
      },
    } });
    this.towerView = new TowerRenderer(this, this.ts, this.fx); this.wallView = new WallRenderer(this, this.ts, this.fx); this.wallArm = null;
    this.selected = null; this.placing = null; this.pause = new PauseState(() => settings.data.gameplay.autoPause); this.refT = 0; this.state = 'playing'; this.playTime = 0; this.peeking = false; this.pan = null; this.flingX = this.flingY = 0;
    this.panels = new Panels({
      ts: this.ts, economy: this.economy, close: () => this.select(null), onModal: (open) => { this.pause.set('skill', open); },
      upgrade: (t) => { const r = this.ts.upgrade(t); if (!r.ok) return this.panels.toast(r.message); audio.play('upgrade'); this.towerView.cheer(t); this.fx.ring(t.x * TS + TS, t.y * TS + TS, 0xffd24a, 6, 34, 0.4); this.fx.float(t.x * TS + TS, t.y * TS - 26, 'LV' + t.level, '#ffffff'); this.panels.refresh(); if (t.pending > 0) this.panels.showSkill(t); },
      pick: (t, b) => { const r = this.ts.pickBranch(t, b); if (!r.ok) return this.panels.toast(r.message); this.panels.hideSkill(); audio.play('pick'); this.towerView.cheer(t); this.fx.ring(t.x * TS + TS, t.y * TS + TS, parseInt(BRANCHES[b].color.slice(1), 16), 6, 40, 0.5); this.panels.refresh(); },
      reset: (t) => { const r = this.ts.resetPicks(t); if (!r.ok) this.panels.toast(r.message); else this.towerView.hurt(t); this.panels.refresh(); },
      sell: (t) => { const x = t.x * TS + TS, y = t.y * TS - 20; const r = this.ts.sell(t); if (r.ok) { this.fx.float(x, y, '+' + r.refund, '#ffd24a'); this.fx.puff(x, y + 16, 0xb89a6a, 10, 50, 0.4); this.select(null); } },
    });
    this.events.once('shutdown', () => this.panels.destroy()); this.events.once('destroy', () => this.panels.destroy());
    this.ghost = this.add.sprite(0, 0, SEN.atlas, 'move_1').setOrigin(SEN.pivot[0], SEN.pivot[1]).setAlpha(0.7).setVisible(false).setDepth(7e5); this.ghostT = 0; this.ghostFace = 1; this.ghostX = 0; this.ghostG = this.add.graphics().setDepth(6.9e5);
    const cam = this.cameras.main; cam.setBounds(0, 0, map.width * TS, map.height * TS); cam.setBackgroundColor('#1b2a1b'); cam.roundPixels = true;
    cam.startFollow(this.player.sprite, true, 0.15, 0.15);
    this.scale.on('resize', this.fitZoom, this); this.fitZoom(); cam.centerOn(this.player.x * TS, this.player.y * TS);
    // Màn tải: giữ game đứng yên cho tới khi nền quanh nhân vật đã ghép xong (ghép trong worker, không treo máy)
    this.loadFrames = 0; this.pause.set('load', true); loading.set(55, 'Đang ghép nền bản đồ…'); this.ground.prime(cam); this.unsub = settings.on((d, keys) => { if (keys.includes('display')) this.fitZoom(); if (keys.includes('grade')) this.queueGrade(); });
    this.applyGrade(); // áp cài đặt màu đã lưu ngay khi vào bản đồ
    this.events.once('shutdown', () => this.unsub?.()); this.events.once('destroy', () => this.unsub?.());
    audio.setMusic('calm'); this.musicT = 0;
    this.scene.launch('UI', { map, player: this.player, camera: cam, game: this });
    this.scene.bringToTop('UI'); // UI luôn nằm trên cùng, nhận chạm trước
    this.input.on('pointerdown', this.panDown, this);
    this.input.on('pointermove', (p) => { if (this.placing && p.id === this.placing.id) this.updateGhost(p); else this.panMove(p); });
    this.input.on('pointerup', (p) => { this.endPlacement(p); this.panUp(p); }); this.input.on('pointerupoutside', (p) => { this.endPlacement(p); this.panUp(p); });
    const k = this.input.keyboard; this.keys = k.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT'); k.on('keydown-N', () => this.callNextWave()); k.on('keydown-SPACE', () => this.useDash()); k.on('keydown-SHIFT', () => this.useDash());  // Dash cho bàn phím
    if (this.opts.debug) { // phím debug cho dev: ?debug=1
      k.on('keydown-H', () => this.player.hurt()); k.on('keydown-B', () => this.player.startBuild()); k.on('keydown-K', () => this.player.die());
      k.on('keydown-X', () => { let b = null, bd = 1e9; for (const m of this.world.monsters) { if (m.dying) continue; const d = (m.x - this.player.x) ** 2 + (m.y - this.player.y) ** 2; if (d < bd) { bd = d; b = m; } } if (b) this.world.damage(b, 9999); });
      k.on('keydown-Z', () => this.director.queueDebug(20)); k.on('keydown-G', () => this.economy.add(500));
    }
    this.kv = new Phaser.Math.Vector2();
  }
  tickLoad() {
    const p = this.ground.loadProgress(); loading.set(55 + 43 * p, p < 1 ? 'Đang ghép nền bản đồ…' : 'Hoàn tất…'); this.loadFrames++;
    if ((p >= 1 && this.loadFrames > 3) || this.loadFrames > 60 * 25) { this.pause.set('load', false); loading.hide(); } // quá 25 giây thì vào game (nền còn lại tải nốt trong lúc chơi)
  }
  // Tầm nhìn: số ô thấy được theo cạnh NGẮN của màn hình (Gần 9 = như cũ). Cùng công thức cho dọc/ngang/mọi tỷ lệ -> không nhảy khung.
  fitZoom() { this.cameras.main.setZoom(Phaser.Math.Clamp(Math.min(this.scale.width, this.scale.height) / (settings.data.display.view * TS), 0.3, 3 * DPR)); } // trần zoom nhân DPR: canvas có DPR× điểm ảnh nên cùng tầm nhìn cần zoom DPR× lớn hơn
  // --- kỹ năng, nâng tốc độ, xem bản đồ, tạm dừng, kết thúc ---
  useSkill(name) {
    if (this.state !== 'playing' || this.pause.frozen || this.player.dead) return;
    const k = this.player.skills, cfg = SKILLS[name];
    if (!this.player.useSkill(name)) { const cd = Math.ceil(k.remainingCd(name)); this.panels.toast(`${cfg.name} đang hồi chiêu: ${Math.floor(cd / 60)}:${String(cd % 60).padStart(2, '0')}`); return; }
    const x = this.player.x * TS, y = this.player.y * TS - 16, c = name === 'invincible' ? 0xffe066 : 0x9ad0ff;
    this.fx.ring(x, y, c, 8, 48, 0.5); this.fx.puff(x, y, c, 12, 70, 0.5); this.fx.glow(x, y, c, 80, 0.5); audio.play('skill_' + name); this.panels.toast(`${cfg.icon} ${cfg.name}: ${cfg.duration}s`, 'ok');
  }
  // --- Dash (Lướt): hướng = joystick/WASD hiện tại, không có thì hướng nhìn. Bị chặn khi tạm dừng / đã chết / đang xây. ---
  useDash() {
    if (this.state !== 'playing' || this.pause.frozen || this.player.dead) return; const ui = this.scene.get('UI'), r = this.player.tryDash(this.lastVec || ui?.joystick?.vec);
    if (r.ok) return; const d = this.player.dash; if (r.reason === 'cooldown') { const cd = Math.ceil(d.cd); this.panels.toast(`${DASH.name} đang hồi chiêu: ${cd}s`); } else if (r.reason === 'blocked') this.panels.toast('Phía trước bị chặn.'); audio.play('error');
  }
  upgradeDash() {
    if (this.state !== 'playing' || this.player.dead) return; const d = this.player.dash; if (d.maxed) return this.panels.toast('Lướt đã đạt cấp tối đa.');
    const cost = d.upgradeCost(this.diff.upgradeMul); if (!this.economy.spend(cost)) return this.panels.toast(`Không đủ vàng (cần ${cost}).`);
    d.upgrade(); audio.play('speed'); this.fx.float(this.player.x * TS, this.player.y * TS - 40, `${DASH.name} LV${d.level}`, '#9ad0ff'); this.panels.toast(`${DASH.name} LV${d.level}: hồi ${d.cooldown}s · ${d.distance.toFixed(1).replace('.', ',')} ô`, 'ok');
  }
  // --- Thả đợt kế sớm: nhận vàng thưởng theo thời gian còn lại (xem config/earlyWave.js). Chỉ chế độ đơn (NetGameScene không bật cờ này). ---
  get supportsEarlyWave() { return true; }
  callNextWave() {
    if (this.state !== 'playing' || this.pause.frozen || this.player.dead) return;
    const r = this.director.callEarly(); if (!r) { this.panels.toast('Chưa thể thả đợt sớm lúc này.'); audio.play('error'); return; }
    if (r.bonus > 0) { this.economy.add(r.bonus); this.fx.float(this.player.x * TS, this.player.y * TS - 40, '+' + r.bonus + ' (thả sớm)', '#ffd24a'); audio.play('coin'); }
    this.panels.toast(`Thả đợt ${r.wave} sớm: +${r.bonus} vàng`, 'ok');
  }
  // --- Tốc độ game X1/X2/X3: chỉ nhân thời gian MÔ PHỎNG (chuyển động, quái, tháp, spawn, hồi chiêu, hoạt ảnh nhân vật/quái). UI, âm thanh, rung, tween của Phaser chạy theo đồng hồ thật. ---
  cycleSpeed() { this.setSpeed(nextSpeed(this.speed)); }
  setSpeed(n) { this.speed = GAME_SPEEDS.includes(n) ? n : 1; this.panels.toast(`Tốc độ game: X${this.speed}`, 'ok'); audio.play('click'); }
  footstep(foot, pl) { // bước chân khớp khung hình chạm đất; giãn cách theo đồng hồ thật để X3 không thành tiếng dày đặc
    const now = performance.now(); if (now - this.lastStep < 95) return; this.lastStep = now; const sp = Math.hypot(pl.vx, pl.vy) || 1;
    audio.play('footstep', { pitch: foot ? 1.07 : 0.93 }); this.fx.dust(pl.x * TS, pl.y * TS, pl.vx / sp, pl.vy / sp, perf.p.dust);
  }
  // --- nhập xu (mở khóa bằng 5 lần chạm vào ô tổng xu): đặt đúng số xu, không đụng thống kê "vàng kiếm được" ---
  openCoinDialog() {
    if (this.state !== 'playing' || !this.opts.coinDialog) return; this.pause.set('coin', true);
    this.opts.coinDialog(this.economy.gold, (v, god) => {
      this.pause.set('coin', false); if (v === null) return;
      if (typeof v === 'number') { this.economy.set(v); this.fx.float(this.player.x * TS, this.player.y * TS - 40, '🪙 ' + this.economy.gold, '#ffd24a'); audio.play('coin'); }
      if (typeof god === 'boolean' && god !== this.player.god) { this.player.god = god; this.panels.toast(god ? 'Bất tử: BẬT – quái không làm bạn mất máu.' : 'Bất tử: TẮT', 'ok'); audio.play(god ? 'skill_invincible' : 'click'); }
    }, this.player.god === true);
  }
  upgradeSpeed() {
    if (this.state !== 'playing' || this.player.dead) return; const lv = this.player.speedLevel;
    if (lv >= SPEED_UPGRADE.maxLevel) return this.panels.toast('Tốc độ chạy đã tối đa.');
    const cost = Math.round(speedUpgradeCost(lv) * this.diff.upgradeMul); if (!this.economy.spend(cost)) return this.panels.toast(`Không đủ vàng (cần ${cost}).`);
    this.player.speedLevel++; audio.play('speed'); this.fx.float(this.player.x * TS, this.player.y * TS - 40, 'Tốc độ LV' + this.player.speedLevel, '#8dff8d'); this.panels.toast(`Tốc độ chạy LV${this.player.speedLevel} (+${Math.round(SPEED_UPGRADE.perLevel * this.player.speedLevel * 100)}%)`, 'ok');
  }
  peekAt(tx, ty) { const cam = this.cameras.main; this.flingX = this.flingY = 0; this.peekT = this.time.now; cam.stopFollow(); cam.pan(tx * TS + 16, ty * TS + 16, 350, 'Sine.easeOut'); this.peeking = true; }
  followPlayer() { this.cameras.main.startFollow(this.player.sprite, true, 0.15, 0.15); this.peeking = false; }
  // Chỉnh màu cảnh quan: gộp nhiều lần kéo thanh trượt (120ms) rồi ghép lại nền + đổi texture vật thể. UI/nhân vật/tháp/quái KHÔNG bị ảnh hưởng.
  queueGrade() { this.gradeTimer?.remove(); this.gradeTimer = this.time.delayedCall(90, () => this.applyGrade()); }
  applyGrade() {
    const g = settings.data.grade, ids = new Set([...this.objects.ids, ...GRASS_KEYS]); this.ground.setGrade(g);
    if (isIdentity(g)) { this.objects.retexture(this.grader, g); this.grass.regrade(this.grader, g); this.grader.update(ids, g); } // về gốc: đổi texture TRƯỚC khi gỡ bản đã chỉnh
    else { this.grader.update(ids, g); this.objects.retexture(this.grader, g); this.grass.regrade(this.grader, g); }
  }
  setSettingsOpen(v) { this.pause.set('settings', v); }
  togglePause() {
    if (this.state !== 'playing') return; const on = !this.pause.wanted.has('user'); this.pause.set('user', on); const el = document.getElementById('pauseov'); if (el) el.hidden = !on;
  }
  checkEnd(dt) {
    if (this.state !== 'playing') return; this.playTime += dt; const d = this.director;
    if (this.player.dead) this.finish(false);
    else if (d.wave >= WAVE_SETTINGS.totalWaves && d.queue.length === 0 && this.world.active === 0) this.finish(true);
  }
  finish(won) {
    this.state = won ? 'won' : 'lost'; this.towerView.celebrate(won); audio.stopMusic(0.6); setTimeout(() => audio.play(won ? 'win' : 'lose'), 500);
    const stats = { won, wave: this.director.wave, difficulty: this.diff.id, kills: this.world.kills, gold: this.economy.earned - this.ts.stats.refunded, towers: this.ts.stats.built, damage: Math.round(this.world.damageDealt), time: Math.round(this.playTime), mapId: this.opts.mapId };
    this.time.delayedCall(won ? 600 : 1400, () => this.opts.onEnd?.(stats));
  }
  select(t) { this.selected = t; this.pause.set('tower', !!t); if (t) this.panels.showTower(t); else this.panels.hide(); }
  // --- Kéo thả xây tháp: bắt đầu từ thẻ trong UIScene; ghost lệch lên trên ngón tay để không bị che ---
  // kind: 'tower' | 'wall' (Build UI chọn loại trước khi kéo ra bản đồ)
  beginPlacement(pointer, kind = 'tower') {
    if (this.player.dead) return; const cost = kind === 'wall' ? this.ts.wallCost() : this.ts.buildCost();
    if (this.economy.gold < cost) { this.panels.toast(`Không đủ vàng (cần ${cost}).`); return; }
    this.select(null); this.disarmWall(); this.placing = { id: pointer.id, key: '', tile: null, res: null, kind }; this.updateGhost(pointer);
  }
  updateGhost(p) {
    const cam = this.cameras.main, F = ECON.footprint[this.placing.kind], w = p.positionToCamera(cam), tx = Math.round(w.x / TS) - F / 2, ty = Math.round((w.y - 56 * DPR / cam.zoom) / TS) - F / 2; // (tx,ty) = ô TRÊN-TRÁI của khối F x F, tâm khối nằm tại điểm chạm
    const key = [tx, ty, this.grid.version, Math.floor(this.player.x), Math.floor(this.player.y)].join(',');
    if (key === this.placing.key) return; this.placing.key = key; this.placing.tile = { x: tx, y: ty };
    const wall = this.placing.kind === 'wall', r = this.ts.checkPlacement(tx, ty, [this.player], { ignoreGold: true, kind: wall ? 'wall' : 'tower' }), col = r.ok ? 0x7dff7d : 0xff6b6b; this.placing.res = r;
    if (wall) { if (this.ghost.texture.key !== 'wall') this.ghost.setTexture('wall').setOrigin(0.5, 1); this.ghost.setFlipX(false).setScale(WALL_DISPLAY.width / this.ghost.width).setPosition((tx + F / 2) * TS, (ty + F) * TS + 2); }
    else { if (this.ghost.texture.key !== SEN.atlas) this.ghost.setTexture(SEN.atlas, 'move_1').setOrigin(SEN.pivot[0], SEN.pivot[1]); const gx = (tx + F / 2) * TS; if (Math.abs(gx - this.ghostX) > 1) this.ghostFace = gx > this.ghostX ? 1 : -1; this.ghostX = gx; this.ghost.setFlipX(this.ghostFace < 0).setScale(SEN.wpp * SEN.stageScale[0]).setPosition(gx, (ty + F) * TS - 4); } // Sen Đá chạy theo ngón tay (hoạt ảnh move, quay mặt theo hướng kéo)
    this.ghost.setVisible(true).setTint(col);
    this.ghostG.clear().lineStyle(2, col, 0.9).strokeRect(tx * TS + 1, ty * TS + 1, F * TS - 2, F * TS - 2).fillStyle(col, 0.16).fillRect(tx * TS + 1, ty * TS + 1, F * TS - 2, F * TS - 2); // khối xây (2x2 ô) luôn hiện rõ
    if (!wall) this.ghostG.lineStyle(2, col, 0.7).strokeCircle((tx + F / 2) * TS, (ty + F / 2) * TS, TOWER_TYPES.archer.base.range * TS).fillStyle(col, 0.08).fillCircle((tx + F / 2) * TS, (ty + F / 2) * TS, TOWER_TYPES.archer.base.range * TS);
  }
  animGhost(real) { if (!this.placing || !this.ghost.visible || this.ghost.texture.key !== SEN.atlas) return; this.ghostT += real; const a = ANIMS.move; this.ghost.setFrame(a.frames[Math.floor(this.ghostT * a.fps) % a.frames.length]); }
  endPlacement(p) {
    const pl = this.placing; if (!pl || p.id !== pl.id) return;
    this.placing = null; this.ghost.setVisible(false); this.ghostG.clear();
    if (this.scene.get('UI').isUiPointer(p) || !pl.tile) return; // thả lên vùng giao diện = hủy
    const r = pl.kind === 'wall' ? this.ts.buildWall(pl.tile.x, pl.tile.y, [this.player]) : this.ts.build(pl.tile.x, pl.tile.y, [this.player]);
    if (!r.ok) this.panels.toast(r.message);
  }
  // --- KÉO BẢN ĐỒ bằng 1 ngón: chạm bình thường vẫn chọn tháp/tường (xử lý khi NHẤC tay nếu chưa kéo); kéo quá ngưỡng thì cuộn camera, thả tay có quán tính nhẹ. ---
  // Không bắt đầu khi chạm vào UI/joystick, đang đặt tháp hoặc đang mở bảng. Camera ngừng bám nhân vật khi kéo; dùng joystick/nút "Về nhân vật" để quay lại.
  panDown(p) {
    const ui = this.scene.get('UI'); if (ui?.claimsPointer?.(p) || this.player.dead || this.placing || this.pause.modalOpen || this.pan) return;
    this.pan = { id: p.id, x: p.x, y: p.y, sx: this.cameras.main.scrollX, sy: this.cameras.main.scrollY, drag: false, vx: 0, vy: 0, t: this.time.now, px: p.x, py: p.y };
  }
  panMove(p) {
    const a = this.pan; if (!a || a.id !== p.id) return; const cam = this.cameras.main;
    if (!a.drag) { if (Math.hypot(p.x - a.x, p.y - a.y) < PAN_SLOP * DPR) return; a.drag = true; this.peeking = true; cam.stopFollow(); if (cam.panEffect?.isRunning) cam.panEffect.reset(); this.select(null); this.disarmWall(); }
    const now = this.time.now, dtm = Math.max(1, now - a.t) / 1000, z = cam.zoom; cam.scrollX = a.sx - (p.x - a.x) / z; cam.scrollY = a.sy - (p.y - a.y) / z;
    a.vx = a.vx * 0.6 + ((a.px - p.x) / z / dtm) * 0.4; a.vy = a.vy * 0.6 + ((a.py - p.y) / z / dtm) * 0.4; a.t = now; a.px = p.x; a.py = p.y;
  }
  panUp(p) {
    const a = this.pan; if (!a || a.id !== p.id) return; this.pan = null;
    if (!a.drag) { this.onTap(p); return; }                       // chạm ngắn: hành vi cũ (chọn tháp / tường)
    if (this.time.now - a.t < 90) { this.flingX = Phaser.Math.Clamp(a.vx, -1500, 1500); this.flingY = Phaser.Math.Clamp(a.vy, -1500, 1500); } // còn đang trượt khi nhấc tay → quán tính
  }
  panFling(real) {
    if (this.pan || (!this.flingX && !this.flingY)) return; const cam = this.cameras.main;
    cam.scrollX += this.flingX * real; cam.scrollY += this.flingY * real; const k = Math.exp(-real * 7); this.flingX *= k; this.flingY *= k;
    if (Math.hypot(this.flingX, this.flingY) < 8) this.flingX = this.flingY = 0;
  }
  onTap(p) {
    const ui = this.scene.get('UI'); if (ui?.isUiPointer?.(p) || this.player.dead || this.placing || this.pause.modalOpen) return;
    const w = p.positionToCamera(this.cameras.main), tx = Math.floor(w.x / TS), ty = Math.floor(w.y / TS), fy = w.y / TS - ty;
    const tower = this.ts.towerAt(tx, ty) || (fy > 0.45 ? this.ts.towerAt(tx, ty + 1) : null); // ngọn tháp nhô lên ~½ ô phía trên khối 2x2: chạm phần ngọn cũng chọn
    if (tower) { this.disarmWall(); this.select(tower); return; }
    const wall = this.ts.wallAt(tx, ty); if (wall) { this.tapWall(wall); return; }
    this.disarmWall();
    if (this.selected) this.select(null); // chạm bản đồ KHÔNG còn tạo lệnh di chuyển (chỉ joystick / WASD)
  }
  // Phá tường: chạm lần 1 = đánh dấu (nhấp nháy đỏ + thông báo hoàn vàng), chạm lần 2 trong 2,5s = bán. Tránh phá nhầm.
  tapWall(w) {
    if (this.wallArm === w.id) { const x = w.x * TS + TS, y = w.y * TS - 6, r = this.ts.sellWall(w); this.disarmWall(); if (r.ok) this.fx.float(x, y, '+' + r.refund, '#ffd24a'); return; }
    this.wallArm = w.id; this.wallView.arm(w); this.panels.toast(`Chạm tường lần nữa để phá (hoàn ${this.ts.wallRefund()} vàng).`); this.wallTimer?.remove(); this.wallTimer = this.time.delayedCall(2500, () => this.disarmWall());
  }
  disarmWall() { this.wallArm = null; this.wallView?.arm(null); this.wallTimer?.remove(); }
  // Một bước mô phỏng (dt <= 0.05s, đã nhân tốc độ game). Trả về true nếu nhân vật vừa mất máu.
  stepSim(dt, vec) {
    this.player.update(dt, vec); this.director.update(dt); let hurt = false;
    const events = this.world.update(dt, [this.player]); if (events.length) { hurt = true; this.hurtFlag = true; audio.play('slime_attack'); audio.play(this.player.dead ? 'player_die' : 'player_hurt'); if (this.player.dead || !this.hurtVib) this.hurtVib = patternFor(this.diff.contactDamage, this.player.dead); }
    this.economy.update(dt, this.ts.towers.length, this.ts.buildCost()); this.ts.update(dt); this.checkEnd(dt); return hurt;
  }
  update(_, ms) {
    if (this.pause.wanted.has('load')) this.tickLoad();
    const real = Math.min(0.05, ms / 1000), ui = this.scene.get('UI'), K = this.keys; perf.tick(real);
    let vec = ui?.joystick?.vec;
    const kx = (K.D.isDown || K.RIGHT.isDown ? 1 : 0) - (K.A.isDown || K.LEFT.isDown ? 1 : 0), ky = (K.S.isDown || K.DOWN.isDown ? 1 : 0) - (K.W.isDown || K.UP.isDown ? 1 : 0);
    if (kx || ky) { this.kv.set(kx, ky).normalize(); vec = this.kv; } this.lastVec = vec;
    { const k = 1 - Math.exp(-real * 20); this.cameras.main.lerp.set(k, k); } // camera bám nhân vật theo THỜI GIAN (không phụ thuộc số khung/giây) → hết giật khi FPS dao động
    this.panFling(real); if (this.peeking && !this.pan && vec && (Math.abs(vec.x) > 0.25 || Math.abs(vec.y) > 0.25) && this.time.now - (this.peekT || 0) > 400) this.followPlayer(); // di chuyển lại → camera tự quay về nhân vật
    const frozen = this.pause.frozen, sim = real * this.speed;
    if (!frozen && this.state === 'playing') { // bảng chọn nhánh / tạm dừng / kết thúc: dừng mô phỏng. Chia nhỏ bước (≤0,05s) để x2/x3 không bỏ sót va chạm, sự kiện hay spawn.
      this.hurtFlag = false; this.hurtVib = null; const n = subSteps(sim), h = sim / n; for (let i = 0; i < n && this.state === 'playing'; i++) this.stepSim(h, vec);
      if (this.hurtFlag) { this.cameras.main.shake(120, 0.004); if (this.hurtVib) vibrate(this.hurtVib); } // rung điện thoại đúng lúc THỰC SỰ mất máu (takeDamage đã trả về true), một lần mỗi khung
    } else this.player.update(0, null);
    const cam = this.cameras.main, F2 = settings.data.fx; this.fx.flashes = 0; this.ground.update(cam);
    this.ambDt += real; if (perf.due(0)) { const d = this.ambDt; this.ambDt = 0; this.objects.update(d, cam); this.ambient.update(d, this.fx.density * perf.p.leaf); this.water.update(d, cam, F2.water, this.fx.density * perf.p.water); } // cảnh quan thưa nhịp theo chế độ hiệu năng (dt cộng dồn => đúng tốc độ), vẫn sống động kể cả khi tạm dừng
    this.lotus.update(real, cam, F2.water); // hoa sen lay theo gió (cùng công tắc hiệu ứng nước)
    this.grass.update(real, cam, frozen ? null : this.player, F2.grass); // cỏ tự quản lý nhịp; chỉ nghiêng khi nhân vật đang chạy
    const anim = frozen ? 0 : sim; this.fx.update(real); this.dashFx.update(real); this.renderer.sync(this.world.monsters, anim, cam); this.towerView.sync(anim, this.selected, real); this.animGhost(real); this.wallView.sync(anim);
    this.musicT -= real; if (this.musicT <= 0 && this.state === 'playing') { this.musicT = 1; const hot = this.world.active > 22 || this.director.currentSpec?.boss && this.world.active > 6; audio.setMusic(hot ? 'battle' : 'calm'); }
    this.refT += real; if (this.refT > 0.4) { this.refT = 0; this.panels.refresh(); }
  }
}
