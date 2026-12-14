// Pantallas y formularios del menú semanal, la cocción en tanda y la lista de compras.
import { live, byId, upsert, remove, P, PERSONAS, db } from './store.js';
import { ctx } from './ctx.js';
import { D, esc, fmt, uid } from './util.js';
import { svg, toast, openForm, openSheet } from './ui.js';
import { NUT } from './nutrientes.js';
import { recetaPor100 } from './calc.js';
import * as M from './menu.js';
import * as F from './forms.js';
import * as SU from './suplementos.js';
import { cargarPlanComidas } from './plan-comidas.js';

const n0 = (x) => fmt.n(x, 0), n1 = (x) => fmt.n(x, 1);
const back = () => `<button class="linkbtn" data-back style="margin:4px 2px 0">${svg('left')} Volver</button>`;
const kg = (g) => (g >= 1000 ? `${fmt.n(g / 1000, 2)} kg` : `${n0(g)} g`);
const nombreRef = (m) => (m.tipo === 'receta' ? byId('recetas', m.refId) : byId('alimentos', m.refId))?.nombre || '¿borrado?';
const sectorL = (s) => M.SECTORES.find((x) => x.v === s)?.l || 'Sin sector (tocá para asignarlo)';

/** Gramos sugeridos: lo último que esa persona comió de eso; si no, una porción; si no, 100 g. */
function gSugerido(persona, tipo, refId) {
  const ult = live('registros').filter((r) => r.persona === persona && r.refId === refId).sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0];
  if (ult) return Number(ult.g);
  if (tipo === 'receta') { const r = byId('recetas', refId); if (r?.porciones > 0) return Math.round(recetaPor100(r, live('alimentos')).peso_g / r.porciones); }
  else { const p = byId('alimentos', refId)?.porciones?.[0]; if (p) return p.g; }
  return 100;
}

/* ---------- Agregar o editar un ítem del menú ---------- */
export function nuevoItemMenu(def = {}) {
  F.elegirAlimento(({ tipo, item }) => formItemMenu({ fecha: ctx.fecha, comida: 'cena', para: 'ambos', ...def, tipo, refId: item.id }));
}
export function formItemMenu(rec) {
  if (rec.id) {
    return openForm({
      title: `${nombreRef(rec)} · ${P(rec.persona)}`, rec,
      groups: [
        { fields: [
          { k: 'g', label: 'Cantidad', type: 'num', unit: 'g', required: true, hint: rec.tipo === 'receta' ? 'Gramos de receta terminada.' : '' },
          { k: 'comida', type: 'seg', opts: F.COMIDAS },
          { k: 'fecha', label: 'Fecha', type: 'date' },
          { k: 'nota', label: 'Nota' },
        ] },
        { note: rec.grupo ? 'Es una comida compartida: si ese día come otra cosa (un cumpleaños, una pizza), quitala solo para esta persona.' : '', fields: [] },
      ],
      deleteLabel: `Quitar del menú de ${P(rec.persona)}`,
      onSave: (v) => { upsert('menu', v); toast('Menú actualizado'); },
      onDelete: (r) => remove('menu', r.id),
    });
  }
  const g0 = Object.fromEntries(PERSONAS.map((p) => [`g_${p}`, gSugerido(p, rec.tipo, rec.refId)]));
  openForm({
    title: nombreRef(rec), rec: { ...g0, ...rec },
    groups: [
      { fields: [
        { k: 'para', label: 'Para', type: 'seg', opts: [{ v: 'ambos', l: 'Los dos' }, ...PERSONAS.map((p) => ({ v: p, l: P(p) }))] },
        ...PERSONAS.map((p) => ({ k: `g_${p}`, label: `Cantidad ${P(p)}`, type: 'num', unit: 'g', show: (v) => v.para === 'ambos' || v.para === p })),
        { k: 'comida', type: 'seg', opts: F.COMIDAS },
        { k: 'fecha', label: 'Día', type: 'date' },
        { k: 'repetir', label: 'Repetir', type: 'select', empty: false, opts: [{ v: '', l: 'Solo ese día' }, { v: 'lv', l: 'De lunes a viernes de esa semana' }, { v: 'sem', l: 'Toda esa semana' }] },
        { k: 'nota', label: 'Nota', placeholder: 'Ej.: vianda, tanda del domingo' },
      ] },
    ],
    onSave: (v) => {
      const quienes = v.para === 'ambos' ? PERSONAS : [v.para];
      if (quienes.some((p) => !(Number(v[`g_${p}`]) > 0))) { toast('Poné los gramos'); return false; }
      const l = D.lunes(v.fecha);
      const dias = v.repetir === 'lv' ? [0, 1, 2, 3, 4].map((i) => D.addDays(l, i)) : v.repetir === 'sem' ? [0, 1, 2, 3, 4, 5, 6].map((i) => D.addDays(l, i)) : [v.fecha];
      for (const f of dias) {
        const grupo = quienes.length > 1 ? uid() : null;
        for (const p of quienes) upsert('menu', { fecha: f, comida: v.comida, persona: p, tipo: v.tipo, refId: v.refId, g: Number(v[`g_${p}`]), grupo, nota: v.nota || '' });
      }
      toast(dias.length > 1 ? `Agregado en ${dias.length} días` : 'Agregado al menú');
    },
  });
}

