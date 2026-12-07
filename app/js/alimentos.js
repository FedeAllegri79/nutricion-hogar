// Fuentes de alimentos: USDA FoodData Central (búsqueda por nombre) y Open Food Facts (código de barras).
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

export const FUENTES = { usda: 'USDA FoodData Central', off: 'Open Food Facts (ODbL)', argenfoods: 'ARGENFOODS (UNLu)', propio: 'Cargado a mano' };
