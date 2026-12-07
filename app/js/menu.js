// Menú semanal, cocción en tanda y lista de compras. Funciones puras (se prueban con Node).
//
// db.menu:    { id, fecha, comida, persona, tipo: 'alimento'|'receta', refId, g, grupo?, nota? }
//             g = gramos que come esa persona (receta: gramos de receta terminada). Una comida compartida
//             son dos registros con el mismo `grupo`; si uno come otra cosa ese día se borra solo el suyo.
// db.semanas: semanas tipo { id, nombre, items: [{ dow, comida, persona, tipo, refId, g, grupo? }] }
// db.compras: tildes de la lista { id: '<lunes>_<alimentoId>' | '<lunes>_m_<uid>', lunes, tildado, texto?, manual? }
import { D } from './util.js';
import { recetaPor100, deRegistro, cumplimiento, metasDe } from './calc.js';

export const SECTORES = [
  { v: 'verduleria', l: 'Verdulería' }, { v: 'polleria', l: 'Pollería' }, { v: 'supermercado', l: 'Supermercado' },
  { v: 'dietetica', l: 'Dietética' }, { v: 'otro', l: 'Otro' },
];
const idx = (arr) => (arr instanceof Map ? arr : new Map((arr || []).map((x) => [x.id, x])));
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/** Ítems del menú de la semana que empieza el lunes `lunes` (opcionalmente de una persona). */
export function menuSemana(lunes, db, persona) {
  const fin = D.addDays(lunes, 6);
  return (db.menu || []).filter((m) => m.fecha >= lunes && m.fecha <= fin && (!persona || m.persona === persona));
}

/** Ingredientes crudos que hacen falta para un conjunto de ítems del menú, y las recetas a cocinar.
 *  Receta: factor = gramos planeados ÷ peso final de la receta; cada ingrediente se multiplica por ese factor. */
export function ingredientes(items, db) {
  const A = idx(db.alimentos), R = idx(db.recetas);
  const crudos = new Map(), tandas = new Map();
  const add = (id, g) => { if (g > 0) crudos.set(id, (crudos.get(id) || 0) + g); };
  for (const m of items) {
    const g = Number(m.g) || 0;
    if (m.tipo !== 'receta') { add(m.refId, g); continue; }
    const r = R.get(m.refId); if (!r) continue;
    const peso = recetaPor100(r, A).peso_g;
    if (!(peso > 0)) continue;
    const t = tandas.get(r.id) || { receta: r, g: 0, porciones: 0, peso_g: peso };
    t.g += g; t.porciones++; tandas.set(r.id, t);
    for (const it of r.items || []) add(it.alimentoId, (Number(it.g) || 0) * g / peso);
  }
  for (const t of tandas.values()) {
    t.factor = t.g / t.peso_g;
    t.ingredientes = (t.receta.items || []).map((it) => ({ alimentoId: it.alimentoId, g: (Number(it.g) || 0) * t.factor }));
  }
  return { crudos, tandas: [...tandas.values()].sort((a, b) => b.g - a.g) };
}

/** Cantidad de compra: gramos redondeados hacia arriba a 10 g y, si el alimento tiene paquete, cuántos paquetes. */
export function cantidadCompra(al, g) {
  const gr = Math.ceil(g / 10) * 10;
  const pq = Number(al?.paquete_g) > 0 ? Math.ceil(g / Number(al.paquete_g) - 1e-9) : null;
  return { g: gr, paquetes: pq, paquete_g: Number(al?.paquete_g) || null, paqueteNombre: al?.paqueteNombre || 'paquete' };
}

/** Lista de compras de la semana agrupada por sector, con lo tildado. */
export function listaCompras(lunes, db) {
  const A = idx(db.alimentos);
  const { crudos, tandas } = ingredientes(menuSemana(lunes, db), db);
  const tild = new Map((db.compras || []).filter((c) => c.lunes === lunes).map((c) => [c.id, c]));
  const grupos = {};
  for (const [id, g] of crudos) {
    const al = A.get(id);
    const sector = al?.sector || 'sin';
    (grupos[sector] ||= []).push({ id: `${lunes}_${id}`, alimentoId: id, nombre: al?.nombre || '¿alimento borrado?', ...cantidadCompra(al, g), g_exacto: g, tildado: !!tild.get(`${lunes}_${id}`)?.tildado });
  }
  for (const c of tild.values()) if (c.manual && c.texto) (grupos[c.sector || 'otro'] ||= []).push({ id: c.id, nombre: c.texto, manual: true, tildado: !!c.tildado });
  for (const k in grupos) grupos[k].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const orden = [...SECTORES.map((s) => s.v), 'sin'];
  return { grupos: orden.filter((k) => grupos[k]?.length).map((k) => ({ sector: k, items: grupos[k] })), tandas };
}

