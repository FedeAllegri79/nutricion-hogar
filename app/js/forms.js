// Formularios de alta y edición. Usan openForm de ui.js (misma hoja inferior que finanzas-hogar).
import { state, upsert, remove, live, byId, P, PERSONAS, whoAmI, setConfig } from './store.js';
import { openForm, openSheet, toast, parseNum } from './ui.js';
import { ctx } from './ctx.js';
import { D, esc, fmt } from './util.js';
import { NUTRIENTES, NUT, GRUPOS } from './nutrientes.js';
import { buscarFDC, buscarCodigo, FUENTES, cargarAR, buscarLocal, alimentoDeAR, resumenOrigen } from './alimentos.js';
import { recetaPor100 } from './calc.js';
import { SECTORES } from './menu.js';
import { PAL } from './energia.js';
import * as SU from './suplementos.js';

export const COMIDAS = [
  { v: 'desayuno', l: 'Desayuno' }, { v: 'almuerzo', l: 'Almuerzo' }, { v: 'merienda', l: 'Merienda' },
  { v: 'cena', l: 'Cena' }, { v: 'colacion', l: 'Colación' },
];
export const ACTIVIDADES = [
  { v: 'kettlebell', l: 'Kettlebell (full body)' }, { v: 'fuerza', l: 'Musculación (gimnasio)' }, { v: 'bici', l: 'Bici' },
  { v: 'padel', l: 'Pádel' }, { v: 'futbol', l: 'Fútbol' }, { v: 'caminata', l: 'Caminata' }, { v: 'correr', l: 'Correr' },
  { v: 'movilidad', l: 'Movilidad / estiramientos' }, { v: 'otro', l: 'Otro' },
];
const PLAN_TIPOS = [...ACTIVIDADES.slice(0, -1), { v: 'bici_o_correr', l: 'Bici o correr' }, ACTIVIDADES[ACTIVIDADES.length - 1]];
export const actLabel = (v) => PLAN_TIPOS.find((a) => a.v === v)?.l || v || '—';
export const comidaLabel = (v) => COMIDAS.find((c) => c.v === v)?.l || v;
const personasOpts = [{ v: 'fede', l: P('fede') }, { v: 'april', l: P('april') }];
const nutOpts = () => Object.entries(GRUPOS).map(([g, l]) => ({ group: l, items: NUTRIENTES.filter((n) => n.g === g).map((n) => ({ v: n.id, l: `${n.n} (${n.u})` })) }));

/** Campos numéricos de nutrientes guardados en v.n (por 100 g o por dosis). */
function nutrientFields(prefix = 'n_') {
  return Object.entries(GRUPOS).map(([g, t]) => ({ title: t, fields: NUTRIENTES.filter((n) => n.g === g).map((n) => ({ k: prefix + n.id, label: n.n, type: 'num', unit: n.u })) }));
}
const packN = (v, prefix = 'n_') => { const n = {}; for (const x of NUTRIENTES) { const val = v[prefix + x.id]; if (val !== '' && val != null) n[x.id] = Number(val); delete v[prefix + x.id]; } return n; };
const unpackN = (n = {}, prefix = 'n_') => Object.fromEntries(Object.entries(n).map(([k, x]) => [prefix + k, Math.round(x * 1000) / 1000]));
const porcionesTxt = (ps = []) => ps.map((p) => `${p.nombre} = ${String(p.g).replace('.', ',')}`).join('\n');
const porcionesParse = (s = '') => s.split('\n').map((l) => l.split('=')).filter((x) => x.length === 2).map(([n, g]) => ({ nombre: n.trim(), g: parseNum(g) })).filter((p) => p.nombre && p.g > 0);

/* ---------- Alimentos ---------- */
export function formAlimento(rec = {}) {
  openForm({
    title: rec.id ? 'Alimento' : 'Alimento nuevo',
    rec: { fuente: 'propio', ...rec, ...unpackN(rec.n), porcionesTxt: porcionesTxt(rec.porciones) },
    groups: [
      { fields: [
        { k: 'nombre', label: 'Nombre', required: true },
        { k: 'marca', label: 'Marca' },
        { k: 'fuente', label: 'Fuente', type: 'select', empty: false, opts: Object.entries(FUENTES).map(([v, l]) => ({ v, l })) },
        { k: 'nombreOrig', label: 'Nombre en la fuente', show: (v) => v.nombreOrig },
        { k: 'codigo', label: 'Código de barras' },
        { k: 'vegetariano', label: 'Apto ovo-lacto vegetariano', type: 'switch' },
      ] },
      { title: 'Compras', fields: [
        { k: 'sector', label: 'Dónde se compra', type: 'select', opts: SECTORES },
        { k: 'paquete_g', label: 'Paquete', type: 'num', unit: 'g', hint: 'Peso neto del envase, para que la lista diga cuántos comprar. Vacío = suelto.' },
        { k: 'paqueteNombre', label: 'Nombre del envase', placeholder: 'paquete, caja, bandeja…', show: (v) => v.paquete_g > 0 },
      ] },
      { title: 'Porciones caseras (una por línea: nombre = gramos)', fields: [{ k: 'porcionesTxt', type: 'textarea', placeholder: 'huevo mediano = 50\ntaza = 160' }] },
      { title: 'Composición por 100 g', note: 'Dejá vacío lo que la fuente no informa: vacío no es cero.', fields: [] },
      ...nutrientFields(),
    ],
    onSave: (v) => {
      const n = packN(v);
      const porciones = porcionesParse(v.porcionesTxt); delete v.porcionesTxt;
      upsert('alimentos', { ...v, n, porciones });
      toast('Alimento guardado');
    },
    onDelete: (r) => remove('alimentos', r.id),
  });
}

