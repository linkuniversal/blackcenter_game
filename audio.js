/**
 * js/audio.js — Audio Híbrido:
 *   1) Música original del hub Black Center® (fade, skip aleatorio, sessionStorage)
 *   2) Motor WebAudio sintetizado por capas (estilo 3d flighter.txt):
 *      motor RPM + turbo/afterburner + viento + derrape + alerta de misil + filtro slow-mo
 *   0 descargas obligatorias para los efectos de sonido.
 */

export class AudioEngine {
  constructor() {
    this.menuAudio = new Audio('./gran_turismo_4_menu.mp3');
    this.menuAudio.volume = 0.45;

    this.bgMusic = new Audio();
    this.bgMusic.preload = 'auto';
    this.DEFAULT_BG_VOL = 0.22;
    this.bgMusic.volume = this.DEFAULT_BG_VOL;
    this.musicPlaylist = [
      './music/01.%20Arcade%20Mode.mp3',
      './music/08.%20Driving%20Missions.mp3'
    ];
    this.currentTrackIndex = -1;
    this.isMusicPlaying = false;
    this.isTrackTransitioning = false;
    this.autoFadeOutTriggered = false;
    this.fadeInterval = null;
    this.musicListeners = new Set();

    // WebAudio de carrera
    this.ctx = null;
    this.master = null;
    this.deepFilter = null; // Filtro lowpass para slow-mo al esquivar misiles
    this.overGain = null;
    this.sfxOn = true;
    this.bedsReady = false;
    this.engOsc = null;
    this.engSub = null;
    this.engGain = null;
    this.turboGain = null;
    this.turboFilter = null;
    this.windGain = null;
    this.skidGain = null;
    this.alarmOsc = null;
    this.alarmGain = null;

    this._bindMusicEvents();
    this.loadMusicFromFolder();
  }

  onMusicState(cb) {
    this.musicListeners.add(cb);
    return () => this.musicListeners.delete(cb);
  }

  _notifyMusic() {
    for (const cb of this.musicListeners) cb(this.isMusicPlaying);
  }

  _bindMusicEvents() {
    this.bgMusic.addEventListener('timeupdate', () => {
      if (this.isMusicPlaying && !this.bgMusic.paused && this.bgMusic.duration) {
        if (this.bgMusic.duration - this.bgMusic.currentTime <= 2.8 && !this.autoFadeOutTriggered && !this.isTrackTransitioning) {
          this.autoFadeOutTriggered = true;
          this.isTrackTransitioning = true;
          this.fadeOutMusic(2500, () => {
            this.currentTrackIndex = this._nextRandomIndex();
            this.playTrackWithFadeIn(this.musicPlaylist[this.currentTrackIndex], 0, 1100);
          }, true);
        }
      }
    });
    this.bgMusic.addEventListener('ended', () => {
      if (this.isMusicPlaying && !this.isTrackTransitioning) {
        this.isTrackTransitioning = true;
        this.currentTrackIndex = this._nextRandomIndex();
        this.playTrackWithFadeIn(this.musicPlaylist[this.currentTrackIndex], 0, 900);
      }
    });
    this.bgMusic.addEventListener('error', () => {
      this.isTrackTransitioning = false;
      this.isMusicPlaying = false;
      this._notifyMusic();
    });
  }

  async loadMusicFromFolder() {
    try {
      const res = await fetch('https://api.github.com/repos/onceoncegrafica-1111/blackcenter/contents/music');
      if (res.ok) {
        const files = await res.json();
        const tracks = files
          .filter((f) => f.type === 'file' && f.name.toLowerCase().endsWith('.mp3'))
          .map((f) => `./music/${encodeURIComponent(f.name)}`);
        if (tracks.length > 0) this.musicPlaylist = tracks;
      }
    } catch (_) {}
  }

  _nextRandomIndex() {
    if (this.musicPlaylist.length <= 1) return 0;
    let idx;
    do { idx = Math.floor(Math.random() * this.musicPlaylist.length); } while (idx === this.currentTrackIndex);
    return idx;
  }

