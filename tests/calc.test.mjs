// Pruebas de cálculo (Node 18+, sin dependencias). Datos ficticios.
import assert from 'node:assert/strict';
import * as C from '../app/js/calc.js';
import { nutrientesFDC, nutrientesOFF, convertir, prepararAR, buscarLocal, variantes, alimentoDeAR, normTxt } from '../app/js/alimentos.js';
import { NUT } from '../app/js/nutrientes.js';
import * as E from '../app/js/energia.js';
import * as M from '../app/js/menu.js';
import * as SU from '../app/js/suplementos.js';
import * as R from '../app/js/referencias.js';
import { alertasNutrientes, FACTOR_FE_VEG } from '../app/js/criticos.js';
import { readFileSync } from 'node:fs';
import { planARegistros } from '../app/js/plan-comidas.js';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);

const lenteja = { id: 'len', n: { energia: 116, prot: 9.02, fe: 3.33 } };
const arroz = { id: 'arr', n: { energia: 130, prot: 2.69, fe: 0.2 } };
const receta = { id: 'rec', items: [{ alimentoId: 'len', g: 200 }, { alimentoId: 'arr', g: 100 }], pesoFinal_g: 250 };
const db = {
  alimentos: [lenteja, arroz], recetas: [receta],
  registros: [
    { id: 'r1', persona: 'april', fecha: '2026-12-07', comida: 'almuerzo', tipo: 'alimento', refId: 'len', g: 150 },
    { id: 'r2', persona: 'april', fecha: '2026-12-07', comida: 'cena', tipo: 'receta', refId: 'rec', g: 125 },
  ],
  suplementos: [{ id: 's1', persona: 'april', nombre: 'B12', diario: true, dosis: 1, n: { b12: 1000 } }],
  tomas: [], actividades: [], plan: [], mediciones: [], habitos: [], desafios: [],
  metas: [
    { id: 'm1', persona: 'april', tipo: 'nutriente', nutId: 'prot', min: 20, peso: 2 },
    { id: 'm2', persona: 'april', tipo: 'nutriente', nutId: 'energia', min: 300, max: 400, peso: 1 },
  ],
};

t('alimento por gramos', () => { const x = C.deAlimento(lenteja, 150); near(x.energia, 174); near(x.prot, 13.53); });

t('receta por 100 g usa peso final cocido', () => {
  const r = C.recetaPor100(receta, db.alimentos);
  // (200·1,16·… ) energía: 2·116 + 1·130 = 362 kcal en 250 g → 144,8 kcal/100 g
  near(r.n.energia, 144.8); near(r.peso_g, 250); near(r.crudo_g, 300);
});

t('receta sin peso final usa suma cruda', () => { const r = C.recetaPor100({ items: receta.items }, db.alimentos); near(r.n.energia, 362 / 3); });

t('totales del día con receta y suplemento diario', () => {
  const d = C.totalesDia('april', '2026-12-07', db);
  near(d.total.energia, 174 + 144.8 * 1.25); near(d.total.b12, 1000); assert.equal(d.registros.length, 2);
});

t('suplemento desmarcado ese día no suma', () => {
  const db2 = { ...db, tomas: [{ id: 's1_2026-12-07', tomado: false }] };
  assert.equal(C.totalesDia('april', '2026-12-07', db2).total.b12, undefined);
});

t('cumplimiento en rango, abajo y arriba', () => {
  assert.equal(C.cumplimiento(50, 40, 60), 1);
  near(C.cumplimiento(20, 40, 60), 0.5);
  near(C.cumplimiento(120, 40, 60), 0.5);
  assert.equal(C.cumplimiento(null, 40), 0);
});

t('puntaje del día ponderado', () => {
  const e = C.evaluarDia('april', '2026-12-07', db);
  // prot = 13,53 + 1,25·(2·9,02+2,69)·100/250… → calculado: cumple ≥ 20 → c=1; energía 355 → c=1
  const prot = e.tot.total.prot; assert.ok(prot > 20, String(prot));
  assert.equal(e.puntos, 100);
});

t('día sin registros: metas de nutrientes cuentan 0', () => { assert.equal(C.evaluarDia('april', '2026-12-08', db).puntos, 0); });

t('racha cuenta días seguidos', () => {
  const regs = [];
  for (const f of ['2026-12-05', '2026-12-06', '2026-12-07']) regs.push({ id: f, persona: 'april', fecha: f, comida: 'almuerzo', tipo: 'alimento', refId: 'len', g: 300 });
  const db2 = { ...db, registros: regs };
  assert.equal(C.racha('april', '2026-12-07', db2, 0.8), 3);
  assert.equal(C.racha('april', '2026-12-08', db2, 0.8), 3); // hoy todavía sin cumplir: cuenta desde ayer
});

