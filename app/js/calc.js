// Todos los cálculos de la app. Funciones puras: reciben los datos (db) y no tocan la interfaz,
// así se prueban con Node (tests/calc.test.mjs).
//
// db = { alimentos, recetas, registros, suplementos, tomas, actividades, plan, mediciones, habitos, metas, desafios }
// (listas sin lápidas). Las cantidades de comida van en gramos; los nutrientes en la unidad de nutrientes.js.
import { NUTRIENTES } from './nutrientes.js';
import { D } from './util.js';
import { cumplimientoMenu } from './menu.js';

const IDS = NUTRIENTES.map((x) => x.id);
const vacio = () => ({});
const sumar = (acc, n, f = 1) => { for (const k in n || {}) if (n[k] != null && isFinite(n[k])) acc[k] = (acc[k] || 0) + n[k] * f; return acc; };
const idx = (arr) => { const m = new Map(); for (const x of arr || []) m.set(x.id, x); return m; };

/* ---------- Composición ---------- */

/** Nutrientes que aporta `g` gramos de un alimento con composición por 100 g. */
export function deAlimento(al, g) { return sumar(vacio(), al?.n, (Number(g) || 0) / 100); }

/** Composición por 100 g de una receta: suma de ingredientes ÷ peso final × 100.
 *  Si no se cargó el peso final (cocido), se usa la suma de los pesos crudos de los ingredientes. */
export function recetaPor100(rec, alimentos) {
  const A = alimentos instanceof Map ? alimentos : idx(alimentos);
  const tot = vacio(); let crudo = 0; const faltan = [];
  for (const it of rec.items || []) {
    const al = A.get(it.alimentoId);
    crudo += Number(it.g) || 0;
    if (!al) { faltan.push(it.alimentoId); continue; }
    sumar(tot, deAlimento(al, it.g));
  }
  const peso = Number(rec.pesoFinal_g) > 0 ? Number(rec.pesoFinal_g) : crudo;
  const n = peso > 0 ? sumar(vacio(), tot, 100 / peso) : vacio();
  return { n, peso_g: peso, crudo_g: crudo, faltan };
}

/** Nutrientes de un registro de comida (alimento o receta). */
export function deRegistro(r, db, cache = {}) {
  if (r.tipo === 'receta') {
    const rec = (cache.R ||= idx(db.recetas)).get(r.refId);
    if (!rec) return vacio();
    const p = (cache.rp ||= new Map());
    if (!p.has(rec.id)) p.set(rec.id, recetaPor100(rec, cache.A ||= idx(db.alimentos)).n);
    return sumar(vacio(), p.get(rec.id), (Number(r.g) || 0) / 100);
  }
  return deAlimento((cache.A ||= idx(db.alimentos)).get(r.refId), r.g);
}

/** Suplementos tomados por la persona en la fecha: los marcados "todos los días" cuentan salvo que se desmarquen. */
export function suplementosDelDia(persona, fecha, db) {
  const out = [];
  for (const s of db.suplementos || []) {
    if (s.persona !== persona) continue;
    if (s.desde && fecha < s.desde) continue;
    if (s.hasta && fecha > s.hasta) continue;
    const t = (db.tomas || []).find((x) => x.id === `${s.id}_${fecha}`);
    const tomado = t ? !!t.tomado : !!s.diario;
    if (tomado) out.push(s);
  }
  return out;
}

/** Totales de nutrientes de un día. Devuelve { total, comida: {desayuno: {...}}, suplementos, registros }. */
export function totalesDia(persona, fecha, db) {
  const cache = {}, total = vacio(), comida = {}, desdeSup = vacio();
  const regs = (db.registros || []).filter((r) => r.persona === persona && r.fecha === fecha);
  for (const r of regs) {
    const n = deRegistro(r, db, cache);
    sumar(total, n);
    sumar(comida[r.comida] ||= vacio(), n);
  }
  const sups = suplementosDelDia(persona, fecha, db);
  for (const s of sups) sumar(desdeSup, s.n, Number(s.dosis) || 1);
  sumar(total, desdeSup);
  return { total, comida, desdeSup, suplementos: sups, registros: regs };
}

/** Promedio diario de nutrientes en un rango de fechas, contando solo los días con algo registrado. */
export function promedio(persona, desde, hasta, db) {
  const acc = vacio(); let dias = 0;
  for (let f = desde; f <= hasta; f = D.addDays(f, 1)) {
    const t = totalesDia(persona, f, db);
    if (!t.registros.length) continue;
    sumar(acc, t.total); dias++;
  }
  return { n: dias ? sumar(vacio(), acc, 1 / dias) : vacio(), dias };
}

