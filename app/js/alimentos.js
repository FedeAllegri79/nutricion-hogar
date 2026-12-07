// Fuentes de alimentos: base argentina local (SARA 2 + ARGENFOODS, en español), USDA FoodData Central (respaldo,
// búsqueda por nombre en inglés) y Open Food Facts (código de barras).
// Todo se pasa a la forma interna { nombre, marca, fuente, fuenteId, n: {nutriente: valor por 100 g} }.
// SUPUESTO S-03: los campos de cada respuesta se tomaron de la documentación; verificar contra respuestas reales.
import { NUTRIENTES } from './nutrientes.js';

/* Conversión entre unidades de masa/energía de las fuentes y las de nutrientes.js */
const MASA = { g: 1, mg: 1e-3, 'µg': 1e-6, ug: 1e-6, mcg: 1e-6 };
export function convertir(valor, de, a) {
  const f = String(de || '').toLowerCase().replace('μ', 'µ'), t = String(a || '').toLowerCase();
  if (f === t) return valor;
  if (f === 'kj' && t === 'kcal') return valor / 4.184;
  if (f === 'kcal' && t === 'kj') return valor * 4.184;
  if (MASA[f] != null && MASA[t] != null) return (valor * MASA[f]) / MASA[t];
  return null; // unidad desconocida (por ej. UI de vitaminas): no se adivina
}

/* ---------- USDA FoodData Central ---------- */
const FDC = 'https://api.nal.usda.gov/fdc/v1';
/** Convierte la lista foodNutrients de FDC (forma de /foods/search o de /food/{id}) en {nutriente: valor por 100 g}. */
export function nutrientesFDC(foodNutrients = []) {
  const porNumero = new Map();
  for (const x of foodNutrients) {
    const num = String(x.nutrientNumber ?? x.nutrient?.number ?? x.number ?? '');
    const val = x.value ?? x.amount;
    const uni = x.unitName ?? x.nutrient?.unitName;
    if (num && val != null && isFinite(val)) porNumero.set(num, { val: Number(val), uni });
  }
  const n = {};
  for (const nu of NUTRIENTES) {
    for (const num of nu.fdc || []) {
      const x = porNumero.get(num);
      if (!x) continue;
      const v = convertir(x.val, x.uni, nu.u);
      if (v != null) { n[nu.id] = v; break; }
    }
  }
  return n;
}
export async function buscarFDC(q, key) {
  const u = `${FDC}/foods/search?api_key=${encodeURIComponent(key || 'DEMO_KEY')}&query=${encodeURIComponent(q)}&dataType=${encodeURIComponent('Foundation,SR Legacy')}&pageSize=25`;
  const r = await fetch(u);
  if (r.status === 429) throw new Error('USDA: se superó el límite de consultas. Cargá tu propia API key en Ajustes.');
  if (!r.ok) throw new Error(`USDA respondió ${r.status}`);
  const j = await r.json();
  return (j.foods || []).map((f) => ({ nombre: f.description, nombreOrig: f.description, marca: f.brandOwner || '', fuente: 'usda', fuenteId: String(f.fdcId), tipoDato: f.dataType, n: nutrientesFDC(f.foodNutrients) }));
}