t('plan semanal: depende de otros y alternativa', () => {
  const db2 = { ...db, plan: [
      { id: 'p1', persona: 'fede', dia: 2, tipo: 'futbol', modo: 'depende', alternativa: 'bici' },
      { id: 'p2', persona: 'ambos', dia: 0, tipo: 'kettlebell', modo: 'autonoma' },
      { id: 'p3', persona: 'fede', dia: 4, tipo: 'padel', modo: 'depende' }],
    actividades: [
      { id: 'a1', persona: 'fede', fecha: '2026-12-09', tipo: 'bici', dur_min: 60 },
      { id: 'a2', persona: 'fede', fecha: '2026-12-08', tipo: 'kettlebell', dur_min: 30 }] };
  const p = C.planSemana('fede', '2026-12-07', db2);
  const e = Object.fromEntries(p.map((x) => [x.plan.id, x.estado]));
  assert.deepEqual(e, { p2: 'movida', p1: 'alternativa', p3: 'pendiente' });
});

t('desafío semanal: gana quien más días cumple', () => {
  const d = { id: 'd1', semana: '2026-12-07', tipo: 'registro', puntos: 50 };
  const r = C.resultadoDesafio(d, db);
  assert.equal(r.ganador, 'april'); assert.equal(r.conteo.april, 1);
});

t('puntos de semana suman diarios y desafíos', () => {
  const db2 = { ...db, desafios: [{ id: 'd1', semana: '2026-12-07', tipo: 'registro', puntos: 50 }] };
  const s = C.puntosSemana('april', '2026-12-07', db2, '2026-12-07');
  assert.equal(s.diarios, 100); assert.equal(s.total, 150);
});

t('composición corporal', () => { const c = C.composicion({ peso_kg: 100, grasa_pct: 25 }); near(c.grasa_kg, 25); near(c.magra_kg, 75); });

t('conversión de unidades', () => { near(convertir(1, 'mg', 'µg'), 1000); near(convertir(418.4, 'kJ', 'kcal'), 100); assert.equal(convertir(5, 'IU', 'µg'), null); });

t('FDC: forma de búsqueda y de detalle', () => {
  const a = nutrientesFDC([{ nutrientNumber: '203', value: 9, unitName: 'G' }, { nutrientNumber: '418', value: 0.5, unitName: 'UG' }, { nutrientNumber: '208', value: 116, unitName: 'KCAL' }]);
  near(a.prot, 9); near(a.b12, 0.5); near(a.energia, 116);
  const b = nutrientesFDC([{ nutrient: { number: '303', unitName: 'mg' }, amount: 3.3 }]);
  near(b.fe, 3.3);
  const c = nutrientesFDC([{ nutrientNumber: '957', value: 120, unitName: 'KCAL' }]); near(c.energia, 120); // Foundation sin 208
});

t('OFF: unidades en g pasan a mg/µg y energía desde kJ', () => {
  const o = nutrientesOFF({ proteins_100g: 10, sodium_100g: 0.4, 'vitamin-b12_100g': 0.0000012, energy_100g: 418.4 });
  near(o.prot, 10); near(o.na, 400); near(o.b12, 1.2, 1e-9); near(o.energia, 100);
});



t('alternativa por persona', () => {
  const pl = { id: 'p', persona: 'ambos', dia: 5, tipo: 'futbol', modo: 'depende', alternativa: { fede: 'bici', april: 'correr' } };
  const db2 = { ...db, plan: [pl], actividades: [{ id: 'a', persona: 'fede', fecha: '2026-12-12', tipo: 'bici' }, { id: 'b', persona: 'april', fecha: '2026-12-12', tipo: 'bici' }] };
  assert.equal(C.planSemana('fede', '2026-12-07', db2)[0].estado, 'alternativa');
  assert.equal(C.planSemana('april', '2026-12-07', db2)[0].estado, 'pendiente');
});

t('rango de reps', () => {
  assert.deepEqual(C.rangoReps('8-15'), { min: 8, max: 15, unidad: 'reps', lado: false });
  assert.deepEqual(C.rangoReps('8-12 c/lado'), { min: 8, max: 12, unidad: 'reps', lado: true });
  assert.equal(C.rangoReps('20-45 s').unidad, 's'); assert.equal(C.rangoReps('30-40 m c/lado').unidad, 'm');
});