/* ---------- Cumplimiento de metas ----------
   Criterio de puntaje (decisión de diseño de la app, no un valor científico):
   c = 1 dentro del rango [min, max]; debajo del mínimo c = valor/min; arriba del máximo c = max/valor.
   Así un desvío chico resta poco y un desvío grande resta mucho, y el puntaje es comparable
   entre dos personas con metas distintas (cada uno compite contra sus propias metas). */
export function cumplimiento(valor, min, max) {
  const v = Number(valor);
  if (valor == null || !isFinite(v)) return 0;
  const lo = Number(min) > 0 ? Number(min) : null, hi = Number(max) > 0 ? Number(max) : null;
  if (lo != null && v < lo) return Math.max(0, v / lo);
  if (hi != null && v > hi) return v > 0 ? hi / v : 1;
  return 1;
}

const vigente = (m, fecha) => !m.pausada && (!m.desde || fecha >= m.desde) && (!m.hasta || fecha <= m.hasta);
/** Metas vigentes. Las automáticas de energía (auto = 'energia') toman el rango del objetivo calculado con los datos
 *  cargados ese día; si faltan datos, no cuentan. */
export const metasDe = (persona, fecha, db, periodo) =>
  (db.metas || []).filter((m) => m.persona === persona && vigente(m, fecha) && (periodo ? (m.periodo || 'dia') === periodo : true))
    .map((m) => { if (m.auto !== 'energia') return m; const r = db.metaEnergia?.(persona, fecha, db); return r ? { ...m, ...r } : null; })
    .filter(Boolean);

/** Valor medido para una meta diaria. null = sin dato. */
function valorDia(m, persona, fecha, db, tot) {
  if (m.tipo === 'nutriente') return tot.registros.length ? (tot.total[m.nutId] || 0) : null;
  if (m.tipo === 'habito') { const h = (db.habitos || []).find((x) => x.id === `${persona}_${fecha}`); return h && h[m.campo] !== '' && h[m.campo] != null ? Number(h[m.campo]) : null; }
  if (m.tipo === 'registro') return new Set(tot.registros.map((r) => r.comida)).size;
  if (m.tipo === 'actividad_min') return sesiones(persona, fecha, fecha, db).reduce((a, s) => a + (Number(s.dur_min) || 0), 0);
  return null;
}

/** Puntaje de un día: promedio ponderado del cumplimiento de las metas diarias vigentes (0 a 1). */
export function evaluarDia(persona, fecha, db) {
  const tot = totalesDia(persona, fecha, db);
  const items = metasDe(persona, fecha, db, 'dia').map((m) => {
    const valor = valorDia(m, persona, fecha, db, tot);
    // Una meta de "máximo" (por ej. alcohol) sin dato cargado no se puede premiar: cuenta 0
    return { meta: m, valor, c: valor == null ? 0 : cumplimiento(valor, m.min, m.max), peso: Number(m.peso) || 1 };
  });
  const sp = items.reduce((a, x) => a + x.peso, 0);
  const score = sp ? items.reduce((a, x) => a + x.c * x.peso, 0) / sp : null;
  return { items, score, puntos: score == null ? 0 : Math.round(score * 100), registrado: tot.registros.length > 0, tot };
}

/* ---------- Actividad ---------- */
export const sesiones = (persona, desde, hasta, db) => (db.actividades || []).filter((a) => a.persona === persona && a.fecha >= desde && a.fecha <= hasta);

/** Plan de la semana que empieza el lunes `lunes`: cada sesión planeada con su estado.
 *  hecho: se registró esa actividad ese día · alternativa: no se dio (depende de otros) y se hizo la alternativa. */
