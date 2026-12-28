/**
 * js/main.js — Arranque determinista de BLACK CENTER® + Gran Premio 3D
 */

import { SaveSystem } from './config.js';
import { AudioEngine } from './audio.js';
import { BlackCenterGameEngine } from './engine.js';
import { UIController } from './ui.js';

function boot() {
  SaveSystem.load();

  const audio = new AudioEngine();
  let ui = null;

  const engine = new BlackCenterGameEngine(audio, {
    onFinish: (result) => ui?.showResult(result),
    onOpenHub: () => ui?.openGameHub(),
    onExitToLanding: () => ui?.closeAllToLanding()
  });

  ui = new UIController(audio, engine);

  // Cerrar popover de cámara si hacés click afuera
  document.addEventListener('click', (e) => {
    const wrap = document.querySelector('.bc-cam-wrap');
    const pop = document.getElementById('bcCamPopover');
    if (wrap && pop && !wrap.contains(e.target)) {
      pop.classList.add('is-hidden');
    }
  });

  // Exponer helpers opcionales para depuración en consola
  window.__BLACK_CENTER__ = { engine, ui, audio, save: SaveSystem };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}