t('doble progresión: sumar rep, subir pesa, variante con 10 kg', () => {
  const ej = { ejercicio: 'Sentadilla goblet', series: 3, reps: '8-15', kg: { fede: 8, april: 6 } };
  const act = (reps, kg) => ({ ...db, actividades: [{ id: 'x', persona: 'fede', fecha: '2026-12-01', series: [{ ejercicio: 'sentadilla goblet', series: 3, reps, kg }] }] });
  const s0 = C.sugerencia(ej, 'fede', { ...db, actividades: [] }, '2026-12-07'); assert.equal(s0.kg, 8); assert.equal(s0.reps, 8);
  const a = C.sugerencia(ej, 'fede', act(12, 8), '2026-12-07'); assert.equal(a.reps, 13); assert.equal(a.kg, 8);
  const b = C.sugerencia(ej, 'fede', act(15, 8), '2026-12-07'); assert.equal(b.kg, 10); assert.equal(b.reps, 8);
  const c = C.sugerencia(ej, 'fede', act(15, 10), '2026-12-07'); assert.ok(c.variante);
});

t('plantilla: exclusión con reemplazo', () => {
  const pl = { ejercicios: [{ ejercicio: 'Swing', reps: '15-20', kg: { fede: null, april: 10 }, excluir_para: ['fede'], reemplazo_fede: 'Press de piso a una mano (10 kg)' }, { ejercicio: 'Dead bug', reps: '8-12 c/lado', kg: { fede: null, april: null } }] };
  const f = C.sesionSugerida(pl, 'fede', { ...db, actividades: [] }, '2026-12-07');
  assert.deepEqual(f.map((x) => [x.ejercicio, x.kg]), [['Press de piso a una mano', 10], ['Dead bug', null]]);
  assert.equal(C.sesionSugerida(pl, 'april', { ...db, actividades: [] }, '2026-12-07')[0].ejercicio, 'Swing');
});

t('alternativa en texto y metas OMS', () => {
  assert.ok(C.cumpleAlternativa('caminata rápida 45 min (SUPUESTO)', 'caminata'));
  assert.ok(C.cumpleAlternativa('kettlebell C liviana / caminata (SUPUESTO)', 'kettlebell'));
  assert.ok(!C.cumpleAlternativa('caminata rápida', 'bici'));
  const db2 = { ...db, metas: [{ id: 'w1', persona: 'fede', periodo: 'semana', tipo: 'aerobico_min', min: 150 }, { id: 'w2', persona: 'fede', periodo: 'semana', tipo: 'fuerza_dias', min: 2 }],
    actividades: [{ id: 'a', persona: 'fede', fecha: '2026-12-07', tipo: 'kettlebell', dur_min: 60 }, { id: 'b', persona: 'fede', fecha: '2026-12-09', tipo: 'kettlebell', dur_min: 60 }, { id: 'c', persona: 'fede', fecha: '2026-12-12', tipo: 'bici', dur_min: 75 }] };
  const s = C.puntosSemana('fede', '2026-12-07', db2);
  const v = Object.fromEntries(s.semanales.map((x) => [x.meta.tipo, x.valor]));
  assert.equal(v.aerobico_min, 75); assert.equal(v.fuerza_dias, 2);
});

t('gasto por actividad con MET del Compendio', () => {
  E.setMET(JSON.parse(readFileSync(new URL('../app/data/met_v0.json', import.meta.url))));
  const k = E.gastoActividad({ tipo: 'kettlebell', dur_min: 60 }, null, { peso_kg: 100 });
  near(k.kcal, 7.5 * 3.5 * 100 / 200 * 60); near(k.kcal_neta, 6.5 * 3.5 * 100 / 200 * 60);
  const b = E.gastoActividad({ tipo: 'bici', dur_min: 48, distancia_km: 20 }, null, { peso_kg: 100 }); // 25 km/h → 10 MET
  assert.equal(b.met, 10);
  assert.equal(E.gastoActividad({ tipo: 'bici', dur_min: 48 }, null, { peso_kg: 100 }), null); // sin distancia no se elige fila
  assert.equal(E.gastoActividad({ tipo: 'correr', dur_min: 30 }, null, { peso_kg: 100 }), null);
  assert.equal(E.gastoActividad({ tipo: 'futbol', dur_min: 60 }, null, null), null); // sin peso no se calcula
  assert.equal(E.gastoActividad({ tipo: 'futbol', dur_min: 60, kcal: 500, fuente: 'garmin' }, null, null).kcal, 500);
});

t('minutos equivalentes moderados (OMS) sin contar fuerza', () => {
  const db2 = { ...db, intensidad: E.intensidad, metas: [{ id: 'w', persona: 'fede', periodo: 'semana', tipo: 'aerobico_eq', min: 150 }],
    actividades: [{ id: 'a', persona: 'fede', fecha: '2026-12-07', tipo: 'kettlebell', dur_min: 60 }, { id: 'b', persona: 'fede', fecha: '2026-12-12', tipo: 'bici', dur_min: 48 }, { id: 'c', persona: 'fede', fecha: '2026-12-13', tipo: 'caminata', dur_min: 30 }, { id: 'd', persona: 'fede', fecha: '2026-12-13', tipo: 'correr', dur_min: 30 }] };
  const s = C.puntosSemana('fede', '2026-12-07', db2);
  assert.equal(s.semanales[0].valor, 48 * 2 + 30); // bici vigorosa ×2, caminata moderada ×1, correr sin MET = 0
});