/** El tipo planeado `bici_o_correr` se cumple con bici o con correr. */
export const mismoTipo = (plan, hecho) => plan === hecho || (plan === 'bici_o_correr' && ['bici', 'correr'].includes(hecho));
export function planSemana(persona, lunes, db) {
  const hechas = sesiones(persona, lunes, D.addDays(lunes, 6), db);
  const usadas = new Set();
  const out = [];
  for (const p of (db.plan || []).filter((x) => x.persona === persona || x.persona === 'ambos').sort((a, b) => a.dia - b.dia)) {
    const fecha = D.addDays(lunes, Number(p.dia) || 0);
    const match = (tipo) => hechas.find((a) => !usadas.has(a.id) && a.fecha === fecha && mismoTipo(tipo, a.tipo));
    const alt = alternativaDe(p, persona);
    let a = match(p.tipo), estado = a ? 'hecho' : null;
    if (!a && alt) { a = hechas.find((x) => !usadas.has(x.id) && x.fecha === fecha && cumpleAlternativa(alt, x.tipo)); if (a) estado = 'alternativa'; }
    // Una sesión hecha otro día de la misma semana también cuenta (se movió de día)
    if (!a) { a = hechas.find((x) => !usadas.has(x.id) && (mismoTipo(p.tipo, x.tipo) || cumpleAlternativa(alt, x.tipo))); if (a) estado = 'movida'; }
    if (a) usadas.add(a.id);
    out.push({ plan: p, fecha, estado: estado || 'pendiente', actividad: a || null });
  }
  return out;
}

/** Alternativa de una sesión del plan para una persona: un tipo, un texto ("caminata rápida 45 min") o {fede, april}. */
export const alternativaDe = (p, persona) => (p.alternativa && typeof p.alternativa === 'object' ? p.alternativa[persona] || null : p.alternativa || null);
const norm = (s) => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** ¿La actividad de tipo `tipo` cumple la alternativa `alt`? Acepta el tipo exacto o un texto que lo nombre. */
export const cumpleAlternativa = (alt, tipo) => !!alt && !!tipo && (alt === tipo || norm(alt).split(/[^a-z]+/).includes(norm(tipo)));

/* ---------- Progresión de fuerza (doble progresión) ----------
   Regla del hilo de rutina (spec v0, SUPUESTO S-R2 hasta leer ACSM 2009):
   mismo kg hasta completar todas las series en el tope del rango; entonces pasar a la pesa siguiente (6 → 8 → 10 kg)
   y volver al piso del rango. Con la pesa más pesada: versión unilateral o tempo, +1 serie (máx. 5) o menos descanso. */
/** "8-15", "8-12 c/lado", "20-45 s", "30-40 m" → { min, max, unidad: 'reps'|'s'|'m', lado } */
export function rangoReps(txt) {
  const s = String(txt ?? '');
  const m = s.match(/(\d+)\s*(?:-|–|a)\s*(\d+)/) || s.match(/(\d+)/);
  if (!m) return null;
  const min = Number(m[1]), max = Number(m[2] ?? m[1]);
  const unidad = /\bs\b|seg/.test(s.replace(/c\/lado/, '')) ? 's' : /\bm\b|metros/.test(s.replace(/c\/lado/, '')) ? 'm' : 'reps';
  return { min, max, unidad, lado: /c\/lado|por lado/.test(s) };
}
export const kgDe = (ej, persona) => (ej.kg && typeof ej.kg === 'object' ? ej.kg[persona] ?? null : ej.kg ?? null);
export function ultimaSerie(persona, ejercicio, db, antesDe = '9999-12-31') {
  const xs = (db.actividades || []).filter((a) => a.persona === persona && a.fecha < antesDe && (a.series || []).some((s) => norm(s.ejercicio) === norm(ejercicio)))
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  if (!xs.length) return null;
  return { fecha: xs[0].fecha, ...xs[0].series.find((s) => norm(s.ejercicio) === norm(ejercicio)) };
}
/** Próxima sesión sugerida para un ejercicio: { ejercicio, series, reps, kg, motivo, variante } */
export function sugerencia(ej, persona, db, fecha, pesas = [6, 8, 10]) {
  const r = rangoReps(ej.reps) || { min: Number(ej.reps) || null, max: Number(ej.reps) || null, unidad: 'reps' };
  const base = { ejercicio: ej.ejercicio, series: Number(ej.series) || null, kg: kgDe(ej, persona), rango: r, descanso_s: ej.descanso_s, estado: ej.estado };
  const ult = ultimaSerie(persona, ej.ejercicio, db, fecha);
  if (!ult || ult.reps == null) return { ...base, reps: r.min, motivo: 'sin historial: empezá por el piso del rango' };
  const kg = ult.kg ?? base.kg;
  if (r.max != null && ult.reps >= r.max) {
    if (kg == null) return { ...base, reps: r.max, motivo: `llegaste al tope (${r.max}${r.unidad === 'reps' ? '' : ' ' + r.unidad}): pasá a una variante más difícil` };
    const sig = pesas.find((p) => p > kg);
    if (sig != null) return { ...base, kg: sig, reps: r.min, motivo: `tope del rango con ${kg} kg: subí a ${sig} kg y volvé a ${r.min}` };
    return { ...base, kg, reps: r.min, variante: 'unilateral o tempo 3-1-1', motivo: 'tope con la pesa más pesada: versión unilateral o tempo, o +1 serie (máx. 5)' };
  }
  const paso = r.unidad === 'reps' ? 1 : 5;
  return { ...base, kg, reps: Math.min(r.max ?? Infinity, (Number(ult.reps) || 0) + paso), motivo: `última vez ${ult.reps}${r.unidad === 'reps' ? ' reps' : ' ' + r.unidad}${kg != null ? ` con ${kg} kg` : ''}: sumá ${paso}` };
}
/** Ejercicios de una plantilla para una persona (con los reemplazos de la persona) y su sugerencia. */
export function sesionSugerida(plantilla, persona, db, fecha) {
  const out = [];
  for (const e of plantilla?.ejercicios || []) {
    if ((e.excluir_para || []).includes(persona)) {
      const rep = e[`reemplazo_${persona}`];
      if (rep) { const kgm = String(rep).match(/\((\d+(?:[.,]\d+)?)\s*kg\)/); out.push(sugerencia({ ...e, ejercicio: rep.replace(/\s*\(.*?\)\s*$/, ''), kg: kgm ? Number(kgm[1].replace(',', '.')) : null, reemplazo: true }, persona, db, fecha)); }
      continue;
    }
    out.push(sugerencia(e, persona, db, fecha));
  }
  return out;
}
const FUERZA = new Set(['kettlebell', 'fuerza']);
export const esFuerza = (tipo) => FUERZA.has(tipo);
// Ni la fuerza ni la movilidad suman minutos aeróbicos (SUPUESTO S-R9).
const aerobica = (a) => !esFuerza(a.tipo) && a.tipo !== 'movilidad';