/** Buscador: alimentos y recetas propios, base argentina (SARA 2 + ARGENFOODS), USDA por nombre y Open Food Facts por código. Llama onPick({tipo, item}). */
export function elegirAlimento(onPick, { soloAlimentos = false } = {}) {
  const wrap = document.createElement('div');
  wrap.innerHTML = `<div class="search"><input id="q" placeholder="Buscar (ej. lentejas, huevo)…" autocomplete="off"></div>
    <div class="seg" id="src"><button data-s="mios" class="on">Mis alimentos</button><button data-s="ar">Argentina</button><button data-s="usda">USDA</button><button data-s="codigo">Código</button></div>
    <div id="res" class="card" style="padding:4px 12px"></div><div class="note" id="nota"></div>`;
  let src = 'mios', t;
  const res = wrap.querySelector('#res'), q = wrap.querySelector('#q'), nota = wrap.querySelector('#nota');
  const item = (x, i, tipo) => `<li class="li" data-i="${i}" data-tipo="${tipo}"><div class="grow"><div class="t">${esc(x.nombre)}</div><div class="d">${esc([x.marca, tipo === 'receta' ? 'receta' : FUENTES[x.fuente] || '', x.n?.energia != null ? `${fmt.n(x.n.energia, 0)} kcal/100 g` : '', x._origen || ''].filter(Boolean).join(' · '))}</div></div></li>`;
  // Resultados de la base argentina que todavía no están en "Mis alimentos" (se guardan al elegirlos).
  const deAR = async (s, max) => {
    const base = await cargarAR();
    const ya = new Set(live('alimentos').filter((a) => a.fuente === 'sara2' || a.fuente === 'argenfoods').map((a) => a.fuenteId));
    return buscarLocal(base, s, max).filter((a) => !ya.has(a.id)).map((a) => ({ tipo: 'nuevo', item: { ...alimentoDeAR(a, base.meta), _origen: resumenOrigen(a) } }));
  };
  let lista = [];
  const pintar = () => { res.innerHTML = lista.length ? `<ul class="list">${lista.map((x, i) => item(x.item, i, x.tipo)).join('')}</ul>` : '<div class="empty small">Sin resultados</div>'; };
  const buscar = async () => {
    const s = q.value.trim().toLowerCase();
    nota.textContent = '';
    if (src === 'mios') {
      const norm = (x) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      const al = live('alimentos').filter((a) => !s || norm(`${a.nombre} ${a.marca || ''} ${a.nombreOrig || ''}`).includes(norm(s))).map((a) => ({ tipo: 'alimento', item: a }));
      const re = soloAlimentos ? [] : live('recetas').filter((r) => !s || norm(r.nombre).includes(norm(s))).map((r) => ({ tipo: 'receta', item: r }));
      lista = [...re, ...al].slice(0, 60); pintar();
      if (s.length >= 2) {
        try { const ar = await deAR(s, 25); if (q.value.trim().toLowerCase() === s) { lista = [...lista, ...ar].slice(0, 80); pintar(); } }
        catch (e) { nota.textContent = e.message; }
      }
      if (!live('alimentos').length && s.length < 2) nota.textContent = 'Escribí un alimento: se busca en tus alimentos y en la base argentina (SARA 2 y ARGENFOODS).';
    } else if (src === 'ar') {
      if (s.length < 2) { lista = []; res.innerHTML = '<div class="empty small">Escribí al menos 2 letras (ej. lomo, palta, lentejas)</div>'; return; }
      try { lista = await deAR(s, 60); pintar(); nota.textContent = 'Base argentina: SARA 2 (Ministerio de Salud, 2022) y ARGENFOODS (UNLu). Vacío no es cero. "Heredados": nutrientes que el corte no tiene medidos y se toman del promedio SARA 2 de su categoría.'; }
      catch (e) { res.innerHTML = `<div class="empty small">${esc(e.message)}</div>`; }
    } else if (src === 'usda') {
      if (s.length < 3) { lista = []; res.innerHTML = '<div class="empty small">Escribí al menos 3 letras (en inglés: lentils, egg, rice…)</div>'; return; }
      res.innerHTML = '<div class="empty small">Buscando en USDA…</div>';
      try { lista = (await buscarFDC(s, state.config.fdcKey)).map((a) => ({ tipo: 'nuevo', item: a })); pintar(); nota.textContent = 'USDA está en inglés. Al elegir uno se guarda en tus alimentos y le podés poner nombre en español.'; }
      catch (e) { res.innerHTML = `<div class="empty small">${esc(e.message)}</div>`; }
    } else {
      if (s.replace(/\D/g, '').length < 8) { lista = []; res.innerHTML = '<div class="empty small">Escribí el código de barras (8 a 13 números)</div>'; return; }
      const ya = live('alimentos').find((a) => a.codigo === s.replace(/\D/g, ''));
      if (ya) { lista = [{ tipo: 'alimento', item: ya }]; pintar(); return; }
      res.innerHTML = '<div class="empty small">Buscando en Open Food Facts…</div>';
      try { const a = await buscarCodigo(s); lista = a ? [{ tipo: 'nuevo', item: a }] : []; pintar(); if (!a) nota.textContent = 'No está en Open Food Facts: cargalo a mano con la tabla de la etiqueta.'; }
      catch (e) { res.innerHTML = `<div class="empty small">${esc(e.message)}</div>`; }
    }
  };
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(buscar, src === 'mios' ? 50 : 600); });
  wrap.querySelector('#src').onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; src = b.dataset.s; wrap.querySelectorAll('#src button').forEach((x) => x.classList.toggle('on', x === b)); q.inputMode = src === 'codigo' ? 'numeric' : 'text'; q.placeholder = src === 'codigo' ? 'Código de barras' : src === 'usda' ? 'Buscar en inglés (lentils, egg…)' : 'Buscar (ej. lomo, palta)…'; buscar(); };
  res.onclick = (e) => {
    const li = e.target.closest('[data-i]'); if (!li) return;
    const x = lista[Number(li.dataset.i)];
    let r = x;
    if (x.tipo === 'nuevo') {
      const dup = live('alimentos').find((a) => a.fuente === x.item.fuente && a.fuenteId === x.item.fuenteId);
      const { _origen, ...nuevo } = x.item;
      r = { tipo: 'alimento', item: dup || upsert('alimentos', nuevo) };
    }
    sh.close(); onPick(r);
  };
  const sh = openSheet({ title: 'Elegir alimento', body: wrap, left: 'Cerrar' });
  buscar();
  setTimeout(() => q.focus(), 300);
}