t('menú: ingredientes, tandas y lista de compras', () => {
  // receta: 200 g lenteja + 100 g arroz → 250 g cocidos. Planeado: 125 + 375 g = 500 g = 2 veces la receta.
  const lenS = { ...lenteja, nombre: 'Lenteja', sector: 'dietetica', paquete_g: 500, paqueteNombre: 'bolsa' };
  const arrS = { ...arroz, nombre: 'Arroz', sector: 'supermercado' };
  const db3 = { ...db, alimentos: [lenS, arrS], compras: [{ id: '2026-12-07_arr', lunes: '2026-12-07', tildado: true }], menu: [
    { id: 'm1', persona: 'april', fecha: '2026-12-07', comida: 'cena', tipo: 'receta', refId: 'rec', g: 125, grupo: 'x' },
    { id: 'm2', persona: 'fede', fecha: '2026-12-07', comida: 'cena', tipo: 'receta', refId: 'rec', g: 375, grupo: 'x' },
    { id: 'm3', persona: 'april', fecha: '2026-12-08', comida: 'almuerzo', tipo: 'alimento', refId: 'len', g: 150 },
    { id: 'm4', persona: 'april', fecha: '2026-12-14', comida: 'almuerzo', tipo: 'alimento', refId: 'len', g: 999 }, // otra semana
  ] };
  const { crudos, tandas } = M.ingredientes(M.menuSemana('2026-12-07', db3), db3);
  near(crudos.get('len'), 400 + 150); near(crudos.get('arr'), 200);
  assert.equal(tandas.length, 1); near(tandas[0].factor, 2); assert.equal(tandas[0].porciones, 2);
  const L = M.listaCompras('2026-12-07', db3);
  assert.deepEqual(L.grupos.map((g) => g.sector), ['supermercado', 'dietetica']);
  const len = L.grupos[1].items[0]; assert.equal(len.g, 550); assert.equal(len.paquetes, 2);
  assert.equal(L.grupos[0].items[0].tildado, true);
  assert.match(M.textoLista(L, '2026-12-07'), /Lenteja — 550 g \(2 bolsas de 500 g\)/);
});

t('menú: comí lo planeado, cumplimiento y avisos', () => {
  const db4 = { ...db, menu: [
    { id: 'm1', persona: 'april', fecha: '2026-12-07', comida: 'almuerzo', tipo: 'alimento', refId: 'len', g: 150 }, // coincide con r1
    { id: 'm2', persona: 'april', fecha: '2026-12-07', comida: 'merienda', tipo: 'alimento', refId: 'arr', g: 100 },
    { id: 'm3', persona: 'april', fecha: '2026-12-09', comida: 'cena', tipo: 'alimento', refId: 'arr', g: 100 },
  ] };
  assert.equal(M.pendientes('april', '2026-12-07', db4).map((m) => m.id).join(), 'm2');
  near(M.cumplimientoMenu('april', '2026-12-07', db4, '2026-12-07'), 0.5); // m3 es futuro: no cuenta
  near(M.cumplimientoMenu('april', '2026-12-07', db4), 1 / 3);
  const db5 = { ...db4, metas: [...db4.metas, { id: 'mm', persona: 'april', periodo: 'semana', tipo: 'menu', min: 0.8 }] };
  near(C.puntosSemana('april', '2026-12-07', db5, '2026-12-07').semanales[0].valor, 0.5);
  // previsto: día 7 = 150 g lenteja + 100 g arroz; día 9 = 100 g arroz → prot media = (13,53 + 2,69 + 2,69) / 2
  const a = M.avisosMenu('april', '2026-12-07', db4);
  assert.equal(a.dias, 2); near(a.prom.prot, (13.53 + 2.69 + 2.69) / 2, 1e-9);
  assert.equal(a.avisos.find((x) => x.meta.nutId === 'prot').falta.toFixed(3), (20 - a.prom.prot).toFixed(3));
});