/** Texto plano de la lista (para compartir por WhatsApp). */
export function textoLista(lista, lunes) {
  const nombre = (s) => SECTORES.find((x) => x.v === s)?.l || 'Sin sector';
  const fmtG = (g) => (g >= 1000 ? `${String(Math.round(g / 100) / 10).replace('.', ',')} kg` : `${g} g`);
  const lineas = [`Compras semana del ${D.fmt(lunes)}`];
  for (const gr of lista.grupos) {
    lineas.push('', `*${nombre(gr.sector)}*`);
    for (const it of gr.items) lineas.push(`${it.tildado ? '✔' : '•'} ${it.nombre}${it.manual ? '' : ` — ${fmtG(it.g)}${it.paquetes ? ` (${it.paquetes} ${it.paqueteNombre}${it.paquetes > 1 ? 's' : ''} de ${it.paquete_g} g)` : ''}`}`);
  }
  return lineas.join('\n');
}

/** ¿Este ítem del menú ya se registró como comido? Por vínculo directo o por mismo alimento/receta, persona, fecha y comida. */
export function registroDe(m, db) {
  return (db.registros || []).find((r) => r.menuId === m.id) ||
    (db.registros || []).find((r) => !r.menuId && r.persona === m.persona && r.fecha === m.fecha && r.comida === m.comida && r.refId === m.refId) || null;
}
export const pendientes = (persona, fecha, db, comida) =>
  (db.menu || []).filter((m) => m.persona === persona && m.fecha === fecha && (!comida || m.comida === comida) && !registroDe(m, db));

/** Fracción del menú planeado que se comió (meta semanal tipo 'menu'). Solo cuenta días ≤ hoy. null si no hay menú. */
export function cumplimientoMenu(persona, lunes, db, hoy = '9999-12-31') {
  const items = menuSemana(lunes, db, persona).filter((m) => m.fecha <= hoy);
  if (!items.length) return null;
  return items.filter((m) => registroDe(m, db)).length / items.length;
}

/** Nutrientes previstos por día según el menú, y promedio de los días con menú. */
export function previsto(persona, lunes, db) {
  const cache = {}, dias = [];
  for (let i = 0; i < 7; i++) {
    const f = D.addDays(lunes, i);
    const its = (db.menu || []).filter((m) => m.persona === persona && m.fecha === f);
    if (!its.length) continue;
    const n = {};
    for (const m of its) { const x = deRegistro(m, db, cache); for (const k in x) n[k] = (n[k] || 0) + x[k]; }
    dias.push({ fecha: f, n });
  }
  const prom = {};
  for (const d of dias) for (const k in d.n) prom[k] = (prom[k] || 0) + d.n[k] / dias.length;
  return { dias, prom };
}

/** Avisos del menú contra las metas diarias de nutrientes (solo avisa: decisión de Fede, no reemplaza nada). */
export function avisosMenu(persona, lunes, db) {
  const { dias, prom } = previsto(persona, lunes, db);
  if (!dias.length) return { dias: 0, avisos: [], prom };
  const avisos = [];
  for (const m of metasDe(persona, lunes, db, 'dia').filter((x) => x.tipo === 'nutriente')) {
    const v = prom[m.nutId] || 0;
    const c = cumplimiento(v, m.min, m.max);
    if (c >= 1) continue;
    const lo = Number(m.min) > 0 && v < Number(m.min);
    avisos.push({ meta: m, valor: v, c, falta: lo ? Number(m.min) - v : null, sobra: lo ? null : v - Number(m.max) });
  }
  return { dias: dias.length, avisos: avisos.sort((a, b) => a.c - b.c), prom };
}

/** Ítems del menú que chocan con la lista "no me gusta" de la persona (por nombre del alimento, receta o ingredientes). */
export function noMeGusta(persona, items, db, lista = []) {
  const L = lista.map(norm).filter(Boolean);
  if (!L.length) return [];
  const A = idx(db.alimentos), R = idx(db.recetas);
  const out = [];
  for (const m of items.filter((x) => x.persona === persona)) {
    const nombres = m.tipo === 'receta' ? [R.get(m.refId)?.nombre, ...(R.get(m.refId)?.items || []).map((it) => A.get(it.alimentoId)?.nombre)] : [A.get(m.refId)?.nombre];
    const hit = L.find((w) => nombres.some((n) => norm(n).includes(w)));
    if (hit) out.push({ item: m, palabra: hit });
  }
  return out;
}

/** Semana tipo a partir del menú de una semana. */
export function semanaATipo(lunes, db, persona) {
  return menuSemana(lunes, db, persona).map((m) => ({ dow: D.dow(m.fecha), comida: m.comida, persona: m.persona, tipo: m.tipo, refId: m.refId, g: m.g, grupo: m.grupo || null, nota: m.nota || '' }));
}
/** Ítems de menú (sin id) para aplicar una semana tipo a la semana del lunes `lunes`. */
export function tipoASemana(tipo, lunes) {
  return (tipo.items || []).map((x) => ({ fecha: D.addDays(lunes, x.dow), comida: x.comida, persona: x.persona, tipo: x.tipo, refId: x.refId, g: x.g, grupo: x.grupo ? `${String(x.grupo).split('@')[0]}@${lunes}` : null, nota: x.nota || '' }));
}