  playMenuClick() {
    try {
      const c = this.menuAudio.cloneNode();
      c.volume = 0.4;
      c.play().catch(() => {});
    } catch (_) {}
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try { navigator.vibrate(10); } catch (_) {}
    }
  }

  playTrackWithFadeIn(url, startSec = 0, duration = 900) {
    if (this.fadeInterval) { clearInterval(this.fadeInterval); this.fadeInterval = null; }
    if (!url) { this.isTrackTransitioning = false; return; }
    this.autoFadeOutTriggered = false;
    try {
      this.bgMusic.src = url;
      this.bgMusic.currentTime = startSec;
      this.bgMusic.volume = 0;
      sessionStorage.setItem('bc_music_src', url);
      sessionStorage.setItem('bc_music_on', 'true');
      const p = this.bgMusic.play();
      if (p) {
        p.then(() => {
          this.isMusicPlaying = true;
          this._notifyMusic();
          const steps = 20, stepTime = duration / steps, volStep = this.DEFAULT_BG_VOL / steps;
          this.fadeInterval = setInterval(() => {
            if (this.bgMusic.volume + volStep < this.DEFAULT_BG_VOL) this.bgMusic.volume += volStep;
            else {
              this.bgMusic.volume = this.DEFAULT_BG_VOL;
              clearInterval(this.fadeInterval);
              this.fadeInterval = null;
              this.isTrackTransitioning = false;
            }
          }, stepTime);
        }).catch(() => { this.isTrackTransitioning = false; });
      }
    } catch (_) { this.isTrackTransitioning = false; }
  }

  fadeOutMusic(duration = 450, onDone = null, switching = false) {
    if (this.fadeInterval) { clearInterval(this.fadeInterval); this.fadeInterval = null; }
    if (!switching) {
      this.isMusicPlaying = false;
      try { sessionStorage.setItem('bc_music_on', 'false'); } catch (_) {}
      this._notifyMusic();
    }
    if (this.bgMusic.paused) { if (onDone) onDone(); return; }
    const steps = 18, stepTime = duration / steps, volStep = this.bgMusic.volume / steps;
    this.fadeInterval = setInterval(() => {
      if (this.bgMusic.volume - volStep > 0) this.bgMusic.volume -= volStep;
      else {
        this.bgMusic.volume = 0;
        try { this.bgMusic.pause(); } catch (_) {}
        clearInterval(this.fadeInterval);
        this.fadeInterval = null;
        if (onDone) onDone();
      }
    }, stepTime);
  }

  toggleMusic() {
    this.playMenuClick();
    if (!this.isMusicPlaying) {
      if (!this.musicPlaylist.length) return;
      this.currentTrackIndex = this._nextRandomIndex();
      this.playTrackWithFadeIn(this.musicPlaylist[this.currentTrackIndex], 0, 900);
    } else {
      this.fadeOutMusic(400);
    }
  }

  skipMusic() {
    this.playMenuClick();
    if (!this.musicPlaylist.length) return;
    if (!this.isMusicPlaying) {
      this.currentTrackIndex = this._nextRandomIndex();
      this.playTrackWithFadeIn(this.musicPlaylist[this.currentTrackIndex], 0, 800);
      return;
    }
    if (this.isTrackTransitioning) return;
    this.isTrackTransitioning = true;
    this.fadeOutMusic(260, () => {
      this.currentTrackIndex = this._nextRandomIndex();
      this.playTrackWithFadeIn(this.musicPlaylist[this.currentTrackIndex], 0, 800);
    }, true);
  }

  restoreMusicSession() {
    try {
      if (sessionStorage.getItem('bc_music_on') === 'true') {
        const src = sessionStorage.getItem('bc_music_src');
        const t = parseFloat(sessionStorage.getItem('bc_music_time') || '0');
        if (src) this.playTrackWithFadeIn(src, Number.isNaN(t) ? 0 : t, 900);
      }
    } catch (_) {}
  }

  saveMusicTick() {
    try {
      if (this.isMusicPlaying && !this.bgMusic.paused) {
        sessionStorage.setItem('bc_music_src', this.bgMusic.src);
        sessionStorage.setItem('bc_music_time', String(this.bgMusic.currentTime));
      }
    } catch (_) {}
  }

  /* ==================== WEBAUDIO DE CARRERA (POR CAPAS) ==================== */
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this._initRaceBeds();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch (_) {}
  }

  _createNoiseBuffer(ctx) {
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  _initRaceBeds() {
    const c = this.ctx;
    if (!c || this.bedsReady) return;

    this.master = c.createGain();
    this.master.gain.value = this.sfxOn ? 0.65 : 0;

    // Filtro global de slow-mo (igual que en 3d flighter.txt)
    this.deepFilter = c.createBiquadFilter();
    this.deepFilter.type = 'lowpass';
    this.deepFilter.frequency.value = 18000;
    this.deepFilter.Q.value = 0.7;

    this.overGain = c.createGain();
    this.overGain.gain.value = this.sfxOn ? 0.65 : 0;

    this.master.connect(this.deepFilter);
    this.deepFilter.connect(c.destination);
    this.overGain.connect(c.destination);

    // 1. Motor (diente de sierra + sub octava)
    const engFilt = c.createBiquadFilter();
    engFilt.type = 'lowpass';
    engFilt.frequency.value = 340;
    this.engGain = c.createGain();
    this.engGain.gain.value = 0;

    this.engOsc = c.createOscillator();
    this.engOsc.type = 'sawtooth';
    this.engOsc.frequency.value = 65;
    this.engSub = c.createOscillator();
    this.engSub.type = 'triangle';
    this.engSub.frequency.value = 32;

    this.engOsc.connect(engFilt);
    this.engSub.connect(engFilt);
    engFilt.connect(this.engGain);
    this.engGain.connect(this.master);
    this.engOsc.start();
    this.engSub.start();

    const noiseBuf = this._createNoiseBuffer(c);

    // 2. Turbo / Afterburner
    const turboSrc = c.createBufferSource();
    turboSrc.buffer = noiseBuf;
    turboSrc.loop = true;
    this.turboFilter = c.createBiquadFilter();
    this.turboFilter.type = 'bandpass';
    this.turboFilter.frequency.value = 520;
    this.turboFilter.Q.value = 1.6;
    this.turboGain = c.createGain();
    this.turboGain.gain.value = 0;
    turboSrc.connect(this.turboFilter);
    this.turboFilter.connect(this.turboGain);
    this.turboGain.connect(this.master);
    turboSrc.start();

    // 3. Viento
    const windSrc = c.createBufferSource();
    windSrc.buffer = noiseBuf;
    windSrc.loop = true;
    const windFilt = c.createBiquadFilter();
    windFilt.type = 'bandpass';
    windFilt.frequency.value = 900;
    windFilt.Q.value = 0.7;
    this.windGain = c.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(windFilt);
    windFilt.connect(this.windGain);
    this.windGain.connect(this.master);
    windSrc.start();

    // 4. Derrape / Cubiertas
    const skidSrc = c.createBufferSource();
    skidSrc.buffer = noiseBuf;
    skidSrc.loop = true;
    const skidFilt = c.createBiquadFilter();
    skidFilt.type = 'bandpass';
    skidFilt.frequency.value = 1650;
    skidFilt.Q.value = 5.5;
    this.skidGain = c.createGain();
    this.skidGain.gain.value = 0;
    skidSrc.connect(skidFilt);
    skidFilt.connect(this.skidGain);
    this.skidGain.connect(this.master);
    skidSrc.start();

    // 5. Alerta de misil (tono pulsante)
    this.alarmOsc = c.createOscillator();
    this.alarmOsc.type = 'square';
    this.alarmOsc.frequency.value = 780;
    const alarmFilt = c.createBiquadFilter();
    alarmFilt.type = 'lowpass';
    alarmFilt.frequency.value = 2100;
    this.alarmGain = c.createGain();
    this.alarmGain.gain.value = 0;
    this.alarmOsc.connect(alarmFilt);
    alarmFilt.connect(this.alarmGain);
    this.alarmGain.connect(this.overGain);
    this.alarmOsc.start();

    this.bedsReady = true;
  }

  setSfxOn(on) {
    this.sfxOn = Boolean(on);
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.sfxOn ? 0.65 : 0, this.ctx.currentTime, 0.04);
      this.overGain.gain.setTargetAtTime(this.sfxOn ? 0.65 : 0, this.ctx.currentTime, 0.04);
    }
  }

  /** Actualiza las 5 camas continuas cada frame */
  updateRaceBeds({ active = false, speedNorm = 0, gear = 1, boost = 0, drifting = 0, threat = 0, slow = 0 } = {}) {
    if (!this.bedsReady || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const gainMult = active && this.sfxOn ? 1 : 0;

    // Filtro slow-mo (18 kHz -> 440 Hz)
    const freq = 18000 * Math.pow(440 / 18000, Math.max(0, Math.min(1, slow)));
    this.deepFilter.frequency.setTargetAtTime(freq, t, 0.04);

    // Motor con modulación por marcha y velocidad
    const rpmFrac = ((speedNorm * 5) % 1) * 0.65 + (gear / 6) * 0.35;
    const baseHz = 54 + rpmFrac * 135 + boost * 36;
    this.engOsc.frequency.setTargetAtTime(baseHz, t, 0.05);
    this.engSub.frequency.setTargetAtTime(baseHz * 0.5, t, 0.05);
    this.engGain.gain.setTargetAtTime(gainMult * (0.045 + speedNorm * 0.045 + boost * 0.03), t, 0.06);

    // Turbo / Afterburner
    this.turboFilter.frequency.setTargetAtTime(480 + boost * 760, t, 0.06);
    this.turboGain.gain.setTargetAtTime(gainMult * boost * 0.14, t, 0.05);

    // Viento
    this.windGain.gain.setTargetAtTime(gainMult * Math.max(0, speedNorm - 0.25) * 0.075, t, 0.08);

    // Derrape
    this.skidGain.gain.setTargetAtTime(gainMult * drifting * 0.065, t, 0.04);

    // Alerta de misil entrante
    if (threat > 0.05 && gainMult > 0) {
      const rate = threat >= 1 ? 18 : 4 + threat * 10;
      const pip = Math.floor(t * rate) % 2 === 0;
      this.alarmOsc.frequency.setTargetAtTime(threat >= 1 ? 1680 : 720, t, 0.008);
      this.alarmGain.gain.setTargetAtTime(pip ? (threat >= 1 ? 0.075 : 0.045) : 0, t, 0.008);
    } else {
      this.alarmGain.gain.setTargetAtTime(0, t, 0.02);
    }
  }

  silenceBeds() {
    this.updateRaceBeds({ active: false });
  }

  _tone(freq, dur, type = 'triangle', vol = 0.12, slide = 0, useOver = false) {
    if (!this.sfxOn) return;
    if (!this.ctx) this.unlock();
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    try {
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(35, freq + slide), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g);
      g.connect(useOver && this.overGain ? this.overGain : (this.master || c.destination));
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch (_) {}
  }

  play(name) {
    switch (name) {
      case 'coin':      this._tone(880 + Math.random() * 140, 0.08, 'sine', 0.09, 180); break;
      case 'crate':     this._tone(640, 0.14, 'triangle', 0.12, 260); break;
      case 'hop':       this._tone(260, 0.09, 'sine', 0.09, 120); break;
      case 'turbo':     this._tone(420, 0.24, 'sawtooth', 0.09, 320); break;
      case 'bluefire':  this._tone(540, 0.34, 'triangle', 0.14, 520); break;
      case 'bump':      this._tone(145, 0.12, 'sawtooth', 0.11, -55); break;
      case 'explosion': this._tone(110, 0.36, 'sawtooth', 0.16, -65); this._tone(70, 0.42, 'square', 0.08, -30); break;
      case 'missile':   this._tone(660, 0.24, 'sawtooth', 0.12, 340); break;
      case 'parry':     this._tone(760, 0.18, 'triangle', 0.14, 480, true); break;
      case 'slowmo':    this._tone(320, 0.65, 'sine', 0.15, -240, true); break;
      case 'counter':   this._tone(580, 0.20, 'triangle', 0.15, 580, true); break;
      case 'countdown': this._tone(440, 0.12, 'triangle', 0.12); break;
      case 'go':        this._tone(880, 0.28, 'triangle', 0.15, 160); break;
      case 'lap':       this._tone(660, 0.16, 'triangle', 0.13); setTimeout(() => this._tone(880, 0.22, 'triangle', 0.13), 120); break;
      case 'chime':     this._tone(880, 0.16, 'triangle', 0.12, 0, true); setTimeout(() => this._tone(1320, 0.24, 'triangle', 0.12, 0, true), 90); break;
      case 'win':       [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this._tone(f, 0.26, 'triangle', 0.13, 0, true), i * 110)); break;
      case 'lose':      [340, 290, 230].forEach((f, i) => setTimeout(() => this._tone(f, 0.24, 'sawtooth', 0.09, -20, true), i * 140)); break;
      case 'buy':       this._tone(720, 0.10, 'sine', 0.11); setTimeout(() => this._tone(1080, 0.18, 'triangle', 0.12), 80); break;
      case 'ui':        this.playMenuClick(); break;
    }
  }
}