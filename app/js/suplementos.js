// Suplementos: catálogo de productos (data/suplementos_v0.json, hilo de suplementación), alertas A-SU1 a A-SU9,
// stock para la lista de compras y ventana de creatina (S-SU1). Funciones puras salvo cargarCatalogo().
//
// Suplemento cargado: { id, persona, nombre, productoId?, dosis (porciones por día), n (aporte por porción), diario,
//   desde, hasta, indicacion_medica?, envases?, unidades_envase?, porcion?: {cantidad, unidad}, vegetariano? }
import { D } from './util.js';
import { suplementosDelDia, totalesDia } from './calc.js';

let CAT = { productos: [], alertas: [] };
export async function cargarCatalogo() {
  try { const r = await fetch('data/suplementos_v0.json', { cache: 'no-cache' }); if (r.ok) CAT = await r.json(); } catch { /* sin conexión */ }
  return CAT;
}
export const setCatalogo = (c) => { CAT = c; };
export const catalogo = () => CAT;
export const producto = (id) => CAT.productos.find((p) => p.id === id) || null;
const textoAlerta = (id) => CAT.alertas.find((a) => a.id === id)?.texto || id;
const nivelAlerta = (id) => CAT.alertas.find((a) => a.id === id)?.nivel || 'info';

export const esCreatina = (s) => s.productoId === 'sn_creatina' || s.n?.creatina_g > 0 || /creatina/i.test(s.nombre || '');
const activo = (s, f) => (!s.desde || f >= s.desde) && (!s.hasta || f <= s.hasta);
/** Ventana de retención de agua por creatina: 14 días desde el inicio (SUPUESTO S-SU1). */
export const VENTANA_CREATINA_D = 14;

/** Creatina iniciada dentro de los 14 días previos a cualquier día de [desde, hasta]: el ajuste de energía no usa esa ventana. */
export function creatinaEnVentana(persona, desde, hasta, db) {
  return (db.suplementos || []).find((s) => s.persona === persona && esCreatina(s) && s.desde && s.desde <= hasta && D.addDays(s.desde, VENTANA_CREATINA_D) > desde) || null;
}

/** Alertas del día para una persona (A-SU1 a A-SU9 de la spec v0). */
export function alertasSuplementos(persona, fecha, db) {
  const out = [];
  const add = (id, extra = '') => out.push({ id, nivel: nivelAlerta(id), texto: textoAlerta(id) + extra });
  const t = totalesDia(persona, fecha, db);
  const mios = (db.suplementos || []).filter((s) => s.persona === persona && activo(s, fecha));
  // A-SU1: magnesio de suplementos > 250 mg (UL EFSA solo para la fracción de suplementos)
  if ((t.desdeSup.mg || 0) > 250) add('A-SU1');
  // A-SU2: vitamina D total del día > 100 µg
  if ((t.total.vitd || 0) > 100) add('A-SU2');
  // A-SU3: D3+K2 de 4000 UI sin indicación médica
  if (mios.some((s) => s.productoId === 'sn_d3k2' && !s.indicacion_medica)) add('A-SU3');
  if (persona === 'april') {
    // A-SU4: EPA + DHA promedio de 7 días < 250 mg (solo días con comidas registradas)
    let sum = 0, dias = 0;
    for (let i = 0; i < 7; i++) { const tt = totalesDia(persona, D.addDays(fecha, -i), db); if (!tt.registros.length) continue; sum += (tt.total.epa || 0) + (tt.total.dha || 0); dias++; }
    if (dias && sum / dias < 250) add('A-SU4');
    // A-SU5: 3 días seguidos (los anteriores a hoy) sin B12 de suplemento
    const sinB12 = [1, 2, 3].every((i) => !suplementosDelDia(persona, D.addDays(fecha, -i), db).some((s) => s.n?.b12 > 0));
    if (sinB12) add('A-SU5');
  }
  // A-SU6: creatina iniciada hace ≤ 14 días
  if (mios.some((s) => esCreatina(s) && s.desde && D.daysBetween(s.desde, fecha) <= VENTANA_CREATINA_D)) add('A-SU6');
  // A-SU7: creatina activa y análisis con creatinina desde que empezó
  const cr = mios.find(esCreatina);
  if (cr && (db.analisis || []).some((a) => a.persona === persona && /creatinina/i.test(a.marcador || '') && (!cr.desde || a.fecha >= cr.desde))) add('A-SU7');
  // A-SU8: vitamina D de suplementos > 15 µg/día sin 25(OH)D de los últimos 180 días
  if ((t.desdeSup.vitd || 0) > 15) {
    const ult = (db.analisis || []).filter((a) => a.persona === persona && /25/.test(a.marcador || '') && /d/i.test(a.marcador || '')).sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0];
    if (!ult || D.daysBetween(ult.fecha, fecha) > 180) add('A-SU8');
  }
  // A-SU9: producto no vegetariano asignado a April
  for (const s of mios) if (persona === 'april' && (s.vegetariano === false || producto(s.productoId)?.vegetariano === false)) add('A-SU9', ` (${s.nombre})`);
  return out;
}

/** Stock de un suplemento: unidades compradas − usadas desde el inicio (porciones tomadas × unidades por porción). */
export function stock(s, hoy, db) {
  const unidades = Number(s.unidades_envase) * (Number(s.envases) || 1);
  const porPorcion = Number(s.porcion?.cantidad) || 1, porDia = (Number(s.dosis) || 1) * porPorcion;
  if (!(unidades > 0) || !s.desde) return null;
  let usadas = 0;
  for (let f = s.desde; f <= hoy && (!s.hasta || f <= s.hasta); f = D.addDays(f, 1)) if (suplementosDelDia(s.persona, f, db).some((x) => x.id === s.id)) usadas += porDia;
  const quedan = unidades - usadas;
  return { quedan, dias: porDia > 0 ? quedan / porDia : null, unidad: s.porcion?.unidad || 'unidad' };
}
/** Suplementos activos con menos de 7 días de stock (van a la lista de compras). */
export function porReponer(hoy, db, dias = 7) {
  return (db.suplementos || []).filter((s) => activo(s, hoy)).map((s) => ({ s, st: stock(s, hoy, db) })).filter((x) => x.st && x.st.dias != null && x.st.dias < dias);
}
