/**
 * js/engine.js — Motor Principal 3D BLACK CENTER® GRAN PREMIO
 *   - Pipeline PBR + ACESFilmicToneMapping + PMREM por clima/hora + sombras snapped
 *   - 5 modos de evento: race, timetrial (ghost), elimination, drift, boss (1v1)
 *   - Triple Turbo + Blue Fire, Esquive Parry Slow-Mo + Triple Contraataque (3d flighter.txt)
 *   - 4 Cámaras: Chase, Director, Capó (Cockpit), Aérea
 *   - Gamepad API (PS/Xbox) + Multi-touch + Minimapa Radar expandible + LED Cinético
 */

import * as THREE from 'three';
import {
  TRACK_DEFS, CAR_MODELS, LIVERIES, ITEMS, SaveSystem,
  clamp, lerp, wrapAngle, formatTime
} from './config.js';
import { createMaterialLibrary } from './materials.js';
import { createCarMesh } from './models.js';
import { buildTrackEnvironment } from './environment.js';
import { VfxSystem } from './vfx.js';
import { TutorialController } from './tutorial.js';

const CAM_MODES = ['chase', 'director', 'cockpit', 'aerial'];
const CAM_LABELS = { chase: 'Chase', director: 'Director', cockpit: 'Capó', aerial: 'Aérea' };
const WEATHER_LABELS = { day: '☀ DÍA', sunset: '🌅 ATARD.', night: '🌙 NOCHE', neon: '⚡ NEÓN' };
const MODE_LABELS = { race: 'CARRERA', timetrial: 'CRONO GHOST', elimination: 'ELIMINACIÓN', drift: 'DRIFT PRO', boss: 'DUELO BOSS' };

export class BlackCenterGameEngine {
  constructor(audio, callbacks = {}) {
    this.audio = audio;
    this.cb = callbacks; // { onFinish(result), onOpenHub(), onExitToLanding() }
    this.container = document.getElementById('race3DContainer');
    this.minimap = document.getElementById('bcMinimap');
    this.mCtx = this.minimap ? this.minimap.getContext('2d') : null;

    this.mats = null;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.sunLight = null;
    this.hemiLight = null;
    this.envRT = null;
    this.pmrem = null;
    this.env = null;
    this.vfx = null;
    this.tutorial = new TutorialController(audio);

    this.rafId = null;
    this.lastTs = 0;
    this.phase = 'idle'; // 'idle' | 'countdown' | 'racing' | 'paused' | 'finished'
    this.camMode = 'chase';
    this.currentEvent = null;
    this.currentTrack = null;
    this.cars = [];
    this.player = null;
    this.ghostMesh = null;
    this.ghostFrames = [];
    this.ghostSampleAccum = 0;
    this.projectiles = [];
    this.droppedBombs = [];
    this.eliminatedSet = new Set();
    this.lastElimLap = 0;

    this.countdownVal = 3.2;
    this.raceTime = 0;
    this.elapsed = 0;
    this.ledAccum = 0;
    this.score = 0;
    this.coinsCollected = 0;
    this.driftsDone = 0;
    this.parriesDone = 0;
    this.countersDone = 0;
    this.slowMoTimer = 0;
    this.flashTimer = 0;
    this.shake = 0;
    this.threatLevel = 0;
    this.toastTimer = null;
    this.camPos = new THREE.Vector3(0, 12, -25);
    this.camLook = new THREE.Vector3(0, 2, 10);

    // Input unificado (teclado + táctil + gamepad)
    this.input = { left: false, right: false, brake: false, drift: false, turbo: false, item: false, hopReq: false };
    this.prevDrift = false;
    this.gpPrev = {};
    this._bindInputs();
    window.addEventListener('resize', () => this.resize());
  }