/** Registra como comido todo lo pendiente del menú (persona, fecha y, si se indica, una comida). */
export function comiLoPlaneado(persona, fecha, comida) {
  const pend = M.pendientes(persona, fecha, db(), comida);
  for (const m of pend) upsert('registros', { persona, fecha, comida: m.comida, tipo: m.tipo, refId: m.refId, g: m.g, menuId: m.id });
  toast(pend.length ? `Registrado: ${pend.length} del menú` : 'No queda nada pendiente del menú');
}

/** Línea de pendientes del menú para la pantalla Comidas. */
export function pendientesHtml(persona, fecha, comida) {
  const pend = M.pendientes(persona, fecha, db(), comida);
  if (!pend.length) return '';
  return `<div class="small mut" style="margin-top:6px">Del menú: ${pend.map((m) => `${esc(nombreRef(m))} (${n0(m.g)} g)`).join(', ')} · <button class="linkbtn" data-comi="${comida}">Lo comí</button></div>`;
}

/* ---------- Pantalla Menú ---------- */
export function vMenu(el) {
  const lunes = D.lunes(ctx.fecha), d = db(), hoy = D.today();
  const items = M.menuSemana(lunes, d);
  const tipos = live('semanas');
  const avisos = PERSONAS.map((p) => {
    const a = M.avisosMenu(p, lunes, d);
    const ng = M.noMeGusta(p, items, d, byId('perfiles', p)?.noMeGusta || []);
    const hayMetas = live('metas').some((m) => m.persona === p && m.tipo === 'nutriente' && !m.pausada);
    return `<div style="margin:6px 0"><b>${esc(P(p))}</b> <span class="small mut">${a.dias ? `${a.dias} ${a.dias === 1 ? 'día' : 'días'} con menú · ${n0(a.prom.energia || 0)} kcal y ${n0(a.prom.prot || 0)} g de proteína por día` : 'sin menú esta semana'}</span>
      ${a.avisos.map((x) => { const nu = NUT[x.meta.nutId]; return `<div class="small">⚠ ${esc(nu?.n || x.meta.nutId)}: ${n1(x.valor)} ${esc(nu?.u || '')}/día, ${x.falta != null ? `faltan ${n1(x.falta)}` : `sobran ${n1(x.sobra)}`} ${esc(nu?.u || '')} para la meta</div>`; }).join('')}
      ${ng.map((x) => `<div class="small">✗ ${esc(nombreRef(x.item))} el ${esc(D.DIAS[D.dow(x.item.fecha)])}: no le gusta «${esc(x.palabra)}»</div>`).join('')}
      ${a.dias && !a.avisos.length && hayMetas ? '<div class="small">✓ El menú cubre las metas de nutrientes</div>' : ''}
      ${a.dias && !hayMetas ? '<div class="small mut">Sin metas de nutrientes cargadas: no hay contra qué comparar.</div>' : ''}</div>`;
  }).join('');
  const dias = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const f = D.addDays(lunes, i);
    const its = items.filter((m) => m.fecha === f);
    const porComida = F.COMIDAS.map((c) => {
      const xs = its.filter((m) => m.comida === c.v); if (!xs.length) return '';
      // agrupa por plato: mismo alimento o receta en la misma comida
      const platos = new Map(); for (const m of xs) { const k = `${m.tipo}_${m.refId}`; (platos.get(k) || platos.set(k, []).get(k)).push(m); }
      return [...platos.values()].map((ms) => `<li class="li" data-mid="${ms[0].id}"><div class="grow"><div class="t">${esc(nombreRef(ms[0]))}</div><div class="d">${esc(c.l)} · ${ms.map((m) => `<span data-mid="${m.id}">${esc(P(m.persona))} ${n0(m.g)} g${M.registroDe(m, d) ? ' ✓' : ''}</span>`).join(' · ')}${ms[0].nota ? ' · ' + esc(ms[0].nota) : ''}</div></div></li>`).join('');
    }).join('');
    return `<div class="card"><h3>${esc(D.dayLabel(f))}<span class="sp"></span>${f <= hoy && its.length ? `<a data-comidia="${f}">Lo comí</a>` : ''}<a data-add="${f}">+ Agregar</a></h3>${porComida ? `<ul class="list">${porComida}</ul>` : '<div class="small mut">Sin planear</div>'}</div>`;
  }).join('');
  const compite = live('metas').some((m) => m.tipo === 'menu');
  el.innerHTML = `${back()}
    <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn sm" data-go="compras">Lista de compras</button><button class="btn sm ghost" data-copiar>Copiar semana anterior</button><button class="btn sm ghost" data-tipo>Semanas tipo${tipos.length ? ` (${tipos.length})` : ''}</button><button class="btn sm ghost" data-plan4>Cargar plan de 4 semanas</button></div>
    <div class="card"><h3>Cómo viene la semana</h3>${avisos}<div class="note">Solo avisa: los cambios los deciden ustedes. Compara el promedio diario previsto con las metas diarias de cada uno.</div></div>
    ${dias}
    ${compite ? '' : '<div class="callout"><b>¿Suma a la competencia?</b> Crea una meta semanal por persona: comer al menos el 80 % del menú planeado. <button class="linkbtn" data-competir>Sumar</button></div>'}
    <div class="note">Una comida para los dos se carga una vez con la cantidad de cada uno. Si un día alguno come otra cosa, tocá su nombre en ese plato y quitalo solo para esa persona.</div>`;
  el.querySelector('[data-back]').onclick = () => ctx.back();
  el.onclick = (e) => {
    const g = e.target.closest('[data-go]'); if (g) return ctx.go(g.dataset.go);
    const a = e.target.closest('[data-add]'); if (a) return nuevoItemMenu({ fecha: a.dataset.add });
    const cd = e.target.closest('[data-comidia]'); if (cd) { for (const p of PERSONAS) comiLoPlaneado(p, cd.dataset.comidia); return; }
    const mi = e.target.closest('[data-mid]'); if (mi) return formItemMenu(byId('menu', mi.dataset.mid));
    if (e.target.closest('[data-copiar]')) return copiarSemana(D.addDays(lunes, -7), lunes);
    if (e.target.closest('[data-tipo]')) return hojaSemanasTipo(lunes);
    if (e.target.closest('[data-plan4]')) {
      if (!confirm(`Carga el plan de comidas propuesto para 4 semanas desde el lunes ${D.fmt(lunes)}. Reemplaza el menú de esas 4 semanas y las recetas del plan. Después se cambia plato por plato. ¿Seguir?`)) return;
      return cargarPlanComidas(lunes).then((r) => toast(`Plan cargado: ${r.menu} platos y ${r.recetas} recetas`)).catch((er) => toast(er.message));
    }
    if (e.target.closest('[data-competir]')) {
      for (const p of PERSONAS) upsert('metas', { id: `menu_${p}`, persona: p, periodo: 'semana', tipo: 'menu', min: 0.8, max: '', peso: 1, desde: lunes, nota: 'Comer al menos el 80 % del menú planeado (decisión de Fede, 2026-12-07).' });
      toast('Meta semanal creada para los dos');
    }
  };
}

