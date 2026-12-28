/**
 * js/ui.js — Controlador de Interfaz (Landing Black Center® + Campaña 6 Copas,
 * Garaje, Taller de Mejoras, Logros, Récords, Horarios en vivo y Podio LED cinético).
 */

import {
  CUPS, ALL_EVENTS, CAR_MODELS, LIVERIES, UPGRADES, ACHIEVEMENTS, TRACK_DEFS,
  SaveSystem, formatTime
} from './config.js';
import { createLedBoardTexture } from './materials.js';

export class UIController {
  constructor(audio, engine) {
    this.audio = audio;
    this.engine = engine;
    this.selectedCupIdx = 0;
    this.selectedEventId = ALL_EVENTS[0].id;
    this.lastResultEventId = null;
    this.ledRafId = null;
    this.ledPainter = null;

    this._initLandingChrome();
    this._initGameHub();
    this._initGameHudControls();
    this._initResultModal();
  }

  /* ==================== LANDING BLACK CENTER® ==================== */
  _initLandingChrome() {
    // Intro bienvenida
    const welcome = document.getElementById('gtWelcomeScreen');
    setTimeout(() => {
      document.body.classList.remove('preload');
      if (welcome) welcome.classList.add('done');
    }, 820);

    // Tema Oscuro / Claro
    const themeSwitch = document.getElementById('themeSwitch');
    const themeLabel = document.getElementById('themeLabel');
    const applyTheme = (light) => {
      document.body.classList.toggle('light-mode', light);
      themeSwitch?.classList.toggle('active', light);
      if (themeLabel) themeLabel.textContent = light ? '☀️ CLARO' : '🌙 OSCURO';
    };
    try { applyTheme(localStorage.getItem('bc_theme') === 'light'); } catch (_) { applyTheme(false); }
    themeSwitch?.addEventListener('click', () => {
      this.audio.playMenuClick();
      const next = !document.body.classList.contains('light-mode');
      applyTheme(next);
      try { localStorage.setItem('bc_theme', next ? 'light' : 'dark'); } catch (_) {}
    });

    // Música Hub
    const musicSwitch = document.getElementById('musicSwitch');
    const bgLabel = document.getElementById('bgMusicLabel');
    this.audio.onMusicState((playing) => {
      musicSwitch?.classList.toggle('active', playing);
      if (bgLabel) bgLabel.textContent = playing ? '🔊 MÚSICA' : '🔈 MÚSICA';
    });
    musicSwitch?.addEventListener('click', () => this.audio.toggleMusic());
    document.getElementById('btnMusicSkip')?.addEventListener('click', () => this.audio.skipMusic());
    this.audio.restoreMusicSession();
    setInterval(() => this.audio.saveMusicTick(), 2500);

    // Click SFX en tarjetas de landing
    document.querySelectorAll('[data-sfx="menu"]').forEach((el) => {
      el.addEventListener('click', () => this.audio.playMenuClick());
    });

    // Modal Servicios
    const svcModal = document.getElementById('servicesModal');
    document.getElementById('btnOpenServices')?.addEventListener('click', () => {
      this.audio.playMenuClick();
      svcModal?.classList.add('active');
    });
    document.getElementById('btnCloseServices')?.addEventListener('click', () => {
      this.audio.playMenuClick();
      svcModal?.classList.remove('active');
    });
    svcModal?.addEventListener('click', (e) => {
      if (e.target === svcModal) svcModal.classList.remove('active');
    });

    // Botón principal 🏎️ JUGAR
    document.getElementById('btnOpenGame')?.addEventListener('click', () => {
      this.audio.playMenuClick();
      this.audio.unlock();
      this.openGameHub();
    });

    // Horarios en vivo (Buenos Aires UTC-3)
    this._updateOpenStatus();
    setInterval(() => this._updateOpenStatus(), 60000);

    // Fondo parallax animado
    this._startTrackBackground();
  }