/* ---------- Registro de comidas ---------- */
export function nuevoRegistro(def = {}) {
  elegirAlimento(({ tipo, item }) => formRegistro({ persona: ctx.persona, fecha: ctx.fecha, comida: comidaSegunHora(), ...def, tipo, refId: item.id }));
}
function comidaSegunHora() { const h = new Date().getHours(); return h < 11 ? 'desayuno' : h < 15 ? 'almuerzo' : h < 19 ? 'merienda' : 'cena'; }
export function formRegistro(rec) {
  const ref = rec.tipo === 'receta' ? byId('recetas', rec.refId) : byId('alimentos', rec.refId);
  // Receta por tandas: ½, 1 y 1½ porciones del peso cocido (o crudo si no se pesó); también se pueden poner los gramos cocidos.
  const porc = ref?.porciones > 0 ? recetaPor100(ref, live('alimentos')).peso_g / ref.porciones : 0;
  const porciones = rec.tipo === 'receta' ? (porc ? [['½ porción', 0.5], [`1 porción (de ${ref.porciones})`, 1], ['1½ porciones', 1.5]].map(([nombre, f]) => ({ nombre, g: porc * f })) : []) : ref?.porciones || [];
  openForm({
    title: ref?.nombre || 'Comida',
    rec,
    groups: [
      { fields: [
        { k: 'g', label: 'Cantidad', type: 'num', unit: 'g', required: true,
          hint: () => (porciones.length ? 'Porciones: ' + porciones.map((p) => `<button type="button" class="linkbtn" data-sug="${p.g}" data-k="g">${esc(p.nombre)} (${fmt.n(p.g, 0)} g)</button>`).join(' · ') : '') + (rec.tipo === 'receta' && ref && !(ref.pesoFinal_g > 0) ? '<br>Sin peso cocido cargado en la receta: la porción se calcula con el peso crudo. Pesá la tanda cocida y cargala en la receta, o poné acá los gramos cocidos del plato.' : '') },
        { k: 'comida', type: 'seg', opts: COMIDAS },
        { k: 'persona', label: 'Quién', type: 'seg', opts: personasOpts },
        { k: 'fecha', label: 'Fecha', type: 'date' },
      ] },
      { fields: [{ k: 'nota', label: 'Nota' }] },
    ],
    afterRender: (w, v, render) => w.querySelectorAll('[data-sug]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); v.g = Number(b.dataset.sug); render(); })),
    onSave: (v) => { if (!(v.g > 0)) { toast('Poné los gramos'); return false; } upsert('registros', v); toast('Registrado'); },
    onDelete: (r) => remove('registros', r.id),
  });
}

/* ---------- Recetas ---------- */
export function formReceta(rec = { items: [] }) {
  const v0 = { ...rec, items: [...(rec.items || [])] };
  const lista = (v) => {
    const A = new Map(live('alimentos').map((a) => [a.id, a]));
    const r = recetaPor100(v, live('alimentos'));
    return `<div class="fgroup"><div class="gt">Ingredientes (crudos, en gramos)</div>${v.items.map((it, i) => `<div class="field"><label style="width:55%">${esc(A.get(it.alimentoId)?.nombre || '¿alimento borrado?')}</label><div class="ctl"><input data-it="${i}" inputmode="decimal" value="${String(it.g).replace('.', ',')}"><span class="mut small">g</span><button type="button" class="linkbtn" data-quitar="${i}">✕</button></div></div>`).join('')}
      <div class="field"><button type="button" class="linkbtn" data-agregar>+ Agregar ingrediente</button></div></div>
      <div class="note">Total crudo: ${fmt.n(r.crudo_g, 0)} g · ${fmt.n(r.n.energia || 0, 0)} kcal cada 100 g de receta terminada.</div>`;
  };
  const f = openForm({
    title: rec.id ? 'Receta' : 'Receta nueva', rec: v0,
    groups: [
      { fields: [{ k: 'nombre', label: 'Nombre', required: true }, { k: 'porciones', label: 'Rinde (porciones)', type: 'num' }] },
      { fields: [{ k: 'items', type: 'custom', html: lista }] },
      { title: 'Peso final', fields: [{ k: 'pesoFinal_g', label: 'Peso cocido', type: 'num', unit: 'g', hint: 'Pesá la olla llena menos la olla vacía. Si lo dejás vacío se usa el peso crudo (la cocción cambia el agua, no los nutrientes).' }] },
    ],
    afterRender: (w, v, render) => {
      w.querySelectorAll('[data-it]').forEach((inp) => (inp.onchange = () => { v.items[Number(inp.dataset.it)].g = parseNum(inp.value) || 0; render(); }));
      w.querySelectorAll('[data-quitar]').forEach((b) => (b.onclick = () => { v.items.splice(Number(b.dataset.quitar), 1); render(); }));
      const ag = w.querySelector('[data-agregar]'); if (ag) ag.onclick = () => elegirAlimento(({ item }) => { v.items.push({ alimentoId: item.id, g: 100 }); render(); }, { soloAlimentos: true });
    },
    onSave: (v) => { if (!v.items.length) { toast('Agregá ingredientes'); return false; } upsert('recetas', v); toast('Receta guardada'); },
    onDelete: (r) => remove('recetas', r.id),
  });
  return f;
}

/* ---------- Actividad ---------- */
export function formActividad(rec = {}) {
  openForm({
    title: rec.id ? 'Actividad' : 'Actividad nueva',
    rec: { persona: ctx.persona, fecha: ctx.fecha, fuente: 'manual', tipo: 'kettlebell', ...rec, seriesTxt: rec.seriesTxt ?? (rec.series || []).map((s) => (s.series ? `${s.ejercicio} ${s.series}×${s.reps}${s.kg != null ? '×' + String(s.kg).replace('.', ',') : ''}` : s.ejercicio)).join('\n') },
    groups: [
      { fields: [
        { k: 'tipo', label: 'Actividad', type: 'select', empty: false, opts: ACTIVIDADES },
        { k: 'persona', label: 'Quién', type: 'seg', opts: personasOpts },
        { k: 'fecha', label: 'Fecha', type: 'date' },
        { k: 'dur_min', label: 'Duración', type: 'num', unit: 'min', required: true },
        { k: 'rpe', label: 'Esfuerzo percibido', type: 'num', unit: '1–10', hint: 'Escala de Borg CR-10: 1 muy suave, 10 máximo.' },
        { k: 'movilidad', label: 'También hice la movilidad (rutina M)', type: 'switch', show: (v) => v.tipo !== 'movilidad' },
      ] },
      { fields: [
        { k: 'distancia_km', label: 'Distancia', type: 'num', unit: 'km', show: (v) => ['bici', 'caminata', 'correr'].includes(v.tipo) },
        { k: 'fc_media', label: 'FC media', type: 'num', unit: 'lpm' },
        { k: 'kcal', label: 'Energía (reloj)', type: 'num', unit: 'kcal', hint: 'Lo que informa Garmin o Apple. La app no estima energía hasta tener la memoria técnica.' },
        { k: 'fuente', label: 'Origen del dato', type: 'select', empty: false, opts: [{ v: 'manual', l: 'Cargado a mano' }, { v: 'garmin', l: 'Garmin' }, { v: 'apple', l: 'Apple Salud' }] },
      ] },
      { title: 'Ejercicios (uno por línea: ejercicio series×reps×kg; en planchas y paseos, reps = segundos o metros)', show: (v) => ['kettlebell', 'fuerza'].includes(v.tipo), fields: [{ k: 'seriesTxt', type: 'textarea', placeholder: 'swing 4×15×16\ngoblet squat 3×10×16\npress 3×8×12' }] },
      { fields: [{ k: 'nota', label: 'Nota' }] },
    ],
    onSave: (v) => { v.series = parseSeries(v.seriesTxt); delete v.seriesTxt; upsert('actividades', v); toast('Actividad guardada'); },
    onDelete: (r) => remove('actividades', r.id),
  });
}
/** "swing 4×15×16" → {ejercicio:'swing', series:4, reps:15, kg:16}. Acepta x o ×. */
export function parseSeries(txt = '') {
  return String(txt).split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.match(/^(.*?)\s+(\d+)\s*[x×]\s*(\d+)(?:\s*[x×]\s*([\d.,]+))?\s*(?:kg)?$/i);
    return m ? { ejercicio: m[1], series: Number(m[2]), reps: Number(m[3]), kg: m[4] ? parseNum(m[4]) : null } : { ejercicio: l };
  });
}