t('menú: no me gusta y semanas tipo', () => {
  const dbx = { ...db, alimentos: [{ ...lenteja, nombre: 'Lentejas' }, { ...arroz, nombre: 'Aceitunas verdes' }], menu: [] };
  const its = [{ persona: 'fede', tipo: 'receta', refId: 'rec', fecha: '2026-12-07' }, { persona: 'april', tipo: 'alimento', refId: 'arr', fecha: '2026-12-07' }];
  assert.equal(M.noMeGusta('fede', its, dbx, ['aceitunas']).length, 1); // ingrediente de la receta
  assert.equal(M.noMeGusta('april', its, dbx, []).length, 0);
  const dby = { menu: [{ id: 'a', persona: 'fede', fecha: '2026-12-09', comida: 'cena', tipo: 'alimento', refId: 'len', g: 200, grupo: 'g1' }] };
  const tipo = { items: M.semanaATipo('2026-12-07', dby) };
  assert.equal(tipo.items[0].dow, 2);
  const nueva = M.tipoASemana(tipo, '2026-12-14');
  assert.equal(nueva[0].fecha, '2026-12-16'); assert.equal(nueva[0].grupo, 'g1@2026-12-14');
  assert.equal(M.tipoASemana({ items: [{ ...tipo.items[0], grupo: nueva[0].grupo }] }, '2026-12-21')[0].grupo, 'g1@2026-12-21');
});

t('base argentina: estructura, claves y unidades de nutrientes.js', () => {
  const j = JSON.parse(readFileSync(new URL('../app/data/alimentos_ar_v0.json', import.meta.url)));
  assert.ok(j.alimentos.length > 1300);
  const ids = new Set();
  for (const a of j.alimentos) {
    assert.ok(!ids.has(a.id), `id repetido ${a.id}`); ids.add(a.id);
    assert.ok(a.n && a.g && (a.b === 'SARA 2' || a.b === 'ARGENFOODS'));
    for (const [k, v] of Object.entries(a.v)) { assert.ok(NUT[k], `${a.id}: nutriente desconocido ${k}`); assert.ok(Number.isFinite(v) && v >= 0, `${a.id}.${k}=${v}`); assert.ok(a.o[k], `${a.id}.${k} sin origen`); }
  }
  // valores de control leídos en las fuentes
  const by = Object.fromEntries(j.alimentos.map((a) => [a.id, a]));
  assert.equal(by['af:504'].v.energia, 114); assert.equal(by['af:504'].v.prot, 22); assert.equal(by['af:504'].o.prot, 'AF'); // ARGENFOODS Carnes.xls
  assert.equal(by['af:233'].v.fe, 2.73); assert.equal(by['af:233'].o.fe, 'AF'); assert.equal(by['af:233'].o.b12, 'H');
  const semi = j.alimentos.find((a) => a.n.startsWith('Vacuno, cortes semigrasos') && a.n.endsWith('crudo'));
  assert.equal(semi.v.energia, 176); assert.equal(semi.v.fe, 2.07); assert.equal(semi.v.zn, 4.82); // SARA 2, Tabla 7.A y 7.B
  assert.equal(by['af:233'].v.zn, semi.v.zn); // lomo hereda zinc del promedio semigraso
});
t('base argentina: búsqueda en español con sinónimos y sin tildes', () => {
  const b = prepararAR(JSON.parse(readFileSync(new URL('../app/data/alimentos_ar_v0.json', import.meta.url))));
  assert.equal(normTxt('Vacío, Ñandú'), 'vacio nandu');
  assert.ok(variantes('bife de chorizo', b.sin).some((v) => v.join(' ') === 'bife angosto'));
  assert.ok(buscarLocal(b, 'bife de chorizo', 5).every((a) => /bife angosto/i.test(a.n)));
  assert.ok(buscarLocal(b, 'lomo', 3).some((a) => /^Vacuno, lomo/.test(a.n)));
  assert.ok(buscarLocal(b, 'aguacate', 3).some((a) => /^Palta/.test(a.n)));
  assert.ok(buscarLocal(b, 'acelga cruda', 3)[0].n.startsWith('Acelga, cruda'));
  assert.equal(buscarLocal(b, 'zzzz').length, 0);
  const x = alimentoDeAR(b.alimentos.find((a) => a.id === 'af:233'));
  assert.equal(x.fuente, 'argenfoods'); assert.equal(x.fuenteId, 'af:233'); assert.equal(x.n.fe, 2.73); assert.ok(x.heredaDe);
});