/* ---------- Open Food Facts ---------- */
// Licencia ODbL: se guarda la atribución en cada alimento (fuente 'off') y no se redistribuye la base combinada.
export function nutrientesOFF(nm = {}) {
  const n = {};
  for (const nu of NUTRIENTES) {
    if (!nu.off) continue;
    const [k, f] = nu.off;
    const v = nm[`${k}_100g`];
    if (v != null && v !== '' && isFinite(v)) n[nu.id] = Number(v) * f;
  }
  if (n.energia == null && nm['energy_100g'] != null) n.energia = Number(nm['energy_100g']) / 4.184; // energy_100g viene en kJ
  return n;
}
export async function buscarCodigo(codigo) {
  const c = String(codigo).replace(/\D/g, '');
  if (!c) throw new Error('Código vacío');
  const r = await fetch(`https://world.openfoodfacts.org/api/v3/product/${c}?fields=code,product_name,product_name_es,brands,nutriments,serving_quantity`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Open Food Facts respondió ${r.status}`);
  const j = await r.json();
  const p = j.product;
  if (!p) return null;
  return {
    nombre: p.product_name_es || p.product_name || `Producto ${c}`, marca: p.brands || '', fuente: 'off', fuenteId: c, codigo: c,
    n: nutrientesOFF(p.nutriments), porciones: p.serving_quantity ? [{ nombre: 'porción (envase)', g: Number(p.serving_quantity) }] : [],
  };
}

export const FUENTES = { sara2: 'SARA 2 (Ministerio de Salud)', argenfoods: 'ARGENFOODS (UNLu)', usda: 'USDA FoodData Central', off: 'Open Food Facts (ODbL)', propio: 'Cargado a mano' };

/* ---------- Base argentina local: SARA 2 (Ministerio de Salud, 2022) + ARGENFOODS (UNLu, 2026) ---------- */
// data/alimentos_ar_v0.json: { meta: {fuentes, origen, sinonimos}, alimentos: [{ id, n, g, b, v: {nutriente: valor/100 g}, o: {nutriente: código de origen}, h? }] }
// Se genera con los scripts del proyecto (importar_sara2.py, construir_base.py, armar_app.py) y se verifica fila por fila contra las fuentes.
let baseAR = null;
export async function cargarAR(url = 'data/alimentos_ar_v0.json') {
  if (!baseAR) baseAR = fetch(url).then((r) => { if (!r.ok) throw new Error(`Base argentina: ${r.status}`); return r.json(); }).then(prepararAR).catch((e) => { baseAR = null; throw e; });
  return baseAR;
}
export const normTxt = (x = '') => String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
/** Agrega a cada alimento su nombre normalizado y arma el índice de sinónimos. */
export function prepararAR(j) {
  const sin = (j.meta?.sinonimos || []).map((g) => g.map(normTxt));
  return { meta: j.meta, sin, alimentos: j.alimentos.map((a) => ({ ...a, _n: ` ${normTxt(a.n)} ` })) };
}
/** Variantes de la búsqueda reemplazando cada término por sus sinónimos (bife de chorizo → bife angosto, palta → aguacate…). */
export function variantes(q, sin = []) {
  let vs = [` ${normTxt(q)} `];
  for (const g of sin) {
    const nuevas = [];
    for (const v of vs) for (const t of g) if (v.includes(` ${t} `)) for (const o of g) if (o !== t) nuevas.push(v.replace(` ${t} `, ` ${o} `));
    vs = [...new Set([...vs, ...nuevas])].slice(0, 24);
  }
  return vs.map((v) => v.trim().split(' ').filter(Boolean));
}
/** Busca en la base local. Todas las palabras (o sus sinónimos) deben aparecer en el nombre. Orden: coincidencia al inicio, palabra completa y cantidad de datos. */
export function buscarLocal(base, q, max = 40) {
  if (!base) return [];
  const vs = variantes(q, base.sin).filter((v) => v.length);
  if (!vs.length) return [];
  const out = [];
  for (const a of base.alimentos) {
    let mejor = -1;
    for (const ts of vs) {
      if (!ts.every((t) => a._n.includes(t))) continue;
      let p = 0;
      if (a._n.startsWith(` ${ts[0]}`)) p += 8;
      p += ts.filter((t) => a._n.includes(` ${t} `)).length * 10;
      p += Math.min(Object.keys(a.v).length, 35) / 2;
      if (a.b === 'ARGENFOODS' && a.g === 'carnes') p += 5; // cortes medidos en Argentina
      p -= a.n.length / 40;
      mejor = Math.max(mejor, p);
    }
    if (mejor >= 0) out.push([mejor, a]);
  }
  return out.sort((x, y) => y[0] - x[0]).slice(0, max).map(([, a]) => a);
}
/** Pasa un alimento de la base local a la forma interna de la app (se guarda en "alimentos" al elegirlo). */
export function alimentoDeAR(a, meta = {}) {
  const fuente = a.b === 'SARA 2' ? 'sara2' : 'argenfoods';
  const heredados = Object.entries(a.o || {}).filter(([, o]) => o === 'H').map(([k]) => k);
  return {
    nombre: a.n, marca: '', fuente, fuenteId: a.id, grupo: a.g, n: { ...a.v }, origen: { ...(a.o || {}) },
    ...(a.h ? { heredaDe: a.h } : {}),
    nota: heredados.length ? `${heredados.length} nutrientes heredados del promedio SARA 2 de su categoría` : '',
  };
}
/** Resumen del origen de los datos de un alimento local, para mostrar en la lista. */
export function resumenOrigen(a) {
  const c = {};
  for (const o of Object.values(a.o || {})) c[o] = (c[o] || 0) + 1;
  const tot = Object.values(c).reduce((s, x) => s + x, 0);
  const ext = (c.US || 0) + (c.UK || 0) + (c.FN || 0);
  const her = c.H || 0;
  return [`${tot} datos`, ext ? `${ext} de tablas extranjeras` : '', her ? `${her} heredados` : ''].filter(Boolean).join(' · ');
}
