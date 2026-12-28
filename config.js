/**
 * js/config.js — Configuración maestra, Campaña (~2h · 6 Copas · 20 Eventos),
 * 6 Autos, Taller de Mejoras, Logros, Utilidades Matemáticas y Guardado Local.
 */

export const SAVE_KEY = 'bc_gp3d_save_v1';

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth01 = (t) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
export const wrapAngle = (a) => {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
};

export function formatTime(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${mins}:${String(whole).padStart(2, '0')}.${tenths}`;
}

/** PRNG determinista Mulberry32 (cero Math.random() para pistas/texturas consistentes) */
export function createSeededRNG(seed = 0xbc1111) {
  let a = (seed >>> 0) || 0xbc1111;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ITEMS = Object.freeze([
  { id: 'missile', icon: '🚀', label: 'MISIL' },
  { id: 'mask',    icon: '⚡', label: 'NITRO+' },
  { id: 'bomb',    icon: '💣', label: 'TNT' },
  { id: 'shield',  icon: '🛡', label: 'ESCUDO' }
]);

export const LIVERIES = Object.freeze({
  obsidian: { id: 'obsidian', name: 'Obsidian', body: 0x1D2433, accent: 0xFFC700, swatch: '#FFC700' },
  ceramic:  { id: 'ceramic',  name: 'Ceramic',  body: 0xE6EDF5, accent: 0xE5383B, swatch: '#E6EDF5' },
  crimson:  { id: 'crimson',  name: 'Crimson',  body: 0xC81E27, accent: 0xFFFFFF, swatch: '#E5383B' },
  calama:   { id: 'calama',   name: 'Calama',   body: 0x0284C7, accent: 0xFFC700, swatch: '#0EA5E9' },
  emerald:  { id: 'emerald',  name: 'Emerald',  body: 0x15803D, accent: 0xFDE047, swatch: '#22C55E' },
  carbon:   { id: 'carbon',   name: 'Carbon',   body: 0x121418, accent: 0xFF6B00, swatch: '#FF6B00' }
});

export const CAR_MODELS = Object.freeze([
  {
    id: 'gt3',
    name: '01 // BLACK GT3',
    style: 'gt3',
    cost: 0,
    maxSpd: 96,
    accel: 46,
    turboBonus: 34,
    handling: 1.00,
    stability: 1.00,
    desc: 'Coupé deportivo equilibrado. Ágil en derrapes y preciso en curva.'
  },
  {
    id: 'rally',
    name: '02 // COLEGIALES RALLY',
    style: 'rally',
    cost: 1200,
    maxSpd: 94,
    accel: 54,
    turboBonus: 36,
    handling: 1.15,
    stability: 1.18,
    desc: 'Tracción total: salida explosiva, gran agarre sobre aceite y asfalto húmedo.'
  },
  {
    id: 'muscle',
    name: '03 // ELCANO MUSCLE V8',
    style: 'muscle',
    cost: 2800,
    maxSpd: 108,
    accel: 49,
    turboBonus: 42,
    handling: 0.90,
    stability: 1.10,
    desc: 'Par brutal en rectas y nitro salvaje. Demoledor en choques.'
  },
  {
    id: 'f1',
    name: '04 // M111 FORMULA',
    style: 'f1',
    cost: 5200,
    maxSpd: 112,
    accel: 60,
    turboBonus: 40,
    handling: 1.24,
    stability: 0.95,
    desc: 'Monoplaza de pista con paso por curva quirúrgico y aceleración instantánea.'
  },
  {
    id: 'hyper',
    name: '05 // BLACK HYPER',
    style: 'hyper',
    cost: 8500,
    maxSpd: 120,
    accel: 62,
    turboBonus: 46,
    handling: 1.12,
    stability: 1.08,
    desc: 'Prototipo Le Mans con aleta dorsal y Blue Fire extendido.'
  },
  {
    id: 'proto',
    name: '06 // CARBON X PROTO',
    style: 'proto',
    cost: 13500,
    maxSpd: 128,
    accel: 68,
    turboBonus: 52,
    handling: 1.26,
    stability: 1.22,
    desc: 'Máquina definitiva del Taller Black Center. Aerodinámica extrema.'
  }
]);

export const UPGRADES = Object.freeze([
  { id: 'engine',    name: 'Motor & Admisión',   icon: '⚙️', maxLevel: 5, baseCost: 450, stepCost: 520, desc: '+4% velocidad punta por nivel.' },
  { id: 'turbo',     name: 'Sistema Turbo/Nitro',icon: '🔥', maxLevel: 5, baseCost: 420, stepCost: 500, desc: '+6% potencia y duración de Turbo/Blue Fire.' },
  { id: 'tires',     name: 'Compuesto M111®',    icon: '🛞', maxLevel: 5, baseCost: 380, stepCost: 440, desc: '+5% respuesta de giro y agarre en lluvia.' },
  { id: 'chassis',   name: 'Estabilidad & Chasis',icon: '🛡', maxLevel: 5, baseCost: 400, stepCost: 480, desc: 'Menos pérdida en choques, aceite y recuperación rápida.' }
]);

/** 6 circuitos largos distintos (~5.600–6.400 u/vuelta) con puentes, túnel, agua, pasto 3D y carteles LED */
export const TRACK_DEFS = Object.freeze([
  {
    id: 'valle_lago',
    name: 'Valle & Lago',
    roadHalfW: 14.5,
    timeOfDay: 'day',
    wet: false,
    isNeon: false,
    bridgeRange: [0.22, 0.42],
    tunnelRange: null,
    waterPos: [420, -2.2, -520],
    groundColor: 0x3D6E34,
    mtnColor: 0x4E6E64,
    pts: [
      [0, 0, 0], [0, 0, -240], [120, 8, -480], [340, 22, -620],
      [640, 24, -590], [860, 14, -390], [890, 4, -110], [720, 24, 180],
      [440, 30, 310], [160, 12, 260], [-40, 3, 210]
    ]
  },
  {
    id: 'canon_tunel',
    name: 'Cañón & Túnel',
    roadHalfW: 14.0,
    timeOfDay: 'sunset',
    wet: false,
    isNeon: false,
    bridgeRange: [0.16, 0.30],
    tunnelRange: [0.58, 0.77],
    waterPos: [460, -2.5, -540],
    groundColor: 0x6F533A,
    mtnColor: 0x6E4E3D,
    pts: [
      [0, 0, 0], [0, 12, -260], [180, 34, -520], [460, 40, -560],
      [750, 26, -420], [900, 18, -140], [800, 6, 160], [520, 2, 340],
      [220, 10, 320], [-60, 4, 220]
    ]
  },
  {
    id: 'distrito_neon',
    name: 'Distrito Neón',
    roadHalfW: 14.2,
    timeOfDay: 'neon',
    wet: true,
    isNeon: true,
    bridgeRange: [0.34, 0.50],
    tunnelRange: null,
    waterPos: [420, -2.2, -520],
    groundColor: 0x0B081F,
    mtnColor: 0x1A1142,
    pts: [
      [0, 0, 0], [0, 0, -280], [220, 14, -540], [560, 22, -520],
      [840, 16, -240], [770, 6, 120], [460, 24, 340], [140, 16, 300],
      [-80, 4, 200]
    ]
  },
  {
    id: 'costa_atardecer',
    name: 'Costa Atardecer',
    roadHalfW: 14.6,
    timeOfDay: 'sunset',
    wet: true,
    isNeon: false,
    bridgeRange: [0.40, 0.62],
    tunnelRange: null,
    waterPos: [560, -2.0, -240],
    groundColor: 0x4E5B3A,
    mtnColor: 0x564A4D,
    pts: [
      [0, 0, 0], [-40, 4, -260], [100, 18, -560], [420, 16, -640],
      [760, 10, -480], [920, 16, -160], [820, 26, 200], [500, 18, 360],
      [190, 8, 290], [-70, 2, 180]
    ]
  },
  {
    id: 'parque_urbano',
    name: 'Parque Colegiales',
    roadHalfW: 13.8,
    timeOfDay: 'day',
    wet: false,
    isNeon: false,
    bridgeRange: [0.12, 0.24],
    tunnelRange: [0.48, 0.60],
    waterPos: [380, -2.4, -360],
    groundColor: 0x2F5E2B,
    mtnColor: 0x3D5C54,
    pts: [
      [0, 0, 0], [0, 0, -220], [140, 12, -380], [320, 4, -280],
      [480, 16, -540], [780, 20, -480], [860, 8, -140], [640, 14, 160],
      [400, 24, 300], [140, 8, 240], [-50, 2, 170]
    ]
  },
  {
    id: 'gran_final',
    name: 'Circuito Final BC®',
    roadHalfW: 13.6,
    timeOfDay: 'night',
    wet: true,
    isNeon: true,
    bridgeRange: [0.22, 0.36],
    tunnelRange: [0.64, 0.80],
    waterPos: [440, -2.2, -520],
    groundColor: 0x090C16,
    mtnColor: 0x161D33,
    pts: [
      [0, 0, 0], [0, 6, -290], [200, 26, -580], [520, 34, -620],
      [820, 20, -460], [940, 10, -140], [760, 28, 200], [480, 36, 390],
      [180, 18, 340], [-90, 6, 200]
    ]
  }
]);

/**
 * CAMPAÑA PROFESIONAL (~2 HORAS DE JUEGO REAL): 6 Copas × 3–4 eventos = 20 Eventos
 * Modos: 'race' | 'timetrial' | 'elimination' | 'drift' | 'boss'
 */
export const CUPS = Object.freeze([
  {
    id: 'cup_1',
    name: 'Copa Colegiales',
    unlockReq: 0,
    badge: 'INICIO',
    events: [
      { id: 'c1_e1', cup: 0, trackIdx: 0, mirror: false, mode: 'race',        laps: 3, aiSkill: 0.82, reward: 550, title: 'Apertura Valle & Lago',       desc: 'Carrera clásica · 12 autos · Día despejado' },
      { id: 'c1_e2', cup: 0, trackIdx: 4, mirror: false, mode: 'drift',       laps: 2, aiSkill: 0.82, targetScore: 1800, timeLimit: 115, reward: 620, title: 'Desafío Drift Colegiales', desc: 'Alcanzá 1.800 pts con Triple Turbo y monedas' },
      { id: 'c1_e3', cup: 0, trackIdx: 0, mirror: false, mode: 'timetrial',   laps: 2, aiSkill: 0.85, goldTime: 96,   reward: 700, title: 'Contrarreloj Valle (Ghost)', desc: 'Vencé al fantasma de referencia en menos de 1:36' }
    ]
  },
  {
    id: 'cup_2',
    name: 'Copa Lago & Puente',
    unlockReq: 2,
    badge: 'ATARD.',
    events: [
      { id: 'c2_e1', cup: 1, trackIdx: 3, mirror: false, mode: 'race',        laps: 3, aiSkill: 0.90, reward: 780, title: 'Costa Atardecer Húmeda',     desc: 'Asfalto mojado · Reflejos dorados · 12 autos' },
      { id: 'c2_e2', cup: 1, trackIdx: 4, mirror: false, mode: 'elimination', laps: 4, aiSkill: 0.90, reward: 860, title: 'Eliminación en el Parque',    desc: 'Cada vuelta cae el último. ¡No te quedes atrás!' },
      { id: 'c2_e3', cup: 1, trackIdx: 3, mirror: false, mode: 'boss',        laps: 3, aiSkill: 0.95, bossCar: 'rally', reward: 980, title: 'DUELO BOSS: Piloto M111®', desc: '1v1 intenso con misiles y contraataque slow-mo' }
    ]
  },
  {
    id: 'cup_3',
    name: 'Copa Cañón & Túnel',
    unlockReq: 5,
    badge: 'NOCHE',
    events: [
      { id: 'c3_e1', cup: 2, trackIdx: 1, mirror: false, mode: 'race',        laps: 3, aiSkill: 0.96, reward: 1020, title: 'Atardecer en el Cañón',     desc: 'Puente elevado + Túnel LED cerrado' },
      { id: 'c3_e2', cup: 2, trackIdx: 1, mirror: false, mode: 'drift',       laps: 2, aiSkill: 0.95, targetScore: 2600, timeLimit: 110, reward: 1100, title: 'Fuego en el Túnel',        desc: 'Sumá 2.600 pts encadenando Blue Fire' },
      { id: 'c3_e3', cup: 2, trackIdx: 4, mirror: false, mode: 'timetrial',   laps: 2, aiSkill: 0.98, goldTime: 90,   reward: 1180, title: 'Crono Parque Express',      desc: 'Superá al fantasma en menos de 1:30' }
    ]
  },
  {
    id: 'cup_4',
    name: 'Copa Distrito Neón',
    unlockReq: 8,
    badge: 'LLUVIA',
    events: [
      { id: 'c4_e1', cup: 3, trackIdx: 2, mirror: false, mode: 'race',        laps: 3, aiSkill: 1.02, reward: 1320, title: 'GP Distrito Neón',          desc: 'Asfalto húmedo · Arcos láser · 12 autos' },
      { id: 'c4_e2', cup: 3, trackIdx: 2, mirror: false, mode: 'elimination', laps: 4, aiSkill: 1.03, reward: 1420, title: 'Supervivencia Neón',        desc: '4 rondas de eliminación bajo lluvia' },
      { id: 'c4_e3', cup: 3, trackIdx: 2, mirror: false, mode: 'boss',        laps: 3, aiSkill: 1.06, bossCar: 'muscle', reward: 1600, title: 'DUELO BOSS: V8 Nocturno',  desc: '1v1 contra Muscle V8 con escudo y misiles' }
    ]
  },
  {
    id: 'cup_5',
    name: 'Copa Espejo (Mirror)',
    unlockReq: 11,
    badge: 'MIRROR',
    events: [
      { id: 'c5_e1', cup: 4, trackIdx: 0, mirror: true,  mode: 'race',        laps: 3, aiSkill: 1.08, reward: 1700, title: 'Valle & Lago (Inverso)',    desc: 'Pista invertida · Rivales veloces' },
      { id: 'c5_e2', cup: 4, trackIdx: 1, mirror: true,  mode: 'timetrial',   laps: 2, aiSkill: 1.08, goldTime: 86,   reward: 1850, title: 'Cañón Inverso (Ghost)',     desc: 'Rompé la barrera de 1:26 al revés' },
      { id: 'c5_e3', cup: 4, trackIdx: 3, mirror: true,  mode: 'drift',       laps: 2, aiSkill: 1.08, targetScore: 3400, timeLimit: 105, reward: 1950, title: 'Drift Espejo Costa',       desc: '3.400 pts de derrape en lluvia y espejo' },
      { id: 'c5_e4', cup: 4, trackIdx: 2, mirror: true,  mode: 'race',        laps: 3, aiSkill: 1.11, reward: 2100, title: 'Neón Inverso Master',       desc: 'Alta velocidad en sentido contrario' }
    ]
  },
  {
    id: 'cup_6',
    name: 'Gran Final Black Center',
    unlockReq: 15,
    badge: 'FINAL',
    events: [
      { id: 'c6_e1', cup: 5, trackIdx: 5, mirror: false, mode: 'race',        laps: 4, aiSkill: 1.14, reward: 2500, title: 'Resistencia Nocturna BC®',  desc: '4 vueltas intensas en el circuito final' },
      { id: 'c6_e2', cup: 5, trackIdx: 5, mirror: false, mode: 'elimination', laps: 4, aiSkill: 1.16, reward: 2800, title: 'Último en Pie — Final',     desc: 'Eliminación de élite en asfalto húmedo' },
      { id: 'c6_e3', cup: 5, trackIdx: 5, mirror: true,  mode: 'timetrial',   laps: 3, aiSkill: 1.16, goldTime: 122,  reward: 3200, title: 'Vuelta de Leyenda (Ghost)', desc: '3 vueltas espejo en menos de 2:02' },
      { id: 'c6_e4', cup: 5, trackIdx: 5, mirror: false, mode: 'boss',        laps: 4, aiSkill: 1.22, bossCar: 'proto', reward: 5000, title: '👑 GRAN BOSS: Carbon X',    desc: 'Final de temporada 1v1 contra el campeón' }
    ]
  }
]);

export const ALL_EVENTS = CUPS.flatMap((c) => c.events);

export const ACHIEVEMENTS = Object.freeze([
  { id: 'first_win',    title: 'Primera Bandera',      desc: 'Ganá tu primer evento de la campaña.',       reward: 350 },
  { id: 'drift_king',   title: 'Rey del Derrape',      desc: 'Hacé 3 Triple Turbos Blue Fire.',            reward: 450 },
  { id: 'parry_master', title: 'Reflejos de Acero',    desc: 'Esquivá un misil rival en cámara lenta.',    reward: 500 },
  { id: 'counter_x3',   title: 'Contraataque Triple',  desc: 'Lanzá un contraataque ×3 tras esquivar.',    reward: 650 },
  { id: 'coin_hoarder', title: 'Coleccionista',        desc: 'Juntá 100 monedas en total.',                reward: 400 },
  { id: 'tuner_pro',    title: 'Cliente VIP Taller',   desc: 'Llevá cualquier mejora al nivel 5.',         reward: 800 },
  { id: 'fleet_3',      title: 'Colección en Marcha',  desc: 'Desbloqueá 3 autos en tu garaje.',           reward: 600 },
  { id: 'boss_slayer',  title: 'Cazador de Bosses',    desc: 'Ganá al menos 2 duelos 1v1.',                reward: 950 },
  { id: 'half_season',  title: 'Mitad de Temporada',   desc: 'Completá 10 eventos de campaña.',            reward: 1100 },
  { id: 'champion',     title: 'Campeón Black Center', desc: 'Completá los 20 eventos de temporada.',      reward: 3000 }
]);

const DEFAULT_SAVE = () => ({
  credits: 400,
  selectedCar: 'gt3',
  selectedLivery: 'obsidian',
  unlockedCars: ['gt3'],
  upgrades: { engine: 0, turbo: 0, tires: 0, chassis: 0 },
  events: {},        // { [eventId]: { completed, bestPos, bestTime, bestScore, grade } }
  ghosts: {},        // { [eventId]: Array<[s, lane]> }
  achievements: [],
  stats: {
    racesPlayed: 0,
    wins: 0,
    bossWins: 0,
    totalCoins: 0,
    totalDrifts: 0,
    totalParries: 0,
    totalCounters: 0,
    playTimeSec: 0
  }
});

export const SaveSystem = {
  data: DEFAULT_SAVE(),

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const def = DEFAULT_SAVE();
        this.data = {
          ...def,
          ...parsed,
          upgrades: { ...def.upgrades, ...(parsed.upgrades || {}) },
          stats: { ...def.stats, ...(parsed.stats || {}) },
          events: parsed.events || {},
          ghosts: parsed.ghosts || {},
          unlockedCars: Array.isArray(parsed.unlockedCars) ? parsed.unlockedCars : ['gt3'],
          achievements: Array.isArray(parsed.achievements) ? parsed.achievements : []
        };
      }
    } catch (_) {
      this.data = DEFAULT_SAVE();
    }
    return this.data;
  },

  save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (_) {}
  },

  reset() {
    this.data = DEFAULT_SAVE();
    this.save();
    return this.data;
  },

  getCompletedCount() {
    return Object.values(this.data.events).filter((e) => e && e.completed).length;
  },

  isCupUnlocked(cupIdx) {
    const cup = CUPS[cupIdx];
    if (!cup) return false;
    return this.getCompletedCount() >= cup.unlockReq;
  },

  getEffectiveCarStats(carId = this.data.selectedCar) {
    const base = CAR_MODELS.find((c) => c.id === carId) || CAR_MODELS[0];
    const u = this.data.upgrades || { engine: 0, turbo: 0, tires: 0, chassis: 0 };
    return {
      ...base,
      maxSpd: base.maxSpd * (1 + u.engine * 0.04),
      accel: base.accel * (1 + u.engine * 0.035 + u.turbo * 0.02),
      turboBonus: base.turboBonus * (1 + u.turbo * 0.06),
      turboDurMult: 1 + u.turbo * 0.07,
      handling: base.handling * (1 + u.tires * 0.05),
      stability: base.stability * (1 + u.chassis * 0.08)
    };
  }
};