t('rutina v1: bici o correr, movilidad, opcional y descanso', () => {
  const plan = [
    { id: 'p1', persona: 'april', dia: 3, tipo: 'bici_o_correr', dur_min: 40, opcional: true },
    { id: 'p2', persona: 'april', dia: 5, tipo: 'futbol', modo: 'depende', alternativa: { april: 'descanso' } },
    { id: 'p3', persona: 'ambos', dia: 0, tipo: 'kettlebell', extra: 'pl_M' },
  ];
  const acts = [{ id: 'a1', persona: 'april', fecha: '2026-12-10', tipo: 'correr', dur_min: 40 }, { id: 'a2', persona: 'april', fecha: '2026-12-07', tipo: 'kettlebell', dur_min: 60, movilidad: true },
    { id: 'a3', persona: 'april', fecha: '2026-12-08', tipo: 'movilidad', dur_min: 12 }];
  const dbr = { ...db, plan, actividades: acts, intensidad: E.intensidad, metas: [
    { id: 'w1', persona: 'april', periodo: 'semana', tipo: 'plan', min: 0.8 },
    { id: 'w2', persona: 'april', periodo: 'semana', tipo: 'movilidad_dias', min: 2 },
    { id: 'w3', persona: 'april', periodo: 'semana', tipo: 'aerobico_min', min: 150 }] };
  const ps = C.planSemana('april', '2026-12-07', dbr);
  assert.equal(ps.find((x) => x.plan.id === 'p1').estado, 'hecho'); // correr cumple bici_o_correr
  const s = C.puntosSemana('april', '2026-12-07', dbr).semanales;
  near(s[0].valor, 1); // fútbol pendiente con alternativa "descanso" no resta
  assert.equal(s[1].valor, 2); // kettlebell con movilidad + sesión de movilidad
  assert.equal(s[2].valor, 40); // movilidad y kettlebell no suman aeróbico
  const sinCorrer = { ...dbr, actividades: acts.filter((a) => a.id !== 'a1') };
  near(C.puntosSemana('april', '2026-12-07', sinCorrer).semanales[0].valor, 1); // opcional pendiente no resta
});

t('energía: Mifflin-St Jeor, EER NASEM, objetivo, ajuste y meta automática', () => {
  const pf = { id: 'fede', sexo: 'm', nacimiento: '1981-01-01', altura_m: 1.75, pal: 'poco_activo', metaPeso: 'mantener' };
  const med = { peso_kg: 100 };
  // Ejemplo NASEM p. 156: varón 45 a, 1,75 m, 100 kg, poco activo → 3040,6 kcal/d
  const o = E.objetivoEnergia(pf, med, '2026-12-07');
  near(o.eer, 3040.6, 0.05); near(o.kcal, o.eer); near(o.descenso_casi_todos, 3040.6 - 1.96 * 342, 0.05);
  near(E.gastoReposo(pf, med, '2026-12-07').kcal, 10 * 100 + 6.25 * 175 - 5 * 45 + 5);
  near(E.gastoReposo({ ...pf, sexo: 'f' }, med, '2026-12-07').kcal, 10 * 100 + 6.25 * 175 - 5 * 45 - 161);
  const b = E.objetivoEnergia({ ...pf, metaPeso: 'bajar', ritmo_pct: 0.7 }, med, '2026-12-07');
  near(b.deficit, 0.007 * 100 * 7000 / 7); near(b.kcal, b.eer - 700);
  assert.equal(E.objetivoEnergia({ ...pf, metaPeso: 'bajar' }, med, '2026-12-07').kcal, null); // sin ritmo
  assert.equal(E.gastoReposo({ ...pf, altura_m: '' }, med, '2026-12-07'), null);
  assert.equal(E.objetivoEnergia({ ...pf, pal: '' }, med, '2026-12-07'), null);
  // Ajuste: 14 días de 2500 kcal y la tendencia baja → gasto observado = 2500 − Δ·7000/14
  const al = { id: 'x', n: { energia: 100 } };
  const regs = [], meds = [];
  for (let i = 1; i <= 15; i++) { const f = `2026-11-${String(i + 8).padStart(2, '0')}`; if (i > 1) regs.push({ id: 'r' + i, persona: 'fede', fecha: f, comida: 'cena', tipo: 'alimento', refId: 'x', g: 2500 }); }
  meds.push({ id: 'm0', persona: 'fede', fecha: '2026-11-09', peso_kg: 100 }, { id: 'm1', persona: 'fede', fecha: '2026-11-23', peso_kg: 99 });
  const dbE = { ...db, alimentos: [al], registros: regs, mediciones: meds, suplementos: [], habitos: [] };
  const a = E.ajusteAdaptativo('fede', '2026-11-24', dbE, 500);
  const delta = C.tendencia(meds).at(-1).t - 100; // α = 0,1 → −0,1 kg
  near(a.delta_kg, delta); near(a.get, 2500 - delta * 7000 / 14); near(a.objetivo, a.get - 500);
  assert.match(E.ajusteAdaptativo('fede', '2026-11-24', { ...dbE, habitos: [{ id: 'fede_2026-11-15', diaIncompleto: true }] }).motivo, /incompleto/);
  // Meta automática: rango [0,9·objetivo, objetivo]
  const dbM = { ...db, perfiles: [pf], mediciones: [{ persona: 'fede', fecha: '2026-12-01', peso_kg: 100 }], metaEnergia: E.metaEnergia,
    metas: [{ id: 'e', persona: 'fede', tipo: 'nutriente', nutId: 'energia', auto: 'energia', min: '', max: '' }] };
  const m = C.metasDe('fede', '2026-12-07', dbM, 'dia')[0]; near(m.max, 3040.6, 0.05); near(m.min, 0.9 * m.max);
  assert.equal(C.metasDe('fede', '2026-12-07', { ...dbM, perfiles: [] }, 'dia').length, 0);
});

