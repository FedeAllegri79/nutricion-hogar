// Pantallas de la app.
import { state, live, byId, upsert, remove, P, PERSONAS, whoAmI, setConfig, db, syncPayload, replaceState, emptyState } from './store.js';
import { ctx } from './ctx.js';
import { D, esc, fmt } from './util.js';
import { svg, toast, progress, lineChart, barChart, openForm } from './ui.js';
import { NUTRIENTES, NUT, GRUPOS, CRITICOS_VEG, KJ_POR_KCAL } from './nutrientes.js';
import * as C from './calc.js';
import * as F from './forms.js';
import { FUENTES } from './alimentos.js';
import * as E from './energia.js';
import { cargarRutina } from './rutina.js';
import * as R from './referencias.js';
import * as MU from './menu-ui.js';
import * as SU from './suplementos.js';
import { alertasNutrientes } from './criticos.js';
import { syncCfg, syncStatus, syncNow, link, unlink } from './sync.js';

const COLOR = { fede: 'var(--c-fede)', april: 'var(--c-april)' };
const back = () => `<button class="linkbtn" data-back style="margin:4px 2px 0">${svg('left')} Volver</button>`;
const bindBack = (el) => el.querySelector('[data-back]')?.addEventListener('click', () => ctx.back());
const n0 = (x) => fmt.n(x, 0), n1 = (x) => fmt.n(x, 1);
/** Valor con unidad y, si es energía, su equivalente en kJ (SI). */
export const conU = (id, v) => (v == null ? '—' : id === 'energia' ? `${n0(v)} kcal <span class="mut tiny">(${n0(v * KJ_POR_KCAL)} kJ)</span>` : `${fmt.n(v, v < 10 ? 1 : 0)} ${NUT[id]?.u || ''}`);
const personaSeg = () => `<div class="seg" id="pseg" style="margin:4px 0 8px">${PERSONAS.map((p) => `<button data-persona="${p}" class="${ctx.persona === p ? 'on' : ''}">${esc(P(p))}</button>`).join('')}</div>`;
const bindPersona = (el) => el.querySelector('#pseg')?.addEventListener('click', (e) => { const b = e.target.closest('[data-persona]'); if (b) { ctx.persona = b.dataset.persona; ctx.render(); } });
const perfil = (p) => byId('perfiles', p) || null;
const edad = (p, f) => D.edad(perfil(p)?.nacimiento, f);
const ultimaMedicion = (p) => live('mediciones').filter((m) => m.persona === p).sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0] || null;

/** Barra de un nutriente contra la meta personal (si hay) o contra la referencia (cuando el hilo de ciencia la cargue). */
function nutBar(id, v, persona, fecha) {
  const m = C.metasDe(persona, fecha, db(), 'dia').find((x) => x.tipo === 'nutriente' && x.nutId === id);
  const ref = R.referencia(id, perfil(persona), edad(persona, fecha));
  const obj = m?.min || m?.max || ref.RDA?.valor || ref.PRI?.valor || ref.AI?.valor;
  const c = m ? C.cumplimiento(v, m.min, m.max) : null;
  const color = c == null ? 'var(--c-nutrientes)' : c >= 1 ? 'var(--pos)' : c >= 0.8 ? 'var(--warn)' : 'var(--neg)';
  const lim = ref.CDRR ? `reducir > ${fmt.n(ref.CDRR.valor, 0)}` : ref.UL && R.fraccionUL(ref.UL) === 'total' ? `máx. ${fmt.n(ref.UL.valor, 1)}` : '';
  const obTxt = m ? [m.min ? `≥ ${fmt.n(m.min, 1)}` : '', m.max ? `≤ ${fmt.n(m.max, 1)}` : ''].filter(Boolean).join(' y ') : [obj ? `${ref.RDA ? 'RDA' : ref.AI ? 'AI' : 'ref.'} ${fmt.n(obj, 1)}` : '', lim].filter(Boolean).join(' · ');
  return `<div class="nut-row"><div><div>${esc(NUT[id].n)}</div>${obj ? progress((v || 0) / obj, color) : ''}</div><div class="right num">${conU(id, v)}</div><div class="right tiny mut">${esc(obTxt)}</div></div>`;
}

