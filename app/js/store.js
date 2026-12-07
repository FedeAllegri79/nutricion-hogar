// Estado de la app, persistencia en IndexedDB y fusión por registro (para sincronizar dos teléfonos).
// Misma arquitectura que finanzas-hogar: cada registro lleva id, updatedAt (reloj híbrido), by y, si se borró, deleted.
import { uid } from './util.js';
import { intensidad, metaEnergia } from './energia.js';

export const COLLS = [
  'perfiles',     // id = 'fede' | 'april': sexo, nacimiento, altura_m, dieta, objetivo
  'alimentos',    // composición por 100 g (n: {nutriente: valor}), fuente y porciones caseras
  'recetas',      // ingredientes en gramos y peso final cocido
  'registros',    // lo que comió cada uno: persona, fecha, comida, alimento o receta, gramos
  'suplementos',  // por persona: nutrientes por dosis y si se toma todos los días
  'tomas',        // toma de suplemento de un día; id = '<suplemento>_<fecha>'
  'actividades',  // sesiones de ejercicio (manual o importadas de Garmin / Apple Salud)
  'plan',         // plan semanal de ejercicio: día, hora, actividad, plantilla de fuerza, autónoma o depende de otros, alternativa
  'plantillas',   // sesiones de fuerza (A/B/C): ejercicios con series, reps o segundos, kg, descanso y regla de progresión
  'mediciones',   // peso, % de grasa, cintura (manual o balanza)
  'habitos',      // agua, pasos, sueño, alcohol por persona y día; id = '<persona>_<fecha>'
  'metas',        // metas propias que suman puntos (nutriente en rango, sesiones por semana, hábitos)
  'desafios',     // desafíos semanales entre los dos
  'analisis',     // análisis de sangre: marcador, valor, unidad, rango del laboratorio
  'menu',         // menú planeado: persona, fecha, comida, alimento o receta, gramos; compartido = mismo grupo
  'semanas',      // semanas tipo reutilizables (ítems por día de la semana)
  'compras',      // tildes y agregados a mano de la lista de compras; id = '<lunes>_<alimento>'
];

export const DEFAULT_CONFIG = {
  id: 'config',
  updatedAt: 0,
  personas: { fede: 'Fede', april: 'April' },
  fdcKey: '',            // API key de USDA FoodData Central (si falta se usa DEMO_KEY, con límite bajo)
  umbralRacha: 0.8,      // cumplimiento diario mínimo para sumar a la racha
};

export function emptyState() {
  const s = { v: 1, config: { ...DEFAULT_CONFIG }, cache: { fdc: {} } };
  for (const c of COLLS) s[c] = [];
  return s;
}

export let state = emptyState();
/** Se incrementa con cada cambio (para invalidar cachés de cálculo). */
export let rev = 0;
/* Reloj híbrido: nunca menor que lo ya visto, así un teléfono con la hora atrasada no pierde siempre. */
function now() {
  const seen = Number(localStorage.getItem('nut.clock')) || 0;
  const t = Math.max(Date.now(), seen + 1);
  localStorage.setItem('nut.clock', t);
  return t;
}
function see(t) { if ((t || 0) > (Number(localStorage.getItem('nut.clock')) || 0)) localStorage.setItem('nut.clock', t); }
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
const emit = (why) => { rev++; listeners.forEach((fn) => fn(why)); };

/* ---------- Lectura ---------- */
export const live = (coll) => state[coll].filter((r) => !r.deleted);
export const byId = (coll, id) => state[coll].find((r) => r.id === id && !r.deleted);
export const P = (id) => state.config.personas[id] || (id === 'ambos' ? 'Los dos' : id);
export const PERSONAS = ['fede', 'april'];

/* ---------- Escritura ---------- */
let deviceId = localStorage.getItem('nut.device') || uid();
localStorage.setItem('nut.device', deviceId);
export const whoAmI = () => localStorage.getItem('nut.yo') || 'fede';

export function upsert(coll, rec) {
  const r = { ...rec, id: rec.id || uid(), updatedAt: now(), by: whoAmI() };
  const i = state[coll].findIndex((x) => x.id === r.id);
  if (i >= 0) state[coll][i] = r; else state[coll].push(r);
  persist();
  emit({ coll, id: r.id });
  return r;
}
export function remove(coll, id) {
  const i = state[coll].findIndex((x) => x.id === id);
  if (i < 0) return;
  state[coll][i] = { id, deleted: true, updatedAt: now(), by: whoAmI() };
  persist();
  emit({ coll, id, deleted: true });
}
export function setConfig(patch) {
  const t = now();
  const ts = { ...(state.config._ts || {}) };
  for (const k of Object.keys(patch)) ts[k] = t;
  state.config = { ...state.config, ...patch, _ts: ts, updatedAt: t };
  persist();
  emit({ coll: 'config' });
}
export function setCache(patch) {
  state.cache = { ...state.cache, ...patch };
  rev++;
  persist(false);
}

