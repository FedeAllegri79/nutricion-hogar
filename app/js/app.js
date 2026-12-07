// Arranque, navegación y estructura general (misma estructura que finanzas-hogar).
import { load, onChange } from './store.js';
import { ctx } from './ctx.js';
import { D, esc } from './util.js';
import { svg } from './ui.js';
import { startAutoSync, onSyncStatus, syncStatus } from './sync.js';
import { cargarReferencias } from './referencias.js';
import { cargarMET } from './energia.js';
import { cargarCatalogo } from './suplementos.js';
import * as V from './views.js';
import * as F from './forms.js';
import * as MU from './menu-ui.js';

window.APP_VERSION = '0.3.6';

const VIEWS = {
  hoy: { t: 'Hoy', f: V.vHoy, dia: true, tab: 'hoy' },
  comidas: { t: 'Comidas', f: V.vComidas, dia: true, tab: 'comidas' },
  actividad: { t: 'Actividad', f: V.vActividad, dia: true, tab: 'actividad' },
  competencia: { t: 'Competencia', f: V.vCompetencia, dia: true, tab: 'competencia' },
  mas: { t: 'Más', f: V.vMas, tab: 'mas' },
  nutrientes: { t: 'Nutrientes', f: V.vNutrientes, dia: true, tab: 'mas' },
  alimentos: { t: 'Alimentos', f: V.vAlimentos, tab: 'mas' },
  recetas: { t: 'Recetas', f: V.vRecetas, tab: 'mas' },
  cuerpo: { t: 'Cuerpo', f: V.vCuerpo, tab: 'mas' },
  metas: { t: 'Metas', f: V.vMetas, tab: 'mas' },
  menu: { t: 'Menú semanal', f: MU.vMenu, dia: true, tab: 'comidas' },
  compras: { t: 'Lista de compras', f: MU.vCompras, dia: true, tab: 'comidas' },
  plan: { t: 'Plan semanal', f: V.vPlan, tab: 'actividad' },
  plantillas: { t: 'Rutinas de fuerza', f: V.vPlantillas, tab: 'actividad' },
  suplementos: { t: 'Suplementos', f: V.vSuplementos, tab: 'mas' },
  analisis: { t: 'Análisis', f: V.vAnalisis, tab: 'mas' },
  perfiles: { t: 'Perfiles', f: V.vPerfiles, tab: 'mas' },
  ajustes: { t: 'Ajustes', f: V.vAjustes, tab: 'mas' },
};
const SEMANAL = ['actividad', 'competencia', 'menu', 'compras'];
const TABS = [['hoy', 'Hoy', 'hoy'], ['comidas', 'Comidas', 'comidas'], ['actividad', 'Actividad', 'actividad'], ['competencia', 'Competencia', 'competencia'], ['mas', 'Más', 'mas']];

// Qué crea el botón "+" según la pantalla
function fab() {
  const v = ctx.view;
  if (v === 'actividad') return F.formActividad();
  if (v === 'plan') return F.formPlan();
  if (v === 'menu' || v === 'compras') return MU.nuevoItemMenu();
  if (v === 'plantillas') return F.formPlantilla();
  if (v === 'competencia') return F.formDesafio();
  if (v === 'alimentos') return F.formAlimento();
  if (v === 'recetas') return F.formReceta();
  if (v === 'cuerpo') return F.formMedicion();
  if (v === 'metas') return F.formMeta();
  if (v === 'suplementos') return F.formSuplemento();
  if (v === 'analisis') return F.formAnalisis();
  return F.nuevoRegistro();
}

