// Importa el plan de comidas de 4 semanas (data/plan_comidas_v0.json, generado por scripts/plan_comidas.py):
// alimentos de la base argentina, recetas, el menú de 4 semanas desde un lunes y 4 semanas tipo. Todo queda editable.
import { cargarAR, alimentoDeAR } from './alimentos.js';
import { D } from './util.js';
import * as M from './menu.js';

const ARCHIVO = 'data/plan_comidas_v0.json';

/** Registros a guardar (función pura). `existentes`: alimentos ya cargados; se reusan si tienen el mismo fuenteId. */
export function planARegistros(plan, base, lunes, existentes = []) {
  const porId = new Map(base.alimentos.map((a) => [a.id, a]));
  const ya = new Map(existentes.filter((a) => a.fuenteId).map((a) => [a.fuenteId, a]));
  const idAl = new Map(), alimentos = [];
  for (const { ref, sector } of plan.alimentos) {
    if (ya.has(ref)) { idAl.set(ref, ya.get(ref).id); continue; }
    const a = porId.get(ref); if (!a) throw new Error(`Falta ${ref} en la base argentina`);
    const id = `ar_${ref.replace(/[^a-z0-9]+/gi, '_')}`;
    alimentos.push({ ...alimentoDeAR(a, base.meta), id, sector }); idAl.set(ref, id);
  }
  const recetas = plan.recetas.map((r) => ({ id: r.id, nombre: r.nombre, porciones: r.porciones, items: r.items.map((it) => ({ alimentoId: idAl.get(it.ref), g: it.g })), origen: `plan ${plan.version}` }));
  const refId = (x) => (x.tipo === 'receta' ? x.ref : idAl.get(x.ref));
  // Cena compartida: mismo grupo para los dos (se puede quitar a uno solo).
  const tipos = plan.semanas.map((s) => ({ id: `pc_sem${s.n}`, nombre: s.nombre, items: s.items.map((x) => ({ dow: x.dow, comida: x.comida, persona: x.persona, tipo: x.tipo, refId: refId(x), g: x.g, grupo: x.comida === 'cena' ? `pc_${x.dow}_${x.ref}` : null, nota: x.nota || '' })) }));
  const menu = tipos.flatMap((t, i) => M.tipoASemana(t, D.addDays(lunes, 7 * i)));
  return { alimentos, recetas, tipos, menu };
}

/** Carga el plan desde el lunes `lunes`: reemplaza el menú de esas 4 semanas. Devuelve un resumen. */
export async function cargarPlanComidas(lunes) {
  const r = await fetch(ARCHIVO, { cache: 'no-cache' });
  if (!r.ok) throw new Error('No se pudo leer el plan de comidas');
  const plan = await r.json();
  const { live, upsert, remove } = await import('./store.js'); // import diferido: el resto del módulo se prueba en Node
  const reg = planARegistros(plan, await cargarAR(), lunes, live('alimentos'));
  const fin = D.addDays(lunes, 27);
  for (const m of live('menu').filter((m) => m.fecha >= lunes && m.fecha <= fin)) remove('menu', m.id);
  for (const a of reg.alimentos) upsert('alimentos', a);
  for (const x of reg.recetas) upsert('recetas', x);
  for (const t of reg.tipos) upsert('semanas', t);
  for (const m of reg.menu) upsert('menu', m);
  return { menu: reg.menu.length, recetas: reg.recetas.length, alimentos: reg.alimentos.length, leyenda: plan.leyenda };
}