/** Valor medido para una meta semanal. */
function valorSemana(m, persona, lunes, db, hoy) {
  const dom = D.addDays(lunes, 6);
  if (m.tipo === 'sesiones') return sesiones(persona, lunes, dom, db).filter((a) => !m.actividad || a.tipo === m.actividad).length;
  if (m.tipo === 'actividad_min') return sesiones(persona, lunes, dom, db).reduce((a, s) => a + (Number(s.dur_min) || 0), 0);
  if (m.tipo === 'aerobico_min') return sesiones(persona, lunes, dom, db).filter(aerobica).reduce((a, s) => a + (Number(s.dur_min) || 0), 0);
  // Minutos equivalentes de actividad moderada: 1 min vigoroso = 2 min moderados (SUPUESTO S-R8, de OMS 2020 p. 32).
  // La fuerza (kettlebell) no suma al aeróbico (SUPUESTO S-R9). db.intensidad(a) → 'moderada'|'vigorosa'|'ligera'|null.
  if (m.tipo === 'aerobico_eq') return sesiones(persona, lunes, dom, db).filter(aerobica).reduce((acc, a) => { const i = db.intensidad?.(a); return acc + (Number(a.dur_min) || 0) * (i === 'vigorosa' ? 2 : i === 'moderada' ? 1 : 0); }, 0);
  // Días con movilidad: sesión de tipo movilidad o sesión que marcó la movilidad (plantilla M) como hecha.
  if (m.tipo === 'movilidad_dias') return new Set(sesiones(persona, lunes, dom, db).filter((a) => a.tipo === 'movilidad' || a.movilidad).map((a) => a.fecha)).size;
  if (m.tipo === 'fuerza_dias') return new Set(sesiones(persona, lunes, dom, db).filter((a) => esFuerza(a.tipo)).map((a) => a.fecha)).size;
  if (m.tipo === 'plan') { const p = planSemana(persona, lunes, db).filter((x) => !((x.plan.opcional || norm(alternativaDe(x.plan, persona)) === 'descanso') && x.estado === 'pendiente')); return p.length ? p.filter((x) => x.estado !== 'pendiente').length / p.length : null; }
  if (m.tipo === 'nutriente') return promedio(persona, lunes, dom, db).n[m.nutId] ?? null;
  // Fracción del menú planeado que se registró como comido (días hasta hoy).
  if (m.tipo === 'menu') return cumplimientoMenu(persona, lunes, db, hoy);
  return null;
}

/* ---------- Competencia ---------- */

/** Racha: días seguidos (hacia atrás desde `hasta`) con cumplimiento ≥ umbral. Si `hasta` todavía no llega al
 *  umbral (el día no terminó), la racha se cuenta desde el día anterior. */
