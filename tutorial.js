/**
 * js/tutorial.js — Tutorial Interactivo Paso a Paso (adaptado de 3d flighter.txt)
 * Detecta automáticamente si usás teclado, pantalla táctil o joystick (PS/Xbox).
 */

const STEPS = [
  {
    id: 'steer',
    group: 'CONDUCCIÓN',
    title: 'Girar y Trazar',
    how: {
      k: 'Usá A / D o ← / → para doblar sobre la pista.',
      t: 'Tocá los botones ◀ IZQ / DER ▶ a la izquierda.',
      p: 'Mové el stick izquierdo para trazar la curva.'
    },
    hint: 'Mantené el giro un instante para completar el paso.',
    check: (st) => Math.min(1, st.steerSec / 0.85)
  },
  {
    id: 'hop',
    group: 'AGILIDAD',
    title: 'Salto Rápido (Hop)',
    how: {
      k: 'Apretá ESPACIO para hacer un salto corto.',
      t: 'Tocá el botón DRIFT (azul) para saltar.',
      p: 'Apretá A / ✕ o R1 para hacer un salto.'
    },
    hint: 'El salto también te sirve para esquivar misiles y aceite.',
    check: (st) => (st.hops >= 1 ? 1 : 0)
  },
  {
    id: 'drift',
    group: 'VELOCIDAD',
    title: 'Derrape + Turbo',
    how: {
      k: 'Mantené ESPACIO mientras doblás y soltá o tocá SHIFT para activar el Turbo.',
      t: 'Mantené DRIFT mientras doblás y tocá TURBO.',
      p: 'Mantené R1 en curva y soltá / tocá R2+L1 para el Turbo.'
    },
    hint: 'Llegar a la zona roja ×3 dispara el BLUE FIRE azul.',
    check: (st) => (st.turbos >= 1 ? 1 : Math.min(0.85, st.driftCharge))
  },
  {
    id: 'item',
    group: 'PODERES',
    title: 'Usar un Poder',
    how: {
      k: 'Agarrá una caja (?) y apretá E o ENTER para lanzar.',
      t: 'Agarrá una caja (?) y tocá el botón verde PODER.',
      p: 'Agarrá una caja (?) y apretá B / ○.'
    },
    hint: 'Te damos un Misil de prueba para que lo pruebes ahora.',
    onEnter: (ctx) => { if (ctx && ctx.grantDemoItem) ctx.grantDemoItem('missile'); },
    check: (st) => (st.items >= 1 ? 1 : 0)
  },
  {
    id: 'camera',
    group: 'CÁMARA',
    title: 'Elegir tu Ángulo',
    how: {
      k: 'Apretá C para rotar entre Chase, Director, Capó y Aérea.',
      t: 'Tocá el botón de Cámara arriba a la derecha.',
      p: 'Apretá Y / △ para cambiar de cámara.'
    },
    hint: 'La vista Director usa planos cinematográficos automáticos.',
    check: (st) => (st.cams >= 1 ? 1 : 0)
  },
  {
    id: 'parry',
    group: 'COMBATE',
    title: 'Esquive Slow-Mo ×3',
    how: {
      k: '¡Te lanzamos un misil de práctica! Cuando suene la alerta, apretá ESPACIO para esquivar en cámara lenta.',
      t: 'Cuando suene la alerta roja, tocá DRIFT para esquivar y devolver ×3.',
      p: 'Cuando suene la alerta, apretá A / ✕ o R1 para esquivar y devolver ×3.'
    },
    hint: 'Al esquivar justo a tiempo activás slow-mo y triple contraataque.',
    onEnter: (ctx) => { if (ctx && ctx.spawnDemoThreat) ctx.spawnDemoThreat(); },
    check: (st) => (st.parries >= 1 ? 1 : 0)
  },
  {
    id: 'done',
    group: 'LISTO',
    title: '¡Piloto Black Center!',
    how: {
      k: 'Dominás todo el motor. Completá las 6 Copas y mejorá tu flota en el Taller.',
      t: 'Dominás todo el motor. Completá las 6 Copas y mejorá tu flota en el Taller.',
      p: 'Dominás todo el motor. Completá las 6 Copas y mejorá tu flota en el Taller.'
    },
    hint: 'Cerrando tutorial...',
    check: (st) => Math.min(1, st.doneTimer / 2.6)
  }
];

export class TutorialController {
  constructor(audio) {
    this.audio = audio;
    this.active = false;
    this.stepIdx = 0;
    this.device = 'k';
    this.ctx = null;
    this.metrics = this._emptyMetrics();
    this.el = {
      card: document.getElementById('bcTutorialCard'),
      group: document.getElementById('bcTutGroup'),
      step: document.getElementById('bcTutStep'),
      title: document.getElementById('bcTutTitle'),
      how: document.getElementById('bcTutHow'),
      hint: document.getElementById('bcTutHint'),
      fill: document.getElementById('bcTutProgress')
    };

    document.getElementById('bcTutSkipBtn')?.addEventListener('click', () => this.skipStep());
    document.getElementById('bcTutCloseBtn')?.addEventListener('click', () => this.stop());
  }

  _emptyMetrics() {
    return { steerSec: 0, hops: 0, driftCharge: 0, turbos: 0, items: 0, cams: 0, parries: 0, doneTimer: 0 };
  }

  setDevice(d) {
    if (d !== this.device && (d === 'k' || d === 't' || d === 'p')) {
      this.device = d;
      if (this.active) this._render();
    }
  }

  start(ctx = null) {
    this.ctx = ctx;
    this.metrics = this._emptyMetrics();
    this.stepIdx = 0;
    this.active = true;
    this.el.card?.classList.remove('is-hidden');
    STEPS[0].onEnter?.(this.ctx);
    this._render();
  }

  stop() {
    this.active = false;
    this.el.card?.classList.add('is-hidden');
  }

  skipStep() {
    if (!this.active) return;
    this._advance();
  }

  _advance() {
    this.stepIdx++;
    if (this.stepIdx >= STEPS.length) {
      this.stop();
      return;
    }
    this.audio?.play('chime');
    STEPS[this.stepIdx].onEnter?.(this.ctx);
    this._render();
  }

  _render() {
    const s = STEPS[this.stepIdx];
    if (!s || !this.el.card) return;
    this.el.group.textContent = `TUTORIAL · ${s.group}`;
    this.el.step.textContent = `${String(this.stepIdx + 1).padStart(2, '0')} / ${String(STEPS.length).padStart(2, '0')}`;
    this.el.title.textContent = s.title;
    this.el.how.textContent = s.how[this.device] || s.how.k;
    this.el.hint.textContent = s.hint;
    this.el.fill.style.width = '0%';
  }

  notify(kind, value = 1) {
    if (!this.active) return;
    if (kind === 'hop') this.metrics.hops += value;
    else if (kind === 'turbo') this.metrics.turbos += value;
    else if (kind === 'item') this.metrics.items += value;
    else if (kind === 'cam') this.metrics.cams += value;
    else if (kind === 'parry') this.metrics.parries += value;
  }

  update(dt, { steering = 0, driftCharge = 0 } = {}) {
    if (!this.active) return;
    const s = STEPS[this.stepIdx];
    if (!s) { this.stop(); return; }
    if (Math.abs(steering) > 0.25) this.metrics.steerSec += dt;
    this.metrics.driftCharge = driftCharge;
    if (s.id === 'done') this.metrics.doneTimer += dt;

    const prog = s.check(this.metrics);
    if (this.el.fill) this.el.fill.style.width = `${Math.round(prog * 100)}%`;
    if (prog >= 1) this._advance();
  }
}