  _initRenderer() {
    if (this.renderer) return;
    this.mats = createMaterialLibrary();
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.4, 2400);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);

    this.hemiLight = new THREE.HemisphereLight(0xCCE5FF, 0x4A4236, 0.95);
    this.sunLight = new THREE.DirectionalLight(0xFFF3D6, 2.3);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 380;
    const f = 95;
    this.sunLight.shadow.camera.left = -f;
    this.sunLight.shadow.camera.right = f;
    this.sunLight.shadow.camera.top = f;
    this.sunLight.shadow.camera.bottom = -f;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.hemiLight, this.sunLight, this.sunLight.target);

    this.vfx = new VfxSystem(this.scene, this.mats);
    this.resize();
  }

  _bakeEnvMap(timeOfDay) {
    if (this.envRT) { this.envRT.dispose(); this.envRT = null; }
    const eScene = new THREE.Scene();
    const cols = {
      day:    [0x4A90D9, 0xD8EBFA, 0x4E5B40],
      sunset: [0x3D4170, 0xF5B57A, 0x5A3F32],
      night:  [0x091228, 0x203566, 0x0B0F1A],
      neon:   [0x150638, 0x00A6FF, 0x160928]
    }[timeOfDay] || [0x4A90D9, 0xD8EBFA, 0x4E5B40];

    const sph = new THREE.Mesh(
      new THREE.SphereGeometry(12, 12, 8),
      new THREE.MeshBasicMaterial({ color: cols[1], side: THREE.BackSide })
    );
    eScene.add(sph);
    const domeTop = new THREE.Mesh(
      new THREE.SphereGeometry(11.6, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.48),
      new THREE.MeshBasicMaterial({ color: cols[0], side: THREE.BackSide })
    );
    const domeBot = new THREE.Mesh(
      new THREE.SphereGeometry(11.6, 12, 6, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48),
      new THREE.MeshBasicMaterial({ color: cols[2], side: THREE.BackSide })
    );
    eScene.add(domeTop, domeBot);
    this.envRT = this.pmrem.fromScene(eScene, 0.04);
    this.scene.environment = this.envRT.texture;
    sph.geometry.dispose(); domeTop.geometry.dispose(); domeBot.geometry.dispose();
    return this.envRT.texture;
  }

  _setPreload(show, pct = 0, stage = '') {
    const el = document.getElementById('bcPreloader');
    if (!el) return;
    el.classList.toggle('is-hidden', !show);
    const fill = document.getElementById('bcPreloadFill');
    const st = document.getElementById('bcPreloadStage');
    const pt = document.getElementById('bcPreloadPct');
    if (fill) fill.style.width = `${Math.round(pct)}%`;
    if (st && stage) st.textContent = stage;
    if (pt) pt.textContent = `${Math.round(pct)}%`;
  }

  resize() {
    if (!this.renderer || !this.camera || !this.container) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  _bindInputs() {
    const onKey = (e, down) => {
      if (this.phase === 'idle') return;
      const k = e.code;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(k)) e.preventDefault();
      if (down && !e.repeat) {
        this.audio.unlock();
        this.tutorial.setDevice('k');
        if (k === 'Space') this.input.hopReq = true;
        if (k === 'KeyE' || k === 'Enter') this.useItem();
        if (k === 'KeyC') this.cycleCamera();
        if (k === 'KeyM') document.getElementById('bcMinimapWrap')?.classList.toggle('expanded');
        if (k === 'KeyT') this.startTutorial();
        if (k === 'Escape' || k === 'KeyP') this.togglePause();
      }
      if (k === 'ArrowLeft' || k === 'KeyA') this.input.left = down;
      if (k === 'ArrowRight' || k === 'KeyD') this.input.right = down;
      if (k === 'ArrowDown' || k === 'KeyS') this.input.brake = down;
      if (k === 'Space') this.input.drift = down;
      if (k === 'ShiftLeft' || k === 'ShiftRight') this.input.turbo = down;
    };
    window.addEventListener('keydown', (e) => onKey(e, true));
    window.addEventListener('keyup', (e) => onKey(e, false));

    const bindTouch = (id, key, onDown) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      const set = (v, ev) => {
        if (ev) ev.preventDefault();
        if (v) { this.audio.unlock(); this.tutorial.setDevice('t'); if (onDown) onDown(); }
        if (key) this.input[key] = v;
        btn.classList.toggle('pressed', v);
      };
      btn.addEventListener('touchstart', (e) => set(true, e), { passive: false });
      btn.addEventListener('touchend', (e) => set(false, e), { passive: false });
      btn.addEventListener('touchcancel', (e) => set(false, e), { passive: false });
      btn.addEventListener('mousedown', (e) => set(true, e));
      btn.addEventListener('mouseup', (e) => set(false, e));
      btn.addEventListener('mouseleave', () => { if (key) this.input[key] = false; btn.classList.remove('pressed'); });
    };
    bindTouch('ctLeft', 'left');
    bindTouch('ctRight', 'right');
    bindTouch('ctBrake', 'brake');
    bindTouch('ctDrift', 'drift', () => { this.input.hopReq = true; });
    bindTouch('ctTurbo', 'turbo');
    bindTouch('ctItem', null, () => this.useItem());
  }

  _pollGamepad() {
    if (!navigator.getGamepads) return;
    const gp = [...navigator.getGamepads()].find((g) => g && g.connected);
    if (!gp) return;
    const dead = (v) => (Math.abs(v) > 0.18 ? v : 0);
    const sx = dead(gp.axes[0] || 0);
    if (Math.abs(sx) > 0 || gp.buttons.some((b) => b.pressed)) this.tutorial.setDevice('p');

    const pressed = (i) => Boolean(gp.buttons[i]?.pressed);
    const just = (i) => {
      const now = pressed(i);
      const res = now && !this.gpPrev[i];
      this.gpPrev[i] = now;
      return res;
    };

    if (sx < -0.22 || pressed(14)) { this.input.left = true; this.input.right = false; }
    else if (sx > 0.22 || pressed(15)) { this.input.right = true; this.input.left = false; }
    else if (this.tutorial.device === 'p') { this.input.left = false; this.input.right = false; }

    this.input.brake = pressed(6) || (this.tutorial.device === 'p' && pressed(13));
    this.input.drift = pressed(0) || pressed(5);
    this.input.turbo = pressed(4) || pressed(7);
    if (just(0) || just(5)) this.input.hopReq = true;
    if (just(1) || just(2)) this.useItem();
    if (just(3)) this.cycleCamera();
  }

  setCamera(mode) {
    if (!CAM_MODES.includes(mode)) return;
    this.camMode = mode;
    document.getElementById('bcCamLabel').textContent = CAM_LABELS[mode];
    document.querySelectorAll('.bc-cam-opt').forEach((b) => b.classList.toggle('active', b.dataset.cam === mode));
    this.tutorial.notify('cam');
  }

  cycleCamera() {
    const idx = CAM_MODES.indexOf(this.camMode);
    this.setCamera(CAM_MODES[(idx + 1) % CAM_MODES.length]);
    this.showToast(`🎥 ${CAM_LABELS[this.camMode].toUpperCase()}`, '#38BDF8');
  }

  showToast(msg, color = '#FFC700') {
    const el = document.getElementById('bcToast');
    if (!el) return;
    el.textContent = msg;
    el.style.borderColor = color;
    el.style.color = color;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), 1400);
  }

  startTutorial() {
    if (this.phase === 'idle') return;
    this.tutorial.start({
      grantDemoItem: (id) => {
        if (!this.player) return;
        this.player.item = ITEMS.find((x) => x.id === id) || ITEMS[0];
        this._syncHud();
      },
      spawnDemoThreat: () => {
        if (!this.player || !this.env) return;
        this._spawnRivalMissile(this.player.s - 95, this.player.lane, null, true);
      }
    });
  }

  async startEvent(eventDef, { withTutorial = false } = {}) {
    this.audio.unlock();
    this._initRenderer();
    this.currentEvent = eventDef;
    const trackDef = TRACK_DEFS[eventDef.trackIdx] || TRACK_DEFS[0];
    this.currentTrack = trackDef;

    this._setPreload(true, 10, `Cargando ${trackDef.name}...`);
    await new Promise((r) => setTimeout(r, 20));

    // Limpiar escena anterior
    if (this.env) { this.scene.remove(this.env.group); this.env.dispose(); this.env = null; }
    this.cars.forEach((c) => this.scene.remove(c.mesh.root));
    this.cars = [];
    if (this.ghostMesh) { this.scene.remove(this.ghostMesh.root); this.ghostMesh = null; }
    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.droppedBombs.forEach((b) => this.scene.remove(b.mesh));
    this.projectiles = [];
    this.droppedBombs = [];
    this.eliminatedSet.clear();
    this.vfx.clear();

    // Iluminación y reflejos PMREM por hora/clima
    const envMap = this._bakeEnvMap(trackDef.timeOfDay);
    const fogCols = { day: 0xCBE2F5, sunset: 0xE6A77A, night: 0x0A1428, neon: 0x160934 };
    this.scene.fog = new THREE.FogExp2(fogCols[trackDef.timeOfDay] || 0xCBE2F5, trackDef.isNeon ? 0.00095 : 0.00072);
    this.sunLight.color.setHex(trackDef.timeOfDay === 'sunset' ? 0xFFC582 : trackDef.timeOfDay === 'day' ? 0xFFF5DE : 0x7BA4F0);
    this.sunLight.intensity = trackDef.timeOfDay === 'day' ? 2.4 : trackDef.timeOfDay === 'sunset' ? 2.1 : 0.95;
    this.hemiLight.intensity = trackDef.timeOfDay === 'night' || trackDef.timeOfDay === 'neon' ? 0.65 : 1.05;

    // Construir pista y props
    this.env = buildTrackEnvironment(trackDef, Boolean(eventDef.mirror), this.mats, envMap, (p, s) => this._setPreload(true, p, s));

    this.scene.add(this.env.group);

    this._setPreload(true, 90, 'Preparando parrilla y telemetría...');
    await new Promise((r) => setTimeout(r, 15));

    // Crear jugador + rivales (según modo de evento)
    const pStats = SaveSystem.getEffectiveCarStats();
    const liv = LIVERIES[SaveSystem.data.selectedLivery] || LIVERIES.obsidian;
    const isBoss = eventDef.mode === 'boss';
    const isTT = eventDef.mode === 'timetrial';
    const gridCount = isTT ? 1 : isBoss ? 2 : 12;

    const palettePool = [0x0EA5E9, 0xE5383B, 0x22C55E, 0xF59E0B, 0xA855F7, 0xEC4899, 0xF97316, 0x14B8A6, 0xE2E8F0, 0x6366F1, 0x84CC16];
    for (let i = 0; i < gridCount; i++) {
      const isPlayer = i === 0;
      const carDef = isPlayer
        ? pStats
        : isBoss
          ? CAR_MODELS.find((c) => c.id === eventDef.bossCar) || CAR_MODELS[4]
          : CAR_MODELS[(i + 1) % CAR_MODELS.length];
      const bHex = isPlayer ? liv.body : isBoss ? 0x0B0E16 : palettePool[(i - 1) % palettePool.length];
      const aHex = isPlayer ? liv.accent : isBoss ? 0xE5383B : 0xFFFFFF;
      const mesh = createCarMesh(carDef.style, bHex, aHex, { envMap, wheelTex: this.mats.wheel, isHero: isPlayer });
      this.scene.add(mesh.root);

      const startS = this.env.trackLen - 18 - i * 8.5;
      const startLane = isTT ? 0 : (i % 2 === 0 ? -4.2 : 4.2);
      const racer = {
        id: i, isPlayer, isBoss: !isPlayer && isBoss, mesh, stats: carDef,
        s: startS, totalS: -18 - i * 8.5, lane: startLane, targetLane: startLane,
        spd: 0, vY: 0, yOff: 0, yaw: 0, steer: 0, bank: 0,
        lap: 1, finished: false, eliminated: false,
        drifting: false, driftDir: 0, driftCharge: 0,
        turboTimer: 0, turboPow: 0, blueFire: false,
        shieldTimer: 0, spinTimer: 0, item: null,
        aiSkill: eventDef.aiSkill * (isBoss ? 1.06 : 0.90 + (i % 5) * 0.045),
        aiMissileCd: 5.5 + i * 0.9,
        wheelSpin: 0, skidAccum: 0, smokeAccum: 0, ribAccum: 0,
        rank: i + 1
      };
      this.cars.push(racer);
      if (isPlayer) this.player = racer;
      this._placeCarTransform(racer, 0);
    }

    // Ghost para modo Contrarreloj
    this.ghostFrames = [];
    this.ghostSampleAccum = 0;
    if (isTT) {
      const ghostSaved = SaveSystem.data.ghosts[eventDef.id] || null;
      this.ghostData = ghostSaved;
      this.ghostMesh = createCarMesh(pStats.style, 0x38BDF8, 0xFFFFFF, { isGhost: true });
      this.scene.add(this.ghostMesh.root);
    }

    // Reset estado de evento
    this.countdownVal = 3.2;
    this.raceTime = 0;
    this.score = 0;
    this.coinsCollected = 0;
    this.driftsDone = 0;
    this.parriesDone = 0;
    this.countersDone = 0;
    this.slowMoTimer = 0;
    this.flashTimer = 0;
    this.shake = 0;
    this.threatLevel = 0;
    this.lastElimLap = 0;
    this.phase = 'countdown';

    // Etiquetas HUD
    document.getElementById('bcTrackLabel').textContent = `${trackDef.name.toUpperCase()}${eventDef.mirror ? ' (INV)' : ''}`;
    document.getElementById('bcWeatherLabel').textContent = WEATHER_LABELS[trackDef.timeOfDay] || '☀ DÍA';
    document.getElementById('bcModeBadge').textContent = MODE_LABELS[eventDef.mode] || 'CARRERA';
    document.getElementById('bcBossTag')?.classList.toggle('is-hidden', !isBoss);

    // Cámara inicial alineada detrás del jugador
    const sp = this.env.getSample(this.player.s);
    this.camPos.copy(sp.p).addScaledVector(sp.t, -22).add(new THREE.Vector3(0, 9.5, 0));
    this.camLook.copy(sp.p).addScaledVector(sp.t, 12);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    this._setPreload(false);
    this._syncHud();
    if (withTutorial) this.startTutorial();

    this.lastTs = performance.now();
    if (!this.rafId) this.rafId = requestAnimationFrame((ts) => this._loop(ts));
  }

  _placeCarTransform(c, dt) {
    const sp = this.env.getSample(c.s);
    const px = sp.p.x + sp.r.x * c.lane;
    const py = sp.p.y + c.yOff;
    const pz = sp.p.z + sp.r.z * c.lane;
    c.mesh.root.position.set(px, py, pz);

    const trackYaw = Math.atan2(sp.t.x, sp.t.z);
    c.yaw = trackYaw + c.steer * 0.28 + (c.drifting ? c.driftDir * 0.34 : 0) + (c.spinTimer > 0 ? c.spinTimer * 12 : 0);
    c.mesh.root.rotation.set(0, c.yaw, 0);

    const pitchSlope = Math.asin(clamp(sp.t.y, -0.5, 0.5));
    c.mesh.tiltGrp.rotation.set(-pitchSlope, 0, lerp(c.mesh.tiltGrp.rotation.z, c.bank, clamp(dt * 9, 0, 1)));

    // Giro de ruedas
    c.wheelSpin += c.spd * dt * 1.45;
    for (const w of c.mesh.wheels) {
      w.spinMesh.rotation.x = c.wheelSpin;
      if (w.isFront) w.pivot.rotation.y = c.steer * 0.42;
    }

    // Llamas de escape (shock-diamond + Blue Fire!)
    const showFlame = c.turboTimer > 0 || (c.isPlayer && this.input.turbo && c.spd > 20);
    if (c.mesh.flames.length) {
      c.mesh.flameMat.color.setHex(c.blueFire ? 0x00E5FF : 0xFF7B00);
      const flick = 0.85 + Math.random() * 0.55;
      const lenSc = (c.blueFire ? 1.75 : 1.15) * flick;
      c.mesh.flames.forEach((f) => {
        f.visible = showFlame;
        if (showFlame) f.scale.set(c.blueFire ? 1.2 : 0.95, lenSc, c.blueFire ? 1.2 : 0.95);
      });
    }

    // Frenos LED
    if (c.mesh.ledRedMat) {
      c.mesh.ledRedMat.color.setHex((c.isPlayer && this.input.brake) ? 0xFF2233 : 0x991118);
    }
    if (c.mesh.shieldMesh) {
      c.mesh.shieldMesh.visible = c.shieldTimer > 0;
      if (c.shieldTimer > 0) c.mesh.shieldMesh.rotation.y += dt * 3;
    }
  }

  useItem() {
    if (this.phase !== 'racing' || !this.player || !this.player.item) return;
    const it = this.player.item;
    this.player.item = null;
    this.tutorial.notify('item');

    if (it.id === 'missile') {
      this._spawnPlayerMissile(0);
      this.audio.play('missile');
      this.showToast('🚀 ¡MISIL LANZADO!', '#38BDF8');
    } else if (it.id === 'mask') {
      this._grantTurbo(this.player, 2.8, true);
      this.player.shieldTimer = Math.max(this.player.shieldTimer, 4.0);
      this.showToast('⚡ NITRO TOTAL + ESCUDO', '#00E5FF');
    } else if (it.id === 'bomb') {
      const sp = this.env.getSample(this.player.s - 5);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 2.2, 2.2),
        new THREE.MeshStandardMaterial({ map: this.mats.crateTNT })
      );
      mesh.position.copy(sp.p).addScaledVector(sp.r, this.player.lane).add(new THREE.Vector3(0, 1.2, 0));
      this.scene.add(mesh);
      this.droppedBombs.push({ mesh, s: (this.player.s - 5 + this.env.trackLen) % this.env.trackLen, lane: this.player.lane, life: 18 });
      this.audio.play('bump');
      this.showToast('💣 ¡TNT SOLTADA!', '#EF4444');
    } else if (it.id === 'shield') {
      this.player.shieldTimer = 6.5;
      this.audio.play('chime');
      this.showToast('🛡 ESCUDO ACTIVO', '#FFC700');
    }
    this._syncHud();
  }

  _spawnPlayerMissile(laneOffset = 0, speed = 215, isCounter = false) {
    const p = this.player;
    const mesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.65, 3.2, 8).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: isCounter ? 0x00E5FF : 0xFFC700 })
    );
    const sp = this.env.getSample(p.s + 4);
    mesh.position.copy(sp.p).addScaledVector(sp.r, p.lane + laneOffset).add(new THREE.Vector3(0, 1.6, 0));
    this.scene.add(mesh);
    this.projectiles.push({ mesh, s: p.s + 4, lane: p.lane + laneOffset, spd: speed, fromPlayer: true, life: 4.5, isCounter });
  }

  _spawnRivalMissile(startS, startLane, target = null, isTutorialDemo = false) {
    const mesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.7, 3.4, 8).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xFF2233 })
    );
    const sp = this.env.getSample(startS);
    mesh.position.copy(sp.p).addScaledVector(sp.r, startLane).add(new THREE.Vector3(0, 1.8, 0));
    this.scene.add(mesh);
    this.projectiles.push({
      mesh, s: ((startS % this.env.trackLen) + this.env.trackLen) % this.env.trackLen,
      lane: startLane, spd: isTutorialDemo ? 72 : 128,
      fromPlayer: false, target: target || this.player, life: 5.5, isTutorialDemo
    });
  }

  _grantTurbo(c, dur, isBlue = false) {
    const mult = c.isPlayer ? (c.stats.turboDurMult || 1) : 1;
    c.turboTimer = Math.max(c.turboTimer, dur * mult);
    c.blueFire = c.blueFire || isBlue;
    c.turboPow = isBlue ? 1.48 : 1.28;
    if (c.isPlayer) {
      this.audio.play(isBlue ? 'bluefire' : 'turbo');
      this.shake = Math.max(this.shake, isBlue ? 0.55 : 0.28);
      if (isBlue) {
        this.score += 180;
        this.driftsDone++;
        SaveSystem.data.stats.totalDrifts++;
        this.showToast('🔥 BLUE FIRE ×3!', '#00E5FF');
      }
    }
  }

  _triggerParryCounter() {
    this.slowMoTimer = 1.15;
    this.flashTimer = 0.22;
    this.parriesDone++;
    this.countersDone++;
    this.score += 350;
    SaveSystem.data.stats.totalParries++;
    SaveSystem.data.stats.totalCounters++;
    this.audio.play('slowmo');
    this.audio.play('parry');
    this.tutorial.notify('parry');
    this.showToast('⚡ ¡ESQUIVE PERFECTO! CONTRA ×3', '#00E5FF');

    // Dispara triple contraataque
    [-3.2, 0, 3.2].forEach((off, idx) => {
      setTimeout(() => {
        if (this.phase === 'racing') {
          this._spawnPlayerMissile(off, 240, true);
          this.audio.play('counter');
        }
      }, idx * 90);
    });
  }

  _stepPlayer(c, dt) {
    const steerInput = (this.input.left ? -1 : 0) + (this.input.right ? 1 : 0);
    c.steer = lerp(c.steer, steerInput, clamp(dt * 11, 0, 1));

    // Salto + inicio de derrape
    if (this.input.hopReq) {
      this.input.hopReq = false;
      this.tutorial.notify('hop');
      if (c.yOff <= 0.05) { c.vY = 12.5; this.audio.play('hop'); }

      // ¿Esquive de misil rival (Parry)?
      if (this.threatLevel > 0.32) {
        const hitIdx = this.projectiles.findIndex((p) => !p.fromPlayer && p.distToPlayer < 65);
        if (hitIdx >= 0) {
          this.scene.remove(this.projectiles[hitIdx].mesh);
          this.projectiles.splice(hitIdx, 1);
          this._triggerParryCounter();
        }
      }
    }

    const wantDrift = this.input.drift && Math.abs(steerInput) > 0.1 && c.spd > 28 && c.spinTimer <= 0;
    if (wantDrift && !c.drifting) {
      c.drifting = true;
      c.driftDir = steerInput;
      c.driftCharge = 0;
    } else if (!this.input.drift && c.drifting) {
      if (c.driftCharge > 0.68) this._grantTurbo(c, 2.2, true);
      else if (c.driftCharge > 0.32) this._grantTurbo(c, 1.35, false);
      c.drifting = false;
      c.driftCharge = 0;
    }
    if (c.drifting) {
      c.driftCharge = Math.min(1, c.driftCharge + dt * 0.56);
      this.score += dt * (c.driftCharge > 0.68 ? 140 : 65);
    }

    // Aceleración / freno / turbo
    const wetPen = this.currentTrack.wet ? 0.92 : 1.0;
    const baseMax = c.stats.maxSpd * (c.turboTimer > 0 ? c.turboPow : 1) * (this.input.turbo && c.turboTimer <= 0 ? 1.10 : 1);
    if (c.spinTimer > 0) {
      c.spinTimer -= dt;
      c.spd = Math.max(12, c.spd - 35 * dt);
    } else if (this.input.brake) {
      c.spd = Math.max(-18, c.spd - 72 * dt);
    } else {
      c.spd += (baseMax - c.spd) * clamp(dt * (c.stats.accel / 38), 0, 1);
    }
    if (c.turboTimer > 0) {
      c.turboTimer -= dt;
      if (c.turboTimer <= 0) c.blueFire = false;
    }
    if (c.shieldTimer > 0) c.shieldTimer -= dt;

    // Movimiento lateral (grip adaptado a lluvia & estabilidad)
    const grip = c.stats.handling * wetPen;
    const latVel = (c.steer * 21.5 + (c.drifting ? c.driftDir * 7.2 : 0)) * grip;
    c.lane += latVel * dt;
    const maxLane = this.env.roadHalfW - 2.0;
    if (Math.abs(c.lane) > maxLane) {
      c.lane = Math.sign(c.lane) * maxLane;
      c.spd *= Math.pow(0.84, dt * 4);
      this.vfx.spawnSpark(c.mesh.root.position.x, c.mesh.root.position.y + 0.5, c.mesh.root.position.z, (Math.random() - 0.5) * 8, 5, (Math.random() - 0.5) * 8, c.mesh.root.position.y, 0xFFC700, 0.25);
    }
    c.bank = -c.steer * 0.14 - (c.drifting ? c.driftDir * 0.08 : 0);

    // VFX: Humo, chispas, marcas de goma y estelas aerodinámicas
    const wp = c.mesh.root.position;
    if (c.drifting || (this.input.brake && c.spd > 30)) {
      c.skidAccum += dt;
      c.smokeAccum += dt;
      if (c.skidAccum > 0.04) {
        c.skidAccum = 0;
        const sp = this.env.getSample(c.s);
        this.vfx.spawnSkidMark(wp.x + sp.r.x * 1.15, sp.p.y, wp.z + sp.r.z * 1.15, c.yaw);
        this.vfx.spawnSkidMark(wp.x - sp.r.x * 1.15, sp.p.y, wp.z - sp.r.z * 1.15, c.yaw);
      }
      if (c.smokeAccum > 0.05) {
        c.smokeAccum = 0;
        this.vfx.spawnSmoke(wp.x, wp.y + 0.35, wp.z, (Math.random() - 0.5) * 2.5, 1.5, (Math.random() - 0.5) * 2.5, 0.9, 3.2, 0.65, c.blueFire ? 0x7DD3FC : 0xDCE3EC);
      }
    }
    if (c.turboTimer > 0 || c.spd > 88) {
      c.ribAccum += dt;
      if (c.ribAccum > 0.05) {
        c.ribAccum = 0;
        const sp = this.env.getSample(c.s);
        this.vfx.spawnRibbon(wp.x + (Math.random() - 0.5) * 3, wp.y + 0.9 + Math.random(), wp.z, -sp.t.x * 22, 0, -sp.t.z * 22, 5.5, c.blueFire ? 0x00E5FF : 0xFFE08A, 0.2);
      }
    }
  }

  _stepAI(c, dt) {
    if (c.eliminated) { c.mesh.root.visible = false; return; }
    const distDiff = c.totalS - this.player.totalS;
    const rubber = clamp(1 - distDiff / 450, 0.84, 1.18);
    const maxS = c.stats.maxSpd * c.aiSkill * rubber * (c.turboTimer > 0 ? c.turboPow : 1);
    if (c.spinTimer > 0) { c.spinTimer -= dt; c.spd = Math.max(14, c.spd - 30 * dt); }
    else c.spd += (maxS - c.spd) * clamp(dt * 1.4, 0, 1);
    if (c.turboTimer > 0) { c.turboTimer -= dt; if (c.turboTimer <= 0) c.blueFire = false; }

    c.targetLane = Math.sin(this.raceTime * 0.45 + c.id * 1.7) * (this.env.roadHalfW * 0.58);
    c.lane = lerp(c.lane, c.targetLane, clamp(dt * 2.2, 0, 1));
    c.steer = clamp((c.targetLane - c.lane) * 0.14, -1, 1);
    c.bank = -c.steer * 0.10;

    // Los rivales Boss o de copas altas disparan misiles al jugador (habilita parry slow-mo!)
    if ((c.isBoss || (this.currentEvent.cup >= 1 && c.id <= 3)) && this.currentEvent.mode !== 'timetrial' && this.currentEvent.mode !== 'drift') {
      c.aiMissileCd -= dt;
      if (c.aiMissileCd <= 0 && distDiff < 30 && distDiff > -160) {
        c.aiMissileCd = c.isBoss ? 5.2 : 10.5;
        this._spawnRivalMissile(c.s, c.lane, this.player, false);
      }
    }
  }

  _stepPhysicsAndTrack(dt) {
    const L = this.env.trackLen;

    for (const c of this.cars) {
      if (c.eliminated || c.finished) continue;
      if (c.isPlayer) this._stepPlayer(c, dt);
      else this._stepAI(c, dt);

      // Avanzar sobre la pista + gravedad de saltos
      const ds = c.spd * dt;
      const prevS = c.s;
      c.s = ((c.s + ds) % L + L) % L;
      c.totalS += ds;

      if (c.yOff > 0 || c.vY > 0) {
        c.vY -= 32 * dt;
        c.yOff += c.vY * dt;
        if (c.yOff <= 0) { c.yOff = 0; c.vY = 0; }
      }

      // Cruce de vuelta
      if (prevS > L * 0.8 && c.s < L * 0.2 && c.totalS > L * 0.5) {
        c.lap++;
        if (c.isPlayer) {
          this.audio.play('lap');
          if (c.lap <= this.currentEvent.laps) this.showToast(`🏁 VUELTA ${c.lap}/${this.currentEvent.laps}`, '#FFC700');
          // Eliminación por vuelta
          if (this.currentEvent.mode === 'elimination' && c.lap > this.lastElimLap && c.lap <= this.currentEvent.laps) {
            this.lastElimLap = c.lap;
            const alive = this.cars.filter((x) => !x.eliminated).sort((a, b) => a.totalS - b.totalS);
            if (alive.length > 2) {
              const victim = alive[0];
              victim.eliminated = true;
              this.showToast(victim.isPlayer ? '❌ ¡ELIMINADO!' : '💥 ¡RIVAL ELIMINADO!', '#EF4444');
              if (victim.isPlayer) { this._finishEvent(false); return; }
            }
          }
        }
        if (c.lap > this.currentEvent.laps && c.isPlayer) {
          this._finishEvent(true);
          return;
        }
      }

      // Interacción con props (cajas, monedas, pads, rampas, aceite, conos)
      for (const cr of this.env.crates) {
        if (!cr.active) continue;
        if (Math.abs(cr.s - c.s) < 3.6 && Math.abs(cr.lane - c.lane) < 3.2 && c.yOff < 2.2) {
          cr.active = false; cr.respawn = 6.5; cr.mesh.visible = false;
          if (cr.kind === 'tnt') {
            if (c.shieldTimer <= 0) { c.spinTimer = 0.85; c.spd *= 0.55; }
            this.vfx.spawnExplosion(cr.mesh.position.x, cr.mesh.position.y, cr.mesh.position.z, 0xEF4444);
            if (c.isPlayer) { this.audio.play('explosion'); this.shake = 0.85; this.flashTimer = 0.16; }
          } else if (cr.kind === 'nitro') {
            this._grantTurbo(c, 1.9, false);
          } else if (c.isPlayer && !c.item) {
            c.item = ITEMS[Math.floor(Math.random() * ITEMS.length)];
            this.audio.play('crate');
            this.showToast(`${c.item.icon} ${c.item.label}`, '#22C55E');
          }
        }
      }

      if (c.isPlayer) {
        for (const co of this.env.coins) {
          if (!co.active) continue;
          if (Math.abs(co.s - c.s) < 3.2 && Math.abs(co.lane - c.lane) < 3.0) {
            co.active = false; co.respawn = 12; co.mesh.visible = false;
            this.coinsCollected++;
            this.score += 120;
            SaveSystem.data.stats.totalCoins++;
            this.audio.play('coin');
          }
        }
        for (const pad of this.env.pads) {
          if (Math.abs(pad.s - c.s) < 5.5 && Math.abs(pad.lane - c.lane) < 3.6) {
            if (c.turboTimer < 1.2) this._grantTurbo(c, 1.65, false);
          }
        }
        for (const rp of this.env.ramps) {
          if (Math.abs(rp.s - c.s) < 5.5 && Math.abs(rp.lane - c.lane) < 4.0 && c.yOff <= 0.15) {
            c.vY = 20.5;
            this._grantTurbo(c, 1.1, false);
            this.audio.play('hop');
            this.score += 100;
          }
        }
        for (const oil of this.env.oils) {
          if (Math.abs(oil.s - c.s) < 3.4 && Math.abs(oil.lane - c.lane) < 3.2 && c.yOff < 0.3 && c.shieldTimer <= 0) {
            if (c.spinTimer <= 0) { c.spinTimer = 0.7 / c.stats.stability; this.audio.play('bump'); }
          }
        }
        for (const cn of this.env.cones) {
          if (cn.hitTimer <= 0 && Math.abs(cn.s - c.s) < 2.2 && Math.abs(cn.lane - c.lane) < 2.0) {
            cn.hitTimer = 3.0;
            cn.mesh.visible = false;
            this.audio.play('bump');
            this.vfx.spawnSpark(cn.mesh.position.x, cn.mesh.position.y, cn.mesh.position.z, 3, 6, 3, cn.mesh.position.y - 0.5, 0xFF6B00, 0.35);
          }
        }
      }
      this._placeCarTransform(c, dt);
    }

    // Colisiones simples entre autos
    for (let i = 0; i < this.cars.length; i++) {
      const A = this.cars[i]; if (A.eliminated) continue;
      for (let j = i + 1; j < this.cars.length; j++) {
        const B = this.cars[j]; if (B.eliminated) continue;
        if (Math.abs(A.s - B.s) < 4.2 && Math.abs(A.lane - B.lane) < 2.4 && Math.abs(A.yOff - B.yOff) < 1.8) {
          const push = A.lane < B.lane ? -1.4 : 1.4;
          A.lane += push; B.lane -= push;
          if (A.isPlayer || B.isPlayer) { this.audio.play('bump'); this.shake = Math.max(this.shake, 0.22); }
        }
      }
    }

    // Proyectiles / Misiles + detección de amenaza entrante
    this.threatLevel = 0;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.s = ((p.s + p.spd * dt) % L + L) % L;
      const sp = this.env.getSample(p.s);
      p.mesh.position.copy(sp.p).addScaledVector(sp.r, p.lane).add(new THREE.Vector3(0, 1.5, 0));
      p.mesh.lookAt(p.mesh.position.clone().add(sp.t));

      let remove = p.life <= 0;
      if (!remove && p.fromPlayer) {
        const hit = this.cars.find((c) => !c.isPlayer && !c.eliminated && Math.abs(c.s - p.s) < 6 && Math.abs(c.lane - p.lane) < 4.2);
        if (hit) {
          hit.spinTimer = 1.1; hit.spd *= 0.45;
          this.score += p.isCounter ? 250 : 180;
          this.audio.play('explosion');
          this.vfx.spawnExplosion(p.mesh.position.x, p.mesh.position.y, p.mesh.position.z, p.isCounter ? 0x00E5FF : 0xFFC700);
          this.showToast(p.isCounter ? '🎯 ¡IMPACTO CONTRAATAQUE!' : '💥 ¡RIVAL IMPACTADO!', '#FFC700');
          remove = true;
        }
      } else if (!remove) {
        // Misil enemigo buscando al jugador
        p.lane = lerp(p.lane, this.player.lane, dt * 1.4);
        let dForward = this.player.s - p.s;
        if (dForward < -L * 0.5) dForward += L;
        p.distToPlayer = dForward;
        if (dForward > 0 && dForward < 95) {
          this.threatLevel = Math.max(this.threatLevel, 1 - dForward / 95);
        }
        if (Math.abs(this.player.s - p.s) < 4.5 && Math.abs(this.player.lane - p.lane) < 3.0) {
          if (this.player.shieldTimer <= 0 && this.player.yOff < 1.2) {
            this.player.spinTimer = 0.85; this.player.spd *= 0.55;
            this.shake = 0.7; this.flashTimer = 0.2;
            this.audio.play('explosion');
            this.vfx.spawnExplosion(p.mesh.position.x, p.mesh.position.y, p.mesh.position.z, 0xFF2233);
          }
          remove = true;
        }
      }
      if (remove) { this.scene.remove(p.mesh); this.projectiles.splice(i, 1); }
    }

    // Bombas TNT en pista
    for (let i = this.droppedBombs.length - 1; i >= 0; i--) {
      const b = this.droppedBombs[i];
      b.life -= dt;
      const hit = this.cars.find((c) => !c.isPlayer && !c.eliminated && Math.abs(c.s - b.s) < 4 && Math.abs(c.lane - b.lane) < 3.4);
      if (hit || b.life <= 0) {
        if (hit) { hit.spinTimer = 1.1; hit.spd *= 0.5; this.score += 140; this.audio.play('explosion'); this.vfx.spawnExplosion(b.mesh.position.x, b.mesh.position.y, b.mesh.position.z, 0xEF4444); }
        this.scene.remove(b.mesh);
        this.droppedBombs.splice(i, 1);
      }
    }

    // Respawn cajas, monedas y conos
    for (const cr of this.env.crates) {
      if (cr.active) { cr.mesh.rotation.y += dt * 1.4; }
      else if ((cr.respawn -= dt) <= 0) { cr.active = true; cr.mesh.visible = true; }
    }
    for (const co of this.env.coins) {
      if (co.active) { co.mesh.rotation.y += dt * 2.8; }
      else if ((co.respawn -= dt) <= 0) { co.active = true; co.mesh.visible = true; }
    }
    for (const cn of this.env.cones) {
      if (cn.hitTimer > 0 && (cn.hitTimer -= dt) <= 0) cn.mesh.visible = true;
    }

    // Grabación y reproducción del Ghost (Contrarreloj)
    if (this.currentEvent.mode === 'timetrial') {
      this.ghostSampleAccum += dt;
      if (this.ghostSampleAccum >= 0.12) {
        this.ghostSampleAccum = 0;
        this.ghostFrames.push([this.player.totalS, this.player.lane]);
      }
      if (this.ghostMesh) {
        const gSpeed = this.env.trackLen * this.currentEvent.laps / (this.currentEvent.goldTime || 95);
        const gs = this.raceTime * gSpeed;
        const gIdx = Math.floor(this.raceTime / 0.12);
        const gLane = this.ghostData && this.ghostData[gIdx] ? this.ghostData[gIdx][1] : Math.sin(this.raceTime * 0.4) * 3.5;
        const gSVal = this.ghostData && this.ghostData[gIdx] ? this.ghostData[gIdx][0] : gs;
        const sp = this.env.getSample(gSVal);
        this.ghostMesh.root.position.copy(sp.p).addScaledVector(sp.r, gLane);
        this.ghostMesh.root.rotation.set(0, Math.atan2(sp.t.x, sp.t.z), 0);
      }
    }

    // Ranking en tiempo real
    const sorted = [...this.cars].filter((x) => !x.eliminated).sort((a, b) => b.totalS - a.totalS);
    sorted.forEach((x, idx) => { x.rank = idx + 1; });

    // Fin por tiempo límite en modo Drift
    if (this.currentEvent.mode === 'drift' && this.raceTime >= (this.currentEvent.timeLimit || 110)) {
      this._finishEvent(this.score >= (this.currentEvent.targetScore || 1800));
    }
  }

  _updateCamera(dt) {
    const p = this.player;
    const sp = this.env.getSample(p.s);
    const wp = p.mesh.root.position;
    let desP = new THREE.Vector3(), desL = new THREE.Vector3(), fov = 64;

    if (this.camMode === 'director') {
      const cut = Math.floor(this.elapsed / 4.2) % 3;
      if (cut === 0) {
        desP.copy(wp).addScaledVector(sp.t, -14).addScaledVector(sp.r, 8).add(new THREE.Vector3(0, 5.2, 0));
      } else if (cut === 1) {
        desP.copy(wp).addScaledVector(sp.t, 16).addScaledVector(sp.r, -6).add(new THREE.Vector3(0, 4.5, 0));
      } else {
        desP.copy(wp).addScaledVector(sp.r, 15).add(new THREE.Vector3(0, 7.5, 0));
      }
      desL.copy(wp).add(new THREE.Vector3(0, 1.5, 0));
      fov = 56;
    } else if (this.camMode === 'cockpit') {
      desP.copy(wp).addScaledVector(sp.t, 0.9).add(new THREE.Vector3(0, 2.05, 0));
      desL.copy(wp).addScaledVector(sp.t, 36).add(new THREE.Vector3(0, 1.4, 0));
      fov = 74;
    } else if (this.camMode === 'aerial') {
      desP.copy(wp).addScaledVector(sp.t, -16).add(new THREE.Vector3(0, 42, 0));
      desL.copy(wp).addScaledVector(sp.t, 10);
      fov = 54;
    } else {
      const dist = p.turboTimer > 0 ? 15.2 : 13.4;
      desP.copy(wp).addScaledVector(sp.t, -dist).addScaledVector(sp.r, p.steer * -1.8).add(new THREE.Vector3(0, 5.6 + p.yOff * 0.25, 0));
      desL.copy(wp).addScaledVector(sp.t, 18).add(new THREE.Vector3(0, 1.8, 0));
      fov = 64 + clamp(p.spd / 130, 0, 1) * 10 + (p.blueFire ? 6 : 0);
    }

    const alpha = clamp(dt * 8.5, 0, 1);
    this.camPos.lerp(desP, alpha);
    this.camLook.lerp(desL, alpha);
    this.camera.position.copy(this.camPos);

    if (this.shake > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 1.4;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 1.1;
      this.shake = Math.max(0, this.shake - dt * 1.9);
    }
    this.camera.lookAt(this.camLook);
    if (Math.abs(this.camera.fov - fov) > 0.1) {
      this.camera.fov = lerp(this.camera.fov, fov, clamp(dt * 6, 0, 1));
      this.camera.updateProjectionMatrix();
    }

    // Sombras snapped siguiendo al jugador (sin parpadeo)
    const snap = 4.0;
    const sx = Math.round(wp.x / snap) * snap;
    const sz = Math.round(wp.z / snap) * snap;
    this.sunLight.position.set(sx - 68, wp.y + 88, sz - 72);
    this.sunLight.target.position.set(sx, wp.y, sz);
    this.sunLight.target.updateMatrixWorld();
  }

  _drawMinimap() {
    if (!this.mCtx || !this.env) return;
    const c = this.mCtx, W = this.minimap.width, H = this.minimap.height;
    const pts = this.env.minimapPts;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z; if (p.z > maxZ) maxZ = p.z;
    }
    const pad = 16;
    const sc = Math.min((W - pad * 2) / Math.max(1, maxX - minX), (H - pad * 2) / Math.max(1, maxZ - minZ));
    const tx = (x) => pad + (x - minX) * sc;
    const ty = (z) => pad + (z - minZ) * sc;

    c.clearRect(0, 0, W, H);
    c.strokeStyle = 'rgba(255,255,255,0.28)';
    c.lineWidth = 6;
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(tx(p.x), ty(p.z)) : c.moveTo(tx(p.x), ty(p.z))));
    c.closePath();
    c.stroke();

    c.strokeStyle = this.currentTrack.isNeon ? '#38BDF8' : '#FFC700';
    c.lineWidth = 2;
    c.stroke();

    for (const car of this.cars) {
      if (car.eliminated) continue;
      const p = car.mesh.root.position;
      c.fillStyle = car.isPlayer ? '#FFC700' : car.isBoss ? '#FF2233' : '#38BDF8';
      c.beginPath();
      c.arc(tx(p.x), ty(p.z), car.isPlayer ? 5.2 : car.isBoss ? 4.5 : 2.8, 0, Math.PI * 2);
      c.fill();
    }
  }

  _syncHud() {
    const p = this.player;
    if (!p || !this.currentEvent) return;
    const kmh = Math.max(0, Math.round(p.spd * 2.18));
    document.getElementById('bcRank').textContent = `${p.rank}/${this.cars.length}`;
    document.getElementById('bcLap').textContent = `${Math.min(p.lap, this.currentEvent.laps)}/${this.currentEvent.laps}`;
    document.getElementById('bcTimer').textContent = this.currentEvent.mode === 'drift'
      ? formatTime(Math.max(0, (this.currentEvent.timeLimit || 110) - this.raceTime))
      : formatTime(this.raceTime);
    document.getElementById('bcScore').textContent = Math.round(this.score);
    const grade = this.score >= 3000 ? 'S+' : this.score >= 2200 ? 'S' : this.score >= 1500 ? 'A' : this.score >= 900 ? 'B' : 'C';
    document.getElementById('bcGrade').textContent = grade;
    document.getElementById('bcCoins').textContent = `${this.coinsCollected}`;
    document.getElementById('bcSpeed').textContent = kmh;
    document.getElementById('bcGear').textContent = clamp(1 + Math.floor(kmh / 46), 1, 6);
    document.getElementById('bcTurboStage').textContent = p.blueFire ? 'BLUE ×3' : p.turboTimer > 0 ? 'TURBO' : '';
    document.getElementById('bcDriftFill').style.width = `${Math.round(p.driftCharge * 100)}%`;

    const slot = document.getElementById('bcItemSlot');
    const ic = document.getElementById('bcItemIcon');
    const lb = document.getElementById('bcItemLbl');
    const ctI = document.getElementById('ctItem');
    const ctIc = document.getElementById('ctItemIcon');
    if (p.item) {
      ic.textContent = p.item.icon; lb.textContent = p.item.label; slot.style.borderColor = '#22C55E';
      ctI?.classList.add('ready'); if (ctIc) ctIc.textContent = p.item.icon;
    } else {
      ic.textContent = '—'; lb.textContent = 'VACÍO'; slot.style.borderColor = '#FFC700';
      ctI?.classList.remove('ready');
    }

    // Overlays ópticos
    const fl = document.getElementById('bcFlash');
    const sm = document.getElementById('bcSlowMoTint');
    const tb = document.getElementById('bcThreatBanner');
    const tp = document.getElementById('bcThreatPulse');
    if (fl) fl.style.opacity = this.flashTimer > 0 ? String(clamp(this.flashTimer * 4, 0, 0.72)) : '0';
    if (sm) sm.style.opacity = this.slowMoTimer > 0 ? '0.85' : '0';
    const hasThreat = this.threatLevel > 0.15;
    tb?.classList.toggle('is-hidden', !hasThreat);
    tp?.classList.toggle('active', hasThreat);
  }

  _finishEvent(completed) {
    this.phase = 'finished';
    this.audio.silenceBeds();
    this.tutorial.stop();

    const ev = this.currentEvent;
    const p = this.player;
    const won = completed && (
      ev.mode === 'timetrial' ? this.raceTime <= (ev.goldTime || 999) :
      ev.mode === 'drift' ? this.score >= (ev.targetScore || 1800) :
      p.rank <= 3
    );

    const posBonus = Math.max(0, (4 - p.rank) * 160);
    const reward = Math.round((won ? ev.reward : Math.round(ev.reward * 0.35)) + this.coinsCollected * 15 + posBonus);
    const grade = this.score >= 3000 || (won && p.rank === 1) ? 'S' : won ? 'A' : completed ? 'B' : 'C';

    const sd = SaveSystem.data;
    sd.credits += reward;
    sd.stats.racesPlayed++;
    sd.stats.playTimeSec += Math.round(this.raceTime);
    if (won) {
      sd.stats.wins++;
      if (ev.mode === 'boss') sd.stats.bossWins++;
    }
    const prev = sd.events[ev.id];
    sd.events[ev.id] = {
      completed: Boolean(prev?.completed || won || (completed && ev.mode === 'race')),
      bestPos: prev ? Math.min(prev.bestPos, p.rank) : p.rank,
      bestTime: prev ? Math.min(prev.bestTime, this.raceTime) : this.raceTime,
      bestScore: prev ? Math.max(prev.bestScore, Math.round(this.score)) : Math.round(this.score),
      grade: prev?.grade === 'S' ? 'S' : grade
    };
    if (ev.mode === 'timetrial' && won && this.ghostFrames.length > 20) {
      sd.ghosts[ev.id] = this.ghostFrames;
    }
    this.audio.play(won ? 'win' : 'lose');
    this.cb.onFinish?.({ event: ev, won, rank: p.rank, total: this.cars.length, time: this.raceTime, score: Math.round(this.score), grade, reward, parries: this.parriesDone, drifts: this.driftsDone });
  }

  togglePause() {
    if (this.phase === 'racing') { this.phase = 'paused'; this.audio.silenceBeds(); this.cb.onOpenHub?.(); }
    else if (this.phase === 'paused') { this.phase = 'racing'; this.lastTs = performance.now(); }
  }

  exitToLanding() {
    this.phase = 'idle';
    this.audio.silenceBeds();
    this.tutorial.stop();
    if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = null; }
    this.cb.onExitToLanding?.();
  }

  _loop(ts) {
    this.rafId = requestAnimationFrame((n) => this._loop(n));
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.elapsed += rawDt;

    if (this.phase === 'idle' || this.phase === 'paused') return;

    this._pollGamepad();
    const slowScale = this.slowMoTimer > 0 ? 0.28 : 1.0;
    if (this.slowMoTimer > 0) this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
    if (this.flashTimer > 0) this.flashTimer = Math.max(0, this.flashTimer - rawDt);
    const dt = rawDt * slowScale;

    if (this.phase === 'countdown') {
      this.countdownVal -= rawDt;
      const cd = document.getElementById('bcCountdown');
      if (cd) {
        cd.style.display = 'block';
        const show = Math.ceil(this.countdownVal);
        const txt = show > 0 ? String(show) : '¡YA!';
        if (cd.textContent !== txt) {
          cd.textContent = txt;
          this.audio.play(show > 0 ? 'countdown' : 'go');
        }
      }
      if (this.countdownVal <= -0.35) {
        if (cd) cd.style.display = 'none';
        this.phase = 'racing';
      }
    } else if (this.phase === 'racing') {
      this.raceTime += dt;
      this._stepPhysicsAndTrack(dt);
      this.tutorial.update(rawDt, { steering: this.player.steer, driftCharge: this.player.driftCharge });
    }

    // Animar agua Fresnel, pasto 3D, emblema extruido y carteles LED cinéticos
    if (this.env) {
      if (this.env.waterMat?.uniforms?.uTime) this.env.waterMat.uniforms.uTime.value = this.elapsed;
      if (this.env.grassUniforms?.uTime) this.env.grassUniforms.uTime.value = this.elapsed;
      for (const tr of this.env.trophies) tr.rotation.y += rawDt * 0.9;
      this.ledAccum += rawDt;
      if (this.ledAccum >= 0.05) {
        this.ledAccum = 0;
        this.mats.ledMain.userData.paint(this.elapsed);
        this.mats.ledAlt.userData.paint(this.elapsed * 1.15);
      }
    }

    this._updateCamera(rawDt);
    this.vfx.update(dt, this.camera);
    this._drawMinimap();
    this._syncHud();

    // Audio dinámico por capas
    this.audio.updateRaceBeds({
      active: this.phase === 'racing',
      speedNorm: clamp(this.player.spd / 115, 0, 1),
      gear: clamp(1 + Math.floor((this.player.spd * 2.18) / 46), 1, 6),
      boost: this.player.turboTimer > 0 ? (this.player.blueFire ? 1.0 : 0.72) : (this.input.turbo ? 0.35 : 0),
      drifting: this.player.drifting ? 0.75 + this.player.driftCharge * 0.25 : (this.input.brake && this.player.spd > 28 ? 0.45 : 0),
      threat: this.threatLevel,
      slow: this.slowMoTimer > 0 ? 1 : 0
    });

    this.renderer.render(this.scene, this.camera);
  }
}