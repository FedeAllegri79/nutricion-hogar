// Gasto energético. Lo define el hilo "ciencia / memoria técnica" con fuentes primarias leídas.
//
// Estado:
// - gastoActividad: MET del Compendio 2024 (data/met_v0.json, entregado por el hilo de ciencia).
//     kcal/min = MET · 3,5 · peso_kg / 200 ; neta (para sumar al gasto en reposo) = (MET − 1) · 3,5 · peso_kg / 200
//     Prioridad: kcal informadas por el reloj si existen; si no, MET (criterio del hilo de ciencia, a justificar en la memoria).
// - gastoReposo, objetivoEnergia y ajusteAdaptativo: spec del hilo de ciencia v1 (ciencia/spec_energia_v1.md,
//   scripts de referencia ciencia/scripts/gasto_reposo.py y gasto_total.py). Sin datos cargados devuelven null.
//
// Contrato (lo usan las vistas):
//   gastoReposo(perfil, medicion, fecha) → { kcal, metodo, referencia } | null
//   gastoActividad(actividad, perfil, medicion) → { kcal, kcal_neta, metodo, referencia, met, estado } | null
//   objetivoEnergia(perfil, medicion, fecha) → { kcal, metodo, referencia } | null
export const ESTADO = { listo: true, nota: 'Reposo: Mifflin-St Jeor 1990. Objetivo: EER de NASEM 2023. Actividad: MET del Compendio 2024.' };
import { tendencia, totalesDia } from './calc.js';
import { creatinaEnVentana } from './suplementos.js';
import { D } from './util.js';
export const KJ = 4.184;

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

const conKj = (kcal) => (kcal == null ? null : Math.round(kcal * KJ));
const datos = (perfil, medicion, fecha) => {
  const sexo = perfil?.sexo, peso = Number(medicion?.peso_kg), talla_cm = Number(perfil?.altura_m) * 100, edad = D.edad(perfil?.nacimiento, fecha || D.today());
  if (!['m', 'f'].includes(sexo) || !(peso > 0) || !(talla_cm > 0) || edad == null) return null;
  return { sexo, peso, talla_cm, edad, grasa: Number(medicion?.grasa_pct) > 0 ? Number(medicion.grasa_pct) : null };
};

/** Gasto energético en reposo. Mifflin-St Jeor (Am J Clin Nutr 1990;51:241-7, Ec. 7 y 8, p. 246).
 *  Alternativas solo para mostrar: Harris-Benedict revisada (Roza y Shizgal 1984, Tabla 3, Ec. 3 y 6) y, con % de grasa,
 *  MSJ por masa libre de grasa (Ec. 1, p. 243) y Cunningham 1980 (p. 2374). */
export function gastoReposo(perfil, medicion, fecha) {
  const x = datos(perfil, medicion, fecha); if (!x) return null;
  const msj = 10 * x.peso + 6.25 * x.talla_cm - 5 * x.edad + (x.sexo === 'm' ? 5 : -161);
  const hb = x.sexo === 'm' ? 88.362 + 4.799 * x.talla_cm + 13.397 * x.peso - 5.677 * x.edad : 447.593 + 3.098 * x.talla_cm + 9.247 * x.peso - 4.330 * x.edad;
  const alternativas = [{ metodo: 'Harris-Benedict revisada', kcal: hb, kj: conKj(hb), referencia: 'Roza y Shizgal, Am J Clin Nutr 1984;40:168-82, Tabla 3' }];
  if (x.grasa != null) {
    const mlg = x.peso * (1 - x.grasa / 100);
    alternativas.push({ metodo: 'Mifflin-St Jeor por masa libre de grasa', kcal: 19.7 * mlg + 413, kj: conKj(19.7 * mlg + 413), referencia: 'Mifflin et al. 1990, Ec. 1, p. 243' });
    alternativas.push({ metodo: 'Cunningham', kcal: 500 + 22 * mlg, kj: conKj(500 + 22 * mlg), referencia: 'Cunningham, Am J Clin Nutr 1980;33:2372-4', aviso: 'Sobreestimó el gasto en reposo 14-15 % en la muestra de Mifflin (p. 246, Tabla 3).' });
  }
  return { kcal: msj, kj: conKj(msj), metodo: 'Mifflin-St Jeor', referencia: 'Mifflin et al., Am J Clin Nutr 1990;51:241-7, Ec. 7 y 8', alternativas };
}

/** NASEM 2023, Dietary Reference Intakes for Energy (doi:10.17226/26818), Tabla 5-5 p. 84: [const, edad, talla_cm, peso]. */
export const TEE = {
  m: { inactivo: [753.07, -10.83, 6.50, 14.10], poco_activo: [581.47, -10.83, 8.30, 14.94], activo: [1004.82, -10.83, 6.52, 15.91], muy_activo: [-517.88, -10.83, 15.61, 19.11] },
  f: { inactivo: [584.90, -7.01, 5.72, 11.71], poco_activo: [575.77, -7.01, 6.60, 12.14], activo: [710.25, -7.01, 6.54, 12.34], muy_activo: [511.83, -7.01, 9.07, 12.56] },
};
/** Error estándar del valor predicho, Tabla 5-8 p. 89 (kcal/d). */
export const SEPV = { m: 342, f: 241 };
/** Rangos de PAL, Tabla 5-4 p. 82 (≥ 19 años). */
export const PAL = [
  { v: 'inactivo', l: 'Inactivo', pal: '1,00–1,53' }, { v: 'poco_activo', l: 'Poco activo', pal: '1,53–1,68' },
  { v: 'activo', l: 'Activo', pal: '1,68–1,85' }, { v: 'muy_activo', l: 'Muy activo', pal: '1,85–2,50' },
];
/** Energía por kg de peso perdido: 7000 kcal/kg (Garthe et al., IJSNEM 2011;21:97-104, p. 99). SUPUESTO S-E1. */
export const KCAL_POR_KG = 7000;

