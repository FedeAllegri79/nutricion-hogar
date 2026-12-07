// INTERFAZ PENDIENTE — Ingestas de referencia de nutrientes (requerimiento promedio, ingesta recomendada, ingesta adecuada,
// nivel máximo tolerable), por sexo, edad y dieta. Las carga el hilo de ciencia desde DRI (NASEM), EFSA y OMS/FAO,
// con la cita completa de cada valor, en data/referencias.json:
//   { "fuente": "...", "valores": [ { "nut": "fe", "sexo": "f", "edadMin": 19, "edadMax": 50, "dieta": "ovolacto",
//       "tipo": "RDA"|"AI"|"EAR"|"UL"|"PRI", "valor": 0, "unidad": "mg", "cita": "…" } ] }
// Mientras el archivo esté vacío la app no muestra porcentajes de referencia, solo las metas personales.
let DATA = { fuente: null, valores: [] };
export async function cargarReferencias() {
  try { const r = await fetch('data/referencias.json', { cache: 'no-cache' }); if (r.ok) DATA = await r.json(); } catch { /* sin conexión: se queda vacío */ }
  return DATA;
}
export const listo = () => DATA.valores.length > 0;

/** Valores de referencia que aplican a un perfil para un nutriente: { RDA, AI, EAR, UL, PRI } con su cita. */
export function referencia(nutId, perfil, edad) {
  if (!perfil || edad == null) return {};
  const out = {};
  for (const v of DATA.valores) {
    if (v.nut !== nutId || (v.sexo && v.sexo !== perfil.sexo)) continue;
    if (edad < (v.edadMin ?? 0) || edad > (v.edadMax ?? 200)) continue;
    if (v.dieta && v.dieta !== perfil.dieta) continue;
    out[v.tipo] = v;
  }
  return out;
}