t('suplementos: alertas A-SU, stock y creatina', () => {
  SU.setCatalogo(JSON.parse(readFileSync(new URL('../app/data/suplementos_v0.json', import.meta.url))));
  const mgP = SU.producto('sn_mg_polvo'); assert.equal(mgP.aporte.mg, 397);
  const base = { ...db, registros: [], analisis: [], habitos: [] };
  const sups = [
    { id: 'mg', persona: 'fede', nombre: 'Mg polvo', productoId: 'sn_mg_polvo', diario: true, dosis: 1, n: { mg: 397 }, desde: '2026-12-01' },
    { id: 'd', persona: 'fede', nombre: 'D3K2', productoId: 'sn_d3k2', diario: true, dosis: 1, n: { vitd: 100, vitk: 100 }, desde: '2026-12-01' },
    { id: 'cr', persona: 'fede', nombre: 'Creatina', productoId: 'sn_creatina', diario: true, dosis: 1, n: {}, desde: '2026-12-01', porcion: { cantidad: 5, unidad: 'g' }, unidades_envase: 300, envases: 1 },
    { id: 'o3', persona: 'april', nombre: 'Omega 3', productoId: 'sn_omega3', vegetariano: false, diario: true, dosis: 1, n: { epa: 360, dha: 240 }, desde: '2026-12-01' },
  ];
  const dbS = { ...base, suplementos: sups, analisis: [{ id: 'a', persona: 'fede', fecha: '2026-12-05', marcador: 'Creatinina', valor: 1.1 }] };
  const ids = SU.alertasSuplementos('fede', '2026-12-07', dbS).map((a) => a.id);
  assert.deepEqual(ids, ['A-SU1', 'A-SU3', 'A-SU6', 'A-SU7', 'A-SU8']); // vit D 100 µg no supera 100
  const idsA = SU.alertasSuplementos('april', '2026-12-07', dbS).map((a) => a.id);
  assert.deepEqual(idsA, ['A-SU5', 'A-SU9']); // sin comidas no hay promedio de omega-3
  // stock: 300 g, 5 g/día desde el 1 → al 7 usó 35 g, quedan 265 g = 53 días
  const st = SU.stock(sups[2], '2026-12-07', dbS); near(st.quedan, 265); near(st.dias, 53);
  assert.equal(SU.porReponer('2026-12-07', dbS).length, 0);
  assert.equal(SU.porReponer('2026-12-07', { ...dbS, suplementos: [{ ...sups[2], unidades_envase: 60 }] }).length, 1); // 25 g = 5 días
  // creatina iniciada el 1/12: la ventana de 14 días toca el ajuste hasta el 15/12
  assert.ok(SU.creatinaEnVentana('fede', '2026-11-20', '2026-12-03', dbS));
  assert.equal(SU.creatinaEnVentana('fede', '2026-12-15', '2026-12-28', dbS), null);
});