export function formPlan(rec = {}) {
  const alt = rec.alternativa && typeof rec.alternativa === 'object' ? rec.alternativa : { fede: rec.alternativa || '', april: rec.alternativa || '' };
  openForm({
    title: rec.id ? 'Sesión del plan' : 'Sesión al plan semanal',
    rec: { persona: ctx.persona, modo: 'autonoma', tipo: 'kettlebell', ...rec, dia: String(rec.dia ?? D.dow(ctx.fecha)), altFede: alt.fede || '', altApril: alt.april || '' },
    groups: [
      { fields: [
        { k: 'tipo', label: 'Actividad', type: 'select', empty: false, opts: PLAN_TIPOS },
        { k: 'plantilla', label: 'Rutina de fuerza', type: 'select', empty: 'ninguna', opts: () => live('plantillas').map((p) => ({ v: p.id, l: p.nombre })), show: (v) => ['kettlebell', 'fuerza'].includes(v.tipo) },
        { k: 'persona', label: 'Quién', type: 'seg', opts: [...personasOpts, { v: 'ambos', l: 'Los dos' }] },
        { k: 'dia', type: 'seg', opts: D.DIAS.map((l, i) => ({ v: String(i), l })) },
        { k: 'hora', label: 'Hora', type: 'time' },
        { k: 'dur_min', label: 'Duración', type: 'num', unit: 'min' },
        { k: 'distancia_km', label: 'Distancia', type: 'num', unit: 'km', show: (v) => ['bici', 'caminata', 'correr'].includes(v.tipo) },
        { k: 'clima', label: 'Si llueve', show: (v) => ['bici', 'caminata', 'correr'].includes(v.tipo) },
      ] },
      { note: 'Autónoma: depende solo de ustedes. Depende de otros (fútbol, pádel): si no se arma, se hace la alternativa y cuenta igual.',
        fields: [
          { k: 'modo', type: 'seg', opts: [{ v: 'autonoma', l: 'Autónoma' }, { v: 'depende', l: 'Depende de otros' }] },
          { k: 'altFede', label: `Alternativa ${P('fede')}`, list: 'acts', show: (v) => v.modo === 'depende' && v.persona !== 'april', hint: 'Una actividad (bici, caminata…) o un texto que la nombre.' },
          { k: 'altApril', label: `Alternativa ${P('april')}`, list: 'acts', show: (v) => v.modo === 'depende' && v.persona !== 'fede' },
        ] },
      { fields: [
        { k: 'extra', label: 'Al final', type: 'select', empty: 'nada', opts: () => live('plantillas').map((p) => ({ v: p.id, l: p.nombre })), hint: 'Ej.: la movilidad (rutina M) después de la sesión.' },
        { k: 'opcional', label: 'Opcional (si no se hace no resta)', type: 'switch' },
        { k: 'supuesto', label: 'Marcado SUPUESTO', type: 'switch' }, { k: 'nota', label: 'Nota' }] },
    ],
    afterRender: (w) => { if (!w.querySelector('#acts')) w.insertAdjacentHTML('beforeend', `<datalist id="acts">${ACTIVIDADES.map((a) => `<option value="${a.v}">`).join('')}</datalist>`); },
    onSave: (v) => {
      v.dia = Number(v.dia);
      v.alternativa = v.modo === 'depende' ? { ...(v.persona !== 'april' && v.altFede ? { fede: v.altFede } : {}), ...(v.persona !== 'fede' && v.altApril ? { april: v.altApril } : {}) } : null;
      if (v.alternativa && !Object.keys(v.alternativa).length) v.alternativa = null;
      delete v.altFede; delete v.altApril;
      upsert('plan', v); toast('Plan actualizado');
    },
    onDelete: (r) => remove('plan', r.id),
  });
}

