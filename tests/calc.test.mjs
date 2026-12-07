// Pruebas de cálculo (Node 18+, sin dependencias). Datos ficticios.
import assert from 'node:assert/strict';
import * as C from '../app/js/calc.js';
import { nutrientesFDC, nutrientesOFF, convertir } from '../app/js/alimentos.js';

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

console.log(`\n${n} pruebas OK`);