t('referencias NASEM y críticos vegetarianos', () => {
  R.setReferencias(JSON.parse(readFileSync(new URL('../app/data/referencias.json', import.meta.url))));
  const april = { id: 'april', sexo: 'f', dieta: 'ovolacto', salYodada: false };
  const r = R.referencia('fe', april, 26); assert.equal(r.RDA.valor, 18); assert.equal(r.UL.valor, 45);
  assert.equal(R.referencia('fe', april, 35).RDA, undefined); // la tabla cargada es solo 19-30 años
  assert.equal(R.referencia('agua', april, 26).AI, undefined); // agua en L ≠ g de la app
  assert.equal(R.fraccionUL(R.referencia('mg', april, 26).UL), 'suplemento');
  assert.equal(R.fraccionUL(R.referencia('b9', april, 26).UL), 'suplemento');
  assert.equal(R.fraccionUL(R.referencia('fe', april, 26).UL), 'total');
  assert.equal(R.referencia('na', april, 26).CDRR.valor, 2300);
  near(18 * FACTOR_FE_VEG, 32.4, 1e-9);
  // Día con 150 g de lenteja (Fe 5 mg) + suplemento de Mg 397 mg: UL de Mg (solo suplementos) superado; críticos bajos
  const dbA = { ...db, registros: [db.registros[0]], analisis: [], habitos: [],
    suplementos: [{ id: 'mg', persona: 'april', nombre: 'Mg', diario: true, dosis: 1, n: { mg: 397 }, desde: '2026-12-01' }] };
  const ref = (id) => R.referencia(id, april, 26);
  const ids = alertasNutrientes('april', '2026-12-07', dbA, april, ref, R.fraccionUL).map((a) => a.id);
  assert.deepEqual(ids, ['UL-mg', 'V-B12', 'V-FE', 'V-ALA', 'V-VITD', 'V-I']);
  const feAl = (fe) => alertasNutrientes('april', '2026-12-07', { ...dbA, suplementos: [{ id: 'f', persona: 'april', nombre: 'Fe', diario: true, dosis: 1, n: { fe }, desde: '2026-12-01' }] }, april, ref, R.fraccionUL).find((a) => a.id === 'V-FE');
  assert.equal(alertasNutrientes('april', '2026-12-07', dbA, april, ref, R.fraccionUL).find((a) => a.id === 'V-FE').nivel, 'rojo'); // S-V1
  assert.equal(feAl(20)?.nivel, 'amarillo'); // 18 ≤ Fe < 32,4
  assert.equal(feAl(30), undefined); // ≥ 32,4 (lenteja + suplemento): verde
  const conB12 = { ...dbA, suplementos: [...dbA.suplementos, { id: 'b', persona: 'april', nombre: 'B12', diario: true, dosis: 1, n: { b12: 1000 }, desde: '2026-12-01' }] };
  assert.ok(!alertasNutrientes('april', '2026-12-07', conB12, { ...april, salYodada: true }, ref, R.fraccionUL).some((a) => ['V-B12', 'V-I'].includes(a.id)));
  // omnívoro: solo límites, sin reglas de vegetarianos
  assert.deepEqual(alertasNutrientes('april', '2026-12-07', dbA, { ...april, dieta: 'omnivora' }, ref, R.fraccionUL).map((a) => a.id), ['UL-mg']);
});

t('plan de comidas v0: importa 4 semanas editables, reusa alimentos y respeta gustos', () => {
  const plan = JSON.parse(readFileSync(new URL('../app/data/plan_comidas_v0.json', import.meta.url)));
  const base = prepararAR(JSON.parse(readFileSync(new URL('../app/data/alimentos_ar_v0.json', import.meta.url))));
  const yaPollo = { id: 'mio', fuente: 'sara2', fuenteId: 'sara2:7-68', nombre: 'pechuga' };
  const r = planARegistros(plan, base, '2026-12-14', [yaPollo]);
  assert.equal(r.tipos.length, 4);
  assert.equal(r.menu[0].fecha >= '2026-12-14', true);
  assert.equal(r.menu.reduce((m, x) => (x.fecha > m ? x.fecha : m), ''), '2027-01-10');
  assert.ok(!r.alimentos.some((a) => a.fuenteId === 'sara2:7-68')); // no duplica lo ya cargado
  assert.ok(r.recetas.find((x) => x.id === 'pc_vianda_pollo').items.some((it) => it.alimentoId === 'mio'));
  assert.ok(r.menu.every((m) => m.refId && m.g > 0));
  const db = { alimentos: [...r.alimentos, yaPollo], recetas: r.recetas, menu: r.menu };
  // April ovo-lacto: sin carnes ni pescado en su menú
  const carnes = new Set(r.alimentos.filter((a) => ['carnes', 'pescados'].includes(a.grupo)).map((a) => a.id).concat('mio'));
  const deApril = r.menu.filter((m) => m.persona === 'april');
  assert.ok(deApril.every((m) => m.tipo === 'receta' ? !r.recetas.find((x) => x.id === m.refId).items.some((it) => carnes.has(it.alimentoId)) : !carnes.has(m.refId)));
  // Fede: vianda lunes a viernes, una proteína por semana; cena compartida con el mismo grupo
  const viandas = r.menu.filter((m) => m.persona === 'fede' && m.comida === 'almuerzo' && /^pc_vianda/.test(m.refId));
  assert.equal(viandas.length, 20);
  assert.equal(new Set(M.menuSemana('2026-12-14', db, 'fede').filter((m) => /^pc_vianda/.test(m.refId)).map((m) => m.refId)).size, 1);
  assert.ok(r.menu.filter((m) => m.comida === 'cena').every((m) => m.grupo));
  // Lista de compras de la semana 1: sale con sectores
  assert.ok(M.listaCompras('2026-12-14', db).grupos.some((g) => g.sector === 'polleria'));
});

console.log(`\n${n} pruebas OK`);