function agregarItems(nuevos, lunes, reemplazar) {
  const ya = M.menuSemana(lunes, db());
  if (ya.length && reemplazar) for (const m of ya) remove('menu', m.id);
  for (const x of nuevos) upsert('menu', x);
}
function copiarSemana(desde, hasta) {
  const prev = M.menuSemana(desde, db());
  if (!prev.length) return toast('La semana anterior no tiene menú');
  const ya = M.menuSemana(hasta, db()).length;
  if (ya && !confirm('Esta semana ya tiene menú. ¿Reemplazarlo por el de la semana anterior?')) return;
  agregarItems(M.tipoASemana({ items: M.semanaATipo(desde, db()) }, hasta), hasta, true);
  toast(`Copiado: ${prev.length} ítems`);
}

function hojaSemanasTipo(lunes) {
  const tipos = live('semanas');
  const wrap = document.createElement('div');
  wrap.innerHTML = `<div class="card">${tipos.length ? `<ul class="list">${tipos.map((t) => `<li class="li"><div class="grow"><div class="t">${esc(t.nombre)}</div><div class="d">${t.items.length} ítems · ${esc([...new Set(t.items.map((x) => P(x.persona)))].join(' y '))}</div></div><button class="btn sm" data-usar="${t.id}">Usar</button><button class="linkbtn" data-borrar="${t.id}" style="margin-left:8px">✕</button></li>`).join('')}</ul>` : '<div class="empty small">Todavía no hay semanas tipo</div>'}</div>
    <div class="fgroup"><div class="field"><label>Nombre</label><div class="ctl"><input id="tn" placeholder="Ej.: Semana pollo y batata"></div></div>
      <div class="field"><label>De quién</label><div class="ctl"><select id="tp"><option value="">Los dos</option>${PERSONAS.map((p) => `<option value="${p}">${esc(P(p))}</option>`).join('')}</select></div></div></div>
    <button class="btn" data-guardar>Guardar esta semana como tipo</button>
    <div class="note">«Usar» agrega la semana tipo a la semana que estás viendo. Si es de una sola persona, solo reemplaza el menú de esa persona.</div>`;
  const sh = openSheet({ title: 'Semanas tipo', body: wrap, left: 'Cerrar' });
  wrap.onclick = (e) => {
    const u = e.target.closest('[data-usar]');
    if (u) {
      const t = byId('semanas', u.dataset.usar);
      const quienes = [...new Set(t.items.map((x) => x.persona))];
      const ya = M.menuSemana(lunes, db()).filter((m) => quienes.includes(m.persona));
      if (ya.length && !confirm(`Ya hay menú de ${quienes.map(P).join(' y ')} esta semana. ¿Reemplazarlo?`)) return;
      for (const m of ya) remove('menu', m.id);
      for (const x of M.tipoASemana(t, lunes)) upsert('menu', x);
      sh.close(); toast(`«${t.nombre}» aplicada`); return;
    }
    const b = e.target.closest('[data-borrar]');
    if (b && confirm('¿Borrar esta semana tipo?')) { remove('semanas', b.dataset.borrar); sh.close(); return; }
    if (e.target.closest('[data-guardar]')) {
      const nombre = wrap.querySelector('#tn').value.trim(), p = wrap.querySelector('#tp').value || null;
      const its = M.semanaATipo(lunes, db(), p);
      if (!nombre) return toast('Poné un nombre');
      if (!its.length) return toast('La semana no tiene menú');
      upsert('semanas', { nombre, persona: p, items: its });
      sh.close(); toast('Semana tipo guardada');
    }
  };
}