/* ---------- Fusión (sync) ----------
   Regla: por cada registro gana el updatedAt más alto. Las bajas son "lápidas" (deleted:true),
   así una baja en un teléfono no reaparece al sincronizar con el otro. */
const RESERVED = new Set(['v', 'config', 'cache', ...COLLS]);
export function mergeStates(local, remote) {
  const out = { ...local };
  for (const c of COLLS) {
    const map = new Map();
    for (const r of local[c] || []) map.set(r.id, r);
    for (const r of remote[c] || []) {
      see(r.updatedAt);
      const cur = map.get(r.id);
      let win = !cur || (r.updatedAt || 0) > (cur.updatedAt || 0) ? r : cur;
      map.set(r.id, win);
    }
    out[c] = [...map.values()];
  }
  // Config: cada clave gana por su propia marca de tiempo
  const lc = { ...DEFAULT_CONFIG, ...(local.config || {}) }, rc = { ...DEFAULT_CONFIG, ...(remote.config || {}) };
  const lts = lc._ts || {}, rts = rc._ts || {};
  const cfg = { ...lc }, ts = { ...lts };
  for (const k of new Set([...Object.keys(lc), ...Object.keys(rc)])) {
    if (k === '_ts' || k === 'updatedAt') continue;
    const tl = lts[k] ?? lc.updatedAt ?? 0, tr = rts[k] ?? rc.updatedAt ?? 0;
    if (tr > tl && k in rc) { cfg[k] = rc[k]; ts[k] = tr; }
  }
  cfg._ts = ts; cfg.updatedAt = Math.max(lc.updatedAt || 0, rc.updatedAt || 0);
  see(cfg.updatedAt);
  out.config = cfg;
  // Claves que esta versión no conoce (de una versión más nueva de la app): se conservan
  for (const k of Object.keys(remote)) if (!RESERVED.has(k) && !(k in out)) out[k] = remote[k];
  return out;
}
export function syncPayload() {
  const p = { v: 1, config: state.config };
  for (const k of Object.keys(state)) if (!RESERVED.has(k)) p[k] = state[k];
  // Orden estable por id: el mismo contenido produce el mismo JSON en los dos teléfonos
  for (const c of COLLS) p[c] = [...state[c]].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return p;
}
export function applyMerged(remote) {
  const before = JSON.stringify(syncPayload());
  state = { ...mergeStates(state, remote), cache: state.cache };
  const changed = before !== JSON.stringify(syncPayload());
  persist(false);
  if (changed) emit({ coll: '*', sync: true });
  return changed;
}
export function replaceState(s) {
  const base = emptyState();
  state = { ...base, ...s, config: { ...DEFAULT_CONFIG, ...(s.config || {}) }, cache: { ...base.cache, ...(s.cache || {}) } };
  for (const c of COLLS) state[c] ||= [];
  persist();
  emit({ coll: '*' });
}

/* ---------- IndexedDB ---------- */
const DB = 'nutricion-hogar', STORE = 'kv';
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export async function idbSet(key, val) {
  const db = await idb();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(val, key);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}
export async function idbGet(key) {
  const db = await idb();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, 'readonly');
    const q = tx.objectStore(STORE).get(key);
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}

let saveTimer, dirtyListeners = new Set();
export const onLocalEdit = (fn) => dirtyListeners.add(fn);
function persist(userEdit = true) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => idbSet('state', JSON.parse(JSON.stringify(state))).catch((e) => console.error('IDB', e)), 150);
  if (userEdit) dirtyListeners.forEach((fn) => fn());
}
export async function load() {
  try {
    const s = await idbGet('state');
    if (s) {
      const base = emptyState();
      state = { ...base, ...s, config: { ...DEFAULT_CONFIG, ...s.config }, cache: { ...base.cache, ...(s.cache || {}) } };
      for (const c of COLLS) state[c] ||= [];
    }
  } catch (e) { console.error('No se pudo leer IndexedDB', e); }
  rev++;
  return state;
}

/** Todas las colecciones sin lápidas, en la forma que espera calc.js. Se recalcula solo si hubo cambios. */
let dbCache = null, dbRev = -1;
export function db() {
  if (dbRev !== rev || !dbCache) { dbCache = Object.fromEntries(COLLS.map((c) => [c, live(c)])); dbCache.intensidad = intensidad; dbCache.metaEnergia = metaEnergia; dbRev = rev; }
  return dbCache;
}