/** Un ejercicio de una rutina de fuerza (plantilla). */
export function formEjercicio(plantilla, i) {
  const e = i == null ? { series: 3, reps: '8-12', descanso_s: 90, kg: {}, excluir_para: [], estado: 'SUPUESTO' } : plantilla.ejercicios[i];
  openForm({
    title: i == null ? 'Ejercicio nuevo' : e.ejercicio,
    rec: { ...e, id: i == null ? undefined : `ej${i}`, kgFede: e.kg?.fede ?? '', kgApril: e.kg?.april ?? '', exFede: (e.excluir_para || []).includes('fede'), exApril: (e.excluir_para || []).includes('april'), sup: e.estado === 'SUPUESTO' },
    groups: [
      { fields: [
        { k: 'ejercicio', label: 'Ejercicio', required: true },
        { k: 'series', label: 'Series', type: 'num' },
        { k: 'reps', label: 'Rango', placeholder: '8-15 · 8-12 c/lado · 20-45 s · 30-40 m' },
        { k: 'descanso_s', label: 'Descanso', type: 'num', unit: 's' },
        { k: 'kgFede', label: `Pesa ${P('fede')}`, type: 'num', unit: 'kg' },
        { k: 'kgApril', label: `Pesa ${P('april')}`, type: 'num', unit: 'kg' },
      ] },
      { fields: [
        { k: 'exFede', label: `No lo hace ${P('fede')}`, type: 'switch' },
        { k: 'reemplazo_fede', label: 'Reemplazo', show: (v) => v.exFede, placeholder: 'Ej.: Press de piso a una mano (10 kg)' },
        { k: 'exApril', label: `No lo hace ${P('april')}`, type: 'switch' },
        { k: 'reemplazo_april', label: 'Reemplazo', show: (v) => v.exApril },
        { k: 'sup', label: 'SUPUESTO (a verificar)', type: 'switch' },
      ] },
    ],
    onSave: (v) => {
      const ej = { ejercicio: v.ejercicio, series: v.series, reps: v.reps, descanso_s: v.descanso_s, regla_progresion: e.regla_progresion || 'doble',
        kg: { fede: v.kgFede === '' ? null : v.kgFede, april: v.kgApril === '' ? null : v.kgApril },
        excluir_para: [v.exFede && 'fede', v.exApril && 'april'].filter(Boolean), reemplazo_fede: v.exFede ? v.reemplazo_fede || null : null, reemplazo_april: v.exApril ? v.reemplazo_april || null : null,
        estado: v.sup ? 'SUPUESTO' : 'verificado' };
      const ejercicios = [...plantilla.ejercicios];
      if (i == null) ejercicios.push(ej); else ejercicios[i] = ej;
      upsert('plantillas', { ...plantilla, ejercicios }); toast('Guardado');
    },
    onDelete: i == null ? null : () => upsert('plantillas', { ...plantilla, ejercicios: plantilla.ejercicios.filter((_, j) => j !== i) }),
    deleteLabel: 'Quitar de la rutina',
  });
}
export function formPlantilla(rec = { ejercicios: [] }) {
  openForm({
    title: rec.id ? 'Rutina' : 'Rutina nueva', rec,
    groups: [{ fields: [{ k: 'nombre', label: 'Nombre', required: true, placeholder: 'Full body A' }] }],
    onSave: (v) => { upsert('plantillas', { ejercicios: [], ...v }); toast('Rutina guardada'); },
    onDelete: (r) => remove('plantillas', r.id),
  });
}