function shell() {
  document.body.innerHTML = `
    <header class="top"><div class="row1"><h1 id="title"></h1><span class="sync-dot" id="sdot" title="Sincronización"></span></div>
      <div class="monthbar" id="dbar"><button class="iconbtn" data-d="-1" aria-label="Día anterior">${svg('left')}</button><div class="m" id="dlabel"></div><button class="iconbtn" data-d="1" aria-label="Día siguiente">${svg('right')}</button></div></header>
    <main id="main"></main>
    <button class="fab" id="fab" aria-label="Agregar">${svg('plus')}</button>
    <nav class="tabs">${TABS.map(([id, l, ic]) => `<button data-tab="${id}">${svg(ic)}<span>${l}</span></button>`).join('')}</nav>`;
  document.querySelector('nav.tabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) { ctx.stack = []; ctx.go(b.dataset.tab, {}, false); } };
  document.getElementById('dbar').onclick = (e) => {
    const b = e.target.closest('[data-d]'); if (!b) return;
    const paso = SEMANAL.includes(ctx.view) ? 7 : 1;
    ctx.fecha = D.addDays(ctx.fecha, Number(b.dataset.d) * paso); render();
  };
  document.getElementById('dlabel').onclick = () => { ctx.fecha = D.today(); render(); };
  document.getElementById('fab').onclick = fab;
  onSyncStatus(paintSync);
}
function paintSync() { const d = document.getElementById('sdot'); if (d) d.className = 'sync-dot ' + (syncStatus.state || ''); }

function etiquetaFecha() {
  const hoy = D.today();
  if (SEMANAL.includes(ctx.view)) { const l = D.lunes(ctx.fecha); return `Semana del ${D.fmt(l).slice(0, 5)} al ${D.fmt(D.addDays(l, 6)).slice(0, 5)}${l !== D.lunes(hoy) ? ' <span class="tiny mut">· volver a hoy</span>' : ''}`; }
  const rel = ctx.fecha === hoy ? 'Hoy, ' : ctx.fecha === D.addDays(hoy, -1) ? 'Ayer, ' : '';
  return `${rel}${esc(D.dayLabel(ctx.fecha))}${ctx.fecha !== hoy ? ' <span class="tiny mut">· volver a hoy</span>' : ''}`;
}

function render() {
  const Vw = VIEWS[ctx.view] || VIEWS.hoy;
  document.getElementById('title').textContent = Vw.t;
  document.getElementById('dbar').style.display = Vw.dia ? '' : 'none';
  document.getElementById('dlabel').innerHTML = etiquetaFecha();
  document.querySelectorAll('nav.tabs [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === Vw.tab));
  document.getElementById('fab').style.display = ['mas', 'ajustes', 'perfiles', 'nutrientes'].includes(ctx.view) ? 'none' : '';
  const main = document.getElementById('main');
  try { Vw.f(main); } catch (e) { console.error(e); main.innerHTML = `<div class="card"><b>Algo falló al mostrar esta pantalla.</b><div class="small mut">${esc(e.message)}</div></div>`; }
  paintSync();
}
ctx.render = render;

window.applyTheme = () => {
  const t = localStorage.getItem('nut.theme') || 'auto';
  if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t);
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0d0e12' : '#f4f5f8');
};

// iOS ignora user-scalable=no: se bloquea el pellizco y el doble toque a mano
function sinZoom() {
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) { document.addEventListener(ev, (e) => e.preventDefault(), { passive: false }); window.addEventListener(ev, (e) => e.preventDefault(), { passive: false }); }
  document.addEventListener('touchstart', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  let ultimo = 0;
  document.addEventListener('touchend', (e) => { const t = Date.now(); if (t - ultimo < 300 && !e.target.closest('input,select,textarea')) e.preventDefault(); ultimo = t; }, { passive: false });
}

async function init() {
  sinZoom();
  window.applyTheme();
  shell();
  await load();
  await Promise.all([cargarReferencias(), cargarMET(), cargarCatalogo()]);
  render();
  let t; onChange(() => { clearTimeout(t); t = setTimeout(render, 60); });
  startAutoSync();
  // Al volver a la app otro día, se pasa solo a "hoy"
  let abierto = D.today();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && D.today() !== abierto) { if (ctx.fecha === abierto) ctx.fecha = D.today(); abierto = D.today(); render(); } });
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const habia = !!navigator.serviceWorker.controller;
    let recargado = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (habia && !recargado) { recargado = true; location.reload(); } });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
  }
}
init();