/* ================= HOY ================= */
const NIVEL = { rojo: 'bad', amarillo: 'w', info: '' };
function alertasHtml(p, f) {
  const pf = perfil(p), ed = edad(p, f);
  const al = [...alertasNutrientes(p, f, db(), pf, (id) => R.referencia(id, pf, ed), R.fraccionUL), ...SU.alertasSuplementos(p, f, db())];
  return al.length ? `<div class="card"><h3>Avisos de nutrientes y suplementos</h3>${al.map((a) => `<div class="small" style="padding:3px 0"><span class="badge ${NIVEL[a.nivel] ?? ''}">${esc(a.id)}</span> ${esc(a.texto)}</div>`).join('')}<div class="note">Referencias NASEM 2019; reglas de vegetarianos de Melina 2016; suplementos del hilo de suplementación. Información educativa, no reemplaza al médico.</div></div>` : '';
}
export function vHoy(el) {
  const p = ctx.persona, f = ctx.fecha, d = db();
  const evs = Object.fromEntries(PERSONAS.map((x) => [x, C.evaluarDia(x, f, d)]));
  const rachas = Object.fromEntries(PERSONAS.map((x) => [x, C.racha(x, f, d, state.config.umbralRacha)]));
  const ev = evs[p], tot = ev.tot.total;
  const sups = live('suplementos').filter((s) => s.persona === p && (!s.desde || f >= s.desde) && (!s.hasta || f <= s.hasta));
  const tomados = new Set(C.suplementosDelDia(p, f, d).map((s) => s.id));
  const hab = byId('habitos', `${p}_${f}`);
  const acts = C.sesiones(p, f, f, d);
  const planHoy = C.planSemana(p, D.lunes(f), d).filter((x) => x.plan.dia === D.dow(f));
  const metaE = C.metasDe(p, f, d, 'dia').find((m) => m.tipo === 'nutriente' && m.nutId === 'energia');
  const veg = perfil(p)?.dieta === 'ovolacto';
  const sinPerfil = PERSONAS.filter((x) => !perfil(x));
  const sinMetas = !C.metasDe(p, f, d).length;
  el.innerHTML = `
    <div class="duo">${PERSONAS.map((x) => `<div class="kpi" style="border-left:4px solid ${COLOR[x]}"><div class="l">${esc(P(x))} · hoy</div><div class="v num">${evs[x].score == null ? '—' : evs[x].puntos} <span class="small mut">pts</span></div><div class="s">${rachas[x] ? `<span class="streak">🔥 ${rachas[x]} día${rachas[x] > 1 ? 's' : ''}</span>` : 'sin racha'}</div></div>`).join('')}</div>
    ${personaSeg()}
    ${sinPerfil.length ? `<div class="callout"><b>Falta el perfil de ${sinPerfil.map(P).join(' y ')}.</b> Cargalo en Más → Perfiles.</div>` : ''}
    ${sinMetas ? `<div class="callout"><b>${esc(P(p))} no tiene metas.</b> Sin metas no hay puntos. <button class="linkbtn" data-go="metas">Crear metas</button></div>` : ''}

    <div class="card"><h3><span class="sect-dot" style="background:var(--c-hoy)"></span>Energía y macros<span class="sp"></span><a data-go="nutrientes">Todo ›</a></h3>
      ${['energia', 'prot', 'hc', 'gras', 'fibra'].map((id) => nutBar(id, tot[id], p, f)).join('')}
      ${!metaE ? `<div class="note">Sin meta de energía. ${E.ESTADO.listo ? '' : 'El cálculo de gasto energético está pendiente de la memoria técnica; mientras tanto podés cargar una meta provisoria (marcala como SUPUESTO).'}</div>` : ''}
    </div>

    ${veg ? `<div class="card"><h3><span class="sect-dot" style="background:var(--c-nutrientes)"></span>Críticos en dieta vegetariana</h3>
      ${CRITICOS_VEG.filter((id) => id !== 'prot').map((id) => nutBar(id, tot[id], p, f)).join('')}
      <div class="note">${R.listo() ? 'Referencias: NASEM 2019 (RDA o AI; UL y CDRR como límite).' : 'Las referencias (DRI/EFSA) las carga la memoria técnica; hasta entonces solo se ven tus metas.'} Incluye suplementos.</div></div>` : ''}

    <div class="card"><h3><span class="sect-dot" style="background:var(--c-metas)"></span>Metas del día<span class="sp"></span><a data-go="metas">Editar ›</a></h3>
      ${ev.items.length ? ev.items.map((x) => `<div class="row small" style="padding:4px 0"><span class="grow">${esc(metaLabel(x.meta))}</span><span class="num">${x.valor == null ? '<span class="mut">sin dato</span>' : fmt.n(x.valor, 1)}</span><span class="badge ${x.c >= 1 ? 'ok' : x.c >= 0.8 ? 'w' : 'bad'}">${Math.round(x.c * 100)} %</span></div>`).join('') : '<div class="empty small">Sin metas diarias</div>'}
    </div>

    <div class="card"><h3><span class="sect-dot" style="background:var(--c-actividad)"></span>Actividad<span class="sp"></span><a data-go="actividad">Semana ›</a></h3>
      ${planHoy.map((x) => `<div class="row small" style="padding:3px 0"><span class="grow">Plan: ${esc(F.actLabel(x.plan.tipo))}${x.plan.modo === 'depende' ? ` <span class="tiny mut">(${x.plan.alternativa ? `si no se da: ${esc(F.actLabel(x.plan.alternativa))}` : 'depende de otros'})</span>` : ''}</span>${estadoBadge(x.estado)}</div>`).join('')}
      ${acts.length ? `<ul class="list">${acts.map(actLi).join('')}</ul>` : `<div class="note">Nada registrado. <button class="linkbtn" data-new="act">+ Registrar actividad</button></div>`}
    </div>

    ${alertasHtml(p, f)}
    <div class="card"><h3><span class="sect-dot" style="background:var(--c-suple)"></span>Suplementos y hábitos<span class="sp"></span><a data-hab>Hábitos ›</a></h3>
      ${sups.map((s) => `<div class="row small" style="padding:4px 0"><span class="grow">${esc(s.nombre)}</span><label class="switch"><input type="checkbox" data-toma="${s.id}" ${tomados.has(s.id) ? 'checked' : ''}><span></span></label></div>`).join('') || '<div class="note">Sin suplementos cargados.</div>'}
      <div class="small mut" style="margin-top:6px">${hab ? [['agua_l', 'L agua'], ['pasos', 'pasos'], ['sueno_h', 'h sueño'], ['alcohol_u', 'tragos']].filter(([k]) => hab[k] !== '' && hab[k] != null).map(([k, l]) => `${fmt.n(hab[k], 1)} ${l}`).join(' · ') : 'Hábitos del día sin cargar.'}</div>
    </div>`;
  bindPersona(el);
  el.onclick = (e) => {
    const g = e.target.closest('[data-go]'); if (g) return ctx.go(g.dataset.go);
    if (e.target.closest('[data-hab]')) return F.formHabitos(p, f);
    if (e.target.closest('[data-new="act"]')) return F.formActividad();
    const a = e.target.closest('[data-act-id]'); if (a) return F.formActividad(byId('actividades', a.dataset.actId));
  };
  el.querySelectorAll('[data-toma]').forEach((i) => (i.onchange = () => upsert('tomas', { id: `${i.dataset.toma}_${f}`, tomado: i.checked })));
}
export function metaLabel(m) {
  if (m.auto === 'energia') return 'Energía en el objetivo (automática)';
  const lim = [m.min !== '' && m.min != null ? `≥ ${fmt.n(m.min, 1)}` : '', m.max !== '' && m.max != null ? `≤ ${fmt.n(m.max, 1)}` : ''].filter(Boolean).join(' y ');
  const u = m.tipo === 'nutriente' ? NUT[m.nutId]?.u : m.tipo === 'actividad_min' ? 'min' : m.tipo === 'plan' ? '' : '';
  const t = m.tipo === 'nutriente' ? NUT[m.nutId]?.n : m.tipo === 'habito' ? { agua_l: 'Agua (L)', pasos: 'Pasos', sueno_h: 'Sueño (h)', alcohol_u: 'Alcohol (tragos)' }[m.campo]
    : m.tipo === 'registro' ? 'Comidas registradas' : m.tipo === 'actividad_min' ? 'Minutos de actividad' : m.tipo === 'sesiones' ? `Sesiones${m.actividad ? ' de ' + F.actLabel(m.actividad) : ''}` : m.tipo === 'plan' ? 'Plan semanal cumplido' : m.tipo === 'menu' ? 'Menú cumplido' : m.tipo === 'aerobico_eq' ? 'Min. equivalentes moderados' : m.tipo === 'fuerza_dias' ? 'Días de fuerza' : m.tipo === 'movilidad_dias' ? 'Días de movilidad' : m.tipo === 'aerobico_min' ? 'Min. aeróbicos' : m.tipo;
  return `${t} ${lim} ${u || ''}`.trim();
}
const estadoBadge = (s) => `<span class="badge ${s === 'pendiente' ? '' : 'ok'}">${{ hecho: 'hecho', alternativa: 'alternativa', movida: 'otro día', pendiente: 'pendiente' }[s]}</span>`;
const kcalAct = (a) => { const g = E.gastoActividad(a, perfil(a.persona), ultimaMedicion(a.persona)); return g ? `${n0(g.kcal)} kcal<div class="d">${g.estado === 'medido' ? esc(a.fuente !== 'manual' ? a.fuente : '') : 'estimado (MET)'}</div>` : ''; };
const supBadge = (x) => (x ? ' <span class="badge w">SUPUESTO</span>' : '');
const actLi = (a) => `<li class="li" data-act-id="${a.id}"><div class="ic" style="background:var(--c-actividad)">${svg('actividad')}</div><div class="grow"><div class="t">${esc(F.actLabel(a.tipo))}</div><div class="d">${[D.fmt(a.fecha), a.dur_min ? `${n0(a.dur_min)} min` : '', a.distancia_km ? `${n1(a.distancia_km)} km` : '', a.rpe ? `RPE ${a.rpe}` : '', a.series?.length ? `${a.series.length} ejercicios` : ''].filter(Boolean).join(' · ')}</div></div><div class="amt small">${kcalAct(a)}</div></li>`;