/** Registrar una sesión del plan: si tiene rutina de fuerza, propone series × reps × kg según la doble progresión. */
export function registrarDesdePlan(p, fecha, persona, sugeridas) {
  const seriesTxt = (sugeridas || []).map((s) => `${s.ejercicio} ${s.series || 1}×${s.reps ?? ''}${s.kg != null ? `×${String(s.kg).replace('.', ',')}` : ''}`).join('\n');
  formActividad({ persona, fecha, tipo: p.tipo === 'bici_o_correr' ? 'bici' : p.tipo, dur_min: p.dur_min, distancia_km: p.distancia_km, plan: p.id, plantilla: p.plantilla, movilidad: !!p.extra, seriesTxt });
}

/* ---------- Cuerpo y hábitos ---------- */
export function formMedicion(rec = {}) {
  openForm({
    title: rec.id ? 'Medición' : 'Medición nueva',
    rec: { persona: ctx.persona, fecha: D.today(), fuente: 'manual', ...rec },
    groups: [
      { fields: [
        { k: 'persona', label: 'Quién', type: 'seg', opts: personasOpts },
        { k: 'fecha', label: 'Fecha', type: 'date' },
        { k: 'peso_kg', label: 'Peso', type: 'num', unit: 'kg', required: true },
        { k: 'grasa_pct', label: 'Grasa corporal', type: 'num', unit: '%' },
        { k: 'cintura_cm', label: 'Cintura', type: 'num', unit: 'cm', hint: 'A la altura del ombligo, al final de una exhalación normal.' },
        { k: 'fuente', label: 'Origen', type: 'select', empty: false, opts: [{ v: 'manual', l: 'Balanza común / cinta' }, { v: 'garmin', l: 'Balanza Garmin (bioimpedancia)' }, { v: 'otro', l: 'Otro' }] },
      ] },
      { note: 'Pesate en las mismas condiciones (al levantarte, después del baño, antes de comer). El % de grasa por bioimpedancia varía con la hidratación: mirá la tendencia, no el valor de un día.', fields: [] },
    ],
    onSave: (v) => { upsert('mediciones', v); toast('Medición guardada'); },
    onDelete: (r) => remove('mediciones', r.id),
  });
}

export function formHabitos(persona, fecha) {
  const id = `${persona}_${fecha}`;
  openForm({
    title: `Hábitos · ${D.fmt(fecha)}`,
    rec: { persona, fecha, ...(byId('habitos', id) || {}), id },
    groups: [{ fields: [
      { k: 'agua_l', label: 'Agua', type: 'num', unit: 'L' },
      { k: 'pasos', label: 'Pasos', type: 'num' },
      { k: 'sueno_h', label: 'Sueño', type: 'num', unit: 'h' },
      { k: 'alcohol_u', label: 'Alcohol', type: 'num', unit: 'tragos', hint: 'Cantidad de vasos de vino, latas de cerveza o tragos.' },
    ] }],
    onSave: (v) => { upsert('habitos', v); toast('Guardado'); },
  });
}

/* ---------- Metas y desafíos ---------- */
const TIPOS_META = {
  dia: [{ v: 'nutriente', l: 'Nutriente en rango' }, { v: 'habito', l: 'Hábito (agua, pasos, sueño, alcohol)' }, { v: 'registro', l: 'Registrar comidas' }, { v: 'actividad_min', l: 'Minutos de actividad' }],
  semana: [{ v: 'aerobico_eq', l: 'Minutos equivalentes moderados (OMS)' }, { v: 'fuerza_dias', l: 'Días de fuerza' }, { v: 'movilidad_dias', l: 'Días de movilidad' }, { v: 'aerobico_min', l: 'Minutos aeróbicos (sin fuerza ni movilidad)' }, { v: 'sesiones', l: 'Sesiones de ejercicio' }, { v: 'actividad_min', l: 'Minutos de actividad' }, { v: 'plan', l: 'Cumplir el plan semanal' }, { v: 'menu', l: 'Cumplir el menú planificado' }, { v: 'nutriente', l: 'Promedio semanal de un nutriente' }],
};
const HABITOS = [{ v: 'agua_l', l: 'Agua (L)' }, { v: 'pasos', l: 'Pasos' }, { v: 'sueno_h', l: 'Sueño (h)' }, { v: 'alcohol_u', l: 'Alcohol (tragos)' }];
export function formMeta(rec = {}) {
  openForm({
    title: rec.id ? 'Meta' : 'Meta nueva',
    rec: { persona: ctx.persona, periodo: 'dia', tipo: 'nutriente', peso: 1, desde: D.today(), ...rec },
    groups: [
      { fields: [
        { k: 'persona', label: 'De quién', type: 'seg', opts: personasOpts },
        { k: 'periodo', type: 'seg', opts: [{ v: 'dia', l: 'Diaria' }, { v: 'semana', l: 'Semanal' }], onChange: (v) => { v.tipo = TIPOS_META[v.periodo][0].v; } },
        { k: 'tipo', label: 'Tipo', type: 'select', empty: false, opts: (v) => TIPOS_META[v.periodo || 'dia'] },
        { k: 'nutId', label: 'Nutriente', type: 'select', opts: nutOpts, show: (v) => v.tipo === 'nutriente' },
        { k: 'campo', label: 'Hábito', type: 'select', opts: HABITOS, show: (v) => v.tipo === 'habito' },
        { k: 'actividad', label: 'Actividad', type: 'select', opts: ACTIVIDADES, empty: 'cualquiera', show: (v) => v.tipo === 'sesiones' },
      ] },
      { note: (v) => ['plan', 'menu'].includes(v.tipo) ? 'El valor es la fracción cumplida (sesiones hechas o comidas del menú registradas): mínimo 0,8 = 80 %.' : v.tipo === 'registro' ? 'Cantidad de comidas distintas registradas en el día.' : 'Dejá vacío el lado que no aplique (por ej. solo máximo para alcohol o sodio).',
        fields: [
          { k: 'min', label: 'Mínimo', type: 'num' },
          { k: 'max', label: 'Máximo', type: 'num' },
          { k: 'peso', label: 'Peso en el puntaje', type: 'num', hint: '1 = normal, 2 = cuenta el doble.' },
          { k: 'desde', label: 'Desde', type: 'date' },
          { k: 'pausada', label: 'Pausada', type: 'switch' },
        ] },
      { fields: [{ k: 'nota', label: 'Por qué / fuente', type: 'textarea', placeholder: 'Ej.: valor provisorio hasta la memoria técnica (SUPUESTO)' }] },
    ],
    onSave: (v) => {
      if (v.min === '' && v.max === '') { toast('Poné un mínimo o un máximo'); return false; }
      if (v.tipo === 'nutriente' && !v.nutId) { toast('Elegí el nutriente'); return false; }
      upsert('metas', v); toast('Meta guardada');
    },
    onDelete: (r) => remove('metas', r.id),
  });
}