export function racha(persona, hasta, db, umbral = 0.8, max = 400) {
  let f = hasta, n = 0;
  const ok = (d) => { const e = evaluarDia(persona, d, db); return e.score != null && e.score >= umbral; };
  if (!ok(f)) f = D.addDays(f, -1);
  while (n < max && ok(f)) { n++; f = D.addDays(f, -1); }
  return n;
}

/** Ganador de un desafío semanal: el que más días cumplió la condición (o el elegido a mano). */
export function resultadoDesafio(d, db, personas = ['fede', 'april']) {
  const conteo = {};
  for (const p of personas) {
    let c = 0;
    for (let i = 0; i < 7; i++) {
      const f = D.addDays(d.semana, i);
      if (d.tipo === 'nutriente') { const t = totalesDia(p, f, db); if (t.registros.length && cumplimiento(t.total[d.nutId] || 0, d.min, d.max) >= 1) c++; }
      else if (d.tipo === 'actividad') { if (sesiones(p, f, f, db).some((a) => !d.actividad || a.tipo === d.actividad)) c++; }
      else if (d.tipo === 'registro') { if (totalesDia(p, f, db).registros.length) c++; }
    }
    conteo[p] = c;
  }
  if (d.tipo === 'manual') return { conteo, ganador: d.ganador || null };
  const mx = Math.max(...personas.map((p) => conteo[p]));
  const top = personas.filter((p) => conteo[p] === mx);
  return { conteo, ganador: mx > 0 ? (top.length === 1 ? top[0] : 'empate') : null };
}

/** Puntos de una semana: suma de puntos diarios + metas semanales (100 × peso × cumplimiento) + desafíos ganados. */
export function puntosSemana(persona, lunes, db, hoy = '9999-12-31') {
  let diarios = 0;
  const dias = [];
  for (let i = 0; i < 7; i++) {
    const f = D.addDays(lunes, i);
    const e = f <= hoy ? evaluarDia(persona, f, db) : { puntos: 0, score: null };
    diarios += e.puntos; dias.push({ fecha: f, puntos: e.puntos, score: e.score });
  }
  const semanales = metasDe(persona, lunes, db, 'semana').map((m) => {
    const valor = valorSemana(m, persona, lunes, db, hoy);
    const c = valor == null ? 0 : cumplimiento(valor, m.min, m.max);
    return { meta: m, valor, c, puntos: Math.round(100 * (Number(m.peso) || 1) * c) };
  });
  const desafios = (db.desafios || []).filter((d) => d.semana === lunes).map((d) => {
    const r = resultadoDesafio(d, db);
    const pts = r.ganador === persona ? Number(d.puntos) || 0 : r.ganador === 'empate' ? Math.round((Number(d.puntos) || 0) / 2) : 0;
    return { desafio: d, ...r, puntos: pts };
  });
  const total = diarios + semanales.reduce((a, x) => a + x.puntos, 0) + desafios.reduce((a, x) => a + x.puntos, 0);
  return { dias, diarios, semanales, desafios, total };
}

/** Ranking de un mes: semanas cuyo lunes cae en el mes. */
export function puntosMes(persona, ym, db, hoy) {
  let total = 0; const semanas = [];
  let l = D.lunes(`${ym}-01`); if (l.slice(0, 7) < ym) l = D.addDays(l, 7);
  for (; l.slice(0, 7) === ym && (!hoy || l <= hoy); l = D.addDays(l, 7)) { const s = puntosSemana(persona, l, db, hoy); semanas.push({ lunes: l, total: s.total }); total += s.total; }
  return { total, semanas };
}

/* ---------- Cuerpo ---------- */
/** Media móvil exponencial del peso (suaviza el ruido diario de agua y contenido intestinal).
 *  alfa = 0,1 es una decisión de visualización (SUPUESTO S-06), no un parámetro científico. */
export function tendencia(meds, campo = 'peso_kg', alfa = 0.1) {
  const xs = meds.filter((m) => m[campo] != null && m[campo] !== '').sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  let t = null;
  return xs.map((m) => { t = t == null ? Number(m[campo]) : t + alfa * (Number(m[campo]) - t); return { fecha: m.fecha, v: Number(m[campo]), t }; });
}
/** Masa grasa y masa libre de grasa a partir de peso y % de grasa medidos. */
export function composicion(m) {
  if (!(m?.peso_kg > 0) || !(m?.grasa_pct >= 0)) return null;
  const mg = m.peso_kg * m.grasa_pct / 100;
  return { grasa_kg: mg, magra_kg: m.peso_kg - mg };
}

export const NUT_IDS = IDS;