/* ================= COMIDAS ================= */
export function vComidas(el) {
  const p = ctx.persona, f = ctx.fecha, d = db();
  const t = C.totalesDia(p, f, d);
  const A = new Map(live('alimentos').map((a) => [a.id, a])), Rc = new Map(live('recetas').map((r) => [r.id, r]));
  const cache = {};
  el.innerHTML = `${personaSeg()}
    <div class="row" style="gap:8px"><button class="btn sm ghost" data-go="menu">Menú semanal</button><button class="btn sm ghost" data-go="compras">Lista de compras</button></div>
    <div class="card hero"><div class="lbl">${esc(P(p))} · ${esc(D.dayLabel(f))}</div><div class="big num">${n0(t.total.energia || 0)} <span class="small mut">kcal</span></div>
      <div class="small mut">${n0((t.total.energia || 0) * KJ_POR_KCAL)} kJ · P ${n0(t.total.prot || 0)} g · HC ${n0(t.total.hc || 0)} g · G ${n0(t.total.gras || 0)} g · Fibra ${n0(t.total.fibra || 0)} g</div></div>
    ${F.COMIDAS.map((c) => {
      const regs = t.registros.filter((r) => r.comida === c.v);
      const sub = t.comida[c.v] || {};
      return `<div class="card"><h3>${esc(c.l)}<span class="sp"></span>${regs.length ? `<span class="mut">${n0(sub.energia || 0)} kcal</span>` : ''}<a data-add="${c.v}">+ Agregar</a></h3>
        ${regs.length ? `<ul class="list">${regs.map((r) => { const it = r.tipo === 'receta' ? Rc.get(r.refId) : A.get(r.refId); const nn = C.deRegistro(r, d, cache); return `<li class="li" data-reg="${r.id}"><div class="grow"><div class="t">${esc(it?.nombre || '¿borrado?')}</div><div class="d">${n0(r.g)} g${r.tipo === 'receta' ? ' · receta' : ''}${r.nota ? ' · ' + esc(r.nota) : ''}</div></div><div class="amt small">${n0(nn.energia || 0)} kcal<div class="d">P ${n1(nn.prot || 0)} g</div></div></li>`; }).join('')}</ul>`
          : `<div class="small mut">Nada todavía. ${c.v !== 'colacion' ? `<button class="linkbtn" data-copiar="${c.v}">Copiar de ayer</button>` : ''}</div>`}${MU.pendientesHtml(p, f, c.v)}</div>`;
    }).join('')}
    <label class="small mut" style="display:flex;gap:8px;align-items:center;margin:6px 4px"><input type="checkbox" id="incompleto" ${byId('habitos', `${p}_${f}`)?.diaIncompleto ? 'checked' : ''}> Día incompleto (no se usa para ajustar el objetivo de energía)</label>
    ${t.suplementos.length ? `<div class="note">Suplementos del día incluidos en los totales: ${t.suplementos.map((s) => esc(s.nombre)).join(', ')}.</div>` : ''}`;
  bindPersona(el);
  el.querySelector('#incompleto').onchange = (e) => upsert('habitos', { persona: p, fecha: f, ...(byId('habitos', `${p}_${f}`) || {}), id: `${p}_${f}`, diaIncompleto: e.target.checked });
  el.onclick = (e) => {
    const go = e.target.closest('[data-go]'); if (go) return ctx.go(go.dataset.go);
    const cm = e.target.closest('[data-comi]'); if (cm) return MU.comiLoPlaneado(p, f, cm.dataset.comi);
    const a = e.target.closest('[data-add]'); if (a) return F.nuevoRegistro({ comida: a.dataset.add });
    const r = e.target.closest('[data-reg]'); if (r) return F.formRegistro(byId('registros', r.dataset.reg));
    const cp = e.target.closest('[data-copiar]');
    if (cp) {
      const ayer = D.addDays(f, -1);
      const prev = live('registros').filter((x) => x.persona === p && x.fecha === ayer && x.comida === cp.dataset.copiar);
      if (!prev.length) return toast('Ayer no hay nada en esa comida');
      for (const x of prev) upsert('registros', { ...x, id: undefined, fecha: f });
      toast(`Copiado: ${prev.length} alimento${prev.length > 1 ? 's' : ''}`);
    }
  };
}