/** Requerimiento y objetivo de energía. perfil.pal = categoría de PAL que elige la persona;
 *  perfil.metaPeso = 'mantener' | 'bajar'; perfil.ritmo_pct = % del peso por semana (decisión de cada uno).
 *  Bajar: objetivo = EER − r·peso·7000/7. Sin ritmo cargado el objetivo queda en null (se muestra la EER). */
export function objetivoEnergia(perfil, medicion, fecha) {
  const x = datos(perfil, medicion, fecha); if (!x) return null;
  const c = TEE[x.sexo][perfil?.pal]; if (!c) return null;
  const eer = c[0] + c[1] * x.edad + c[2] * x.talla_cm + c[3] * x.peso;
  const sepv = SEPV[x.sexo];
  const base = { eer, eer_kj: conKj(eer), sepv, categoria: perfil.pal, descenso_casi_todos: eer - 1.96 * sepv, referencia: 'NASEM 2023, Tabla 5-5 p. 84; SEPV Tabla 5-8 p. 89' };
  if ((perfil.metaPeso || 'mantener') === 'mantener') return { ...base, kcal: eer, kj: conKj(eer), deficit: 0, metodo: 'EER (mantener)' };
  const r = Number(perfil.ritmo_pct) / 100;
  if (!(r > 0)) return { ...base, kcal: null, kj: null, deficit: null, metodo: 'EER; falta el ritmo de pérdida' };
  const deficit = (r * x.peso * KCAL_POR_KG) / 7;
  return { ...base, kcal: eer - deficit, kj: conKj(eer - deficit), deficit, metodo: `EER − déficit de ${String(perfil.ritmo_pct).replace('.', ',')} % del peso por semana (7000 kcal/kg, SUPUESTO S-E1)` };
}

/** Ajuste adaptativo (spec §4): GET observado = ingesta media de 14 días − Δ peso de tendencia · 7000 / 14.
 *  No ajusta si algún día de los 14 no tiene comidas o está marcado como incompleto (habitos.diaIncompleto).
 *  Devuelve { get, objetivo, ingesta, delta_kg } o { motivo } si no se puede. El tope de cambio semanal (S-E4) está sin definir:
 *  la app lo muestra como sugerencia y no cambia el objetivo sola. */
export function ajusteAdaptativo(persona, fecha, db, deficit = 0) {
  const desde = D.addDays(fecha, -14), hasta = D.addDays(fecha, -1);
  // Retención de agua al empezar creatina: no se ajusta con esa ventana (SUPUESTO S-SU1, 14 días).
  const cr = creatinaEnVentana(persona, desde, hasta, db);
  if (cr) return { motivo: `creatina iniciada el ${D.fmt(cr.desde)}: el peso sube por agua las primeras 2 semanas` };
  let ing = 0;
  for (let f = desde; f <= hasta; f = D.addDays(f, 1)) {
    const t = totalesDia(persona, f, db);
    if (!t.registros.length) return { motivo: `falta registrar comidas el ${D.fmt(f)}` };
    if ((db.habitos || []).find((h) => h.id === `${persona}_${f}`)?.diaIncompleto) return { motivo: `el ${D.fmt(f)} está marcado como incompleto` };
    ing += t.total.energia || 0;
  }
  const meds = (db.mediciones || []).filter((m) => m.persona === persona && m.fecha <= hasta);
  const serie = tendencia(meds);
  const en = (f) => [...serie].reverse().find((x) => x.fecha <= f);
  const ini = en(D.addDays(desde, -1)) || null, fin = en(hasta);
  if (!ini || !fin || ini.fecha === fin.fecha) return { motivo: 'faltan pesos al principio y al final de las 2 semanas' };
  const delta = fin.t - ini.t, ingesta = ing / 14;
  const get = ingesta - (delta * KCAL_POR_KG) / 14;
  return { get, objetivo: get - (Number(deficit) || 0), ingesta, delta_kg: delta };
}

/** Meta diaria automática de energía (metas con auto = 'energia'): rango [0,9·objetivo, objetivo]. SUPUESTO S-E6. */
export function metaEnergia(persona, fecha, db) {
  const perfil = (db.perfiles || []).find((x) => x.id === persona);
  const med = (db.mediciones || []).filter((m) => m.persona === persona && m.fecha <= fecha && Number(m.peso_kg) > 0).sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0];
  const o = objetivoEnergia(perfil, med, fecha);
  if (!o?.kcal) return null;
  return { min: 0.9 * o.kcal, max: o.kcal };
}

/** Intensidad según OMS 2020 (glosario): moderada 3 a < 6 MET, vigorosa ≥ 6 MET. null si no hay MET para el tipo.
 *  Si el tipo tiene varias filas (bici) y todas caen en la misma clase, no hace falta la velocidad para clasificar. */
export function intensidad(a) {
  const clase = (m) => (m >= 6 ? 'vigorosa' : m >= 3 ? 'moderada' : 'ligera');
  const f = filaMET(a || {});
  if (!f.error) return clase(f.MET);
  const cls = new Set(MET.actividades.filter((x) => x.tipo === a?.tipo).map((x) => clase(x.MET)));
  return cls.size === 1 ? [...cls][0] : null;
}