export function formDesafio(rec = {}) {
  openForm({
    title: rec.id ? 'Desafío' : 'Desafío de la semana',
    rec: { semana: D.lunes(D.today()), tipo: 'actividad', puntos: 100, ...rec },
    groups: [
      { fields: [
        { k: 'titulo', label: 'Nombre', required: true, placeholder: 'Ej.: 5 días con 25 g de fibra' },
        { k: 'semana', label: 'Semana del lunes', type: 'date' },
        { k: 'tipo', label: 'Gana quien más días…', type: 'select', empty: false, opts: [{ v: 'actividad', l: 'hace actividad' }, { v: 'nutriente', l: 'cumple un nutriente' }, { v: 'registro', l: 'registra sus comidas' }, { v: 'manual', l: 'lo decidimos a mano' }] },
        { k: 'actividad', label: 'Actividad', type: 'select', opts: ACTIVIDADES, empty: 'cualquiera', show: (v) => v.tipo === 'actividad' },
        { k: 'nutId', label: 'Nutriente', type: 'select', opts: nutOpts, show: (v) => v.tipo === 'nutriente' },
        { k: 'min', label: 'Mínimo diario', type: 'num', show: (v) => v.tipo === 'nutriente' },
        { k: 'max', label: 'Máximo diario', type: 'num', show: (v) => v.tipo === 'nutriente' },
        { k: 'ganador', label: 'Ganador', type: 'seg', opts: [...personasOpts, { v: 'empate', l: 'Empate' }], show: (v) => v.tipo === 'manual' },
        { k: 'puntos', label: 'Puntos en juego', type: 'num' },
        { k: 'premio', label: 'Premio (opcional)', placeholder: 'Ej.: el que pierde cocina el domingo' },
      ] },
    ],
    onSave: (v) => { v.semana = D.lunes(v.semana); upsert('desafios', v); toast('Desafío guardado'); },
    onDelete: (r) => remove('desafios', r.id),
  });
}

/* ---------- Suplementos y análisis ---------- */
export function formSuplemento(rec = {}) {
  openForm({
    title: rec.id ? 'Suplemento' : 'Suplemento nuevo',
    rec: { persona: ctx.persona, diario: true, dosis: 1, desde: D.today(), envases: 1, ...rec, ...unpackN(rec.n, 's_') },
    groups: [
      { fields: [
        { k: 'productoId', label: 'Producto', type: 'select', empty: 'otro (cargar a mano)', opts: () => SU.catalogo().productos.map((p) => ({ v: p.id, l: p.nombre })),
          onChange: (v) => { const p = SU.producto(v.productoId); if (!p) return; v.nombre = p.nombre; v.porcion = p.porcion; v.unidades_envase = p.unidades_envase; v.vegetariano = p.vegetariano;
            for (const x of NUTRIENTES) delete v['s_' + x.id]; Object.assign(v, unpackN(Object.fromEntries(Object.entries(p.aporte).filter(([k]) => NUT[k])), 's_')); } },
        { k: 'nombre', label: 'Nombre', required: true, placeholder: 'Ej.: B12 1000 µg' },
        { k: 'persona', label: 'De quién', type: 'seg', opts: personasOpts },
        { k: 'dosis', label: 'Porciones por día', type: 'num', hint: (v) => v.porcion?.cantidad ? `1 porción = ${fmt.n(v.porcion.cantidad, 1)} ${esc(v.porcion.unidad)} (etiqueta).` : '' },
        { k: 'indicacion_medica', label: 'Indicado por el médico', type: 'switch' },
        { k: 'envases', label: 'Envases comprados', type: 'num', show: (v) => v.unidades_envase > 0, hint: 'Para avisar en la lista de compras cuando quedan menos de 7 días.' },
        { k: 'diario', label: 'Todos los días', type: 'switch', hint: 'Si está activo cuenta solo; un día que no lo tomes, desmarcalo en Hoy.' },
        { k: 'desde', label: 'Desde', type: 'date' }, { k: 'hasta', label: 'Hasta', type: 'date' },
      ] },
      { title: 'Contenido por porción (de la etiqueta)', note: (v) => SU.producto(v.productoId)?.nota ? esc(SU.producto(v.productoId).nota) : '', fields: [] },
      ...nutrientFields('s_').filter((g) => g.title !== GRUPOS.macro),
    ],
    onSave: (v) => { v.n = packN(v, 's_'); upsert('suplementos', v); toast('Suplemento guardado'); },
    onDelete: (r) => remove('suplementos', r.id),
  });
}