  _updateOpenStatus() {
    const badge = document.getElementById('statusBadge');
    const rowMon = document.getElementById('row-mon-sat');
    const rowSun = document.getElementById('row-sun');
    if (!badge) return;
    try {
      const now = new Date();
      const arg = new Date(now.toLocaleString('en-US', { timeZone: 'America/Argentina/Buenos_Aires' }));
      const day = arg.getDay();
      const mins = arg.getHours() * 60 + arg.getMinutes();
      const isSun = day === 0;
      const open = isSun ? (mins >= 600 && mins < 900) : (mins >= 540 && mins < 1080);
      rowMon?.classList.toggle('active-day', !isSun);
      rowSun?.classList.toggle('active-day', isSun);
      badge.textContent = open ? 'ABIERTO AHORA' : 'CERRADO';
      badge.className = `hud-badge ${open ? 'green' : 'red'}`;
    } catch (_) {
      badge.textContent = '09:00 - 18:00';
    }
  }

  _startTrackBackground() {
    const canvas = document.getElementById('speedTrackCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const livery = document.getElementById('parallaxLivery');
    let w = 0, h = 0;
    const resize = () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const streaks = Array.from({ length: 24 }, (_, i) => ({
      x: Math.random() * 1400, y: Math.random() * 900,
      len: 80 + Math.random() * 140, spd: 1.5 + Math.random() * 3.5,
      gold: i % 3 === 0
    }));

    const tick = (t) => {
      if (document.body.classList.contains('game-open')) {
        requestAnimationFrame(tick);
        return;
      }
      ctx.clearRect(0, 0, w, h);
      const isLight = document.body.classList.contains('light-mode');
      streaks.forEach((s) => {
        s.x += s.spd;
        if (s.x - s.len > w) { s.x = -s.len; s.y = Math.random() * h; }
        ctx.strokeStyle = s.gold
          ? (isLight ? 'rgba(198,132,0,0.22)' : 'rgba(255,199,0,0.26)')
          : (isLight ? 'rgba(217,4,41,0.12)' : 'rgba(229,56,59,0.16)');
        ctx.lineWidth = s.gold ? 2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(s.x - s.len, s.y + s.len * 0.28);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
      });
      if (livery) livery.style.transform = `rotate(-26deg) translateY(${Math.sin(t * 0.0003) * 18}px)`;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ==================== HUB DEL JUEGO (CAMPAÑA / GARAJE / TALLER) ==================== */
  _initGameHub() {
    document.querySelectorAll('.bc-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.play('ui');
        const tab = btn.dataset.tab;
        document.querySelectorAll('.bc-tab').forEach((b) => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.bc-tab-pane').forEach((p) => p.classList.remove('active'));
        const map = { campaign: 'bcTabCampaign', garage: 'bcTabGarage', shop: 'bcTabShop', stats: 'bcTabStats' };
        document.getElementById(map[tab])?.classList.add('active');
        this.renderHub();
      });
    });

    document.getElementById('bcHubCloseBtn')?.addEventListener('click', () => {
      this.audio.play('ui');
      this.closeAllToLanding();
    });

    document.getElementById('bcLaunchBtn')?.addEventListener('click', () => {
      this.audio.play('ui');
      const ev = ALL_EVENTS.find((e) => e.id === this.selectedEventId) || ALL_EVENTS[0];
      document.getElementById('bcHubModal')?.classList.remove('active');
      document.getElementById('bcResultModal')?.classList.remove('active');
      this.engine.startEvent(ev, { withTutorial: false });
    });

    document.getElementById('bcLaunchTutBtn')?.addEventListener('click', () => {
      this.audio.play('ui');
      const ev = ALL_EVENTS[0];
      document.getElementById('bcHubModal')?.classList.remove('active');
      this.engine.startEvent(ev, { withTutorial: true });
    });

    document.getElementById('bcResetSaveBtn')?.addEventListener('click', () => {
      if (confirm('¿Reiniciar créditos, autos, mejoras y copas completadas?')) {
        SaveSystem.reset();
        this.selectedCupIdx = 0;
        this.selectedEventId = ALL_EVENTS[0].id;
        this.audio.play('ui');
        this.renderHub();
      }
    });
  }

  _initGameHudControls() {
    const camBtn = document.getElementById('bcCamBtn');
    const camPop = document.getElementById('bcCamPopover');
    camBtn?.addEventListener('click', () => {
      this.audio.play('ui');
      camPop?.classList.toggle('is-hidden');
    });
    document.querySelectorAll('.bc-cam-opt').forEach((opt) => {
      opt.addEventListener('click', () => {
        this.audio.play('ui');
        this.engine.setCamera(opt.dataset.cam);
        camPop?.classList.add('is-hidden');
      });
    });

    document.getElementById('bcTutBtn')?.addEventListener('click', () => {
      this.audio.play('ui');
      this.engine.startTutorial();
    });

    const sfxBtn = document.getElementById('bcSfxBtn');
    sfxBtn?.addEventListener('click', () => {
      const next = !this.audio.sfxOn;
      this.audio.setSfxOn(next);
      sfxBtn.textContent = next ? '🔊' : '🔇';
    });

    document.getElementById('bcGarageBtn')?.addEventListener('click', () => {
      this.audio.play('ui');
      this.engine.togglePause();
    });

    document.getElementById('bcExitBtn')?.addEventListener('click', () => {
      this.audio.play('ui');
      this.engine.exitToLanding();
    });

    document.getElementById('bcItemSlot')?.addEventListener('click', () => this.engine.useItem());

    document.getElementById('bcMinimapExpandBtn')?.addEventListener('click', () => {
      this.audio.play('ui');
      document.getElementById('bcMinimapWrap')?.classList.toggle('expanded');
    });
  }

  _initResultModal() {
    document.getElementById('bcNextEventBtn')?.addEventListener('click', () => {
      this.audio.play('ui');
      this._stopLedBanner();
      const idx = ALL_EVENTS.findIndex((e) => e.id === this.lastResultEventId);
      const nextEv = ALL_EVENTS[(idx + 1) % ALL_EVENTS.length];
      this.selectedCupIdx = nextEv.cup;
      this.selectedEventId = nextEv.id;
      document.getElementById('bcResultModal')?.classList.remove('active');
      this.engine.startEvent(nextEv, { withTutorial: false });
    });

    document.getElementById('bcRetryEventBtn')?.addEventListener('click', () => {
      this.audio.play('ui');
      this._stopLedBanner();
      const ev = ALL_EVENTS.find((e) => e.id === this.lastResultEventId) || ALL_EVENTS[0];
      document.getElementById('bcResultModal')?.classList.remove('active');
      this.engine.startEvent(ev, { withTutorial: false });
    });

    document.getElementById('bcResHubBtn')?.addEventListener('click', () => {
      this.audio.play('ui');
      this._stopLedBanner();
      document.getElementById('bcResultModal')?.classList.remove('active');
      this.openGameHub();
    });

    document.getElementById('bcResExitBtn')?.addEventListener('click', () => {
      this.audio.play('ui');
      this._stopLedBanner();
      this.engine.exitToLanding();
    });
  }

  openGameHub() {
    document.body.classList.add('game-open');
    document.getElementById('race3DOverlay')?.classList.add('active');
    document.getElementById('bcHubModal')?.classList.add('active');
    document.getElementById('bcResultModal')?.classList.remove('active');
    this.renderHub();
  }

  closeAllToLanding() {
    this._stopLedBanner();
    document.body.classList.remove('game-open');
    document.getElementById('race3DOverlay')?.classList.remove('active');
    document.getElementById('bcHubModal')?.classList.remove('active');
    document.getElementById('bcResultModal')?.classList.remove('active');
  }

  _checkAchievements() {
    const d = SaveSystem.data;
    const s = d.stats;
    const completed = SaveSystem.getCompletedCount();
    const maxUpg = Math.max(...Object.values(d.upgrades || { a: 0 }));
    const checks = {
      first_win: s.wins >= 1,
      drift_king: s.totalDrifts >= 3,
      parry_master: s.totalParries >= 1,
      counter_x3: s.totalCounters >= 1,
      coin_hoarder: s.totalCoins >= 100,
      tuner_pro: maxUpg >= 5,
      fleet_3: d.unlockedCars.length >= 3,
      boss_slayer: s.bossWins >= 2,
      half_season: completed >= 10,
      champion: completed >= ALL_EVENTS.length
    };
    const newly = [];
    for (const ach of ACHIEVEMENTS) {
      if (checks[ach.id] && !d.achievements.includes(ach.id)) {
        d.achievements.push(ach.id);
        d.credits += ach.reward;
        newly.push(ach);
      }
    }
    if (newly.length) SaveSystem.save();
    return newly;
  }

  showResult(res) {
    this.lastResultEventId = res.event.id;
    const newly = this._checkAchievements();
    SaveSystem.save();

    document.getElementById('bcResTitle').textContent = res.won
      ? (res.event.mode === 'boss' ? '👑 ¡BOSS DERROTADO!' : '🏆 ¡OBJETIVO CUMPLIDO!')
      : '🏁 EVENTO FINALIZADO';
    document.getElementById('bcResSub').textContent = `${res.event.title} · ${TRACK_DEFS[res.event.trackIdx].name}`;
    document.getElementById('bcResPos').textContent = res.event.mode === 'drift'
      ? `${res.score} / ${res.event.targetScore}`
      : `${res.rank}° / ${res.total}`;
    document.getElementById('bcResTime').textContent = formatTime(res.time);
    document.getElementById('bcResScore').textContent = `${res.score} · ${res.grade}`;
    document.getElementById('bcResReward').textContent = `+₡ ${res.reward}`;

    const unlockBox = document.getElementById('bcResUnlocks');
    if (unlockBox) {
      if (newly.length) {
        const totalBonus = newly.reduce((a, b) => a + b.reward, 0);
        unlockBox.innerHTML = `🏅 LOGRO DESBLOQUEADO: ${newly.map((x) => `<strong>${x.title}</strong>`).join(' · ')} (+₡ ${totalBonus})`;
        unlockBox.classList.remove('is-hidden');
      } else {
        unlockBox.classList.add('is-hidden');
      }
    }

    document.getElementById('bcResultModal')?.classList.add('active');
    this._startLedBanner(res.won ? '¡VICTORIA BC®!' : 'FIN DE CARRERA', `${res.event.title.toUpperCase()} · +₡${res.reward}`);
  }

  _startLedBanner(headline, sub) {
    this._stopLedBanner();
    const cv = document.getElementById('bcResLedBanner');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const tex = createLedBoardTexture(headline, sub, '#FFC700');
    const t0 = performance.now();
    const draw = (now) => {
      tex.userData.paint((now - t0) * 0.001);
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(tex.image, 0, 0, cv.width, cv.height);
      this.ledRafId = requestAnimationFrame(draw);
    };
    this.ledRafId = requestAnimationFrame(draw);
  }

  _stopLedBanner() {
    if (this.ledRafId) { cancelAnimationFrame(this.ledRafId); this.ledRafId = null; }
  }

  renderHub() {
    const d = SaveSystem.data;
    const completed = SaveSystem.getCompletedCount();
    const pct = Math.round((completed / ALL_EVENTS.length) * 100);

    document.getElementById('bcCreditsBadge').textContent = `₡ ${d.credits.toLocaleString('es-AR')}`;
    document.getElementById('bcCreditsShop').textContent = `₡ ${d.credits.toLocaleString('es-AR')}`;
    document.getElementById('bcTrophiesBadge').textContent = `🏆 ${completed}/${ALL_EVENTS.length}`;
    document.getElementById('bcCampaignPct').textContent = `${pct}% (${completed}/${ALL_EVENTS.length})`;
    document.getElementById('bcCampaignProgress').style.width = `${pct}%`;

    // --- TAB 1: CAMPAÑA ---
    const cupGrid = document.getElementById('bcCupGrid');
    if (cupGrid) {
      cupGrid.innerHTML = CUPS.map((cup, i) => {
        const unlocked = SaveSystem.isCupUnlocked(i);
        const done = cup.events.filter((e) => d.events[e.id]?.completed).length;
        return `
          <button type="button" class="bc-cup-card ${i === this.selectedCupIdx ? 'selected' : ''} ${unlocked ? '' : 'locked'}" data-cup="${i}">
            <span class="bc-cup-title">${unlocked ? '' : '🔒 '}${cup.name}</span>
            <span class="bc-cup-meta">${cup.badge} · ${done}/${cup.events.length} listos${unlocked ? '' : ` (req. ${cup.unlockReq})`}</span>
          </button>`;
      }).join('');
      cupGrid.querySelectorAll('.bc-cup-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.cup);
          if (!SaveSystem.isCupUnlocked(idx)) { this.audio.play('bump'); return; }
          this.audio.play('ui');
          this.selectedCupIdx = idx;
          this.selectedEventId = CUPS[idx].events[0].id;
          this.renderHub();
        });
      });
    }

    const evList = document.getElementById('bcEventList');
    const cup = CUPS[this.selectedCupIdx] || CUPS[0];
    if (evList && cup) {
      evList.innerHTML = cup.events.map((ev) => {
        const st = d.events[ev.id];
        const done = Boolean(st?.completed);
        return `
          <button type="button" class="bc-event-card ${ev.id === this.selectedEventId ? 'selected' : ''} ${done ? 'done' : ''}" data-ev="${ev.id}">
            <div class="bc-event-info">
              <span class="bc-event-name">${done ? '✅ ' : ''}${ev.title}</span>
              <span class="bc-event-desc">${ev.desc}</span>
            </div>
            <div class="bc-event-right">
              <span style="color:#FFC700;font-weight:800;">₡ ${ev.reward}</span>
              <span>${st ? `Grado ${st.grade} · #${st.bestPos}` : ev.mode.toUpperCase()}</span>
            </div>
          </button>`;
      }).join('');
      evList.querySelectorAll('.bc-event-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.audio.play('ui');
          this.selectedEventId = btn.dataset.ev;
          this.renderHub();
        });
      });
    }

    // --- TAB 2: GARAJE ---
    const carGrid = document.getElementById('bcCarGrid');
    if (carGrid) {
      carGrid.innerHTML = CAR_MODELS.map((car) => {
        const owned = d.unlockedCars.includes(car.id);
        const sel = d.selectedCar === car.id;
        return `
          <button type="button" class="bc-car-card ${sel ? 'selected' : ''} ${owned ? '' : 'locked'}" data-car="${car.id}">
            <div class="bc-car-top">
              <span class="bc-car-name">${car.name}</span>
              <span class="hud-badge ${owned ? 'green' : ''}">${owned ? (sel ? 'EQUIPADO' : 'TUYO') : `₡ ${car.cost}`}</span>
            </div>
            <span class="bc-car-desc">${car.desc}</span>
          </button>`;
      }).join('');
      carGrid.querySelectorAll('.bc-car-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.car;
          const car = CAR_MODELS.find((c) => c.id === id);
          if (!car) return;
          if (d.unlockedCars.includes(id)) {
            d.selectedCar = id; this.audio.play('ui'); SaveSystem.save(); this.renderHub();
          } else if (d.credits >= car.cost) {
            d.credits -= car.cost;
            d.unlockedCars.push(id);
            d.selectedCar = id;
            this.audio.play('buy');
            this._checkAchievements();
            SaveSystem.save();
            this.renderHub();
          } else {
            this.audio.play('bump');
          }
        });
      });
    }

    const livRow = document.getElementById('bcLiveryRow');
    if (livRow) {
      livRow.innerHTML = Object.values(LIVERIES).map((l) => `
        <button type="button" class="bc-liv-btn ${d.selectedLivery === l.id ? 'selected' : ''}" data-liv="${l.id}">
          <span class="bc-swatch" style="background:${l.swatch};"></span>${l.name}
        </button>`).join('');
      livRow.querySelectorAll('.bc-liv-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          d.selectedLivery = btn.dataset.liv;
          this.audio.play('ui'); SaveSystem.save(); this.renderHub();
        });
      });
    }

    const stBox = document.getElementById('bcSelectedCarStats');
    if (stBox) {
      const eff = SaveSystem.getEffectiveCarStats();
      const bar = (lbl, val, max) => `
        <div class="bc-stat-meter">
          <span>${lbl}</span>
          <div class="bc-stat-track"><div class="bc-stat-fill" style="width:${Math.min(100, Math.round((val / max) * 100))}%"></div></div>
        </div>`;
      stBox.innerHTML =
        bar(`VEL. MÁX (${Math.round(eff.maxSpd * 2.18)} KM/H)`, eff.maxSpd, 155) +
        bar('ACELERACIÓN', eff.accel, 95) +
        bar('TURBO / BLUE FIRE', eff.turboBonus, 72) +
        bar('MANEJO & ESTABILIDAD', (eff.handling + eff.stability) * 0.5, 1.85);
    }

    // --- TAB 3: TALLER ---
    const upgGrid = document.getElementById('bcUpgradeGrid');
    if (upgGrid) {
      upgGrid.innerHTML = UPGRADES.map((u) => {
        const lvl = d.upgrades[u.id] || 0;
        const max = lvl >= u.maxLevel;
        const cost = u.baseCost + lvl * u.stepCost;
        const pips = Array.from({ length: u.maxLevel }, (_, k) => `<span class="bc-upg-pip ${k < lvl ? 'on' : ''}"></span>`).join('');
        return `
          <div class="bc-upg-card">
            <div class="bc-upg-head"><span>${u.icon} ${u.name}</span><span>NV. ${lvl}/${u.maxLevel}</span></div>
            <div class="bc-upg-pips">${pips}</div>
            <span style="font-size:0.75rem;color:#CBD5E1;">${u.desc}</span>
            <button type="button" class="bc-upg-btn" data-upg="${u.id}" ${max || d.credits < cost ? 'disabled' : ''}>
              ${max ? 'MÁXIMO ALCANZADO' : `MEJORAR · ₡ ${cost}`}
            </button>
          </div>`;
      }).join('');
      upgGrid.querySelectorAll('.bc-upg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const u = UPGRADES.find((x) => x.id === btn.dataset.upg);
          if (!u) return;
          const lvl = d.upgrades[u.id] || 0;
          const cost = u.baseCost + lvl * u.stepCost;
          if (lvl < u.maxLevel && d.credits >= cost) {
            d.credits -= cost;
            d.upgrades[u.id] = lvl + 1;
            this.audio.play('buy');
            this._checkAchievements();
            SaveSystem.save();
            this.renderHub();
          }
        });
      });
    }

    // --- TAB 4: RÉCORDS Y LOGROS ---
    const statsGrid = document.getElementById('bcStatsGrid');
    if (statsGrid) {
      const s = d.stats;
      const mins = Math.floor((s.playTimeSec || 0) / 60);
      statsGrid.innerHTML = [
        ['Tiempo en pista', `${mins} min`],
        ['Victorias', s.wins],
        ['Bosses vencidos', s.bossWins],
        ['Monedas totales', s.totalCoins],
        ['Blue Fire ×3', s.totalDrifts],
        ['Esquives Slow-Mo', s.totalParries]
      ].map(([k, v]) => `<div class="bc-kpi"><span class="k">${k}</span><span class="v tabular-nums">${v}</span></div>`).join('');
    }
    const achList = document.getElementById('bcAchievementsList');
    if (achList) {
      achList.innerHTML = ACHIEVEMENTS.map((a) => {
        const ok = d.achievements.includes(a.id);
        return `
          <div class="bc-ach-item ${ok ? 'unlocked' : ''}">
            <div><strong>${ok ? '🏅 ' : '🔒 '}${a.title}</strong><span>${a.desc}</span></div>
            <span class="hud-badge ${ok ? 'green' : ''}">${ok ? 'LISTO' : `+₡ ${a.reward}`}</span>
          </div>`;
      }).join('');
    }
  }
}