/* ---------- Pantalla Lista de compras y tandas ---------- */
export function vCompras(el) {
  const lunes = D.lunes(ctx.fecha), d = db();
  const L = M.listaCompras(lunes, d);
  const A = new Map(live('alimentos').map((a) => [a.id, a]));
  const cant = (it) => it.manual ? '' : `${kg(it.g)}${it.paquetes ? `<div class="d">${it.paquetes} ${esc(it.paqueteNombre)}${it.paquetes > 1 ? 's' : ''} de ${n0(it.paquete_g)} g</div>` : ''}`;
  const rep = SU.porReponer(D.today(), d);
  const faltan = L.grupos.reduce((a, g) => a + g.items.filter((x) => !x.tildado).length, 0);
  el.innerHTML = `${back()}
    ${L.tandas.length ? `<div class="card"><h3>Cocinar en tanda</h3><ul class="list">${L.tandas.map((t) => `<li class="li" style="display:block"><div class="t">${esc(t.receta.nombre)}</div>
      <div class="d">${kg(t.g)} cocidos para ${t.porciones} comida${t.porciones > 1 ? 's' : ''} = ${fmt.n(t.factor, 2)} veces la receta</div>
      <div class="small mut">${t.ingredientes.map((it) => `${esc(A.get(it.alimentoId)?.nombre || '¿?')} ${kg(Math.ceil(it.g / 5) * 5)}`).join(' · ')}</div></li>`).join('')}</ul>
      <div class="note">Peso cocido de cada receta: el que se cargó en Recetas (si falta, se usa el peso crudo). Repartí la tanda en porciones con los gramos del menú.</div></div>` : ''}
    <div class="card"><h3>Lista de compras<span class="sp"></span><span class="mut">${faltan} por comprar</span></h3>
      ${L.grupos.length ? L.grupos.map((g) => `<div class="gt small mut" style="margin:10px 0 2px;font-weight:650">${esc(sectorL(g.sector))}</div><ul class="list">${g.items.map((it) => `<li class="li" data-al="${it.alimentoId || ''}" ${it.manual ? `data-man="${it.id}"` : ''}><input type="checkbox" data-tilde="${it.id}" ${it.tildado ? 'checked' : ''} style="width:22px;height:22px"><div class="grow"><div class="t" style="${it.tildado ? 'text-decoration:line-through;opacity:.55' : ''}">${esc(it.nombre)}</div></div><div class="amt small">${cant(it)}</div></li>`).join('')}</ul>`).join('')
        : '<div class="empty small">El menú de esta semana está vacío. Armalo en Menú semanal y la lista sale sola.</div>'}
      <button class="linkbtn" data-extra style="margin-top:8px">+ Agregar algo a mano</button></div>
    ${rep.length ? `<div class="card"><h3>Suplementos por reponer</h3><ul class="list">${rep.map(({ s, st }) => `<li class="li" data-sup="${s.id}"><div class="grow"><div class="t">${esc(s.nombre)}</div><div class="d">${esc(P(s.persona))} · quedan ${n0(Math.max(0, st.quedan))} ${esc(st.unidad)} (${n0(Math.max(0, st.dias))} días)</div></div></li>`).join('')}</ul></div>` : ''}
    <div class="row" style="gap:8px"><button class="btn" data-compartir>Compartir lista</button></div>
    <div class="note">Las cantidades son crudas y se redondean hacia arriba a 10 g. Para que diga cuántos paquetes comprar y en qué sector va, completá «Compras» en cada alimento (tocá el nombre).</div>`;
  el.querySelector('[data-back]').onclick = () => ctx.back();
  el.querySelectorAll('[data-tilde]').forEach((c) => (c.onchange = () => { const prev = byId('compras', c.dataset.tilde) || { id: c.dataset.tilde, lunes }; upsert('compras', { ...prev, tildado: c.checked }); }));
  el.onclick = async (e) => {
    if (e.target.closest('[data-tilde]')) return;
    if (e.target.closest('[data-compartir]')) {
      const rp = SU.porReponer(D.today(), db());
      const txt = M.textoLista(M.listaCompras(lunes, db()), lunes) + (rp.length ? `\n\n*Suplementos*\n${rp.map(({ s }) => `• ${s.nombre}`).join('\n')}` : '');
      if (navigator.share) { try { await navigator.share({ text: txt }); } catch { /* cancelado */ } }
      else window.open(`https://wa.me/?text=${encodeURIComponent(txt)}`, '_blank');
      return;
    }
    if (e.target.closest('[data-extra]')) {
      return openForm({ title: 'Agregar a la lista', rec: { sector: 'supermercado' }, groups: [{ fields: [{ k: 'texto', label: 'Qué', required: true, placeholder: 'Ej.: papel de cocina' }, { k: 'sector', label: 'Dónde', type: 'select', empty: false, opts: M.SECTORES }] }],
        onSave: (v) => { upsert('compras', { id: `${lunes}_m_${uid()}`, lunes, manual: true, texto: v.texto, sector: v.sector, tildado: false }); } });
    }
    const su = e.target.closest('[data-sup]'); if (su) return F.formSuplemento(byId('suplementos', su.dataset.sup));
    const man = e.target.closest('[data-man]');
    if (man) { if (confirm('¿Quitar de la lista?')) remove('compras', man.dataset.man); return; }
    const li = e.target.closest('[data-al]');
    if (li && li.dataset.al) F.formAlimento(byId('alimentos', li.dataset.al));
  };
}
