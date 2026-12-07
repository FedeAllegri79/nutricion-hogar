// Ingestas de referencia de nutrientes. Fuente principal: NASEM, DRI Summary Tables 2019 (App. J del informe de
// sodio y potasio), entregadas por el hilo de ciencia en data/referencias.json (decisión de Fede: NASEM manda).
//   { "fuente": "...", "valores": [ { "nut", "sexo", "edadMin", "edadMax", "dieta": "todas"|…, "tipo": "RDA"|"AI"|"UL"|"CDRR",
//       "valor", "unidad", "cita", "nota" } ] }
// CDRR (sodio): ingesta para reducir el riesgo de enfermedad crónica: "reducir si supera", no es un UL.
// Solo se usan los valores cuya unidad coincide con la de nutrientes.js (agua en L y cloruro en g quedan afuera).
import { NUT } from './nutrientes.js';

let DATA = { fuente: null, valores: [] };
export async function cargarReferencias() {
  try { const r = await fetch('data/referencias.json', { cache: 'no-cache' }); if (r.ok) DATA = await r.json(); } catch { /* sin conexión: se queda vacío */ }
  return DATA;
}
export const setReferencias = (d) => { DATA = d; }; // para pruebas
export const listo = () => DATA.valores.length > 0;
export const fuente = () => DATA.fuente;

/** Valores de referencia que aplican a un perfil para un nutriente: { RDA, AI, UL, CDRR, … } con su cita y nota. */
export function referencia(nutId, perfil, edad) {
  if (!perfil?.sexo || edad == null) return {};
  const out = {};
  for (const v of DATA.valores) {
    if (v.nut !== nutId || (v.sexo && v.sexo !== perfil.sexo)) continue;
    if (edad < (v.edadMin ?? 0) || edad > (v.edadMax ?? 200)) continue;
    if (v.dieta && v.dieta !== 'todas' && v.dieta !== perfil.dieta) continue;
    if (NUT[nutId] && v.unidad !== NUT[nutId].u) continue;
    // Si hay dos UL (uno total y otro con nota de fracción), se queda el que trae la nota: es el que dice a qué se aplica.
    if (out[v.tipo] && !v.nota) continue;
    out[v.tipo] = v;
  }
  return out;
}

/** A qué fracción se aplica un UL según su nota: 'suplemento' (formas sintéticas, agentes farmacológicos),
 *  'preformada' (vitamina A: la app no separa esa fracción) o 'total'. */
export function fraccionUL(v) {
  const n = String(v?.nota || '').toLowerCase();
  if (/preformad/.test(n)) return 'preformada';
  if (/sint[eé]tic|farmacol|suplement/.test(n)) return 'suplemento';
  return 'total';
}
