// Gasto energético. Lo define el hilo "ciencia / memoria técnica" con fuentes primarias leídas.
//
// Estado:
// - gastoActividad: MET del Compendio 2024 (data/met_v0.json, entregado por el hilo de ciencia).
//     kcal/min = MET · 3,5 · peso_kg / 200 ; neta (para sumar al gasto en reposo) = (MET − 1) · 3,5 · peso_kg / 200
//     Prioridad: kcal informadas por el reloj si existen; si no, MET (criterio del hilo de ciencia, a justificar en la memoria).
// - gastoReposo y objetivoEnergia: PENDIENTES (faltan datos y la memoria técnica). Devuelven null.
//
// Contrato (lo usan las vistas):
//   gastoReposo(perfil, medicion, fecha) → { kcal, metodo, referencia } | null
//   gastoActividad(actividad, perfil, medicion) → { kcal, kcal_neta, metodo, referencia, met, estado } | null
//   objetivoEnergia(perfil, medicion, fecha) → { kcal, metodo, referencia } | null
export const ESTADO = { listo: false, nota: 'Gasto en reposo y objetivo pendientes de la memoria técnica. Actividad: MET del Compendio 2024.' };

let MET = { fuente: null, actividades: [] };
export async function cargarMET() {
  try { const r = await fetch('data/met_v0.json', { cache: 'no-cache' }); if (r.ok) MET = await r.json(); } catch { /* sin conexión */ }
  return MET;
}
export const setMET = (m) => { MET = m; }; // para pruebas

/** Velocidad en km/h → condición "a-b km/h" de la fila. */
function enRango(cond, v) {
  const m = String(cond || '').match(/([\d,]+)\s*-\s*([\d,]+)\s*km\/h/);
  if (!m) return false;
  const a = Number(m[1].replace(',', '.')), b = Number(m[2].replace(',', '.'));
  return v >= a && v <= b;
}
/** Fila del Compendio que corresponde a una actividad, o { error } si no se puede elegir sin suponer. */
export function filaMET(a) {
  const filas = MET.actividades.filter((x) => x.tipo === a.tipo);
  if (!filas.length) return { error: `sin MET para "${a.tipo}"` };
  if (filas.length === 1) return filas[0];
  if (a.tipo === 'bici') {
    if (!(a.distancia_km > 0) || !(a.dur_min > 0)) return { error: 'bici: falta distancia para elegir el MET por velocidad' };
    const v = a.distancia_km / (a.dur_min / 60);
    return filas.find((x) => enRango(x.condicion, v)) || { error: `bici: ${v.toFixed(1).replace('.', ',')} km/h fuera de las filas cargadas` };
  }
  return { error: `varias filas para "${a.tipo}"` };
}

export function gastoActividad(a, perfil, medicion) {
  if (a?.kcal > 0) return { kcal: Number(a.kcal), kcal_neta: null, metodo: a.fuente === 'manual' ? 'cargado a mano' : `informado por ${a.fuente}`, referencia: null, estado: 'medido' };
  const f = filaMET(a || {});
  if (f.error || !(a?.dur_min > 0)) return null;
  const peso = Number(medicion?.peso_kg);
  if (!(peso > 0)) return null;
  const kcalMin = (f.MET * 3.5 * peso) / 200, netaMin = ((f.MET - 1) * 3.5 * peso) / 200;
  return { kcal: kcalMin * a.dur_min, kcal_neta: netaMin * a.dur_min, met: f.MET, metodo: `MET ${String(f.MET).replace('.', ',')} (Compendio 2024, código ${f.codigo})`, referencia: MET.fuente, estado: f.estado };
}

export function gastoReposo() { return null; }
export function objetivoEnergia() { return null; }

/** Intensidad según OMS 2020 (glosario): moderada 3 a < 6 MET, vigorosa ≥ 6 MET. null si no hay MET para el tipo.
 *  Si el tipo tiene varias filas (bici) y todas caen en la misma clase, no hace falta la velocidad para clasificar. */
export function intensidad(a) {
  const clase = (m) => (m >= 6 ? 'vigorosa' : m >= 3 ? 'moderada' : 'ligera');
  const f = filaMET(a || {});
  if (!f.error) return clase(f.MET);
  const cls = new Set(MET.actividades.filter((x) => x.tipo === a?.tipo).map((x) => clase(x.MET)));
  return cls.size === 1 ? [...cls][0] : null;
}