/* ================= NUTRIENTES (detalle) ================= */
export function vNutrientes(el) {
  const p = ctx.persona, f = ctx.fecha, d = db();
  const rango = ctx.params.rango || '1';
  const dias = Number(rango);
  const datos = dias === 1 ? { n: C.totalesDia(p, f, d).total, dias: 1 } : C.promedio(p, D.addDays(f, -(dias - 1)), f, d);
  el.innerHTML = `${back()}${personaSeg()}
    <div class="seg" id="rg">${[['1', 'Día'], ['7', '7 días'], ['30', '30 días']].map(([k, l]) => `<button data-r="${k}" class="${rango === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="note">${dias === 1 ? esc(D.dayLabel(f)) : `Promedio diario de ${datos.dias} día${datos.dias === 1 ? '' : 's'} con registros, hasta el ${D.fmt(f)}.`} Incluye suplementos. Un valor bajo puede deberse a que la fuente del alimento no informa ese nutriente.</div>
    ${Object.entries(GRUPOS).map(([g, t]) => `<div class="card"><h3>${esc(t)}</h3>${NUTRIENTES.filter((n) => n.g === g).map((n) => nutBar(n.id, datos.n[n.id], p, f)).join('')}</div>`).join('')}
    ${cobertura(p, f, d)}`;
  bindBack(el); bindPersona(el);
  el.querySelector('#rg').onclick = (e) => { const b = e.target.closest('[data-r]'); if (b) { ctx.params = { ...ctx.params, rango: b.dataset.r }; ctx.render(); } };
}
/** Qué fracción de los gramos registrados tiene dato de cada nutriente (para no confundir "sin dato" con "cero"). */
function cobertura(p, f, d) {
  const regs = d.registros.filter((r) => r.persona === p && r.fecha === f && r.tipo === 'alimento');
  if (!regs.length) return '';
  const A = new Map(d.alimentos.map((a) => [a.id, a]));
  const tot = regs.reduce((a, r) => a + (Number(r.g) || 0), 0);
  const faltan = NUTRIENTES.map((n) => ({ n, c: regs.reduce((a, r) => a + (A.get(r.refId)?.n?.[n.id] != null ? Number(r.g) || 0 : 0), 0) / (tot || 1) })).filter((x) => x.c < 0.9);
  return faltan.length ? `<div class="card"><h3>Datos incompletos hoy</h3><div class="small mut">${faltan.map((x) => `${esc(x.n.n)} ${Math.round(x.c * 100)} %`).join(' · ')}</div><div class="note">Porcentaje de los gramos comidos (sin recetas) cuyo alimento informa ese nutriente.</div></div>` : '';
}

/* ================= ACTIVIDAD ================= */
export function vActividad(el) {
  const p = ctx.persona, d = db(), lunes = D.lunes(ctx.fecha), dom = D.addDays(lunes, 6);
  const plan = C.planSemana(p, lunes, d);
  const acts = C.sesiones(p, lunes, dom, d).sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  const min = acts.reduce((a, x) => a + (Number(x.dur_min) || 0), 0);
  const hechas = plan.filter((x) => x.estado !== 'pendiente').length;
  el.innerHTML = `${personaSeg()}
    <div class="kpis"><div class="kpi"><div class="l">Sesiones</div><div class="v num">${acts.length}</div><div class="s">${D.fmt(lunes)} al ${D.fmt(dom)}</div></div>
      <div class="kpi"><div class="l">Minutos</div><div class="v num">${n0(min)}</div><div class="s">${plan.length ? `plan ${hechas}/${plan.length}` : 'sin plan'}</div></div></div>
    <div class="card"><h3><span class="sect-dot" style="background:var(--c-plan)"></span>Plan de la semana<span class="sp"></span><a data-go="plan">Editar ›</a></h3>
      ${plan.length ? D.DIAS.map((dl, i) => { const items = plan.filter((x) => x.plan.dia === i); return items.length ? `<div class="plan-day"><div class="small"><b>${dl} ${D.fmt(D.addDays(lunes, i)).slice(0, 5)}</b></div>${items.map((x) => { const alt = C.alternativaDe(x.plan, p); const pl = x.plan.plantilla ? byId('plantillas', x.plan.plantilla) : null; return `<div class="row small" style="padding:3px 0"><span class="grow">${x.plan.hora ? `<b>${esc(x.plan.hora)}</b> ` : ''}${esc(F.actLabel(x.plan.tipo))}${pl ? ` · ${esc(pl.nombre)}` : ''}${x.plan.dur_min ? ` · ${n0(x.plan.dur_min)} min` : ''}${x.plan.extra ? ` + ${esc(byId('plantillas', x.plan.extra)?.nombre?.split(' (')[0] || '')}` : ''}${x.plan.opcional ? ' <span class="badge">opcional</span>' : ''}${x.plan.persona === 'ambos' ? ' · <span class="mut">los dos</span>' : ''}${x.plan.modo === 'depende' ? ` <span class="tiny mut">depende de otros${alt ? ` · si no: ${esc(F.actLabel(alt))}` : ''}</span>` : ''}${x.plan.clima ? ` <span class="tiny mut">· ${esc(x.plan.clima)}</span>` : ''}${supBadge(x.plan.supuesto)}</span>${x.estado === 'pendiente' ? `<button class="linkbtn" data-reg-plan="${x.plan.id}" data-fecha="${x.fecha}">Registrar</button>` : estadoBadge(x.estado)}</div>`; }).join('')}</div>` : ''; }).join('') : '<div class="note">Todavía no hay plan. Armalo con lo que depende solo de ustedes (kettlebell, bici) y sumá lo que depende de otros (fútbol, pádel) con una alternativa.</div>'}
    </div>
    <div class="card"><h3>Registradas</h3>${acts.length ? `<ul class="list">${acts.map(actLi).join('')}</ul>` : '<div class="empty small">Sin actividades esta semana</div>'}</div>
    <div class="note">Garmin y Apple Salud: por ahora se cargan a mano (copiando duración y kcal del reloj). La importación automática está en la fase 3.</div>`;
  bindPersona(el);
  el.onclick = (e) => {
    const g = e.target.closest('[data-go]'); if (g) return ctx.go(g.dataset.go);
    const rp = e.target.closest('[data-reg-plan]');
    if (rp) { const pl = byId('plan', rp.dataset.regPlan); const t = pl.plantilla ? byId('plantillas', pl.plantilla) : null; return F.registrarDesdePlan(pl, rp.dataset.fecha, p, t ? C.sesionSugerida(t, p, db(), rp.dataset.fecha) : null); }
    const a = e.target.closest('[data-act-id]'); if (a) F.formActividad(byId('actividades', a.dataset.actId));
  };
}
export function vPlan(el) {
  const items = live('plan').sort((a, b) => a.dia - b.dia || String(a.hora || '').localeCompare(String(b.hora || '')));
  const altTxt = (x) => { const al = x.alternativa; if (!al) return ''; if (typeof al === 'string') return ` · alternativa: ${esc(F.actLabel(al))}`; return ' · alternativa: ' + Object.entries(al).map(([k, t]) => `${esc(P(k))} ${esc(F.actLabel(t))}`).join(', '); };
  el.innerHTML = `${back()}
    <div class="row" style="gap:8px"><button class="btn sm ghost" data-go="plantillas">Rutinas de fuerza</button><button class="btn sm ghost" data-rutina>${items.length ? 'Reemplazar por la propuesta v1' : 'Cargar rutina propuesta v1'}</button></div>
    <div class="card"><h3>Plan semanal</h3>${items.length ? `<ul class="list">${items.map((x) => `<li class="li" data-id="${x.id}"><div class="ic" style="background:var(--c-plan)">${D.DIAS[x.dia]}</div><div class="grow"><div class="t">${x.hora ? esc(x.hora) + ' · ' : ''}${esc(F.actLabel(x.tipo))}${x.plantilla ? ` · ${esc(byId('plantillas', x.plantilla)?.nombre || '')}` : ''}${x.dur_min ? ` · ${n0(x.dur_min)} min` : ''}${x.extra ? ` + ${esc(byId('plantillas', x.extra)?.nombre || '')}` : ''}${x.opcional ? ' <span class="badge">opcional</span>' : ''}${supBadge(x.supuesto)}</div><div class="d">${esc(P(x.persona))} · ${x.modo === 'depende' ? `depende de otros${altTxt(x)}` : 'autónoma'}${x.clima ? ' · ' + esc(x.clima) : ''}</div></div></li>`).join('')}</ul>` : '<div class="empty small">Tocá + para agregar sesiones o cargá la rutina propuesta</div>'}</div>
    <div class="note">El plan se repite todas las semanas. Una sesión hecha otro día de la misma semana cuenta como cumplida. La propuesta v1 viene del hilo de rutina y trae supuestos (S-R1 a S-R11) que se marcan y se pueden editar.</div>`;
  bindBack(el);
  el.onclick = async (e) => {
    const g = e.target.closest('[data-go]'); if (g) return ctx.go(g.dataset.go);
    if (e.target.closest('[data-rutina]')) {
      if (items.length && !confirm('¿Reemplazar el plan actual por la rutina propuesta v1? Las actividades registradas no se tocan. Las metas de actividad se actualizan.')) return;
      try { const r = await cargarRutina(); toast(`Rutina ${r.version} cargada: ${r.plan} sesiones, ${r.plantillas} rutinas`); } catch (err) { toast(err.message, 4000); }
      return;
    }
    const li = e.target.closest('[data-id]'); if (li) F.formPlan(byId('plan', li.dataset.id));
  };
}
export function vPlantillas(el) {
  const ps = live('plantillas').sort((a, b) => a.nombre.localeCompare(b.nombre));
  const kg = (e, p) => { if ((e.excluir_para || []).includes(p)) return `<span class="mut">${esc(e['reemplazo_' + p] || 'no')}</span>`; const k = C.kgDe(e, p); return k == null ? '—' : `${fmt.n(k, 1)}`; };
  el.innerHTML = `${back()}${ps.length ? ps.map((p) => `<div class="card"><h3>${esc(p.nombre)}<span class="sp"></span><a data-edit="${p.id}">Renombrar</a></h3>
    <table class="tbl"><tr><th>Ejercicio</th><th class="r">Series × rango</th><th class="r">${esc(P('fede'))} kg</th><th class="r">${esc(P('april'))} kg</th></tr>
    ${p.ejercicios.map((e, i) => `<tr data-pl="${p.id}" data-i="${i}"><td>${esc(e.ejercicio)}${e.estado === 'SUPUESTO' ? ' <span class="badge w">S</span>' : ''}<div class="tiny mut">descanso ${n0(e.descanso_s || 0)} s</div></td><td class="r">${e.series}×${esc(e.reps)}</td><td class="r">${kg(e, 'fede')}</td><td class="r">${kg(e, 'april')}</td></tr>`).join('')}</table>
    <button class="linkbtn" data-add="${p.id}" style="margin-top:8px">+ Ejercicio</button></div>`).join('') : '<div class="empty small">Sin rutinas. Cargá la propuesta desde Plan semanal o tocá +.</div>'}
    <div class="callout"><b>Doble progresión.</b> Misma pesa hasta completar todas las series en el tope del rango con técnica limpia; entonces pesa siguiente (6 → 8 → 10 kg) y volver al piso del rango. Con 10 kg: versión unilateral o tempo 3-1-1, +1 serie (máx. 5) o menos descanso. Al registrar una sesión desde el plan, la app propone las cargas. <span class="badge w">SUPUESTO S-R2</span></div>`;
  bindBack(el);
  el.onclick = (e) => {
    const r = e.target.closest('[data-pl]'); if (r) return F.formEjercicio(byId('plantillas', r.dataset.pl), Number(r.dataset.i));
    const a = e.target.closest('[data-add]'); if (a) return F.formEjercicio(byId('plantillas', a.dataset.add), null);
    const ed = e.target.closest('[data-edit]'); if (ed) F.formPlantilla(byId('plantillas', ed.dataset.edit));
  };
}

/* ================= COMPETENCIA ================= */
export function vCompetencia(el) {
  const d = db(), hoy = D.today(), lunes = D.lunes(ctx.fecha), ym = ctx.fecha.slice(0, 7);
  const sem = Object.fromEntries(PERSONAS.map((p) => [p, C.puntosSemana(p, lunes, d, hoy)]));
  const mes = Object.fromEntries(PERSONAS.map((p) => [p, C.puntosMes(p, ym, d, hoy)]));
  const lider = (o) => { const [a, b] = PERSONAS.map((p) => o[p].total); return a === b ? null : a > b ? PERSONAS[0] : PERSONAS[1]; };
  const ls = lider(sem), lm = lider(mes);
  const desafios = live('desafios').filter((x) => x.semana === lunes);
  el.innerHTML = `
    <div class="card hero"><div class="lbl">Semana del ${D.fmt(lunes)}</div>
      <div class="duo" style="margin-top:8px">${PERSONAS.map((p) => `<div class="kpi" style="border-left:4px solid ${COLOR[p]}"><div class="l">${esc(P(p))}${ls === p ? ' 👑' : ''}</div><div class="v num">${n0(sem[p].total)}</div><div class="s">${n0(sem[p].diarios)} diarios · ${n0(sem[p].semanales.reduce((a, x) => a + x.puntos, 0))} semanales · ${n0(sem[p].desafios.reduce((a, x) => a + x.puntos, 0))} desafíos</div></div>`).join('')}</div>
      ${barChart({ labels: D.DIAS, series: PERSONAS.map((p) => ({ name: P(p), color: COLOR[p], values: sem[p].dias.map((x) => x.puntos) })), fmtY: (x) => n0(x) })}
    </div>
    <div class="card"><h3><span class="sect-dot" style="background:var(--c-competencia)"></span>Desafíos de la semana<span class="sp"></span><a data-new="des">+ Nuevo</a></h3>
      ${desafios.length ? `<ul class="list">${desafios.map((x) => { const r = C.resultadoDesafio(x, d); return `<li class="li" data-des="${x.id}"><div class="ic" style="background:var(--c-competencia)">${svg('desafios')}</div><div class="grow"><div class="t">${esc(x.titulo)}</div><div class="d">${PERSONAS.map((p) => `${esc(P(p))} ${r.conteo[p]}`).join(' · ')}${x.premio ? ' · ' + esc(x.premio) : ''}</div></div><div class="amt small">${n0(x.puntos)} pts<div class="d">${r.ganador ? (r.ganador === 'empate' ? 'empate' : 'va ' + esc(P(r.ganador))) : ''}</div></div></li>`; }).join('')}</ul>` : '<div class="note">Sin desafíos. Ideas: “5 días con 30 g de fibra”, “3 sesiones de kettlebell”, “registrar todas las comidas”.</div>'}
    </div>
    <div class="card"><h3>Metas semanales</h3>
      ${PERSONAS.map((p) => sem[p].semanales.length ? `<div class="small" style="margin:6px 0 2px"><b>${esc(P(p))}</b></div>${sem[p].semanales.map((x) => `<div class="row small" style="padding:3px 0"><span class="grow">${esc(metaLabel(x.meta))}</span><span class="num">${x.valor == null ? '—' : fmt.n(x.valor, 2)}</span><span class="badge ${x.c >= 1 ? 'ok' : x.c >= 0.8 ? 'w' : 'bad'}">${x.puntos} pts</span></div>`).join('')}` : `<div class="small mut">${esc(P(p))}: sin metas semanales.</div>`).join('')}
    </div>
    <div class="card"><h3>${esc(D.monthLabel(ym))}</h3>
      <div class="duo">${PERSONAS.map((p) => `<div class="kpi"><div class="l">${esc(P(p))}${lm === p ? ' 👑' : ''}</div><div class="v num">${n0(mes[p].total)}</div><div class="s">racha ${C.racha(p, hoy, d, state.config.umbralRacha)} días</div></div>`).join('')}</div>
      ${lineChart({ labels: mes.fede.semanas.map((s) => D.fmt(s.lunes).slice(0, 5)), series: PERSONAS.map((p) => ({ name: P(p), color: COLOR[p], values: mes[p].semanas.map((s) => s.total) })), fmtY: (x) => n0(x) })}
    </div>
    <div class="callout"><b>Cómo se puntúa.</b> Cada uno compite contra sus propias metas: por día suma hasta 100 puntos según el % de cumplimiento (dentro del rango = 100 %; fuera, proporcional al desvío). Las metas semanales suman 100 × peso × cumplimiento, y los desafíos dan sus puntos al ganador (mitad cada uno si empatan). Racha: días seguidos con al menos ${Math.round(state.config.umbralRacha * 100)} %.</div>`;
  el.onclick = (e) => { if (e.target.closest('[data-new="des"]')) return F.formDesafio({ semana: lunes }); const x = e.target.closest('[data-des]'); if (x) F.formDesafio(byId('desafios', x.dataset.des)); };
}

/* ================= MÁS ================= */
const MENU = [
  ['menu', 'Menú semanal', 'Qué comer, tandas y lista de compras', 'recetas'],
  ['alimentos', 'Alimentos', 'Tu base: USDA, código de barras y propios', 'alimentos'],
  ['recetas', 'Recetas', 'Ingredientes pesados y peso cocido', 'recetas'],
  ['cuerpo', 'Cuerpo', 'Peso, % de grasa y cintura', 'cuerpo'],
  ['metas', 'Metas', 'Lo que suma puntos', 'metas'],
  ['plan', 'Plan semanal', 'Ejercicio que se repite', 'plan'],
  ['suplementos', 'Suplementos', 'B12, D, hierro…', 'suple'],
  ['analisis', 'Análisis', 'Resultados de sangre', 'analisis'],
  ['nutrientes', 'Nutrientes', 'Detalle de macros y micros', 'nutrientes'],
  ['perfiles', 'Perfiles', 'Sexo, edad, altura, dieta', 'perfil'],
  ['ajustes', 'Ajustes', 'Sincronización, APIs, backup', 'config'],
];
export function vMas(el) {
  el.innerHTML = `<div class="grid-menu">${MENU.map(([v, t, s, ic]) => `<button data-go="${v}"><span class="ico" style="background:var(--c-${ic === 'config' ? 'metas' : ic === 'perfil' ? 'hoy' : ic})">${svg(ic)}</span><b>${t}</b><span>${s}</span></button>`).join('')}</div>
    <div class="callout pending"><b>Ciencia cargada:</b> energía (Perfiles) y referencias de nutrientes NASEM 2019 para 19 a 30 años (barras de Nutrientes y avisos de Hoy).</div>`;
  el.onclick = (e) => { const g = e.target.closest('[data-go]'); if (g) ctx.go(g.dataset.go); };
}

export function vAlimentos(el) {
  const q = (ctx.params.q || '').toLowerCase();
  const items = live('alimentos').filter((a) => !q || `${a.nombre} ${a.marca || ''}`.toLowerCase().includes(q)).sort((a, b) => a.nombre.localeCompare(b.nombre));
  el.innerHTML = `${back()}<div class="search"><input id="q" placeholder="Filtrar…" value="${esc(ctx.params.q || '')}"></div>
    <div class="row" style="gap:8px"><button class="btn sm ghost" data-buscar>Buscar en USDA / código</button><button class="btn sm ghost" data-nuevo>Cargar a mano</button></div>
    <div class="card">${items.length ? `<ul class="list">${items.map((a) => `<li class="li" data-id="${a.id}"><div class="grow"><div class="t">${esc(a.nombre)}</div><div class="d">${esc([a.marca, FUENTES[a.fuente]].filter(Boolean).join(' · '))}</div></div><div class="amt small">${a.n?.energia != null ? `${n0(a.n.energia)} kcal` : ''}<div class="d">${a.n?.prot != null ? `P ${n1(a.n.prot)} g` : ''}</div></div></li>`).join('')}</ul>` : '<div class="empty small">Sin alimentos</div>'}</div>
    <div class="note">Valores por 100 g. Fuentes: SARA 2, Tabla de composición química de alimentos para Argentina (Ministerio de Salud de la Nación, 2022); ARGENFOODS, Tabla de Composición de Alimentos (Universidad Nacional de Luján, uso no comercial); USDA FoodData Central (dominio público); Open Food Facts (ODbL, © colaboradores de Open Food Facts).</div>`;
  bindBack(el);
  const qi = el.querySelector('#q'); qi.oninput = () => { ctx.params = { q: qi.value }; clearTimeout(qi._t); qi._t = setTimeout(() => { ctx.render(); const n = document.getElementById('q'); n?.focus(); n?.setSelectionRange(n.value.length, n.value.length); }, 250); };
  el.onclick = (e) => {
    if (e.target.closest('[data-buscar]')) return F.elegirAlimento(({ item, tipo }) => (tipo === 'alimento' ? F.formAlimento(item) : null), { soloAlimentos: true });
    if (e.target.closest('[data-nuevo]')) return F.formAlimento();
    const li = e.target.closest('[data-id]'); if (li) F.formAlimento(byId('alimentos', li.dataset.id));
  };
}
export function vRecetas(el) {
  const rs = live('recetas').sort((a, b) => a.nombre.localeCompare(b.nombre)), al = live('alimentos');
  el.innerHTML = `${back()}<div class="card">${rs.length ? `<ul class="list">${rs.map((r) => { const x = C.recetaPor100(r, al); return `<li class="li" data-id="${r.id}"><div class="ic" style="background:var(--c-recetas)">${svg('recetas')}</div><div class="grow"><div class="t">${esc(r.nombre)}</div><div class="d">${r.items.length} ingredientes · ${n0(x.peso_g)} g${r.porciones ? ` · ${r.porciones} porciones` : ''}</div></div><div class="amt small">${n0(x.n.energia || 0)} kcal<div class="d">por 100 g</div></div></li>`; }).join('')}</ul>` : '<div class="empty small">Tocá + para crear una receta</div>'}</div>`;
  bindBack(el);
  el.onclick = (e) => { const li = e.target.closest('[data-id]'); if (li) F.formReceta(byId('recetas', li.dataset.id)); };
}

export function vCuerpo(el) {
  const p = ctx.persona;
  const meds = live('mediciones').filter((m) => m.persona === p).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  const tp = C.tendencia(meds), tg = C.tendencia(meds, 'grasa_pct');
  const ult = meds[meds.length - 1], comp = C.composicion(ult);
  const pf = perfil(p);
  el.innerHTML = `${back()}${personaSeg()}
    <div class="kpis"><div class="kpi"><div class="l">Peso (tendencia)</div><div class="v num">${tp.length ? `${n1(tp[tp.length - 1].t)} kg` : '—'}</div><div class="s">${ult ? `último ${n1(ult.peso_kg)} kg · ${D.fmt(ult.fecha)}` : 'sin datos'}</div></div>
      <div class="kpi"><div class="l">Grasa corporal</div><div class="v num">${tg.length ? `${n1(tg[tg.length - 1].t)} %` : '—'}</div><div class="s">${comp ? `${n1(comp.grasa_kg)} kg grasa · ${n1(comp.magra_kg)} kg magra` : 'sin medición'}</div></div></div>
    <div class="card"><h3>Peso</h3>${lineChart({ labels: tp.map((x) => D.fmt(x.fecha).slice(0, 5)), series: [{ name: 'Medido', color: 'var(--faint)', values: tp.map((x) => x.v) }, { name: 'Tendencia', color: COLOR[p], values: tp.map((x) => x.t) }], zero: false, fmtY: (x) => n1(x) })}
      <div class="note">La tendencia es una media móvil exponencial (α = 0,1) que suaviza el agua y la comida del día. Pesate siempre en las mismas condiciones.</div></div>
    ${tg.length ? `<div class="card"><h3>% de grasa</h3>${lineChart({ labels: tg.map((x) => D.fmt(x.fecha).slice(0, 5)), series: [{ name: '%', color: COLOR[p], values: tg.map((x) => x.t) }], zero: false, fmtY: (x) => n1(x) })}</div>` : ''}
    <div class="card"><h3>Mediciones</h3>${meds.length ? `<table class="tbl"><tr><th>Fecha</th><th class="r">Peso kg</th><th class="r">Grasa %</th><th class="r">Cintura cm</th></tr>${[...meds].reverse().map((m) => `<tr data-id="${m.id}"><td>${D.fmt(m.fecha)}</td><td class="r">${n1(m.peso_kg)}</td><td class="r">${m.grasa_pct != null && m.grasa_pct !== '' ? n1(m.grasa_pct) : '—'}</td><td class="r">${m.cintura_cm ? n1(m.cintura_cm) : '—'}</td></tr>`).join('')}</table>` : '<div class="empty small">Tocá + para cargar la primera medición</div>'}</div>
    ${pf?.altura_m && ult ? `<div class="note">Índice de masa corporal: ${n1(ult.peso_kg / pf.altura_m ** 2)} kg/m² (peso ÷ altura²). Es solo un indicador poblacional; con % de grasa medido, priorizá ese dato.</div>` : ''}`;
  bindBack(el); bindPersona(el);
  el.onclick = (e) => { const tr = e.target.closest('[data-id]'); if (tr) F.formMedicion(byId('mediciones', tr.dataset.id)); };
}

export function vMetas(el) {
  const p = ctx.persona, ms = live('metas').filter((m) => m.persona === p);
  const lst = (per) => ms.filter((m) => (m.periodo || 'dia') === per).map((m) => `<li class="li" data-id="${m.id}"><div class="grow"><div class="t">${esc(metaLabel(m))}</div><div class="d">peso ${fmt.n(m.peso || 1, 1)}${m.pausada ? ' · pausada' : ''}${m.nota ? ' · ' + esc(m.nota) : ''}</div></div></li>`).join('');
  el.innerHTML = `${back()}${personaSeg()}
    <div class="card"><h3>Diarias</h3>${lst('dia') ? `<ul class="list">${lst('dia')}</ul>` : '<div class="empty small">Sin metas diarias</div>'}</div>
    <div class="card"><h3>Semanales</h3>${lst('semana') ? `<ul class="list">${lst('semana')}</ul>` : '<div class="empty small">Sin metas semanales</div>'}</div>
    <div class="callout"><b>Valores de las metas.</b> Los objetivos de energía y nutrientes salen de la memoria técnica (en preparación). Si cargás uno provisorio, anotá “SUPUESTO” en la nota para revisarlo después.</div>`;
  bindBack(el); bindPersona(el);
  el.onclick = (e) => { const li = e.target.closest('[data-id]'); if (li) F.formMeta(byId('metas', li.dataset.id)); };
}
export function vSuplementos(el) {
  const ss = live('suplementos');
  const hoy = D.today();
  const stk = (s) => { const x = SU.stock(s, hoy, db()); return x ? ` · quedan ${n0(x.quedan)} ${esc(x.unidad)}${x.dias != null ? ` (${n0(x.dias)} días)` : ''}` : ''; };
  el.innerHTML = `${back()}${PERSONAS.map((p) => `<div class="card"><h3>${esc(P(p))}</h3>${ss.filter((s) => s.persona === p).map((s) => `<div class="li" data-id="${s.id}"><div class="grow"><div class="t">${esc(s.nombre)}${s.indicacion_medica ? ' <span class="badge">indicado</span>' : ''}</div><div class="d">${fmt.n(s.dosis || 1, 1)} porción${Number(s.dosis) > 1 ? 'es' : ''} por día${s.diario ? ' · todos los días' : ''}${stk(s)} · ${Object.entries(s.n || {}).map(([k, v]) => `${esc(NUT[k]?.n || k)} ${fmt.n(v, 1)} ${NUT[k]?.u || ''}`).join(', ')}</div></div></div>`).join('') || '<div class="small mut">Sin suplementos</div>'}</div>${alertasHtml(p, hoy)}`).join('')}
    <div class="note">${esc(SU.catalogo().leyenda || '')} Catálogo: productos Star Nutrition con el aporte de la etiqueta (hilo de suplementación, ${esc(SU.catalogo().fecha || '')}).</div>`;
  bindBack(el);
  el.onclick = (e) => { const li = e.target.closest('[data-id]'); if (li) F.formSuplemento(byId('suplementos', li.dataset.id)); };
}
export function vAnalisis(el) {
  const p = ctx.persona, as = live('analisis').filter((a) => a.persona === p).sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  el.innerHTML = `${back()}${personaSeg()}<div class="card">${as.length ? `<table class="tbl"><tr><th>Fecha</th><th>Marcador</th><th class="r">Valor</th><th class="r">Ref.</th></tr>${as.map((a) => { const fuera = (a.refMin !== '' && a.refMin != null && a.valor < a.refMin) || (a.refMax !== '' && a.refMax != null && a.valor > a.refMax); return `<tr data-id="${a.id}"><td>${D.fmt(a.fecha)}</td><td>${esc(a.marcador)}</td><td class="r ${fuera ? 'neg' : ''}">${fmt.n(a.valor, 2)} <span class="tiny mut">${esc(a.unidad || '')}</span></td><td class="r tiny mut">${[a.refMin, a.refMax].map((x) => (x === '' || x == null ? '' : fmt.n(x, 2))).join('–')}</td></tr>`; }).join('')}</table>` : '<div class="empty small">Tocá + para cargar resultados (ferritina, B12, vitamina D…)</div>'}</div>
    <div class="note">En rojo: fuera del rango del laboratorio. Es un registro, no un diagnóstico.</div>`;
  bindBack(el); bindPersona(el);
  el.onclick = (e) => { const tr = e.target.closest('[data-id]'); if (tr) F.formAnalisis(byId('analisis', tr.dataset.id)); };
}
/** Gasto en reposo, requerimiento y objetivo de energía con los datos cargados (spec de ciencia v1). */
function energiaHtml(p, x) {
  const hoy = D.today(), m = ultimaMedicion(p);
  const g = E.gastoReposo(x, m, hoy), o = E.objetivoEnergia(x, m, hoy);
  if (!g) return '<div class="small mut" style="margin-top:8px">Energía: falta sexo, nacimiento, altura o peso.</div>';
  const kj = (k) => `${n0(k)} kcal (${fmt.n(k * E.KJ / 1000, 1)} MJ)`;
  const aj = o ? E.ajusteAdaptativo(p, hoy, db(), o.deficit || 0) : null;
  const auto = live('metas').some((mm) => mm.persona === p && mm.auto === 'energia');
  return `<div class="small" style="margin-top:8px"><b>Energía por día</b>
    <div>En reposo: ${kj(g.kcal)} · ${esc(g.metodo)}</div>
    ${g.alternativas.map((a) => `<div class="mut">${esc(a.metodo)}: ${n0(a.kcal)} kcal${a.aviso ? ` · ${esc(a.aviso)}` : ''}</div>`).join('')}
    ${o ? `<div>Requerimiento (EER, ${esc(E.PAL.find((z) => z.v === o.categoria)?.l || '')}): ${kj(o.eer)} ± ${n0(o.sepv)}</div>
      <div><b>Objetivo: ${o.kcal ? kj(o.kcal) : 'falta el ritmo de pérdida'}</b>${o.deficit ? ` <span class="mut">(déficit ${n0(o.deficit)} kcal)</span>` : ''}</div>
      ${aj?.get ? `<div>Ajuste por tu peso real (14 días): gasto observado ${n0(aj.get)} kcal → objetivo sugerido ${n0(aj.objetivo)} kcal</div>` : aj?.motivo ? `<div class="mut">Ajuste por peso real: todavía no (${esc(aj.motivo)}).</div>` : ''}
      ${o.kcal && !auto ? `<button class="linkbtn" data-meta-energia="${p}">Usar el objetivo como meta diaria</button>` : ''}`
      : '<div class="mut">Requerimiento: elegí la actividad diaria en el perfil.</div>'}
    <div class="tiny mut">NASEM 2023 (Tabla 5-5) y Mifflin-St Jeor 1990. El gasto de las actividades no se suma: la EER ya lo incluye por la categoría de actividad.</div></div>`;
}
/** Qué datos del cálculo de metabolismo y nutrientes ya están cargados (se completan cuando se tengan). */
function datosCalculo(p, x) {
  const m = ultimaMedicion(p), an = live('analisis').filter((a) => a.persona === p), su = live('suplementos').filter((s) => s.persona === p);
  const it = [
    [x.sexo && x.nacimiento && x.altura_m, 'Sexo, nacimiento y altura medida', 'Perfil (tocá la tarjeta)'],
    [m?.peso_kg > 0, m?.peso_kg > 0 ? `Peso medido: ${n1(m.peso_kg)} kg el ${D.fmt(m.fecha)}` : 'Peso medido', 'Más → Cuerpo'],
    [m?.grasa_pct > 0, m?.grasa_pct > 0 ? `% de grasa: ${n1(m.grasa_pct)} %` : '% de grasa (opcional)', 'Más → Cuerpo'],
    [an.length > 0, an.length ? `Análisis de sangre: ${an.length} resultados` : 'Análisis de sangre', 'Más → Análisis'],
    [su.length > 0 && su.every((s) => s.dosis), su.length ? `Suplementos con dosis: ${su.map((s) => esc(s.nombre)).join(', ')}` : 'Suplementos y dosis', 'Más → Suplementos'],
  ];
  return `<div class="small" style="margin-top:8px">${it.map(([ok, t, d]) => `<div>${ok ? '✓' : '○'} ${t}${ok ? '' : ` <span class="mut">· ${d}</span>`}</div>`).join('')}</div>`;
}
export function vPerfiles(el) {
  el.innerHTML = `${back()}${PERSONAS.map((p) => { const x = perfil(p) || {}; const ed = edad(p, D.today()); return `<div class="card" data-p="${p}" style="cursor:pointer"><h3><span class="sect-dot" style="background:${COLOR[p]}"></span>${esc(P(p))}<span class="sp"></span><a>Editar ›</a></h3>
    <div class="small">${[x.sexo ? (x.sexo === 'm' ? 'masculino' : 'femenino') : 'sexo sin cargar', ed != null ? `${ed} años` : 'sin fecha de nacimiento', x.altura_m ? `${fmt.n(x.altura_m, 2)} m` : 'sin altura', x.dieta === 'ovolacto' ? 'ovo-lacto vegetariana' : x.dieta === 'omnivora' ? 'omnívora' : 'alimentación sin cargar'].join(' · ')}</div>${x.objetivo ? `<div class="small mut" style="margin-top:4px">${esc(x.objetivo)}</div>` : ''}${x.aviso ? `<div class="callout pending" style="margin-top:8px"><b>Aviso de salud:</b> ${esc(x.aviso)}</div>` : ''}${datosCalculo(p, x)}${energiaHtml(p, x)}</div>`; }).join('')}
    <div class="note">Estos datos los usa el cálculo de gasto energético y las referencias de nutrientes (memoria técnica). Se completan cuando los tengan: el cálculo se rehace solo cada vez que se cargan. La altura y el peso van medidos, no estimados.</div>`;
  bindBack(el);
  el.onclick = (e) => {
    const me = e.target.closest('[data-meta-energia]');
    if (me) { const p = me.dataset.metaEnergia; upsert('metas', { id: `energia_${p}`, persona: p, periodo: 'dia', tipo: 'nutriente', nutId: 'energia', auto: 'energia', min: '', max: '', peso: 1, desde: D.today(), nota: 'Automática: entre 90 % y 100 % del objetivo de energía, que se recalcula con cada dato nuevo (SUPUESTO S-E6).' }); toast('Meta de energía creada'); return; }
    const c = e.target.closest('[data-p]'); if (c) F.formPerfil(c.dataset.p);
  };
}

export function vAjustes(el) {
  const c = state.config, st = syncStatus;
  el.innerHTML = `${back()}
    <div class="card"><h3>Este teléfono es de</h3>
      <div class="seg">${PERSONAS.map((p) => `<button data-yo="${p}" class="${whoAmI() === p ? 'on' : ''}">${esc(P(p))}</button>`).join('')}</div>
      <div class="note">Es la persona que se muestra al abrir y la que queda como autora de lo que se carga.</div></div>
    <div class="card"><h3><span class="sync-dot ${st.state}"></span> Sincronización cifrada</h3>
      ${syncCfg.ok ? `<div class="small">Estado: <b>${{ ok: 'sincronizado', syncing: 'sincronizando…', error: 'error', offline: 'sin conexión', off: 'apagada' }[st.state] || st.state}</b>${st.at ? ` · ${new Date(st.at).toLocaleString('es-AR')}` : ''}</div>${st.error ? `<div class="small neg">${esc(st.error)}</div>` : ''}
        <div class="small mut" style="margin-top:4px">Repositorio privado: <code>${esc(syncCfg.repo)}</code> · datos cifrados con tu contraseña (AES-256)</div>
        <div class="row" style="gap:8px;margin-top:8px"><button class="btn sm" data-act="sync">Sincronizar ahora</button><button class="btn sm ghost" data-act="unsync">Desconectar</button></div>`
      : `<div class="note">Comparte los datos entre los dos teléfonos a través de un repositorio <b>privado</b> de GitHub. Se cifran en el teléfono: GitHub solo guarda texto ilegible.</div>
        <div class="field"><label>Repositorio</label><div class="ctl"><input id="repo" autocomplete="off" value="${esc(syncCfg.repo)}"></div></div>
        <div class="field"><label>Token</label><div class="ctl"><input id="tok" type="password" autocomplete="off" placeholder="github_pat_…" value="${esc(syncCfg.token)}"></div></div>
        <div class="field"><label>Contraseña de datos</label><div class="ctl"><input id="pass" type="password" autocomplete="new-password" placeholder="mín. 10 caracteres"></div></div>
        <div class="note">Usá una contraseña distinta de la de finanzas. No se puede recuperar.</div>
        <button class="btn" data-act="connect">Conectar</button>`}</div>
    <div class="card"><h3>Fuentes de alimentos</h3>
      <div class="field"><label>API key USDA</label><div class="ctl"><input id="fdc" autocomplete="off" placeholder="gratis en api.data.gov" value="${esc(c.fdcKey)}"></div></div>
      <div class="note">Sin key se usa DEMO_KEY, con muy pocas consultas por hora. Con key: 1000 consultas por hora.</div></div>
    <div class="card"><h3>Competencia</h3>
      <div class="field"><label>Umbral de racha</label><div class="ctl"><input id="umbral" inputmode="decimal" value="${esc(String(Math.round(c.umbralRacha * 100)))}"><span class="mut small">%</span></div></div>
      <div class="field"><label>Nombres</label><div class="ctl"><button class="linkbtn" data-act="nombres">${esc(P('fede'))} y ${esc(P('april'))} ›</button></div></div></div>
    <div class="card"><h3>Ciencia</h3><div class="small">Gasto energético: <b>${E.ESTADO.listo ? 'listo' : 'pendiente'}</b> · Referencias de nutrientes: <b>${R.listo() ? 'cargadas' : 'pendientes'}</b></div><div class="note">Los dos los entrega la memoria técnica, con cada fuente citada.</div></div>
    <div class="card"><h3>Apariencia</h3><div class="seg">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']].map(([k, l]) => `<button data-theme="${k}" class="${(localStorage.getItem('nut.theme') || 'auto') === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    <div class="card"><h3>Datos</h3>
      <button class="btn ghost" data-act="export">Descargar backup (JSON)</button>
      <label class="btn ghost" style="text-align:center">Restaurar backup<input type="file" id="imp" accept=".json,application/json" hidden></label>
      <button class="btn danger" data-act="wipe">Borrar todo en este teléfono</button>
      <div class="note">Versión ${window.APP_VERSION || ''}.</div></div>`;
  bindBack(el);
  el.querySelector('#fdc').onchange = (e) => setConfig({ fdcKey: e.target.value.trim() });
  el.querySelector('#umbral').onchange = (e) => { const v = Number(String(e.target.value).replace(',', '.')); if (v > 0 && v <= 100) setConfig({ umbralRacha: v / 100 }); };
  el.querySelector('#imp').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const j = JSON.parse(await f.text()); if (!confirm('¿Reemplazar los datos de este teléfono por el backup?')) return; replaceState(j); toast('Backup restaurado'); } catch { toast('Archivo inválido'); }
  };
  el.onclick = async (e) => {
    const yo = e.target.closest('[data-yo]'); if (yo) { localStorage.setItem('nut.yo', yo.dataset.yo); ctx.persona = yo.dataset.yo; return ctx.render(); }
    const th = e.target.closest('[data-theme]'); if (th) { localStorage.setItem('nut.theme', th.dataset.theme); window.applyTheme(); return ctx.render(); }
    const a = e.target.closest('[data-act]')?.dataset.act; if (!a) return;
    if (a === 'nombres') return F.formNombres();
    if (a === 'connect') {
      const pass = el.querySelector('#pass').value;
      syncCfg.repo = el.querySelector('#repo').value.trim(); syncCfg.token = el.querySelector('#tok').value.trim();
      if (!syncCfg.token) return toast('Pegá el token');
      if (pass.length < 10) return toast('La contraseña debe tener al menos 10 caracteres');
      syncCfg.pass = pass;
      try {
        let r = await link({ crearSiFalta: false });
        if (r === 'falta') {
          if (!confirm('Todavía no hay datos en el repositorio. ¿Crear el archivo cifrado con ESTA contraseña? (Solo en el PRIMER teléfono)')) { syncCfg.pass = ''; return; }
          if (prompt('Repetí la contraseña para confirmar') !== pass) { syncCfg.pass = ''; return toast('Las contraseñas no coinciden'); }
          r = await link({ crearSiFalta: true });
        }
        toast(r === 'creado' ? 'Listo: datos cifrados creados' : 'Conectado y sincronizado'); ctx.render();
      } catch (err) { syncCfg.pass = ''; toast(err.message, 4500); }
    }
    if (a === 'sync') { await syncNow(); ctx.render(); toast(syncStatus.state === 'ok' ? 'Sincronizado' : syncStatus.error || 'Error'); }
    if (a === 'unsync' && confirm('¿Desconectar este teléfono? Los datos locales se mantienen.')) { unlink(); ctx.render(); }
    if (a === 'export') { const x = document.createElement('a'); x.href = URL.createObjectURL(new Blob([JSON.stringify(syncPayload())], { type: 'application/json' })); x.download = `nutricion-backup-${D.today()}.json`; document.body.appendChild(x); x.click(); setTimeout(() => x.remove(), 500); }
    if (a === 'wipe' && confirm('¿Borrar TODOS los datos de este teléfono? (El repositorio no se toca)') && confirm('¿Seguro?')) { unlink(); replaceState(emptyState()); toast('Datos borrados'); }
  };
}