export const MARCADORES = ['Hemoglobina', 'Ferritina', 'Hierro sérico', 'Transferrina (saturación)', 'Vitamina B12', 'Folato sérico', 'Vitamina D (25-OH)', 'Zinc', 'TSH', 'Glucemia', 'Colesterol total', 'LDL', 'HDL', 'Triglicéridos', 'Creatinina', 'Calcio', 'Homocisteína'];
export function formAnalisis(rec = {}) {
  openForm({
    title: rec.id ? 'Análisis' : 'Resultado de análisis',
    rec: { persona: ctx.persona, fecha: D.today(), ...rec },
    groups: [{ fields: [
      { k: 'persona', label: 'De quién', type: 'seg', opts: personasOpts },
      { k: 'fecha', label: 'Fecha de extracción', type: 'date' },
      { k: 'marcador', label: 'Marcador', type: 'select', empty: false, opts: MARCADORES.map((m) => ({ v: m, l: m })) },
      { k: 'valor', label: 'Valor', type: 'num', required: true },
      { k: 'unidad', label: 'Unidad', placeholder: 'tal cual el informe (ng/mL, pg/mL…)' },
      { k: 'refMin', label: 'Referencia mín.', type: 'num' }, { k: 'refMax', label: 'Referencia máx.', type: 'num' },
      { k: 'lab', label: 'Laboratorio' },
    ] }, { note: 'Se guarda tal cual el informe. Los rangos son los del laboratorio; la interpretación la hace tu médico.', fields: [] }],
    onSave: (v) => { upsert('analisis', v); toast('Guardado'); },
    onDelete: (r) => remove('analisis', r.id),
  });
}

/* ---------- Perfil y ajustes ---------- */
export function formPerfil(persona) {
  openForm({
    title: `Perfil de ${P(persona)}`,
    rec: { id: persona, ...(byId('perfiles', persona) || {}), noMeGustaTxt: (byId('perfiles', persona)?.noMeGusta || []).join('\n') },
    groups: [
      { fields: [
        { k: 'sexo', label: 'Sexo', type: 'seg', opts: [{ v: 'm', l: 'Masculino' }, { v: 'f', l: 'Femenino' }] },
        { k: 'nacimiento', label: 'Nacimiento', type: 'date' },
        { k: 'altura_m', label: 'Altura', type: 'num', unit: 'm', hint: 'Medida descalzo, en metros (ej. 1,76).' },
        { k: 'dieta', label: 'Alimentación', type: 'seg', opts: [{ v: 'omnivora', l: 'Omnívora' }, { v: 'ovolacto', l: 'Ovo-lacto vegetariana' }] },
        { k: 'salYodada', label: 'Usa sal yodada', type: 'switch' },
      ] },
      { title: 'Energía', note: 'Actividad física diaria según NASEM 2023 (Tabla 5-4: rangos de PAL). No hay una herramienta válida para clasificarla (NASEM p. 147): elegí la que mejor te describa; el peso real corrige el objetivo.', fields: [
        { k: 'pal', label: 'Actividad diaria', type: 'select', opts: PAL.map((x) => ({ v: x.v, l: `${x.l} (PAL ${x.pal})` })) },
        { k: 'metaPeso', label: 'Meta', type: 'seg', opts: [{ v: 'mantener', l: 'Mantener' }, { v: 'bajar', l: 'Bajar grasa' }] },
        { k: 'ritmo_pct', label: 'Ritmo', type: 'num', unit: '% peso/sem', show: (v) => v.metaPeso === 'bajar', hint: 'Fracción del peso a perder por semana. El hilo de ciencia recomienda 0,7 %; lo decidís vos.' },
      ] },
      { fields: [{ k: 'objetivo', label: 'Objetivo', type: 'textarea' }] },
      { title: 'Aviso de salud', note: 'Se ve en el perfil y se sincroniza cifrado. No se publica en ningún lado.', fields: [{ k: 'aviso', type: 'textarea', placeholder: 'Ej.: indicación del médico o kinesiólogo antes de cargar peso' }] },
      { title: 'No me gusta (uno por línea)', note: 'El menú avisa cuando un plato o un ingrediente contiene alguna de estas palabras.', fields: [{ k: 'noMeGustaTxt', type: 'textarea', placeholder: 'aceitunas\ntomate crudo' }] },
    ],
    onSave: (v) => { v.noMeGusta = String(v.noMeGustaTxt || '').split('\n').map((x) => x.trim()).filter(Boolean); delete v.noMeGustaTxt; upsert('perfiles', v); toast('Perfil guardado'); },
  });
}
export function formNombres() {
  openForm({
    title: 'Nombres', rec: { ...state.config.personas },
    groups: [{ fields: [{ k: 'fede', label: 'Persona 1' }, { k: 'april', label: 'Persona 2' }] }],
    onSave: (v) => setConfig({ personas: { fede: v.fede || 'Fede', april: v.april || 'April' } }),
  });
}
export { PERSONAS, whoAmI, NUT };
